/**
 * Background service worker for Hot100.ai Auto-Submitter
 */

// Store API captures
let apiCaptures = [];

// Listen for API capture messages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'API_CAPTURED') {
    apiCaptures.push(request.data);

    // Store in chrome.storage
    chrome.storage.local.get('apiCaptures', (result) => {
      const allCaptures = result.apiCaptures || [];
      allCaptures.unshift(request.data);

      // Keep only last 100 captures
      if (allCaptures.length > 100) {
        allCaptures.length = 100;
      }

      chrome.storage.local.set({ apiCaptures: allCaptures });
    });

    console.log('API Captured:', request.data);
  }
});

// Create context menu for quick submission
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'hot100-quick-submit',
    title: 'Submit to Hot100.ai',
    contexts: ['page', 'link']
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'hot100-quick-submit') {
    const url = info.linkUrl || info.pageUrl;
    const title = tab.title;

    // Store quick submission data
    chrome.storage.local.set({
      quickSubmit: {
        url: url,
        title: title,
        timestamp: new Date().toISOString()
      }
    });

    // Open hot100.ai submit page
    chrome.tabs.create({
      url: 'https://www.hot100.ai/submit'
    });
  }
});

// Monitor tab updates for auto-fill opportunities
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && tab.url.includes('hot100.ai/submit')) {
    // Check if we have quick submit data
    chrome.storage.local.get('quickSubmit', (result) => {
      if (result.quickSubmit) {
        // Send to content script to fill
        chrome.tabs.sendMessage(tabId, {
          type: 'FILL_FORM',
          data: {
            url: result.quickSubmit.url,
            title: result.quickSubmit.title
          }
        });

        // Clear quick submit data
        chrome.storage.local.remove('quickSubmit');
      }
    });
  }
});

// Export function for API data
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'EXPORT_API') {
    const dataStr = JSON.stringify(apiCaptures, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);

    chrome.downloads.download({
      url: url,
      filename: `hot100ai-api-${Date.now()}.json`
    });

    sendResponse({ success: true });
  }
});