// State Management
const state = {
    apiKey: '',
    demoMode: true,
    location: {
        country: 'India',
        state: 'Punjab',
        city: 'Ludhiana'
    },
    weather: {
        temp: 0,
        humidity: 0,
        windSpeed: 0,
        rain: 0,
        condition: 'Clear',
        icon: 'sun'
    },
    agriculture: {
        soilMoisture: 0,
        evaporationRate: 0,
        cropStress: 'Low',
        irrigationNeed: 'Low'
    },
    pump: {
        status: false, // false = OFF, true = ON
        mode: 'auto', // 'auto' or 'manual'
        lastAction: null
    },
    refreshInterval: null
};

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    loadSavedData();
    showApiKeyModal();
});

function showApiKeyModal() {
    const modal = document.getElementById('apiKeyModal');
    if (!state.apiKey && !state.demoMode) {
        modal.classList.remove('hidden');
    } else {
        modal.classList.add('hidden');
        initializeSystem();
    }
}

function setDemoMode() {
    state.demoMode = true;
    state.apiKey = '';
    document.getElementById('apiKeyModal').classList.add('hidden');
    logActivity('Demo mode activated - Using simulated realistic data');
    initializeSystem();
}

function setApiKey() {
    const key = document.getElementById('apiKeyInput').value.trim();
    if (key) {
        state.apiKey = key;
        state.demoMode = false;
        document.getElementById('apiKeyModal').classList.add('hidden');
        logActivity('API Key configured - Fetching real-time weather data');
        initializeSystem();
    } else {
        alert('Please enter a valid API key or use Demo Mode');
    }
}

function loadSavedData() {
    const saved = localStorage.getItem('smartAgriData');
    if (saved) {
        const data = JSON.parse(saved);
        state.location = data.location || state.location;
        state.apiKey = data.apiKey || '';
        state.demoMode = data.demoMode !== undefined ? data.demoMode : true;
        
        // Restore inputs
        document.getElementById('countryInput').value = state.location.country;
        document.getElementById('stateInput').value = state.location.state;
        document.getElementById('cityInput').value = state.location.city;
    }
}

function saveData() {
    localStorage.setItem('smartAgriData', JSON.stringify({
        location: state.location,
        apiKey: state.apiKey,
        demoMode: state.demoMode
    }));
}

function initializeSystem() {
    saveData();
    fetchWeatherData();
    // Auto-refresh every 5 minutes
    state.refreshInterval = setInterval(fetchWeatherData, 300000);
    updateUI();
}

function updateLocation() {
    state.location.country = document.getElementById('countryInput').value;
    state.location.state = document.getElementById('stateInput').value;
    state.location.city = document.getElementById('cityInput').value;
    
    saveData();
    logActivity(`Location updated to: ${state.location.city}, ${state.location.state}, ${state.location.country}`);
    fetchWeatherData();
}

async function fetchWeatherData() {
    if (state.demoMode) {
        generateDemoData();
        return;
    }

    try {
        const query = `${state.location.city},${state.location.state},${state.location.country}`;
        const response = await fetch(
            `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(query)}&appid=${state.apiKey}&units=metric`
        );
        
        if (!response.ok) throw new Error('Weather data unavailable');
        
        const data = await response.json();
        
        state.weather = {
            temp: Math.round(data.main.temp),
            humidity: data.main.humidity,
            windSpeed: Math.round(data.wind.speed * 3.6), // Convert m/s to km/h
            rain: data.rain ? data.rain['1h'] || 0 : 0,
            condition: data.weather[0].main,
            icon: data.weather[0].icon
        };
        
        calculateAgricultureParams();
        applyIrrigationLogic();
        updateUI();
        logActivity(`Weather updated: ${state.weather.condition}, ${state.weather.temp}°C`);
        
    } catch (error) {
        logActivity(`Error fetching weather: ${error.message}. Switching to demo mode.`, 'error');
        setDemoMode();
    }
}

function generateDemoData() {
    // Simulate realistic agricultural weather patterns
    const baseTemp = 28 + Math.random() * 10; // 28-38°C typical for farming regions
    const baseHumidity = 40 + Math.random() * 40; // 40-80%
    const rainProbability = Math.random();
    
    state.weather = {
        temp: Math.round(baseTemp),
        humidity: Math.round(baseHumidity),
        windSpeed: Math.round(5 + Math.random() * 20), // 5-25 km/h
        rain: rainProbability > 0.7 ? Math.round(Math.random() * 15 * 10) / 10 : 0, // 30% chance of rain
        condition: rainProbability > 0.7 ? 'Rain' : (baseTemp > 35 ? 'Clear' : 'Clouds'),
        icon: rainProbability > 0.7 ? '10d' : (baseTemp > 35 ? '01d' : '03d')
    };
    
    calculateAgricultureParams();
    applyIrrigationLogic();
    updateUI();
    
    const now = new Date().toLocaleTimeString();
    document.getElementById('lastUpdated').textContent = `Demo data • ${now}`;
}

