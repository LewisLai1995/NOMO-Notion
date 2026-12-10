/**
 * NOMO.notion 後端安全代理 (Google Apps Script)
 * -------------------------------------------------
 * 部署步驟：
 * 1. 開啟 script.google.com 進入你的專案
 * 2. 點擊左側「專案設定 (齒輪)」->「指令碼屬性」-> 新增屬性：
 *    - 屬性名稱：GEMINI_API_KEY
 *    - 屬性值：貼上你的 AQ... 或 AIzaSy... 金鑰
 * 3. 將本檔案程式碼完整貼入 Code.gs 並存檔
 * 4. 點擊右上角「部署」->「管理部署」->「編輯」-> 版本選「新版本」->「部署」
 */
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);

    // =========================================================================
    // 路由 1：安全代理 Gemini API 報價單解析 (前端完全不接觸 API Key)
    // =========================================================================
    if (data.action === "gemini_parse") {
      const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
      if (!apiKey) {
        return ContentService.createTextOutput(JSON.stringify({
          error: { message: "後端 GAS 尚未設定 GEMINI_API_KEY，請至專案設定 -> 指令碼屬性中新增。" }
        })).setMimeType(ContentService.MimeType.JSON);
      }

      const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
      const options = {
        method: "post",
        contentType: "application/json",
        headers: {
          "x-goog-api-key": apiKey
        },
        payload: JSON.stringify(data.payload),
        muteHttpExceptions: true
      };

      const response = UrlFetchApp.fetch(url, options);
      return ContentService.createTextOutput(response.getContentText())
        .setMimeType(ContentService.MimeType.JSON);
    }

    // =========================================================================
    // 路由 2：LINE Messaging API 推播通知
    // =========================================================================
    if (data.token && data.userId && data.message) {
      const lineUrl = "https://api.line.me/v2/bot/message/push";
      const lineOptions = {
        method: "post",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + data.token
        },
        payload: JSON.stringify({
          to: data.userId,
          messages: [{ type: "text", text: data.message }]
        }),
        muteHttpExceptions: true
      };

      const lineRes = UrlFetchApp.fetch(lineUrl, lineOptions);
      return ContentService.createTextOutput(lineRes.getContentText())
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ error: "未知的請求類型" }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      error: { message: err.toString() }
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
