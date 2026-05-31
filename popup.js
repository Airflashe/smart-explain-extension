// ============================================================
//  Smart Explain — Popup (Settings)
// ============================================================

const DEFAULTS = {
  apiEndpoint: 'https://api.deepseek.com',
  model: 'deepseek-v4-flash',
  thinkingMode: false,
  reasoningEffort: 'high',
  apiKey: '',
  enabled: true,
};

document.addEventListener('DOMContentLoaded', init);

async function init() {
  const stored = await chrome.storage.sync.get(Object.keys(DEFAULTS));
  const settings = { ...DEFAULTS, ...stored };

  // Apply values
  document.getElementById('enableToggle').checked = settings.enabled;
  document.getElementById('apiKey').value = settings.apiKey;
  document.getElementById('apiEndpoint').value = settings.apiEndpoint;
  document.getElementById('model').value = settings.model;
  document.getElementById('thinkingToggle').checked = settings.thinkingMode;
  document.getElementById('reasoningEffort').value = settings.reasoningEffort || 'high';

  toggleEffortVisibility(settings.thinkingMode);
  updateStatusBar(settings);

  // Events
  document.getElementById('saveBtn').addEventListener('click', saveSettings);
  document.getElementById('togglePassword').addEventListener('click', togglePassword);
  document.getElementById('enableToggle').addEventListener('change', onEnableToggle);
  document.getElementById('thinkingToggle').addEventListener('change', onThinkingToggle);
  document.getElementById('advancedToggle').addEventListener('click', toggleAdvanced);

  // Save on Enter in API key field
  document.getElementById('apiKey').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveSettings();
  });
}

// --------------- Status ---------------

function updateStatusBar(settings) {
  const bar = document.getElementById('statusBar');
  if (!settings.enabled) {
    bar.textContent = '⏸️ 插件已暂停';
    bar.className = 'status-bar status-disabled';
  } else if (!settings.apiKey) {
    bar.textContent = '⚠️ 请配置 API Key';
    bar.className = 'status-bar status-warning';
  } else {
    bar.textContent = '✅ 插件运行中';
    bar.className = 'status-bar status-ok';
  }
}

// --------------- Save ---------------

async function saveSettings() {
  const settings = {
    enabled: document.getElementById('enableToggle').checked,
    apiKey: document.getElementById('apiKey').value.trim(),
    apiEndpoint: document.getElementById('apiEndpoint').value.trim(),
    model: document.getElementById('model').value,
    thinkingMode: document.getElementById('thinkingToggle').checked,
    reasoningEffort: document.getElementById('reasoningEffort').value,
  };

  if (settings.enabled) {
    if (!settings.apiKey) { showToast('⚠️ 请填写 API Key', 'warning'); return; }
    if (!settings.apiEndpoint) { showToast('⚠️ 请填写 API 地址', 'warning'); return; }
    try { new URL(settings.apiEndpoint); } catch {
      showToast('⚠️ API 地址格式不正确', 'warning'); return;
    }
  }

  await chrome.storage.sync.set(settings);
  updateStatusBar(settings);
  showToast('✅ 设置已保存', 'success');
}

// --------------- Toggles ---------------

async function onEnableToggle() {
  const enabled = document.getElementById('enableToggle').checked;
  await chrome.storage.sync.set({ enabled });
  const stored = await chrome.storage.sync.get(Object.keys(DEFAULTS));
  updateStatusBar({ ...DEFAULTS, ...stored });
}

function onThinkingToggle() {
  toggleEffortVisibility(document.getElementById('thinkingToggle').checked);
}

function toggleEffortVisibility(visible) {
  document.getElementById('effortGroup').style.display = visible ? 'block' : 'none';
}

function toggleAdvanced() {
  const body = document.getElementById('advancedBody');
  const btn = document.getElementById('advancedToggle');
  const isOpen = body.style.display !== 'none';
  body.style.display = isOpen ? 'none' : 'block';
  btn.classList.toggle('open', !isOpen);
}

// --------------- Password Visibility ---------------

function togglePassword() {
  const input = document.getElementById('apiKey');
  const btn = document.getElementById('togglePassword');
  if (input.type === 'password') {
    input.type = 'text';
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    btn.title = '隐藏';
  } else {
    input.type = 'password';
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    btn.title = '显示';
  }
}

// --------------- Toast ---------------

function showToast(message, type) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}