function calculateAgricultureParams() {
    const w = state.weather;
    
    // Soil Moisture Calculation Algorithm
    // Base: Humidity has 60% weight, Rain adds bonus, Temp reduces it (evaporation)
    let moisture = (w.humidity * 0.6) + (w.rain * 3); // Rain adds significantly
    
    // Temperature penalty: >30°C reduces moisture
    if (w.temp > 30) {
        moisture -= (w.temp - 30) * 1.5;
    }
    
    // Wind penalty increases evaporation
    if (w.windSpeed > 15) {
        moisture -= (w.windSpeed - 15) * 0.5;
    }
    
    state.agriculture.soilMoisture = Math.max(5, Math.min(95, Math.round(moisture)));
    
    // Evaporation Rate (mm/day) - Priestley-Taylor approximation simplified
    state.agriculture.evaporationRate = Math.round(
        ((w.temp * 0.1) + (w.windSpeed * 0.05) + (w.humidity < 50 ? 1.5 : 0)) * 10
    ) / 10;
    
    // Crop Stress Indicator
    if (state.agriculture.soilMoisture < 25) {
        state.agriculture.cropStress = 'High';
    } else if (state.agriculture.soilMoisture < 40) {
        state.agriculture.cropStress = 'Medium';
    } else {
        state.agriculture.cropStress = 'Low';
    }
    
    // Irrigation Requirement
    if (state.agriculture.soilMoisture < 30 || (state.agriculture.soilMoisture < 40 && w.rain === 0)) {
        state.agriculture.irrigationNeed = 'High';
    } else if (state.agriculture.soilMoisture < 50 && w.rain < 2) {
        state.agriculture.irrigationNeed = 'Medium';
    } else {
        state.agriculture.irrigationNeed = 'Low';
    }
}

function applyIrrigationLogic() {
    if (state.pump.mode !== 'auto') return;
    
    const moisture = state.agriculture.soilMoisture;
    const rain = state.weather.rain;
    
    // Smart Logic: If moisture < 40% AND no significant rain, turn ON
    if (moisture < 40 && rain < 1) {
        if (!state.pump.status) {
            state.pump.status = true;
            state.pump.lastAction = new Date();
            logActivity(`AUTO: Dry soil detected (${moisture}%) in ${state.location.city}. Irrigation activated.`, 'warning');
            updateStatusBanner(`Dry soil detected in ${state.location.city} – Irrigation activated`, 'warning');
        }
    } else {
        if (state.pump.status) {
            state.pump.status = false;
            state.pump.lastAction = new Date();
            logActivity(`AUTO: Moisture adequate (${moisture}%) or rain detected (${rain}mm). Pump OFF.`, 'good');
            updateStatusBanner(`Soil moisture optimal in ${state.location.city} – Irrigation standby`, 'good');
        }
    }
}

function controlPump(turnOn) {
    if (state.pump.mode !== 'manual') return;
    
    state.pump.status = turnOn;
    state.pump.lastAction = new Date();
    
    if (turnOn) {
        logActivity(`MANUAL: Pump manually activated`, 'warning');
    } else {
        logActivity(`MANUAL: Pump manually stopped`, 'good');
    }
    
    updateUI();
}

function setMode(mode) {
    state.pump.mode = mode;
    
    // Update UI buttons
    const autoBtn = document.getElementById('autoMode');
    const manualBtn = document.getElementById('manualMode');
    const manualControls = document.getElementById('manualControls');
    
    if (mode === 'auto') {
        autoBtn.classList.add('bg-emerald-600', 'text-white');
        autoBtn.classList.remove('text-slate-400');
        manualBtn.classList.remove('bg-emerald-600', 'text-white');
        manualBtn.classList.add('text-slate-400');
        manualControls.classList.add('opacity-50', 'pointer-events-none');
        logActivity('Switched to AUTO mode');
        applyIrrigationLogic(); // Immediate check
    } else {
        manualBtn.classList.add('bg-emerald-600', 'text-white');
        manualBtn.classList.remove('text-slate-400');
        autoBtn.classList.remove('bg-emerald-600', 'text-white');
        autoBtn.classList.add('text-slate-400');
        manualControls.classList.remove('opacity-50', 'pointer-events-none');
        logActivity('Switched to MANUAL mode');
    }
    
    updateUI();
}

