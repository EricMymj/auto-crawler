"use strict";
(() => {
  // src/popup-config.ts
  var statusEl;
  var apiUrlInput;
  var apiKeyInput;
  var pollIntervalInput;
  var saveConfigBtn;
  var testConnectionBtn;
  var refreshStatsBtn;
  var pendingCountEl;
  var completedCountEl;
  var extensionStatusEl;
  var queueStatusEl;
  async function init() {
    console.log("\u{1F50D} [Popup] Initializing popup...");
    statusEl = document.getElementById("status");
    apiUrlInput = document.getElementById("api-url");
    apiKeyInput = document.getElementById("api-key");
    pollIntervalInput = document.getElementById("poll-interval");
    saveConfigBtn = document.getElementById("save-config");
    testConnectionBtn = document.getElementById("test-connection");
    refreshStatsBtn = document.getElementById("refresh-stats");
    pendingCountEl = document.getElementById("pending-count");
    completedCountEl = document.getElementById("completed-count");
    let statusSection = document.getElementById("debug-status");
    if (!statusSection) {
      statusSection = document.createElement("div");
      statusSection.id = "debug-status";
      statusSection.innerHTML = `
      <div class="info-box" style="margin-top: 15px;">
        <h3 style="font-size: 13px; margin-bottom: 8px;">\u{1F527} Extension Status</h3>
        <div id="extension-status" style="font-size: 11px; opacity: 0.9; line-height: 1.6;"></div>
      </div>
      <div class="info-box">
        <h3 style="font-size: 13px; margin-bottom: 8px;">\u{1F4CB} Queue Status</h3>
        <div id="queue-status" style="font-size: 11px; opacity: 0.9; line-height: 1.6;"></div>
      </div>
    `;
      const divider = document.querySelector(".divider");
      if (divider && divider.nextSibling) {
        divider.parentNode?.insertBefore(statusSection, divider.nextSibling);
      }
    }
    extensionStatusEl = document.getElementById("extension-status");
    queueStatusEl = document.getElementById("queue-status");
    await loadConfiguration();
    saveConfigBtn.addEventListener("click", saveConfiguration);
    testConnectionBtn.addEventListener("click", testConnection);
    refreshStatsBtn.addEventListener("click", () => {
      loadStatistics();
      loadExtensionStatus();
    });
    await loadStatistics();
    await loadExtensionStatus();
    showStatus("Configuration loaded. Ready to scrape!", "success");
    console.log("\u2705 [Popup] Initialization complete");
  }
  async function loadConfiguration() {
    return new Promise((resolve) => {
      chrome.storage.local.get(["apiURL", "apiKey", "pollingInterval"], (result) => {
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
  async function saveConfiguration() {
    const config = {
      apiURL: apiUrlInput.value.trim(),
      apiKey: apiKeyInput.value.trim(),
      pollingInterval: parseInt(pollIntervalInput.value) || 30
    };
    if (!config.apiURL) {
      showStatus("\u274C Please enter API Server URL", "error");
      return;
    }
    if (!config.apiKey) {
      showStatus("\u274C Please enter API Key", "error");
      return;
    }
    if (config.pollingInterval < 10 || config.pollingInterval > 300) {
      showStatus("\u274C Polling interval must be between 10 and 300 seconds", "error");
      return;
    }
    chrome.storage.local.set(config, () => {
      showStatus("\u2705 Configuration saved successfully!", "success");
      chrome.runtime.sendMessage({ action: "reloadConfig" }, () => {
        if (chrome.runtime.lastError) {
          console.error("Failed to notify background script:", chrome.runtime.lastError);
        }
      });
    });
  }
  async function testConnection() {
    showStatus("\u23F3 Testing connection...", "warning");
    const apiURL = apiUrlInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    if (!apiURL || !apiKey) {
      showStatus("\u274C Please enter API URL and Key first", "error");
      return;
    }
    try {
      const response = await fetch(`${apiURL}/api/v1/scraping/platforms`, {
        method: "GET",
        headers: {
          "X-API-Key": apiKey
        }
      });
      if (response.ok) {
        const data = await response.json();
        const platforms = data.platforms || [];
        showStatus(`\u2705 Connected! Found ${platforms.length} platforms`, "success");
      } else {
        showStatus(`\u274C Connection failed: ${response.status} ${response.statusText}`, "error");
      }
    } catch (error) {
      showStatus(`\u274C Connection error: ${error.message}`, "error");
    }
  }
  async function loadStatistics() {
    const apiURL = apiUrlInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    if (!apiURL || !apiKey) {
      pendingCountEl.textContent = "?";
      completedCountEl.textContent = "?";
      return;
    }
    try {
      const pendingResponse = await fetch(`${apiURL}/api/v1/scraping/tasks/pending`, {
        method: "GET",
        headers: {
          "X-API-Key": apiKey
        }
      });
      if (pendingResponse.ok) {
        const data = await pendingResponse.json();
        const pendingTasks = data.tasks || [];
        pendingCountEl.textContent = pendingTasks.length.toString();
      } else {
        pendingCountEl.textContent = "?";
      }
      const resultsResponse = await fetch(`${apiURL}/api/v1/scraping/results`, {
        method: "GET",
        headers: {
          "X-API-Key": apiKey
        }
      });
      if (resultsResponse.ok) {
        const data = await resultsResponse.json();
        const results = data.results || [];
        const today = (/* @__PURE__ */ new Date()).toDateString();
        const todayCount = results.filter((r) => {
          const resultDate = new Date(r.timestamp).toDateString();
          return resultDate === today;
        }).length;
        completedCountEl.textContent = todayCount.toString();
      } else {
        completedCountEl.textContent = "?";
      }
    } catch (error) {
      console.error("Failed to load statistics:", error);
      pendingCountEl.textContent = "?";
      completedCountEl.textContent = "?";
    }
  }
  function showStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = `status ${type}`;
    statusEl.classList.remove("hidden");
    if (type === "success") {
      setTimeout(() => {
        statusEl.classList.add("hidden");
      }, 5e3);
    }
  }
  async function loadExtensionStatus() {
    console.log("\u{1F50D} [Popup] Loading extension status...");
    if (!extensionStatusEl || !queueStatusEl) {
      return;
    }
    try {
      const response = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
      if (response && response.success) {
        const status = response.status;
        const now = /* @__PURE__ */ new Date();
        extensionStatusEl.innerHTML = `
        <div>\u2705 Connected to Background</div>
        <div>\u{1F4E1} Running: ${status.isRunning ? '<span style="color: #34d399;">Yes</span>' : '<span style="color: #f87171;">No</span>'}</div>
        <div>\u23F0 Checked: ${now.toLocaleTimeString()}</div>
      `;
        const queueInfo = [
          `\u{1F4CA} Total Tasks: ${status.total}`,
          `\u23F3 Pending: ${status.pending}`,
          `\u2699\uFE0F  Processing: ${status.processing}`,
          `\u2705 Completed: ${status.completed}`,
          `\u274C Failed: ${status.failed}`
        ];
        queueStatusEl.innerHTML = queueInfo.join("<br>");
        console.log("\u2705 [Popup] Extension status loaded:", status);
      } else {
        extensionStatusEl.innerHTML = `<div style="color: #f87171;">\u274C Background not responding</div>`;
        queueStatusEl.innerHTML = `<div style="color: #f87171;">Unable to get queue status</div>`;
        console.error("\u274C [Popup] Failed to get extension status");
      }
    } catch (error) {
      extensionStatusEl.innerHTML = `<div style="color: #f87171;">\u274C Error: ${error.message}</div>`;
      queueStatusEl.innerHTML = `<div style="color: #f87171;">Check extension console for details</div>`;
      console.error("\u274C [Popup] Error loading extension status:", error);
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
//# sourceMappingURL=popup-config.js.map
