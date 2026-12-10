# NOMO.notion 模組化與資安升級版

本專案已將原本單一巨大的 HTML 拆分為標準模組化結構，並將敏感 API 金鑰移至雲端安全代理。

## 📂 資料夾結構
- `index.html`：主頁面結構
- `css/style.css`：全站樣式、變數與動畫
- `js/main.js`：應用程式核心入口與路由控制
- `js/state.js`：全域狀態管理與財務計算邏輯
- `js/firebase.js`：Firebase 登入與雲端資料庫同步
- `js/integrations.js`：Gemini 安全代理呼叫、Google Calendar 同步、LINE 推播
- `js/utils.js`：共用工具函式與日期計算
- `js/ui/*.js`：各頁面（Today、Projects、Persona、Reserve、Vendors、Settings）獨立模組
- `gas/Code.gs`：Google Apps Script 後端安全代理程式碼

## 🔒 資安設定步驟（必做，讓 API Key 徹底隱形）
1. 打開你的 [Google Apps Script](https://script.google.com/) 專案。
2. 點擊左側選單的 **「專案設定」（齒輪圖示）** ➔ 滑到最下方 **「指令碼屬性」**。
3. 新增屬性：
   - **屬性名稱**：`GEMINI_API_KEY`
   - **屬性值**：貼上你的 `AQ...` 或 `AIzaSy...` 金鑰，按下儲存。
4. 將本資料夾內 `gas/Code.gs` 的程式碼貼入 GAS 編輯器並儲存。
5. 點擊右上角 **「部署」➔「管理部署」➔「編輯」➔ 版本選擇「新版本」➔「部署」**。

## 🚀 如何啟動網站
因為使用了現代 JavaScript 模組 (`type="module"`)，請透過本地伺服器（例如 VS Code 的 **Live Server** 擴充套件）或上傳至 **GitHub Pages / Firebase Hosting** 開啟，請勿直接雙擊 `index.html`。
