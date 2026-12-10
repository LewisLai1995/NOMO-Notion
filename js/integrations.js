import { state, isBiweeklyReviewDate } from './state.js';
import { addDays, fmt, todayISO, uid } from './utils.js';
import { googleAccessToken } from './firebase.js';

// 🔒 你的 Google Apps Script 後端代理網址 (所有敏感金鑰均存放在 GAS 指令碼屬性，前端完全不可見)
export const GAS_PROXY_URL = "https://script.google.com/macros/s/AKfycbwKJZWlks2w1mj1l1BHuMbL-HLMCZeKCM49ov0_64zqSyufsKMSv8XURXJmgojltVNZuQ/exec";

// ============================================================
// 🔒 1. 安全 Gemini AI 報價單解析代理 (零前端金鑰暴露 + 自動重試)
// ============================================================
export async function parseQuoteWithGemini(contents, jsonSchema, onStatusUpdate) {
  const MAX_ATTEMPTS = 3;
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  const payload = {
    contents: [{ parts: contents }],
    generationConfig: {
      response_mime_type: "application/json",
      response_schema: jsonSchema
    }
  };

  let lastErrorMsg = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      if (attempt > 1 && onStatusUpdate) {
        onStatusUpdate(`⏳ 伺服器忙碌，進行第 ${attempt}/${MAX_ATTEMPTS} 次嘗試 (等待中)...`);
        await delay(attempt * 2000);
      }

      // 使用 text/plain 避開 GAS CORS Preflight 阻擋，並完整讀取 JSON 回應
      const response = await fetch(GAS_PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "gemini_parse",
          payload: payload
        })
      });

      if (!response.ok) {
        throw new Error(`後端代理連線失敗 (${response.status})`);
      }

      const resData = await response.json();

      if (resData.error) {
        const errCode = resData.error.code || 0;
        const errMsg = resData.error.message || JSON.stringify(resData.error);
        if (errCode === 429 || errMsg.includes("quota") || errMsg.includes("429")) {
          throw new Error("免費 API 呼叫次數今日已達上限 (429)，請稍後再試！");
        }
        throw new Error(errMsg);
      }

      const rawText = resData.candidates[0].content.parts[0].text;
      return JSON.parse(rawText);

    } catch (err) {
      lastErrorMsg = err.message;
      if (lastErrorMsg.includes("429") || lastErrorMsg.includes("上限")) {
        throw err;
      }
      console.warn(`[Gemini Proxy Retry] 第 ${attempt} 次嘗試失敗: ${lastErrorMsg}`);
    }
  }

  throw new Error(lastErrorMsg || "AI 服務目前極度繁忙，請稍後再試一次！");
}

// ============================================================
// 📅 2. Google Calendar 雙向同步
// ============================================================
export function isGoogleCalendarConnected() {
  const gcalConfig = state.integrations.find(it => it.id === 'gcal');
  return gcalConfig ? gcalConfig.connected : false;
}

export async function syncEventToGoogleCalendar(title, dateISO) {
  if (!isGoogleCalendarConnected()) return null;
  const token = googleAccessToken || sessionStorage.getItem("g_access_token");
  if (!token) return null;

  const eventPayload = {
    summary: `[NOMO] ${title}`,
    description: "由 NOMO.notion 平台自動同步建立",
    start: { date: dateISO },
    end: { date: addDays(dateISO, 1) }
  };

  try {
    const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(eventPayload)
    });
    if (res.ok) {
      const data = await res.json();
      return data.id;
    }
  } catch (err) {
    console.error("❌ Google Calendar API 同步失敗:", err);
  }
  return null;
}

