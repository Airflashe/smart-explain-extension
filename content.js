// ============================================================
//  Smart Explain — Content Script
//  Shadow DOM UI, selection detection, markdown rendering
// ============================================================

(function () {
  'use strict';

  // ========== Prevent duplicate injection ==========
  if (window.__smartExplainInjected) return;
  window.__smartExplainInjected = true;

  // ========== State ==========
  let floatingBtn = null;
  let panel = null;
  let currentSelectionText = '';
  let isLoading = false;

  // ========== Shadow DOM Setup ==========
  const host = document.createElement('div');
  host.id = '__smart-explain-host';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none;';
  const shadow = host.attachShadow({ mode: 'open' });

  // Inject styles into shadow DOM
  const styleEl = document.createElement('style');
  styleEl.textContent = getStyles();
  shadow.appendChild(styleEl);

  // Create UI container
  const uiContainer = document.createElement('div');
  uiContainer.id = '__smart-explain-ui';
  shadow.appendChild(uiContainer);

  document.body.appendChild(host);

  // ========== Build UI Elements ==========

  // --- Floating Button ---
  floatingBtn = document.createElement('div');
  floatingBtn.id = '__se-floating-btn';
  floatingBtn.innerHTML = getFloatingBtnHTML();
  floatingBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onFloatingBtnClick();
  });
  floatingBtn.style.display = 'none';
  uiContainer.appendChild(floatingBtn);

  // --- Explanation Panel ---
  panel = document.createElement('div');
  panel.id = '__se-panel';
  panel.innerHTML = getPanelHTML();
  panel.style.display = 'none';
  uiContainer.appendChild(panel);

  // Panel events
  panel.querySelector('#__se-close').addEventListener('click', hidePanel);
  panel.querySelector('#__se-copy').addEventListener('click', copyResult);

  // ========== Event Listeners ==========

  // Selection detection
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keydown', onKeyDown);

  // Close panel when clicking outside
  document.addEventListener('mousedown', (e) => {
    if (panel.style.display !== 'none') {
      // Use composedPath to reliably detect clicks inside our shadow DOM
      const path = e.composedPath();
      const isInsideOurUI = path.some(el =>
        el && el.getRootNode && el.getRootNode() === shadow
      );
      if (!isInsideOurUI) {
        hidePanel();
      }
    }
  }, true);

  // Messages from background (context menu / keyboard shortcut)
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isExtensionContextValid()) return;
    if (message.type === 'TRIGGER_EXPLAIN') {
      currentSelectionText = message.text;
      showPanel();
      fetchExplanation(message.text);
    }
    if (message.type === 'TRIGGER_EXPLAIN_KEYBOARD') {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (text) {
        currentSelectionText = text;
        showPanel();
        fetchExplanation(text);
      }
    }
  });

  // ========== Selection Handlers ==========

  function onMouseUp(e) {
    // Small delay to let selection settle
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';

      // Don't show floating button for clicks on our own UI
      const path = e.composedPath();
      const isInsideOurUI = path.some(el =>
        el && el.getRootNode && el.getRootNode() === shadow
      );
      if (isInsideOurUI) {
        return;
      }

      if (text.length > 0) {
        currentSelectionText = text;
        positionFloatingBtn(sel);
        floatingBtn.style.display = 'flex';
      }
    }, 10);
  }

  function onSelectionChange() {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (text.length === 0 && floatingBtn.style.display !== 'none') {
      // Small delay in case selection changes rapidly
      setTimeout(() => {
        const sel2 = window.getSelection();
        if (!sel2 || sel2.toString().trim().length === 0) {
          floatingBtn.style.display = 'none';
        }
      }, 200);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      hidePanel();
      floatingBtn.style.display = 'none';
    }
  }



  // ========== Positioning ==========

  function positionFloatingBtn(sel) {
    if (!sel || !sel.rangeCount) return;

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    if (!rect || (rect.width === 0 && rect.height === 0)) return;

    const btnSize = 38;
    const gap = 8;
    const margin = 10;

    let left = rect.right + gap;
    let top = rect.bottom - btnSize;

    // Adjust if goes off-screen right
    if (left + btnSize > window.innerWidth - margin) {
      left = rect.left - btnSize - gap;
    }
    // Adjust if goes off-screen top
    if (top < margin) {
      top = rect.bottom + gap;
    }
    // Adjust if goes off-screen bottom
    if (top + btnSize > window.innerHeight - margin) {
      top = rect.top - btnSize - gap;
    }
    // Final clamp
    left = Math.max(margin, Math.min(left, window.innerWidth - btnSize - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - btnSize - margin));

    floatingBtn.style.left = left + 'px';
    floatingBtn.style.top = top + 'px';
  }

  // ========== Panel ==========

  function onFloatingBtnClick() {
    floatingBtn.style.display = 'none';
    showPanel();
    fetchExplanation(currentSelectionText);
  }

  function showPanel() {
    setLoading(true);
    panel.querySelector('#__se-content').innerHTML = '';
    panel.querySelector('#__se-result-text').textContent = '';

    // Position panel: center horizontally, slightly above center vertically
    const panelWidth = 520;
    const panelMaxHeight = Math.min(window.innerHeight - 80, 600);

    let left = Math.max(10, (window.innerWidth - panelWidth) / 2);
    let top = Math.max(10, (window.innerHeight - panelMaxHeight) / 3);

    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    panel.style.maxHeight = panelMaxHeight + 'px';
    panel.style.display = 'block';
  }

  function hidePanel() {
    panel.style.display = 'none';
  }

  function setLoading(loading) {
    isLoading = loading;
    const loader = panel.querySelector('#__se-loading');
    const content = panel.querySelector('#__se-content');
    const footer = panel.querySelector('#__se-footer');
    const copyBtn = panel.querySelector('#__se-copy');

    if (loading) {
      loader.style.display = 'flex';
      content.style.display = 'none';
      footer.style.display = 'none';
    } else {
      loader.style.display = 'none';
      content.style.display = 'block';
      footer.style.display = 'flex';
    }
  }

  // ========== Context Validity Check ==========

  function isExtensionContextValid() {
    return !!(chrome.runtime && chrome.runtime.id);
  }

  // ========== Fetch & Render ==========

  async function fetchExplanation(text) {
    setLoading(true);
    panel.querySelector('#__se-result-text').textContent = text;

    // Check if extension context is still valid (not reloaded/updated)
    if (!isExtensionContextValid()) {
      showError('扩展已更新或重新加载，请刷新当前页面后重试');
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'EXPLAIN_SELECTION',
        text: text,
      });

      if (response.success) {
        const html = renderMarkdown(response.data);
        panel.querySelector('#__se-content').innerHTML = html;
        setLoading(false);
      } else {
        showError(response.error);
      }
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('Extension context invalidated') ||
          msg.includes('Could not establish connection')) {
        showError('扩展已更新或重新加载，请刷新当前页面后重试');
      } else {
        showError(msg || '连接失败，请检查网络后重试');
      }
    }
  }

  function showError(msg) {
    setLoading(false);
    panel.querySelector('#__se-content').innerHTML = `
      <div class="se-error">
        <span class="se-error-icon">⚠️</span>
        <p>${escapeHtml(msg)}</p>
      </div>
    `;
  }

  function copyResult() {
    const contentEl = panel.querySelector('#__se-content');
    // Get raw text from the markdown content
    const text = contentEl.innerText || contentEl.textContent;
    navigator.clipboard.writeText(text).then(() => {
      const copyBtn = panel.querySelector('#__se-copy');
      const originalHTML = copyBtn.innerHTML;
      copyBtn.innerHTML = '✅ 已复制';
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.innerHTML = originalHTML;
        copyBtn.classList.remove('copied');
      }, 2000);
    }).catch(() => {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = contentEl.innerText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    });
  }

  // ========== Markdown Renderer ==========

  function renderMarkdown(text) {
    const lines = text.split('\n');
    let html = '';
    let inCodeBlock = false;
    let codeContent = '';
    let inList = false;
    let listType = '';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Code block toggle
      if (line.trim().startsWith('```')) {
        if (inCodeBlock) {
          html += `<pre><code>${escapeHtml(codeContent.trimEnd())}</code></pre>\n`;
          codeContent = '';
          inCodeBlock = false;
        } else {
          if (inList) { html += `</${listType}>\n`; inList = false; }
          inCodeBlock = true;
        }
        continue;
      }

      if (inCodeBlock) {
        codeContent += line + '\n';
        continue;
      }

      // Empty line
      if (line.trim() === '') {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        continue;
      }

      // Headings
      if (line.startsWith('#### ')) {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        html += `<h4>${processInline(line.slice(5))}</h4>\n`;
        continue;
      }
      if (line.startsWith('### ')) {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        html += `<h3>${processInline(line.slice(4))}</h3>\n`;
        continue;
      }
      if (line.startsWith('## ')) {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        html += `<h2>${processInline(line.slice(3))}</h2>\n`;
        continue;
      }
      if (line.startsWith('# ')) {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        html += `<h1>${processInline(line.slice(2))}</h1>\n`;
        continue;
      }

      // Horizontal rule
      if (/^[-*_]{3,}\s*$/.test(line.trim())) {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        html += '<hr>\n';
        continue;
      }

      // Blockquote
      if (line.startsWith('> ')) {
        if (inList) { html += `</${listType}>\n`; inList = false; }
        html += `<blockquote><p>${processInline(line.slice(2))}</p></blockquote>\n`;
        continue;
      }

      // Unordered list
      if (/^[\-\*]\s+/.test(line)) {
        if (!inList || listType !== 'ul') {
          if (inList) html += `</${listType}>\n`;
          html += '<ul>\n';
          inList = true;
          listType = 'ul';
        }
        html += `<li>${processInline(line.replace(/^[\-\*]\s+/, ''))}</li>\n`;
        continue;
      }

      // Ordered list
      if (/^\d+[\.\)]\s+/.test(line)) {
        if (!inList || listType !== 'ol') {
          if (inList) html += `</${listType}>\n`;
          html += '<ol>\n';
          inList = true;
          listType = 'ol';
        }
        html += `<li>${processInline(line.replace(/^\d+[\.\)]\s+/, ''))}</li>\n`;
        continue;
      }

      // Regular paragraph
      if (inList) { html += `</${listType}>\n`; inList = false; }
      html += `<p>${processInline(line)}</p>\n`;
    }

    // Close any remaining open blocks
    if (inCodeBlock) {
      html += `<pre><code>${escapeHtml(codeContent.trimEnd())}</code></pre>\n`;
    }
    if (inList) {
      html += `</${listType}>\n`;
    }

    return html;
  }

  function escapeHtml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function processInline(text) {
    // Escape HTML first
    text = escapeHtml(text);
    // Bold **text**
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic *text* (but not **)
    text = text.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
    // Inline code `text`
    text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Links [text](url)
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // Strikethrough ~~text~~
    text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return text;
  }

  // ========== Templates ==========

  function getFloatingBtnHTML() {
    return `
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8"/>
        <line x1="21" y1="21" x2="16.65" y2="16.65"/>
        <line x1="11" y1="8" x2="11" y2="14"/>
        <line x1="8" y1="11" x2="14" y2="11"/>
      </svg>
    `;
  }

  function getPanelHTML() {
    return `
      <div id="__se-header">
        <div id="__se-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
               style="margin-right:6px;flex-shrink:0;">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
          <span>智能解释</span>
        </div>
        <span id="__se-result-text"></span>
        <button id="__se-close" title="关闭 (Esc)">✕</button>
      </div>
      <div id="__se-body">
        <div id="__se-loading">
          <div class="se-spinner"></div>
          <span>AI 正在分析中...</span>
        </div>
        <div id="__se-content"></div>
      </div>
      <div id="__se-footer">
        <button id="__se-copy">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
          </svg>
          复制结果
        </button>
      </div>
    `;
  }

  // ========== Styles ==========

  function getStyles() {
    return `
      /* Reset */
      #__smart-explain-ui, #__smart-explain-ui * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
                     "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif;
        pointer-events: auto;
      }

      /* ===== Floating Button ===== */
      #__se-floating-btn {
        position: fixed;
        z-index: 2147483647;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(102, 126, 234, 0.45);
        transition: transform 0.15s ease, box-shadow 0.15s ease;
        user-select: none;
      }
      #__se-floating-btn:hover {
        transform: scale(1.12);
        box-shadow: 0 6px 20px rgba(102, 126, 234, 0.6);
      }
      #__se-floating-btn:active {
        transform: scale(0.95);
      }

      /* ===== Panel ===== */
      #__se-panel {
        position: fixed;
        z-index: 2147483647;
        width: 520px;
        max-width: calc(100vw - 20px);
        background: #ffffff;
        border-radius: 16px;
        box-shadow: 0 12px 48px rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.06);
        display: none;
        overflow: hidden;
        animation: se-fadeIn 0.22s ease-out;
      }

      @keyframes se-fadeIn {
        from { opacity: 0; transform: translateY(8px) scale(0.97); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* ===== Header ===== */
      #__se-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 18px;
        border-bottom: 1px solid #f0f0f0;
        background: #fafafa;
        gap: 10px;
      }
      #__se-title {
        display: flex;
        align-items: center;
        font-size: 15px;
        font-weight: 600;
        color: #333;
        white-space: nowrap;
      }
      #__se-result-text {
        font-size: 12px;
        color: #999;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex: 1;
        text-align: center;
      }
      #__se-close {
        width: 28px;
        height: 28px;
        border: none;
        background: transparent;
        color: #999;
        font-size: 18px;
        cursor: pointer;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s, color 0.15s;
        flex-shrink: 0;
      }
      #__se-close:hover {
        background: #e8e8e8;
        color: #333;
      }

      /* ===== Body ===== */
      #__se-body {
        padding: 16px 20px;
        max-height: 420px;
        overflow-y: auto;
        font-size: 14px;
        line-height: 1.75;
        color: #333;
      }

      /* Scrollbar */
      #__se-body::-webkit-scrollbar { width: 6px; }
      #__se-body::-webkit-scrollbar-track { background: transparent; }
      #__se-body::-webkit-scrollbar-thumb { background: #d0d0d0; border-radius: 3px; }
      #__se-body::-webkit-scrollbar-thumb:hover { background: #b0b0b0; }

      /* ===== Loading ===== */
      #__se-loading {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 40px 0;
        gap: 16px;
        color: #999;
        font-size: 14px;
      }
      .se-spinner {
        width: 36px;
        height: 36px;
        border: 3px solid #e8e8f0;
        border-top-color: #667eea;
        border-radius: 50%;
        animation: se-spin 0.8s linear infinite;
      }
      @keyframes se-spin {
        to { transform: rotate(360deg); }
      }

      /* ===== Content (Markdown Rendered) ===== */
      #__se-content { display: none; }

      #__se-content h1 { font-size: 20px; font-weight: 700; margin: 16px 0 10px; color: #1a1a1a; }
      #__se-content h2 { font-size: 17px; font-weight: 600; margin: 14px 0 8px; color: #1a1a1a;
                          padding-bottom: 6px; border-bottom: 1px solid #f0f0f0; }
      #__se-content h3 { font-size: 15px; font-weight: 600; margin: 12px 0 6px; color: #333; }
      #__se-content h4 { font-size: 14px; font-weight: 600; margin: 10px 0 4px; color: #444; }
      #__se-content p  { margin: 8px 0; }
      #__se-content ul, #__se-content ol { margin: 8px 0; padding-left: 22px; }
      #__se-content li { margin: 4px 0; }
      #__se-content strong { font-weight: 600; color: #1a1a1a; }
      #__se-content em { font-style: italic; color: #555; }
      #__se-content code {
        background: #f5f5f8; padding: 2px 6px; border-radius: 4px;
        font-family: "SF Mono", "Fira Code", "Consolas", monospace;
        font-size: 0.9em; color: #d63384;
      }
      #__se-content pre {
        background: #1e1e2e; color: #cdd6f4; padding: 14px 16px; border-radius: 10px;
        overflow-x: auto; margin: 10px 0; font-size: 13px;
      }
      #__se-content pre code {
        background: none; padding: 0; color: inherit; font-size: inherit;
      }
      #__se-content blockquote {
        border-left: 3px solid #667eea; padding: 6px 14px; margin: 10px 0;
        background: #f8f9ff; border-radius: 0 8px 8px 0; color: #555;
      }
      #__se-content blockquote p { margin: 4px 0; }
      #__se-content hr { border: none; border-top: 1px solid #e8e8f0; margin: 14px 0; }
      #__se-content a { color: #667eea; text-decoration: none; }
      #__se-content a:hover { text-decoration: underline; }
      #__se-content del { color: #aaa; }

      /* ===== Error ===== */
      .se-error {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 20px;
        color: #e74c3c;
      }
      .se-error-icon { font-size: 32px; }
      .se-error p { font-size: 14px; text-align: center; color: #666; }

      /* ===== Footer ===== */
      #__se-footer {
        display: flex;
        justify-content: flex-end;
        padding: 10px 18px;
        border-top: 1px solid #f0f0f0;
        background: #fafafa;
      }
      #__se-copy {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 7px 16px;
        border: 1px solid #e0e0e0;
        background: #fff;
        color: #555;
        font-size: 13px;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.15s;
      }
      #__se-copy:hover {
        background: #f5f5f8;
        border-color: #ccc;
      }
      #__se-copy.copied {
        background: #e8f5e9;
        border-color: #4caf50;
        color: #2e7d32;
      }

      /* ===== Dark Mode (prefers-color-scheme) ===== */
      @media (prefers-color-scheme: dark) {
        #__se-panel {
          background: #2b2b30;
          box-shadow: 0 12px 48px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.06);
        }
        #__se-header { background: #333338; border-bottom-color: #3e3e44; }
        #__se-title { color: #e0e0e0; }
        #__se-result-text { color: #888; }
        #__se-close { color: #888; }
        #__se-close:hover { background: #444; color: #e0e0e0; }
        #__se-body { color: #d0d0d0; }
        #__se-body::-webkit-scrollbar-thumb { background: #555; }
        #__se-body::-webkit-scrollbar-thumb:hover { background: #666; }
        #__se-content h1, #__se-content h2, #__se-content h3, #__se-content h4 { color: #e8e8e8; }
        #__se-content h2 { border-bottom-color: #3e3e44; }
        #__se-content strong { color: #e8e8e8; }
        #__se-content em { color: #b0b0b0; }
        #__se-content code { background: #3a3a42; color: #f48fb1; }
        #__se-content pre { background: #1a1a20; color: #cdd6f4; }
        #__se-content blockquote { background: #2a2a35; border-left-color: #7c8cf8; color: #b0b0b0; }
        #__se-content hr { border-top-color: #3e3e44; }
        #__se-content a { color: #8b9cf7; }
        #__se-footer { background: #333338; border-top-color: #3e3e44; }
        #__se-copy {
          background: #3a3a40; border-color: #4a4a50; color: #c0c0c0;
        }
        #__se-copy:hover { background: #444450; border-color: #555; }
        #__se-copy.copied { background: #1b3a1e; border-color: #388e3c; color: #81c784; }
        .se-error p { color: #b0b0b0; }
        .se-spinner { border-color: #3e3e44; border-top-color: #7c8cf8; }
      }
    `;
  }

})();
