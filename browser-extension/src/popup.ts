/**
 * Popup script for Hot100.ai Auto-Submitter extension
 * TypeScript version
 */

interface ProjectData {
  title: string;
  description: string;
  url: string;
  tags: string[];
  category: string;
  timestamp?: string;
}

interface SavedProject extends ProjectData {
  timestamp: string;
}

interface APICapture {
  url: string;
  method: string;
  headers?: any;
  body?: any;
  response?: string;
  timestamp: string;
}

// Tab switching
document.querySelectorAll<HTMLElement>('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const tabName = tab.dataset.tab;
    if (!tabName) return;

    // Update active tab
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    // Show corresponding content
    document.querySelectorAll('.tab-content').forEach(content => {
      content.classList.remove('active');
    });

    const tabContent = document.getElementById(`${tabName}-tab`);
    if (tabContent) {
      tabContent.classList.add('active');
    }
  });
});

// Load saved data on popup open
async function loadSavedData(): Promise<void> {
  const stored = await chrome.storage.local.get(['projectData', 'savedProjects', 'apiCaptures']);

  if (stored.projectData) {
    const data: ProjectData = stored.projectData;
    setInputValue('title', data.title || '');
    setInputValue('description', data.description || '');
    setInputValue('url', data.url || '');
    setInputValue('tags', (data.tags || []).join(', '));
    setInputValue('category', data.category || '');
  }

  if (stored.savedProjects) {
    displaySavedProjects(stored.savedProjects);
  }

  if (stored.apiCaptures) {
    displayAPICaptures(stored.apiCaptures);
  }
}

// Helper function to set input values
function setInputValue(id: string, value: string): void {
  const element = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  if (element) {
    element.value = value;
  }
}

// Helper function to get input values
function getInputValue(id: string): string {
  const element = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  return element ? element.value : '';
}

// Save current form data
const saveDataBtn = document.getElementById('save-data');
if (saveDataBtn) {
  saveDataBtn.addEventListener('click', async () => {
    const projectData: ProjectData = {
      title: getInputValue('title'),
      description: getInputValue('description'),
      url: getInputValue('url'),
      tags: getInputValue('tags').split(',').map(t => t.trim()).filter(t => t),
      category: getInputValue('category'),
      timestamp: new Date().toISOString()
    };

    await chrome.storage.local.set({ projectData });

    // Also add to saved projects list
    const stored = await chrome.storage.local.get('savedProjects');
    const savedProjects: SavedProject[] = stored.savedProjects || [];
    savedProjects.unshift(projectData as SavedProject);

    // Keep only last 10 projects
    if (savedProjects.length > 10) {
      savedProjects.length = 10;
    }

    await chrome.storage.local.set({ savedProjects });

    showStatus('Data saved successfully!', 'success');
    displaySavedProjects(savedProjects);
  });
}

// Load saved data
const loadSavedBtn = document.getElementById('load-saved');
if (loadSavedBtn) {
  loadSavedBtn.addEventListener('click', loadSavedData);
}

// Fill form on the current page
const fillFormBtn = document.getElementById('fill-form');
if (fillFormBtn) {
  fillFormBtn.addEventListener('click', async () => {
    const projectData: ProjectData = {
      title: getInputValue('title'),
      description: getInputValue('description'),
      url: getInputValue('url'),
      tags: getInputValue('tags').split(',').map(t => t.trim()).filter(t => t),
      category: getInputValue('category')
    };

    // Check if we're on hot100.ai
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab.url?.includes('hot100.ai')) {
      showStatus('Please navigate to hot100.ai/submit first', 'error');
      return;
    }

    if (!tab.id) return;

    // Send message to content script
    chrome.tabs.sendMessage(tab.id, {
      type: 'FILL_FORM',
      data: projectData
    }, response => {
      if (response?.success) {
        showStatus('Form filled successfully!', 'success');
      } else {
        showStatus(response?.message || 'Failed to fill form', 'error');
      }
    });
  });
}

