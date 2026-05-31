# 智能解释助手 (Smart Explain)

Chrome 浏览器扩展 —— 选中文字，一键调用 DeepSeek 大模型智能解释。

![version](https://img.shields.io/badge/version-1.0.0-blue)
![manifest](https://img.shields.io/badge/manifest-v3-green)
![model](https://img.shields.io/badge/model-DeepSeek%20V4-7c3aed)

## 功能

| 选中内容 | 输出 |
|----------|------|
| 🇨🇳 中文 | 拼音 + 普通释义 + 行业释义 |
| 🔤 缩写/缩略语 | 全称/由来 + 各行业含义 |
| 🌐 外语（英/日/韩等） | 中文翻译 + 含义/用法/文化背景 |

## 安装

1. 下载 `smart-explain-extension.zip` 并解压
2. 打开 Chrome → `chrome://extensions/`
3. 开启右上角 **开发者模式**
4. 点击 **加载已解压的扩展程序** → 选择解压后的文件夹
5. 点击工具栏扩展图标 → 填入 DeepSeek API Key → 保存

> 🔑 **获取 API Key**：[platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys)

## 使用方式

| 方式 | 操作 |
|------|------|
| 🖱️ **浮动按钮** | 选中文字后，文字旁出现紫色按钮，点击即可 |
| 🖱️ **右键菜单** | 选中文字 → 右键 → `🔍 智能解释` |
| ⌨️ **快捷键** | 选中文字 → `Ctrl + Shift + E`（Mac: `⌘ + Shift + E`） |

## 设置

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| API Key | — | DeepSeek 平台获取，格式 `sk-...` |
| API Base URL | `https://api.deepseek.com` | DeepSeek V4 官方 base URL |
| 模型 | `deepseek-v4-flash` | 可选 `deepseek-v4-pro`（高端，1M 上下文） |
| 深度思考 | 关闭 | 开启后模型进行链式推理，更深入但更慢 |
| 推理强度 | `high` | 仅深度思考模式生效，可选 `max` |

> ⚠️ `deepseek-chat` / `deepseek-reasoner` 将于 **2026-07-24** 废弃，请使用 V4 模型。

## 架构

```
用户选中文字
    ├── 🖱️ 浮动按钮（选中即出现）
    ├── 🖱️ 右键菜单
    └── ⌨️ 快捷键
          │
          ▼
Content Script ──message──▶ Service Worker
  (Shadow DOM UI)            (DeepSeek API)
                                   │
                             https://api.deepseek.com
                                   │
                                   ▼
                            解释面板渲染 Markdown
```

- **Shadow DOM** 隔离样式，不受宿主页面 CSS 干扰
- **Markdown 渲染**：标题、列表、代码块、粗体、斜体、链接、引用
- 自动适配系统 **暗色模式**
- API Key 仅存 `chrome.storage.sync`，内容脚本不接触

## 项目结构

```
smart-explain-extension/
├── manifest.json          # Chrome 扩展配置 (Manifest V3)
├── background.js          # Service Worker: API 调用、右键菜单、快捷键
├── content.js             # Content Script: 选中监听、Shadow DOM UI、Markdown 渲染
├── content.css            # 注入样式
├── popup.html             # 设置弹窗
├── popup.js               # 设置逻辑
├── popup.css              # 弹窗样式
└── icons/                 # 扩展图标
```

## 常见问题

**Q: 提示「Extension context invalidated」？**  
A: 在 `chrome://extensions/` 重载扩展后，刷新正在使用的网页即可。

**Q: API 返回 404？**  
A: 确认 API Base URL 为 `https://api.deepseek.com`，不是 `https://api.deepseek.com/v1/chat/completions`（V4 去掉了 `/v1`）。

**Q: 浮动按钮不出现？**  
A: 确保插件已在设置中启用，且选中文字不为空。

## License

MIT
