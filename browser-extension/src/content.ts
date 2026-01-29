/**
 * Content script for Hot100.ai Auto-Submitter
 * TypeScript version with improved type safety
 */

interface ProjectData {
  title?: string;
  description?: string;
  url?: string;
  tags?: string[];
  category?: string;
}

interface FillResult {
  success: boolean;
  message: string;
}

interface Message {
  type: 'FILL_FORM' | 'GET_FORM_DATA' | 'CHECK_AUTH' | 'API_CAPTURED';
  data?: any;
}

interface APICapture {
  url: string;
  method: string;
  headers?: HeadersInit;
  body?: any;
  response?: string;
  timestamp: string;
}

// Helper function to wait for elements
function waitForElement(selector: string, timeout: number = 5000): Promise<Element> {
  return new Promise((resolve, reject) => {
    const element = document.querySelector(selector);
    if (element) {
      resolve(element);
      return;
    }

    const observer = new MutationObserver((mutations, obs) => {
      const element = document.querySelector(selector);
      if (element) {
        obs.disconnect();
        resolve(element);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Element ${selector} not found within ${timeout}ms`));
    }, timeout);
  });
}

// Auto-fill form function
async function autoFillSubmissionForm(data: ProjectData): Promise<FillResult> {
  console.log('Auto-filling submission form...', data);

  try {
    await waitForElement('form');

    // Fill title
    if (data.title) {
      const titleInput = document.querySelector<HTMLInputElement>(
        'input[name="title"], input[placeholder*="title" i]'
      );
      if (titleInput) {
        titleInput.value = data.title;
        titleInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    // Fill description
    if (data.description) {
      const descInput = document.querySelector<HTMLTextAreaElement>(
        'textarea[name="description"], textarea[placeholder*="description" i]'
      );
      if (descInput) {
        descInput.value = data.description;
        descInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    // Fill URL
    if (data.url) {
      const urlInput = document.querySelector<HTMLInputElement>(
        'input[name="url"], input[type="url"], input[placeholder*="url" i]'
      );
      if (urlInput) {
        urlInput.value = data.url;
        urlInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    // Handle tags
    if (data.tags && data.tags.length > 0) {
      const tagInput = document.querySelector<HTMLInputElement>(
        'input[name="tags"], input[placeholder*="tag" i]'
      );
      if (tagInput) {
        for (const tag of data.tags) {
          tagInput.value = tag;
          tagInput.dispatchEvent(new Event('input', { bubbles: true }));

          const enterEvent = new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true
          });
          tagInput.dispatchEvent(enterEvent);

          await new Promise(resolve => setTimeout(resolve, 200));
        }
      }
    }

    // Handle category selection
    if (data.category) {
      const categorySelect = document.querySelector<HTMLSelectElement>(
        'select[name="category"]'
      );
      if (categorySelect) {
        categorySelect.value = data.category;
        categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    return { success: true, message: 'Form filled successfully' };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

// Inject helper UI
function injectHelperUI(): void {
  if (document.getElementById('hot100-helper')) return;

  const helper = document.createElement('div');
  helper.id = 'hot100-helper';
  helper.innerHTML = `
    <div class="hot100-helper-toggle">🚀</div>
    <div class="hot100-helper-panel">
      <h3>Hot100.ai Helper</h3>
      <button id="quick-fill">Quick Fill</button>
      <button id="save-draft">Save Draft</button>
      <button id="load-draft">Load Draft</button>
      <button id="capture-api">Capture API</button>
      <div id="helper-status"></div>
    </div>
  `;
  document.body.appendChild(helper);

  // Toggle panel
  const toggle = helper.querySelector<HTMLElement>('.hot100-helper-toggle');
  const panel = helper.querySelector<HTMLElement>('.hot100-helper-panel');

  if (toggle && panel) {
    toggle.addEventListener('click', () => {
      panel.classList.toggle('visible');
    });
  }

  // Quick fill button
  const quickFillBtn = document.getElementById('quick-fill');
  if (quickFillBtn) {
    quickFillBtn.addEventListener('click', async () => {
      const stored = await chrome.storage.local.get('projectData');
      if (stored.projectData) {
        const result = await autoFillSubmissionForm(stored.projectData);
        updateStatus(result.message);
      } else {
        updateStatus('No saved project data. Use the extension popup to set data.');
      }
    });
  }

  // Save draft button
  const saveDraftBtn = document.getElementById('save-draft');
  if (saveDraftBtn) {
    saveDraftBtn.addEventListener('click', () => {
      const formData = captureFormData();
      chrome.storage.local.set({ draft: formData });
      updateStatus('Draft saved!');
    });
  }

  // Load draft button
  const loadDraftBtn = document.getElementById('load-draft');
  if (loadDraftBtn) {
    loadDraftBtn.addEventListener('click', async () => {
      const stored = await chrome.storage.local.get('draft');
      if (stored.draft) {
        await autoFillSubmissionForm(stored.draft);
        updateStatus('Draft loaded!');
      } else {
        updateStatus('No draft found');
      }
    });
  }

  // Capture API button
  const captureApiBtn = document.getElementById('capture-api');
  if (captureApiBtn) {
    captureApiBtn.addEventListener('click', () => {
      startAPICapture();
      updateStatus('API capture started. Perform actions and check console.');
    });
  }
}

// Capture current form data
function captureFormData(): ProjectData {
  const data: ProjectData = {};

  const titleInput = document.querySelector<HTMLInputElement>(
    'input[name="title"], input[placeholder*="title" i]'
  );
  if (titleInput) data.title = titleInput.value;

  const descInput = document.querySelector<HTMLTextAreaElement>(
    'textarea[name="description"], textarea[placeholder*="description" i]'
  );
  if (descInput) data.description = descInput.value;

  const urlInput = document.querySelector<HTMLInputElement>(
    'input[name="url"], input[type="url"], input[placeholder*="url" i]'
  );
  if (urlInput) data.url = urlInput.value;

  return data;
}

// Update status message
function updateStatus(message: string): void {
  const status = document.getElementById('helper-status');
  if (status) {
    status.textContent = message;
    setTimeout(() => {
      status.textContent = '';
    }, 3000);
  }
}

// API request interceptor
function startAPICapture(): void {
  // Override fetch to capture API calls
  const originalFetch = window.fetch;

  (window as any).fetch = function(...args: Parameters<typeof fetch>) {
    const [input, init] = args;
    const url = typeof input === 'string' ? input : input.url;

    if (url.includes('/api/')) {
      const capture: APICapture = {
        url,
        method: init?.method || 'GET',
        headers: init?.headers,
        body: init?.body,
        timestamp: new Date().toISOString()
      };

      console.log('API Request Captured:', capture);

      chrome.runtime.sendMessage({
        type: 'API_CAPTURED',
        data: capture
      });
    }

    return originalFetch.apply(this, args);
  };

  // Also intercept XMLHttpRequest
  const originalXHR = XMLHttpRequest.prototype.open;

  XMLHttpRequest.prototype.open = function(
    method: string,
    url: string | URL,
    ...rest: any[]
  ) {
    const urlString = url.toString();

    if (urlString.includes('/api/')) {
      console.log('XHR API Request:', { method, url: urlString });

      this.addEventListener('load', function() {
        const capture: APICapture = {
          url: urlString,
          method,
          response: this.responseText,
          timestamp: new Date().toISOString()
        };

        chrome.runtime.sendMessage({
          type: 'API_CAPTURED',
          data: capture
        });
      });
    }

    return originalXHR.apply(this, [method, url, ...rest] as any);
  };
}

// Listen for messages from extension
chrome.runtime.onMessage.addListener(
  (request: Message, sender, sendResponse) => {
    if (request.type === 'FILL_FORM') {
      autoFillSubmissionForm(request.data).then(sendResponse);
      return true; // Will respond asynchronously
    }

    if (request.type === 'GET_FORM_DATA') {
      sendResponse(captureFormData());
    }

    if (request.type === 'CHECK_AUTH') {
      const isLoggedIn = !document.querySelector('button:contains("SIGN IN")');
      sendResponse({ isLoggedIn });
    }
  }
);

// Initialize on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectHelperUI);
} else {
  injectHelperUI();
}

// Monitor for navigation changes (SPA)
let lastUrl = location.href;
new MutationObserver(() => {
  const url = location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    if (url.includes('/submit')) {
      console.log('Navigated to submit page');
      setTimeout(injectHelperUI, 500);
    }
  }
}).observe(document, { subtree: true, childList: true });