function updateUI() {
    // Weather Display
    document.getElementById('temperature').textContent = `${state.weather.temp}°C`;
    document.getElementById('humidity').textContent = `${state.weather.humidity}%`;
    document.getElementById('windSpeed').textContent = `${state.weather.windSpeed} km/h`;
    document.getElementById('rainfall').textContent = `${state.weather.rain} mm`;
    document.getElementById('condition').textContent = state.weather.condition;
    
    // Weather Icon
    const iconMap = {
        'Clear': 'sun',
        'Clouds': 'cloud',
        'Rain': 'cloud-rain',
        'Drizzle': 'cloud-drizzle',
        'Thunderstorm': 'cloud-lightning',
        'Snow': 'snowflake',
        'Mist': 'cloud-fog'
    };
    const iconName = iconMap[state.weather.condition] || 'sun';
    document.getElementById('weatherIcon').innerHTML = `<i data-lucide="${iconName}" class="w-full h-full"></i>`;
    lucide.createIcons();
    
    // Soil Moisture
    const moisture = state.agriculture.soilMoisture;
    document.getElementById('soilMoisture').textContent = `${moisture}%`;
    
    // Update circle progress
    const circle = document.getElementById('moistureCircle');
    const circumference = 2 * Math.PI * 56; // r=56
    const offset = circumference - (moisture / 100) * circumference;
    circle.style.strokeDashoffset = offset;
    
    // Color based on moisture level
    let moistureColor = '#10b981'; // green
    let moistureClass = 'bg-status-good';
    let moistureText = 'Optimal';
    
    if (moisture < 30) {
        moistureColor = '#ef4444'; // red
        moistureClass = 'bg-status-danger';
        moistureText = 'Critical - Too Dry';
    } else if (moisture < 50) {
        moistureColor = '#f59e0b'; // yellow
        moistureClass = 'bg-status-warning';
        moistureText = 'Low - Needs Water';
    }
    
    circle.style.stroke = moistureColor;
    const statusEl = document.getElementById('moistureStatus');
    statusEl.className = `text-center py-2 rounded-lg text-sm font-medium ${moistureClass}`;
    statusEl.textContent = moistureText;
    
    // Agriculture Params
    document.getElementById('evaporationRate').textContent = `${state.agriculture.evaporationRate} mm/day`;
    
    const stressEl = document.getElementById('cropStress');
    stressEl.textContent = state.agriculture.cropStress;
    stressEl.className = `text-2xl font-bold ${
        state.agriculture.cropStress === 'High' ? 'text-red-400' : 
        state.agriculture.cropStress === 'Medium' ? 'text-yellow-400' : 'text-emerald-400'
    }`;
    
    const needEl = document.getElementById('irrigationNeed');
    needEl.textContent = state.agriculture.irrigationNeed;
    needEl.className = `text-2xl font-bold ${
        state.agriculture.irrigationNeed === 'High' ? 'text-red-400' : 
        state.agriculture.irrigationNeed === 'Medium' ? 'text-yellow-400' : 'text-emerald-400'
    }`;
    
    // Pump Status
    const pumpIndicator = document.getElementById('pumpIndicator');
    const pumpText = document.getElementById('pumpStatusText');
    
    if (state.pump.status) {
        pumpIndicator.innerHTML = `
            <div class="w-3 h-3 rounded-full bg-emerald-500 pump-active-indicator"></div>
            <span class="text-emerald-400 font-bold">RUNNING</span>
        `;
        pumpText.textContent = 'ON';
        pumpText.className = 'text-sm font-bold text-emerald-400';
    } else {
        pumpIndicator.innerHTML = `
            <div class="w-3 h-3 rounded-full bg-slate-600"></div>
            <span class="text-slate-400 font-medium">STANDBY</span>
        `;
        pumpText.textContent = 'OFF';
        pumpText.className = 'text-sm font-medium text-slate-400';
    }
    
    // Update timestamp
    if (!state.demoMode) {
        document.getElementById('lastUpdated').textContent = `Live • ${new Date().toLocaleTimeString()}`;
    }
}

function updateStatusBanner(message, type) {
    const banner = document.getElementById('statusBanner');
    const text = document.getElementById('statusText');
    
    text.textContent = message;
    
    // Remove all color classes
    banner.className = 'mb-6 rounded-xl p-4 flex items-center gap-3 animate-pulse border';
    
    if (type === 'warning') {
        banner.classList.add('bg-gradient-to-r', 'from-orange-600/20', 'to-red-600/20', 'border-orange-500/30');
        text.className = 'text-orange-100 font-medium';
    } else if (type === 'good') {
        banner.classList.add('bg-gradient-to-r', 'from-emerald-600/20', 'to-teal-600/20', 'border-emerald-500/30');
        text.className = 'text-emerald-100 font-medium';
    } else {
        banner.classList.add('bg-gradient-to-r', 'from-blue-600/20', 'to-cyan-600/20', 'border-blue-500/30');
        text.className = 'text-blue-100 font-medium';
    }
}

function logActivity(message, type = 'info') {
    const log = document.getElementById('systemLog');
    const entry = document.createElement('div');
    const time = new Date().toLocaleTimeString();
    
    let colorClass = 'text-slate-400';
    if (type === 'error') colorClass = 'text-red-400';
    if (type === 'warning') colorClass = 'text-orange-400';
    if (type === 'good') colorClass = 'text-emerald-400';
    
    entry.className = `${colorClass} border-l-2 border-slate-700 pl-2`;
    entry.innerHTML = `<span class="text-xs opacity-50">[${time}]</span> ${message}`;
    
    log.insertBefore(entry, log.firstChild);
    
    // Keep only last 20 entries
    while (log.children.length > 20) {
        log.removeChild(log.lastChild);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (state.refreshInterval) {
        clearInterval(state.refreshInterval);
    }
});