export async function deleteGoogleCalendarEvent(googleEventId) {
  if (!isGoogleCalendarConnected()) return;
  const token = googleAccessToken || sessionStorage.getItem("g_access_token");
  if (!token || !googleEventId) return;

  try {
    await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${googleEventId}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${token}` }
    });
  } catch (err) {
    console.error("❌ Google Calendar API 刪除失敗:", err);
  }
}

export async function syncGoogleCalendarBothWays(onCommit) {
  if (!isGoogleCalendarConnected()) return;
  const token = googleAccessToken || sessionStorage.getItem("g_access_token");
  if (!token) return;

  let hasChanged = false;
  const syncedEvents = state.personaEvents.filter(e => e.googleEventId);

  for (const evt of syncedEvents) {
    try {
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${evt.googleEventId}`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.status === 404) {
        state.personaEvents = state.personaEvents.filter(x => x.id !== evt.id);
        hasChanged = true;
      } else if (res.ok) {
        const data = await res.json();
        if (data.status === "cancelled") {
          state.personaEvents = state.personaEvents.filter(x => x.id !== evt.id);
          hasChanged = true;
        }
      }
    } catch (err) {}
  }

  try {
    const now = new Date();
    const timeMin = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
    const timeMax = new Date(now.getFullYear(), now.getMonth() + 2, 0).toISOString();
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true`, {
      headers: { "Authorization": `Bearer ${token}` }
    });

    if (res.ok) {
      const data = await res.json();
      (data.items || []).forEach(item => {
        if (item.status === "cancelled" || !item.start) return;
        const eventDate = item.start.date || (item.start.dateTime ? item.start.dateTime.slice(0, 10) : null);
        if (!eventDate) return;

        if (!state.personaEvents.some(e => e.googleEventId === item.id)) {
          const title = item.summary || "（未命名 Google 行程）";
          state.personaEvents.push({
            id: uid(),
            text: title.replace(/^\[NOMO\]\s*/, ''),
            done: false,
            date: eventDate,
            kind: "schedule",
            googleEventId: item.id
          });
          hasChanged = true;
        }
      });
    }
  } catch (err) {}

  if (hasChanged && onCommit) onCommit();
}

// ============================================================
// 💬 3. LINE 推播通知
// ============================================================
export function isLineConnected() {
  const lineConfig = state.integrations.find(it => it.id === 'line');
  return lineConfig && lineConfig.connected && lineConfig.token;
}

export async function sendLineNotification(message) {
  if (!isLineConnected()) return false;
  const lineConfig = state.integrations.find(it => it.id === 'line');

  try {
    await fetch(GAS_PROXY_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: lineConfig.token,
        userId: lineConfig.userId,
        message: message
      })
    });
    return true;
  } catch (err) {
    console.error("❌ LINE 推播請求發送失敗:", err);
    return false;
  }
}

export async function checkAndSendDailyLineReminders() {
  const lineConfig = (state.integrations || []).find(it => it.id === 'line');
  if (!lineConfig || !lineConfig.token || !lineConfig.userId) return;

  const todayStr = state.todayISO || todayISO();
  if (localStorage.getItem('nomo_line_last_daily_check') === todayStr) return;

  const ns = lineConfig.notifySettings || {};
  const nickProject = (state.nicknames && state.nicknames.project) || "坦坦";
  const nickLife = (state.nicknames && state.nicknames.life) || "露米";
  const nickFinance = (state.nicknames && state.nicknames.finance) || "諾米";
  const messages = [];

  if (ns.projectStageReminder !== false && ns.projectReminder !== false) {
    const daysBefore = ns.projectDaysBefore !== undefined ? ns.projectDaysBefore : 3;
    const targetDate = addDays(todayStr, daysBefore);
    const projItems = [];
    (state.projects || []).filter(p => !p.settled).forEach(p => {
      (p.stages || []).forEach(s => {
        if (!s.done && s.date === targetDate) {
          projItems.push(`「${p.name}」即將於 ${daysBefore} 天後 (${fmt(s.date)}) 進入「${s.name}」階段！`);
        }
      });
    });
    if (projItems.length) messages.push(`🏗️ ${nickProject}專案提醒：\n` + projItems.join('\n'));
  }

  if (ns.lifeScheduleReminder !== false && ns.lifeReminder !== false) {
    const daysBefore = ns.lifeDaysBefore !== undefined ? ns.lifeDaysBefore : 1;
    const targetDate = addDays(todayStr, daysBefore);
    const upcomingEvents = (state.personaEvents || []).filter(e => e.kind === 'schedule' && !e.done && e.date === targetDate);
    if (upcomingEvents.length) {
      const eventNames = upcomingEvents.map(e => `・${e.text}`).join('\n');
      const timeText = daysBefore === 0 ? "今天" : `${daysBefore} 天後 (${fmt(targetDate)})`;
      messages.push(`🌿 ${nickLife}日常行程提醒：\n你在 ${timeText} 有以下預定行程：\n${eventNames}`);
    }
  }

  if (ns.lifeTodoReminder !== false) {
    const todayTodos = (state.personaEvents || []).filter(e => e.kind === 'todo' && !e.done && e.date === todayStr);
    if (todayTodos.length) {
      messages.push(`📋 ${nickLife}今日待辦提醒：\n今天有 ${todayTodos.length} 項未完成的待辦事項：\n` + todayTodos.map(e => `・${e.text}`).join('\n'));
    }
  }

  if (ns.financeReviewReminder !== false && ns.financeReminder !== false) {
    const daysBefore = ns.financeDaysBefore !== undefined ? ns.financeDaysBefore : 1;
    const targetDate = addDays(todayStr, daysBefore);
    if (isBiweeklyReviewDate(targetDate)) {
      const timeText = daysBefore === 0 ? "今天" : `${daysBefore} 天後 (${fmt(targetDate)})`;
      messages.push(`💰 ${nickFinance}資產提醒：\n${timeText} 是雙週資產盤點日！記得預留時間進行預算劃撥與卡費實繳喔。`);
    }
  }

  if (messages.length > 0) {
    const fullMessage = `【NOMO.notion 每日夥伴提醒】\n\n` + messages.join('\n\n---\n\n');
    const success = await sendLineNotification(fullMessage);
    if (success) localStorage.setItem('nomo_line_last_daily_check', todayStr);
  } else {
    localStorage.setItem('nomo_line_last_daily_check', todayStr);
  }
}
