"use strict";
/**
 * Popup Configuration Script
 * Handles API configuration and task statistics
 */
// DOM elements
let statusEl;
let apiUrlInput;
let apiKeyInput;
let pollIntervalInput;
let saveConfigBtn;
let testConnectionBtn;
let refreshStatsBtn;
let pendingCountEl;
let completedCountEl;
/**
 * Initialize popup
 */
async function init() {
    // Get DOM elements
    statusEl = document.getElementById('status');
    apiUrlInput = document.getElementById('api-url');
    apiKeyInput = document.getElementById('api-key');
    pollIntervalInput = document.getElementById('poll-interval');
    saveConfigBtn = document.getElementById('save-config');
    testConnectionBtn = document.getElementById('test-connection');
    refreshStatsBtn = document.getElementById('refresh-stats');
    pendingCountEl = document.getElementById('pending-count');
    completedCountEl = document.getElementById('completed-count');
    // Load saved configuration
    await loadConfiguration();
    // Setup event listeners
    saveConfigBtn.addEventListener('click', saveConfiguration);
    testConnectionBtn.addEventListener('click', testConnection);
    refreshStatsBtn.addEventListener('click', loadStatistics);
    // Load statistics
    await loadStatistics();
    showStatus('Configuration loaded. Ready to scrape!', 'success');
}
/**
 * Load configuration from storage
 */
async function loadConfiguration() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['apiURL', 'apiKey', 'pollingInterval'], (result) => {
            if (result.apiURL) {
                apiUrlInput.value = result.apiURL;
            }
            if (result.apiKey) {
                apiKeyInput.value = result.apiKey;
            }
            if (result.pollingInterval) {
                pollIntervalInput.value = result.pollingInterval.toString();
            }
            resolve();
        });
    });
}
/**
 * Save configuration to storage
 */
async function saveConfiguration() {
    const config = {
        apiURL: apiUrlInput.value.trim(),
        apiKey: apiKeyInput.value.trim(),
        pollingInterval: parseInt(pollIntervalInput.value) || 30
    };
    // Validation
    if (!config.apiURL) {
        showStatus('❌ Please enter API Server URL', 'error');
        return;
    }
    if (!config.apiKey) {
        showStatus('❌ Please enter API Key', 'error');
        return;
    }
    if (config.pollingInterval < 10 || config.pollingInterval > 300) {
        showStatus('❌ Polling interval must be between 10 and 300 seconds', 'error');
        return;
    }
    // Save to storage
    chrome.storage.local.set(config, () => {
        showStatus('✅ Configuration saved successfully!', 'success');
        // Notify background script to reload config
        chrome.runtime.sendMessage({ action: 'reloadConfig' }, () => {
            if (chrome.runtime.lastError) {
                console.error('Failed to notify background script:', chrome.runtime.lastError);
            }
        });
    });
}
/**
 * Test API connection
 */
async function testConnection() {
    showStatus('⏳ Testing connection...', 'warning');
    const apiURL = apiUrlInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    if (!apiURL || !apiKey) {
        showStatus('❌ Please enter API URL and Key first', 'error');
        return;
    }
    try {
        const response = await fetch(`${apiURL}/api/v1/scraping/platforms`, {
            method: 'GET',
            headers: {
                'X-API-Key': apiKey
            }
        });
        if (response.ok) {
            const data = await response.json();
            const platforms = data.platforms || [];
            showStatus(`✅ Connected! Found ${platforms.length} platforms`, 'success');
        }
        else {
            showStatus(`❌ Connection failed: ${response.status} ${response.statusText}`, 'error');
        }
    }
    catch (error) {
        showStatus(`❌ Connection error: ${error.message}`, 'error');
    }
}
/**
 * Load task statistics
 */
async function loadStatistics() {
    const apiURL = apiUrlInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    if (!apiURL || !apiKey) {
        pendingCountEl.textContent = '?';
        completedCountEl.textContent = '?';
        return;
    }
    try {
        // Fetch pending tasks
        const pendingResponse = await fetch(`${apiURL}/api/v1/scraping/tasks/pending`, {
            method: 'GET',
            headers: {
                'X-API-Key': apiKey
            }
        });
        if (pendingResponse.ok) {
            const data = await pendingResponse.json();
            const pendingTasks = data.tasks || [];
            pendingCountEl.textContent = pendingTasks.length.toString();
        }
        else {
            pendingCountEl.textContent = '?';
        }
        // Fetch completed tasks (using results endpoint)
        const resultsResponse = await fetch(`${apiURL}/api/v1/scraping/results`, {
            method: 'GET',
            headers: {
                'X-API-Key': apiKey
            }
        });
        if (resultsResponse.ok) {
            const data = await resultsResponse.json();
            const results = data.results || [];
            // Count results from today
            const today = new Date().toDateString();
            const todayCount = results.filter((r) => {
                const resultDate = new Date(r.timestamp).toDateString();
                return resultDate === today;
            }).length;
            completedCountEl.textContent = todayCount.toString();
        }
        else {
            completedCountEl.textContent = '?';
        }
    }
    catch (error) {
        console.error('Failed to load statistics:', error);
        pendingCountEl.textContent = '?';
        completedCountEl.textContent = '?';
    }
}
/**
 * Show status message
 */
function showStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = `status ${type}`;
    statusEl.classList.remove('hidden');
    // Auto-hide success messages after 5 seconds
    if (type === 'success') {
        setTimeout(() => {
            statusEl.classList.add('hidden');
        }, 5000);
    }
}
// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
}
else {
    init();
}
//# sourceMappingURL=popup-config.js.map