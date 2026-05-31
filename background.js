// ============================================================
//  Smart Explain — Background Service Worker
//  Handles: DeepSeek API calls, context menu, keyboard shortcut
// ============================================================

const DEEPSEEK_DEFAULTS = {
  apiEndpoint: 'https://api.deepseek.com',
  model: 'deepseek-v4-flash',
  thinkingMode: false,
  reasoningEffort: 'high',
  apiKey: '',
  enabled: true,
};

// --------------- Settings ---------------

async function getSettings() {
  const stored = await chrome.storage.sync.get(Object.keys(DEEPSEEK_DEFAULTS));
  return { ...DEEPSEEK_DEFAULTS, ...stored };
}

// --------------- DeepSeek API Call ---------------

async function callDeepSeek(text, settings) {
  const url = `${settings.apiEndpoint.replace(/\/+$/, '')}/chat/completions`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify(buildRequestBody(settings, text)),
  });

  if (!response.ok) {
    const errBody = await response.text();
    let errMsg;
    try {
      const errJson = JSON.parse(errBody);
      errMsg = errJson.error?.message || errBody;
    } catch {
      errMsg = errBody;
    }
    throw new Error(`API 错误 (${response.status}): ${errMsg}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('API 返回为空，请检查模型配置');
  }
  return content;
}

function buildRequestBody(settings, text) {
  const body = {
    model: settings.model,
    messages: [
      {
        role: 'system',
        content: buildSystemPrompt(),
      },
      {
        role: 'user',
        content: `请解释以下文本：\n\n${text}`,
      },
    ],
    thinking: { type: 'disabled' },
    max_tokens: 2048,
    stream: false,
  };

  // Thinking mode: use reasoning, skip temperature
  if (settings.thinkingMode) {
    body.thinking = { type: 'enabled' };
    body.reasoning_effort = settings.reasoningEffort || 'high';
  } else {
    // Non-thinking mode: use temperature for controlled output
    body.temperature = 0.3;
  }

  return body;
}

function buildSystemPrompt() {
  return `你是一个智能语言助手。请根据用户选中的文字进行解释，严格遵循以下规则：

**规则1 — 如果文本包含中文汉字：**
- 先给出拼音（每个字后用括号标注，如：解释(jiě shì)）
- 再给出普通释义（通俗易懂的中文解释）
- 最后列出行业释义（如果该词在特定行业有特殊含义，分行业列出）

**规则2 — 如果文本是缩写/缩略语（如 AI、NASA、HTTP）：**
- 先给出全称和由来
- 再列出在不同行业中的含义

**规则3 — 如果是其他语种的单词、短语或句子：**
- 先翻译成中文
- 再解释其含义、用法和文化背景

请直接分析选中的文本，不要询问用户。使用Markdown格式组织回答，确保层次清晰、标题分明。`;
}

// --------------- Message Handlers ---------------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'EXPLAIN_SELECTION') {
    handleExplain(message.text, sendResponse);
    return true; // keep the message channel open for async response
  }
  if (message.type === 'EXPLAIN_FROM_CONTEXT') {
    handleExplain(message.text, sendResponse);
    return true;
  }
});

async function handleExplain(text, sendResponse) {
  try {
    const settings = await getSettings();

    if (!settings.enabled) {
      sendResponse({ success: false, error: '插件未启用，请在设置中开启' });
      return;
    }
    if (!settings.apiKey) {
      sendResponse({ success: false, error: '请先在插件设置中配置 DeepSeek API Key' });
      return;
    }
    if (!text || text.trim().length === 0) {
      sendResponse({ success: false, error: '未选中文字' });
      return;
    }
    if (text.length > 5000) {
      sendResponse({ success: false, error: '选中文字过长（超过5000字符），请缩短选区' });
      return;
    }

    const result = await callDeepSeek(text.trim(), settings);
    sendResponse({ success: true, data: result });
  } catch (err) {
    sendResponse({ success: false, error: err.message || '未知错误' });
  }
}

// --------------- Context Menu ---------------

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'explain-selection',
    title: '🔍 智能解释',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'explain-selection' && info.selectionText && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: 'TRIGGER_EXPLAIN',
      text: info.selectionText,
    });
  }
});

// --------------- Keyboard Shortcut ---------------

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'explain-selection' && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: 'TRIGGER_EXPLAIN_KEYBOARD',
    });
  }
});
