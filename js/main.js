import { state } from './state.js';
import { el, todayISO, ROLE_META, ROLE_IDS } from './utils.js';
import { loginWithGoogle, logout, saveState, initAuthObserver } from './firebase.js';
import { checkAndSendDailyLineReminders, syncGoogleCalendarBothWays } from './integrations.js';
import { renderToday, initMascotScene, clearMascotTimers } from './ui/today.js';
import { renderProjectLog, renderProjectDetail } from './ui/projects.js';
import { renderPersona } from './ui/persona.js';
import { renderReserve } from './ui/reserve.js';
import { renderVendors } from './ui/vendors.js';
import { renderFellows, renderConnections } from './ui/settings.js';

function sw(inner, a) {
  return `<svg width="18" height="22" viewBox="0 0 22 22" fill="none" stroke="${a ? 'var(--paper)' : 'var(--ink)'}" stroke-width="1.5">${inner}</svg>`;
}

const NAV = [
  { id: "today", label: "Today’s Scope", icon: a => sw(`<path d="M3 10 L11 3 L19 10" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 9 V18 H17 V9" stroke-linejoin="round"/>`, a) },
  { id: "projectlog", label: "專案 Project Log", icon: a => sw(`<rect x="3" y="6" width="16" height="12" rx="1"/><path d="M7 6 V4 H15 V6" /><path d="M3 11 H19"/>`, a) },
  { id: "persona", label: "日常 Persona", icon: a => sw(`<rect x="3" y="4" width="16" height="15" rx="1"/><path d="M3 9 H19"/><path d="M7 2 V6 M15 2 V6"/>`, a) },
  { id: "reserve", label: "資產 Reserve", icon: a => sw(`<path d="M11 3 V19" stroke-linecap="round"/><path d="M6 7 H15.5 A3 3 0 0 1 15.5 13 H6" stroke-linecap="round"/>`, a) },
  { id: "vendors", label: "廠商 Vendors", icon: a => sw(`<path d="M3 21 h18 M5 21 V7 l7-4 l7 4 v14 M9 10 h2 M15 10 h2 M9 14 h2 M15 14 h2 M9 18 h2 M15 18 h2" stroke-linecap="round" stroke-linejoin="round"/>`, a) },
  { id: "fellows", label: "夥伴 Fellows", icon: a => sw(`<circle cx="11" cy="8" r="4"/><path d="M4 19 C4 14 7 12 11 12 C15 12 18 14 18 19"/>`, a) },
  { id: "connections", label: "系統 Connections", icon: a => sw(`<path d="M8 3 V8 M14 3 V8" stroke-linecap="round"/><path d="M6 8 H16 V11 A5 5 0 0 1 6 11 Z"/><path d="M11 16 V20" stroke-linecap="round"/>`, a) },
];

function visibleNav() {
  return NAV.filter(n => {
    const roleForRoute = ROLE_IDS.find(r => ROLE_META[r].route === n.id);
    return !roleForRoute || state.agentsEnabled[roleForRoute];
  });
}

