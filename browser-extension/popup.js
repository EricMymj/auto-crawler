/**
 * Popup script for Hot100.ai Auto-Submitter extension
 */

// Tab switching
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const tabName = tab.dataset.tab;

    // Update active tab
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    // Show corresponding content
    document.querySelectorAll('.tab-content').forEach(content => {
      content.classList.remove('active');
    });
    document.getElementById(`${tabName}-tab`).classList.add('active');
  });
});

// Load saved data on popup open
async function loadSavedData() {
  const stored = await chrome.storage.local.get(['projectData', 'savedProjects', 'apiCaptures']);

  if (stored.projectData) {
    document.getElementById('title').value = stored.projectData.title || '';
    document.getElementById('description').value = stored.projectData.description || '';
    document.getElementById('url').value = stored.projectData.url || '';
    document.getElementById('tags').value = (stored.projectData.tags || []).join(', ');
    document.getElementById('category').value = stored.projectData.category || '';
  }

  if (stored.savedProjects) {
    displaySavedProjects(stored.savedProjects);
  }

  if (stored.apiCaptures) {
    displayAPICaptures(stored.apiCaptures);
  }
}

// Save current form data
document.getElementById('save-data').addEventListener('click', async () => {
  const projectData = {
    title: document.getElementById('title').value,
    description: document.getElementById('description').value,
    url: document.getElementById('url').value,
    tags: document.getElementById('tags').value.split(',').map(t => t.trim()).filter(t => t),
    category: document.getElementById('category').value,
    timestamp: new Date().toISOString()
  };

  await chrome.storage.local.set({ projectData });

  // Also add to saved projects list
  const stored = await chrome.storage.local.get('savedProjects');
  const savedProjects = stored.savedProjects || [];
  savedProjects.unshift(projectData);

  // Keep only last 10 projects
  if (savedProjects.length > 10) {
    savedProjects.length = 10;
  }

  await chrome.storage.local.set({ savedProjects });

  showStatus('Data saved successfully!', 'success');
  displaySavedProjects(savedProjects);
});

// Load saved data
document.getElementById('load-saved').addEventListener('click', loadSavedData);

// Fill form on the current page
document.getElementById('fill-form').addEventListener('click', async () => {
  const projectData = {
    title: document.getElementById('title').value,
    description: document.getElementById('description').value,
    url: document.getElementById('url').value,
    tags: document.getElementById('tags').value.split(',').map(t => t.trim()).filter(t => t),
    category: document.getElementById('category').value
  };

  // Check if we're on hot100.ai
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab.url.includes('hot100.ai')) {
    showStatus('Please navigate to hot100.ai/submit first', 'error');
    return;
  }

  // Send message to content script
  chrome.tabs.sendMessage(tab.id, {
    type: 'FILL_FORM',
    data: projectData
  }, response => {
    if (response && response.success) {
      showStatus('Form filled successfully!', 'success');
    } else {
      showStatus(response ? response.message : 'Failed to fill form', 'error');
    }
  });
});

// Display saved projects
function displaySavedProjects(projects) {
  const container = document.getElementById('saved-list');

  if (!projects || projects.length === 0) {
    container.innerHTML = '<p style="opacity: 0.7;">No saved projects yet</p>';
    return;
  }

  container.innerHTML = projects.map((project, index) => `
    <div class="saved-project" style="margin-bottom: 10px; padding: 8px; background: rgba(255,255,255,0.1); border-radius: 4px;">
      <div style="font-weight: bold; margin-bottom: 4px;">${project.title || 'Untitled'}</div>
      <div style="font-size: 11px; opacity: 0.7;">${new Date(project.timestamp).toLocaleString()}</div>
      <button onclick="loadProject(${index})" style="margin-top: 4px; padding: 4px 8px; font-size: 12px;">Load</button>
    </div>
  `).join('');
}

// Load a specific saved project
window.loadProject = async function(index) {
  const stored = await chrome.storage.local.get('savedProjects');
  const project = stored.savedProjects[index];

  if (project) {
    document.getElementById('title').value = project.title || '';
    document.getElementById('description').value = project.description || '';
    document.getElementById('url').value = project.url || '';
    document.getElementById('tags').value = (project.tags || []).join(', ');
    document.getElementById('category').value = project.category || '';

    // Switch to submit tab
    document.querySelector('[data-tab="submit"]').click();
    showStatus('Project loaded!', 'success');
  }
};

// Clear saved projects
document.getElementById('clear-saved').addEventListener('click', async () => {
  if (confirm('Clear all saved projects?')) {
    await chrome.storage.local.remove('savedProjects');
    document.getElementById('saved-list').innerHTML = '<p style="opacity: 0.7;">No saved projects yet</p>';
    showStatus('Saved projects cleared', 'success');
  }
});

// Display API captures
function displayAPICaptures(captures) {
  const container = document.getElementById('api-captures');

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
document.getElementById('export-api').addEventListener('click', async () => {
  const stored = await chrome.storage.local.get('apiCaptures');
  const captures = stored.apiCaptures || [];

  if (captures.length === 0) {
    showStatus('No API captures to export', 'error');
    return;
  }

  const dataStr = JSON.stringify(captures, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);

  chrome.downloads.download({
    url: url,
    filename: `hot100ai-api-captures-${Date.now()}.json`,
    saveAs: true
  });

  showStatus('API data exported!', 'success');
});

// Clear API captures
document.getElementById('clear-api').addEventListener('click', async () => {
  if (confirm('Clear all API captures?')) {
    await chrome.storage.local.remove('apiCaptures');
    displayAPICaptures([]);
    showStatus('API captures cleared', 'success');
  }
});

// Show status message
function showStatus(message, type = 'info') {
  const status = document.getElementById('status');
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
      const captures = result.apiCaptures || [];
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