/**
 * Popup Configuration Script
 * Handles API configuration and task statistics
 */

// DOM elements
let statusEl: HTMLElement;
let apiUrlInput: HTMLInputElement;
let apiKeyInput: HTMLInputElement;
let pollIntervalInput: HTMLInputElement;
let saveConfigBtn: HTMLButtonElement;
let testConnectionBtn: HTMLButtonElement;
let refreshStatsBtn: HTMLButtonElement;
let pendingCountEl: HTMLElement;
let completedCountEl: HTMLElement;
let extensionStatusEl: HTMLElement;
let queueStatusEl: HTMLElement;

/**
 * Initialize popup
 */
async function init() {
  console.log('🔍 [Popup] Initializing popup...');

  // Get DOM elements
  statusEl = document.getElementById('status')!;
  apiUrlInput = document.getElementById('api-url') as HTMLInputElement;
  apiKeyInput = document.getElementById('api-key') as HTMLInputElement;
  pollIntervalInput = document.getElementById('poll-interval') as HTMLInputElement;
  saveConfigBtn = document.getElementById('save-config') as HTMLButtonElement;
  testConnectionBtn = document.getElementById('test-connection') as HTMLButtonElement;
  refreshStatsBtn = document.getElementById('refresh-stats') as HTMLButtonElement;
  pendingCountEl = document.getElementById('pending-count')!;
  completedCountEl = document.getElementById('completed-count')!;

  // Get status elements (add them dynamically if they don't exist)
  let statusSection = document.getElementById('debug-status');
  if (!statusSection) {
    statusSection = document.createElement('div');
    statusSection.id = 'debug-status';
    statusSection.innerHTML = `
      <div class="info-box" style="margin-top: 15px;">
        <h3 style="font-size: 13px; margin-bottom: 8px;">🔧 Extension Status</h3>
        <div id="extension-status" style="font-size: 11px; opacity: 0.9; line-height: 1.6;"></div>
      </div>
      <div class="info-box">
        <h3 style="font-size: 13px; margin-bottom: 8px;">📋 Queue Status</h3>
        <div id="queue-status" style="font-size: 11px; opacity: 0.9; line-height: 1.6;"></div>
      </div>
    `;
    const divider = document.querySelector('.divider');
    if (divider && divider.nextSibling) {
      divider.parentNode?.insertBefore(statusSection, divider.nextSibling);
    }
  }

  extensionStatusEl = document.getElementById('extension-status')!;
  queueStatusEl = document.getElementById('queue-status')!;

  // Load saved configuration
  await loadConfiguration();

  // Setup event listeners
  saveConfigBtn.addEventListener('click', saveConfiguration);
  testConnectionBtn.addEventListener('click', testConnection);
  refreshStatsBtn.addEventListener('click', () => {
    loadStatistics();
    loadExtensionStatus();
  });

  // Load statistics and status
  await loadStatistics();
  await loadExtensionStatus();

  showStatus('Configuration loaded. Ready to scrape!', 'success');

  console.log('✅ [Popup] Initialization complete');
}

/**
 * Load configuration from storage
 */
async function loadConfiguration() {
  return new Promise<void>((resolve) => {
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
    } else {
      showStatus(`❌ Connection failed: ${response.status} ${response.statusText}`, 'error');
    }
  } catch (error) {
    showStatus(`❌ Connection error: ${(error as Error).message}`, 'error');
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
    } else {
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
      const todayCount = results.filter((r: any) => {
        const resultDate = new Date(r.timestamp).toDateString();
        return resultDate === today;
      }).length;

      completedCountEl.textContent = todayCount.toString();
    } else {
      completedCountEl.textContent = '?';
    }
  } catch (error) {
    console.error('Failed to load statistics:', error);
    pendingCountEl.textContent = '?';
    completedCountEl.textContent = '?';
  }
}

/**
 * Show status message
 */
function showStatus(message: string, type: 'success' | 'error' | 'warning' | 'info') {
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

/**
 * Load extension status from background script
 */
async function loadExtensionStatus() {
  console.log('🔍 [Popup] Loading extension status...');

  if (!extensionStatusEl || !queueStatusEl) {
    return;
  }

  try {
    // Get status from background script
    const response = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });

    if (response && response.success) {
      const status = response.status;

      // Display extension status
      const now = new Date();
      extensionStatusEl.innerHTML = `
        <div>✅ Connected to Background</div>
        <div>📡 Running: ${status.isRunning ? '<span style="color: #34d399;">Yes</span>' : '<span style="color: #f87171;">No</span>'}</div>
        <div>⏰ Checked: ${now.toLocaleTimeString()}</div>
      `;

      // Display queue status
      const queueInfo = [
        `📊 Total Tasks: ${status.total}`,
        `⏳ Pending: ${status.pending}`,
        `⚙️  Processing: ${status.processing}`,
        `✅ Completed: ${status.completed}`,
        `❌ Failed: ${status.failed}`,
      ];

      queueStatusEl.innerHTML = queueInfo.join('<br>');

      console.log('✅ [Popup] Extension status loaded:', status);
    } else {
      extensionStatusEl.innerHTML = `<div style="color: #f87171;">❌ Background not responding</div>`;
      queueStatusEl.innerHTML = `<div style="color: #f87171;">Unable to get queue status</div>`;
      console.error('❌ [Popup] Failed to get extension status');
    }
  } catch (error) {
    extensionStatusEl.innerHTML = `<div style="color: #f87171;">❌ Error: ${(error as Error).message}</div>`;
    queueStatusEl.innerHTML = `<div style="color: #f87171;">Check extension console for details</div>`;
    console.error('❌ [Popup] Error loading extension status:', error);
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