function renderNav() {
  const nav = document.getElementById('nav');
  nav.innerHTML = '';

  visibleNav().forEach(n => {
    if (n.id === 'projectlog') {
      const active = state.route === 'projectlog' && !state.detailProjectId;
      const activeProjects = state.projects.filter(p => !p.settled);
      const group = el(`<div>
        <div class="nav-item ${active ? 'active' : ''} flex items-center justify-between rounded-lg px-3 py-2.5 cursor-pointer group">
          <div class="flex items-center gap-3 min-w-0">
            <span class="shrink-0">${n.icon(active)}</span>
            <span class="text-[13px] font-medium truncate">${n.label}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="pnav-chevron flex items-center justify-center w-4 h-4 rounded transition-transform duration-200" style="color:${active ? 'var(--paper)' : 'var(--ink-soft)'}; transform: rotate(${state.projectNavOpen ? '180deg' : '0deg'});">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" class="pointer-events-none"><path d="M2.5 4.5 L6 8 L9.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </span>
            <span class="nav-dot w-1.5 h-1.5 rounded-full" style="background:${active ? 'var(--paper)' : 'var(--line)'};"></span>
          </div>
        </div>
        <div class="pnav-sub flex flex-col gap-0.5 pl-8 mt-1 overflow-hidden" style="display:${state.projectNavOpen ? 'flex' : 'none'}"></div>
      </div>`);

      group.firstElementChild.addEventListener('click', e => {
        if (e.target.classList.contains('pnav-chevron')) {
          e.stopPropagation();
          state.projectNavOpen = !state.projectNavOpen;
          renderNav();
          return;
        }
        state.route = 'projectlog';
        state.detailProjectId = null;
        state.projectListTab = 'active';
        state.projectNavOpen = true;
        render();
      });

      const sub = group.querySelector('.pnav-sub');
      if (!activeProjects.length) sub.appendChild(el(`<div class="text-[11px] py-1 px-2" style="color:var(--ink-soft)">無進行中專案</div>`));
      else {
        activeProjects.forEach(p => {
          const isSelected = state.route === 'projectlog' && state.detailProjectId === p.id;
          const subItem = el(`<button class="text-left text-[12px] py-1.5 px-2 rounded flex items-center gap-2 truncate hover:bg-[color:var(--paper-deep)]" style="color:${isSelected ? 'var(--ink)' : 'var(--ink-soft)'}; font-weight:${isSelected ? '600' : '400'}; background:${isSelected ? 'var(--paper-deep)' : 'transparent'};">
            <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${p.color}"></span><span class="truncate">${p.name}</span>
          </button>`);
          subItem.addEventListener('click', () => { state.route = 'projectlog'; state.detailProjectId = p.id; state.detailTab = 'main'; render(); });
          sub.appendChild(subItem);
        });
      }
      nav.appendChild(group);
    } else {
      const active = state.route === n.id;
      const btn = el(`<button class="nav-item ${active ? 'active' : ''} flex items-center gap-3 rounded-lg px-3 py-2.5 text-left w-full">
        <span class="shrink-0">${n.icon(active)}</span><span class="text-[13px] font-medium">${n.label}</span>
        <span class="nav-dot ml-auto w-1.5 h-1.5 rounded-full" style="background:${active ? 'var(--paper)' : 'var(--line)'};"></span>
      </button>`);
      btn.addEventListener('click', () => { state.route = n.id; state.detailProjectId = null; render(); });
      nav.appendChild(btn);
    }
  });
}

export function commit(shouldSave = true) {
  render();
  if (shouldSave) saveState();
}

export function render() {
  state.todayISO = todayISO();
  state.personaSelectedDate = state.personaSelectedDate || state.todayISO;
  if (!visibleNav().find(n => n.id === state.route)) state.route = "today";

  renderNav();
  document.getElementById('todayLabel').textContent = state.todayISO.slice(5).replace('-', '/');

  const view = document.getElementById('view');
  view.innerHTML = '';
  view.classList.remove('fade-in');
  void view.offsetWidth;
  view.classList.add('fade-in');

  if (state.route === "today") {
    view.appendChild(renderToday(pid => {
      state.route = "projectlog";
      state.detailProjectId = pid;
      state.detailTab = "main";
      render();
    }, commit));
    initMascotScene(document.getElementById('mascotScene'), commit);
  } else {
    clearMascotTimers();
    if (state.route === "projectlog") {
      view.appendChild(state.detailProjectId ? renderProjectDetail(state.detailProjectId, commit) : renderProjectLog(commit));
    } else if (state.route === "persona") {
      view.appendChild(renderPersona(commit));
    } else if (state.route === "reserve") {
      view.appendChild(renderReserve(commit));
    } else if (state.route === "vendors") {
      view.appendChild(renderVendors(commit));
    } else if (state.route === "fellows") {
      view.appendChild(renderFellows(commit));
    } else if (state.route === "connections") {
      view.appendChild(renderConnections(commit));
    }
  }
}

// 綁定登入與登出按鈕
document.getElementById('login-btn')?.addEventListener('click', loginWithGoogle);
document.getElementById('logout-btn')?.addEventListener('click', logout);

// 啟動 Auth 觀察者與資料載入
initAuthObserver(render, checkAndSendDailyLineReminders);

// 視窗聚焦與背景同步
window.addEventListener('focus', () => { if (state.route === 'persona') syncGoogleCalendarBothWays(commit); });
setInterval(() => { if (state.route === 'persona' && document.visibilityState === 'visible') syncGoogleCalendarBothWays(commit); }, 30000);