// Display saved projects
function displaySavedProjects(projects: SavedProject[]): void {
  const container = document.getElementById('saved-list');
  if (!container) return;

  if (!projects || projects.length === 0) {
    container.innerHTML = '<p style="opacity: 0.7;">No saved projects yet</p>';
    return;
  }

  container.innerHTML = projects.map((project, index) => `
    <div class="saved-project" style="margin-bottom: 10px; padding: 8px; background: rgba(255,255,255,0.1); border-radius: 4px;">
      <div style="font-weight: bold; margin-bottom: 4px;">${project.title || 'Untitled'}</div>
      <div style="font-size: 11px; opacity: 0.7;">${new Date(project.timestamp).toLocaleString()}</div>
      <button data-index="${index}" class="load-project-btn" style="margin-top: 4px; padding: 4px 8px; font-size: 12px;">Load</button>
    </div>
  `).join('');

  // Add event listeners to load buttons
  container.querySelectorAll<HTMLButtonElement>('.load-project-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const index = parseInt(btn.dataset.index || '0');
      loadProject(index);
    });
  });
}

// Load a specific saved project
async function loadProject(index: number): Promise<void> {
  const stored = await chrome.storage.local.get('savedProjects');
  const project: SavedProject = stored.savedProjects?.[index];

  if (project) {
    setInputValue('title', project.title || '');
    setInputValue('description', project.description || '');
    setInputValue('url', project.url || '');
    setInputValue('tags', (project.tags || []).join(', '));
    setInputValue('category', project.category || '');

    // Switch to submit tab
    const submitTab = document.querySelector<HTMLElement>('[data-tab="submit"]');
    if (submitTab) {
      submitTab.click();
    }

    showStatus('Project loaded!', 'success');
  }
}

// Clear saved projects
const clearSavedBtn = document.getElementById('clear-saved');
if (clearSavedBtn) {
  clearSavedBtn.addEventListener('click', async () => {
    if (confirm('Clear all saved projects?')) {
      await chrome.storage.local.remove('savedProjects');
      const savedList = document.getElementById('saved-list');
      if (savedList) {
        savedList.innerHTML = '<p style="opacity: 0.7;">No saved projects yet</p>';
      }
      showStatus('Saved projects cleared', 'success');
    }
  });
}

// Display API captures
function displayAPICaptures(captures: APICapture[]): void {
  const container = document.getElementById('api-captures');
  if (!container) return;

  if (!captures || captures.length === 0) {
    container.innerHTML = '<div class="api-capture-item">No captures yet. Visit hot100.ai and click "Capture API" in the helper panel.</div>';
    return;
  }

  container.innerHTML = captures.slice(0, 20).map(capture => `
    <div class="api-capture-item">
      <strong>${capture.method}</strong> ${capture.url}
      <br><small>${new Date(capture.timestamp).toLocaleTimeString()}</small>
    </div>
  `).join('');
}

// Export API data
const exportApiBtn = document.getElementById('export-api');
if (exportApiBtn) {
  exportApiBtn.addEventListener('click', async () => {
    const stored = await chrome.storage.local.get('apiCaptures');
    const captures: APICapture[] = stored.apiCaptures || [];

    if (captures.length === 0) {
      showStatus('No API captures to export', 'error');
      return;
    }

    chrome.runtime.sendMessage({ type: 'EXPORT_API' });
    showStatus('API data exported!', 'success');
  });
}

// Clear API captures
const clearApiBtn = document.getElementById('clear-api');
if (clearApiBtn) {
  clearApiBtn.addEventListener('click', async () => {
    if (confirm('Clear all API captures?')) {
      await chrome.storage.local.remove('apiCaptures');
      displayAPICaptures([]);
      showStatus('API captures cleared', 'success');
    }
  });
}

// Show status message
function showStatus(message: string, type: 'info' | 'success' | 'error' = 'info'): void {
  const status = document.getElementById('status');
  if (!status) return;

  status.textContent = message;
  status.className = `status ${type}`;
  status.style.display = 'block';

  setTimeout(() => {
    status.style.display = 'none';
  }, 3000);
}

// Listen for API captures from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'API_CAPTURED') {
    chrome.storage.local.get('apiCaptures', (result) => {
      const captures: APICapture[] = result.apiCaptures || [];
      captures.unshift(request.data);

      // Keep only last 100 captures
      if (captures.length > 100) {
        captures.length = 100;
      }

      chrome.storage.local.set({ apiCaptures: captures }, () => {
        displayAPICaptures(captures);
      });
    });
  }
});

// Initialize
loadSavedData();