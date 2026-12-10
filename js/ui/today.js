import { state, isBiweeklyReviewDate, nextBiweeklyDate, lastReviewDateLabel } from '../state.js';
import { el, addDays, fmt, diffDays, uid, eventKind, ROLE_META, ROLE_IDS, contrastText } from '../utils.js';
import { saveState } from '../firebase.js';
import { checkboxEl, confirmModal, roleSVG } from './components.js';

const HOME_COL_H = 440;
const mascotState = ROLE_IDS.reduce((acc, id, i) => { acc[id] = { x: 20 + i * 90 }; return acc; }, {});
let openMascot = null;
const mascotTimers = {};
let mascotOutsideClickBound = false;

export function clearMascotTimers() {
  Object.keys(mascotTimers).forEach(id => {
    if (mascotTimers[id]) { clearTimeout(mascotTimers[id]); delete mascotTimers[id]; }
  });
}

function roleMsgHome(roleId) {
  if (roleId === "project") {
    const n = state.todos.filter(t => t.agent === 'project' && !t.done).length;
    return `今天專案還有 ${n} 個待辦事項未完成`;
  }
  if (roleId === "life") {
    const next = [...state.personaEvents].filter(e => !e.done && diffDays(state.todayISO, e.date) >= 0).sort((a, b) => diffDays(state.todayISO, a.date) - diffDays(state.todayISO, b.date))[0];
    if (next) return `下一個行程是 ${fmt(next.date)} 的 ${next.text || '（未命名）'}`;
    return "目前沒有排定中的行程";
  }
  if (roleId === "finance") {
    const last = lastReviewDateLabel();
    const d = diffDays(state.todayISO, nextBiweeklyDate(state.todayISO));
    return d === 0 ? "今天是雙週盤點日！快來確認銀行餘額吧" : `距離下次雙週盤點還有 ${d} 天${last ? `，上次盤點在 ${fmt(last)}` : ''}。`;
  }
  if (roleId === "vendor") {
    const n = (state.vendorInquiries || []).filter(i => i.status === 'pending').length;
    return n > 0 ? `目前有 ${n} 筆詢價正在等待廠商回覆報價喔` : "所有廠商詢價紀錄皆已歸檔完成！";
  }
}

function citySkylineSVG() {
  const heights = [58,96,42,124,70,104,46,138,74,52,114,62,98,44,128,60,84,50,118,68,54,104,44,90];
  const vbH = 140, baseY = vbH - 1;
  let x = 4, buildings = '';
  heights.forEach((h, i) => {
    const w = 20 + (i % 3) * 6;
    const y = baseY - h;
    buildings += `<rect x="${x}" y="${y}" width="${w}" height="${h}" stroke="var(--line)" stroke-width="1"/>`;
    const cols = Math.max(2, Math.floor(w / 9)), rows = Math.max(2, Math.floor(h / 14));
    for (let r = 0; r < rows; r++) {
      const wy = y + 8 + r * 13; if (wy > baseY - 6) break;
      for (let c = 0; c < cols; c++) { const wx = x + 5 + c * 8; if (wx + 3 > x + w - 3) break; buildings += `<rect x="${wx}" y="${wy}" width="3" height="4" fill="var(--line)" opacity="0.5"/>`; }
    }
    if (h > 110) buildings += `<path d="M${x} ${y} L${x + w / 2} ${y - 16} L${x + w} ${y}" stroke="var(--line)" stroke-width="1"/>`;
    if (h > 120) buildings += `<line x1="${x + w / 2}" y1="${y - 16}" x2="${x + w / 2}" y2="${y - 30}" stroke="var(--line)" stroke-width="1"/><circle cx="${x + w / 2}" cy="${y - 31}" r="1.6" fill="var(--line)"/>`;
    x += w + 6;
  });
  return `<svg class="city-skyline w-full h-full absolute inset-0" viewBox="0 0 ${x + 4} ${vbH}" preserveAspectRatio="none" fill="none">
    <line x1="0" y1="${baseY}" x2="${x + 4}" y2="${baseY}" stroke="var(--line)" stroke-width="1"/>
    ${buildings}
  </svg>`;
}

export function initMascotScene(sceneEl, onCommit) {
  if (!sceneEl) return;
  clearMascotTimers();
  renderMascotScene(sceneEl, onCommit);
  ROLE_IDS.forEach((id, index) => {
    scheduleNextStep(id, sceneEl, 800 + index * 1200);
  });
}

function scheduleNextStep(id, sceneEl, delayMs) {
  if (mascotTimers[id]) clearTimeout(mascotTimers[id]);
  const waitTime = delayMs || (3000 + Math.random() * 3000);
  mascotTimers[id] = setTimeout(() => {
    if (!document.body.contains(sceneEl)) return;
    mascotSingleStep(id, sceneEl);
    scheduleNextStep(id, sceneEl);
  }, waitTime);
}

function mascotSingleStep(id, sceneEl) {
  if (!state.agentsEnabled[id] || openMascot === id) return;
  const w = sceneEl.clientWidth || 420;
  const maxX = Math.max(60, w - 72);
  const cur = mascotState[id];
  const dir = Math.random() < 0.5 ? -1 : 1;
  let nx = cur.x + dir * (20 + Math.random() * 25);
  nx = Math.max(8, Math.min(maxX, nx));
  const dx = nx - cur.x;

  const node = document.getElementById('mascot-pos-' + id);
  const fig = node && node.querySelector('.mascot-figure');
  if (fig) {
    fig.style.setProperty('--jump-dx', dx + 'px');
    fig.classList.remove('pebble-idle');
    fig.classList.add('pebble-roll', 'jumping');
    fig.addEventListener('animationend', () => {
      fig.classList.remove('pebble-roll', 'jumping');
      fig.classList.add('pebble-idle');
      fig.style.transform = '';
      fig.style.removeProperty('--jump-dx');
      if (node) node.style.left = nx + 'px';
    }, { once: true });
  }
  cur.x = nx;
}

function bubbleContent(id) {
  const color = state.theme[id];
  const nick = state.nicknames[id];
  let extra = '';
  if (id === 'project') {
    extra = `<div class="mt-3 pt-3 border-t" style="border-color:var(--line)">
      <select id="qaProjectSelect" class="w-full text-[12px] border rounded px-2 py-1 mb-2 bg-white" style="border-color:var(--line)">${state.projects.filter(p => !p.settled).map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select>
      <div class="flex gap-1.5"><input id="qaProjectText" type="text" placeholder="新增待辦…" class="flex-1 text-[12px] border rounded px-2 py-1" style="border-color:var(--line)"/><button id="qaProjectAdd" class="text-[12px] px-2.5 rounded font-medium" style="background:${color};color:${contrastText(color)}">＋</button></div></div>`;
  } else if (id === 'life') {
    extra = `<div class="mt-3 pt-3 border-t" style="border-color:var(--line)">
      <input id="qaLifeDate" type="date" value="${state.todayISO}" class="w-full text-[12px] border rounded px-2 py-1 mb-2" style="border-color:var(--line)"/>
      <div class="flex gap-1.5"><input id="qaLifeText" type="text" placeholder="新增日常行程…" class="flex-1 text-[12px] border rounded px-2 py-1" style="border-color:var(--line)"/><button id="qaLifeAdd" class="text-[12px] px-2.5 rounded font-medium" style="background:${color};color:${contrastText(color)}">＋</button></div></div>`;
  }
  return `<div class="text-[10px] font-mono tracking-widest mb-1" style="color:${color}">${nick.toUpperCase()}</div><div class="text-[13px] leading-relaxed">${roleMsgHome(id)}</div>${extra}`;
}

function renderMascotScene(sceneEl, onCommit) {
  sceneEl.querySelectorAll('.mascot-pos, .speech-bubble').forEach(n => n.remove());
  ROLE_IDS.filter(id => state.agentsEnabled[id]).forEach(id => {
    const pos = mascotState[id];
    const color = state.theme[id];
    const isOpen = openMascot === id;
    const node = el(`<div id="mascot-pos-${id}" class="mascot-pos" style="left:${pos.x}px;">
      <button data-mascot="${id}" class="mascot-figure mascot-wrap ${isOpen ? 'pebble-wiggle' : 'pebble-idle'}">${roleSVG(id, color)}</button></div>`);
    if (isOpen) {
      const fig = node.querySelector('.mascot-figure');
      fig.addEventListener('animationend', () => { fig.classList.remove('pebble-wiggle'); fig.classList.add('pebble-idle'); }, { once: true });
    }
    sceneEl.appendChild(node);
  });

  sceneEl.querySelectorAll('[data-mascot]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    openMascot = openMascot === b.dataset.mascot ? null : b.dataset.mascot;
    renderMascotScene(sceneEl, onCommit);
  }));

  if (openMascot) {
    const btn = sceneEl.querySelector(`#mascot-pos-${openMascot} .mascot-figure`);
    if (btn) {
      const bubble = el(`<div class="speech-bubble absolute bg-white rounded-xl border p-3.5 fade-in z-20" style="border-color:var(--line);">${bubbleContent(openMascot)}</div>`);
      bubble.style.width = '256px'; bubble.style.maxWidth = '80vw';
      bubble.addEventListener('click', e => e.stopPropagation());
      sceneEl.appendChild(bubble);
      const sceneRect = sceneEl.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const bw = bubble.offsetWidth;
      const charCenterX = (btnRect.left - sceneRect.left) + btnRect.width / 2;
      const charTop = (btnRect.top - sceneRect.top);
      const sceneWidth = sceneEl.clientWidth;
      const bubbleLeft = Math.max(8, Math.min(charCenterX - bw / 2, sceneWidth - bw - 12));
      bubble.style.left = bubbleLeft + 'px';
      bubble.style.bottom = (sceneEl.clientHeight - charTop + 14) + 'px';
      const arrowX = Math.max(16, Math.min(charCenterX - bubbleLeft, bw - 16));
      bubble.style.setProperty('--arrow-x', arrowX + 'px');

      const qp = bubble.querySelector('#qaProjectAdd');
      if (qp) qp.addEventListener('click', e => {
        e.stopPropagation();
        const pid = bubble.querySelector('#qaProjectSelect').value;
        const txt = bubble.querySelector('#qaProjectText').value.trim();
        const proj = state.projects.find(p => p.id === pid);
        if (txt && proj) { state.todos.push({ id: uid(), text: `「${proj.name}」${txt}`, done: false, date: state.todayISO, agent: "project" }); openMascot = null; if (onCommit) onCommit(); }
      });
      const ql = bubble.querySelector('#qaLifeAdd');
      if (ql) ql.addEventListener('click', e => {
        e.stopPropagation();
        const d = bubble.querySelector('#qaLifeDate').value || state.todayISO;
        const txt = bubble.querySelector('#qaLifeText').value.trim();
        if (txt) { state.personaEvents.push({ id: uid(), text: txt, done: false, date: d, kind: "schedule" }); openMascot = null; if (onCommit) onCommit(); }
      });
    }
  }

  if (!mascotOutsideClickBound) {
    mascotOutsideClickBound = true;
    document.addEventListener('click', () => {
      if (!openMascot) return;
      openMascot = null;
      const scene = document.getElementById('mascotScene');
      if (scene) renderMascotScene(scene, onCommit);
    });
  }
}

function clearDefaultTemplateData(onCommit) {
  confirmModal(
    "確定要刪除所有預設的模板資料（包含預設專案、待辦與行程）嗎？<br><span class='text-[12px] text-gray-500'>此操作無法復原，清空後你即可開始建立專屬的全新內容。</span>",
    () => {
      state.projects = state.projects.filter(p => !['p1', 'p2', 'p3'].includes(p.id));
      state.todos = state.todos.filter(t => typeof t.id === 'string');
      state.personaEvents = state.personaEvents.filter(e => typeof e.id === 'string');
      state.finance.periods = [];
      state.finance.bank = [];
      state.finance.expense = [];
      state.finance.plan = [];
      if (onCommit) onCommit();
    },
    { okLabel: "確定清空", color: "var(--danger)" }
  );
}

function derivedItemsFor(roleId, dateISO) {
  const items = [];
  if (roleId === "project") {
    state.projects.filter(p => !p.settled).forEach(p => {
      p.stages.forEach(s => {
        const startDate = s.date;
        const endDate = (s.type === 'range' && s.endDate) ? s.endDate : s.date;
        if (startDate && endDate && dateISO >= startDate && dateISO <= endDate) {
          const doneTagHtml = s.done ? `<span class="text-[9px] px-1.5 py-0.5 rounded font-medium bg-emerald-50 text-green-700 border border-green-200 shrink-0 ml-1">已完成</span>` : '';
          if (s.type === 'range' && startDate !== endDate) {
            const duration = diffDays(startDate, endDate) + 1;
            const currentDay = diffDays(startDate, dateISO) + 1;
            items.push({ text: `「${p.name}」${s.name} (${currentDay}/${duration}天)`, doneTag: doneTagHtml });
          } else {
            items.push({ text: `「${p.name}」進入「${s.name}」階段`, doneTag: doneTagHtml });
          }
        }
      });
    });
  }
  if (roleId === "finance" && isBiweeklyReviewDate(dateISO)) {
    items.push({ text: "雙週資產盤點日：核對銀行餘額", doneTag: "" });
  }
  return items;
}

function weekDates(offset) {
  const base = addDays(state.todayISO, offset * 7);
  return [...Array(7)].map((_, i) => addDays(base, i));
}

function countAgentItems(roleId, dateISO) {
  if (roleId === "project") {
    let count = 0;
    state.projects.filter(p => !p.settled).forEach(p => {
      p.stages.forEach(s => {
        const startDate = s.date;
        const endDate = (s.type === 'range' && s.endDate) ? s.endDate : s.date;
        if (startDate && endDate && dateISO >= startDate && dateISO <= endDate) count++;
      });
    });
    return count;
  }
  if (roleId === "life") return state.personaEvents.filter(e => eventKind(e) === 'schedule' && e.date === dateISO).length;
  return isBiweeklyReviewDate(dateISO) ? 1 : 0;
}

function buildDayDetail(dateISO) {
  const wrap = el(`<div class="flex flex-col gap-3"></div>`);
  const sources = [
    { id: "project", items: derivedItemsFor("project", dateISO) },
    { id: "life", items: state.personaEvents.filter(e => eventKind(e) === 'schedule' && e.date === dateISO).map(e => ({ text: e.text || '（未命名）', doneTag: '' })) },
    { id: "finance", items: derivedItemsFor("finance", dateISO) },
  ];

  sources.forEach(({ id, items }) => {
    if (!state.agentsEnabled[id] || !items.length) return;
    const color = state.theme[id];
    const group = el(`<div></div>`);
    group.innerHTML = `<div class="flex items-center gap-1.5 mb-1"><span class="w-1.5 h-1.5 rounded-full" style="background:${color}"></span><span class="text-[11px] font-mono tracking-widest" style="color:${color}">${ROLE_META[id].label}的行程（${state.nicknames[id]}）</span></div>`;
    items.forEach(it => {
      group.appendChild(el(`<div class="text-[13px] mb-1 pl-3 flex items-center justify-start gap-1" style="color:var(--ink)"><span>・${it.text}</span>${it.doneTag || ''}</div>`));
    });
    wrap.appendChild(group);
  });

  if (!wrap.children.length) wrap.appendChild(el(`<div class="text-[12px]" style="color:var(--ink-soft)">這天沒有排定的行程。</div>`));
  return wrap;
}

function weekStrip() {
  const wrap = el(`<div class="card rounded-xl p-5 mb-5"></div>`);
  const head = el(`<div class="flex items-center justify-between mb-3"></div>`);
  head.innerHTML = `<div class="text-[11px] font-mono tracking-widest" style="color:var(--ink-soft)">一週總覽 · WEEK AHEAD</div>`;
  const nav = el(`<div class="flex items-center gap-2"></div>`);
  const prev = el(`<button class="text-[12px] px-2 py-0.5 rounded border" style="border-color:var(--line)">‹ 上一週</button>`);
  const todayBtn = el(`<button class="text-[12px] px-2 py-0.5 rounded border font-medium" style="border-color:var(--ink);background:var(--paper-deep)">今天</button>`);
  const next = el(`<button class="text-[12px] px-2 py-0.5 rounded border" style="border-color:var(--line)">下一週 ›</button>`);

  const grid = el(`<div class="grid grid-cols-7 gap-2" id="weekGrid"></div>`);
  const detailWrap = el(`<div class="mt-4 pt-4 border-t" style="border-color:var(--line)" id="weekDetail"></div>`);

  const refresh = () => { fillWeekGrid(grid, refresh); fillWeekDetail(detailWrap); };

  prev.addEventListener('click', () => { state.weekOffset--; refresh(); });
  todayBtn.addEventListener('click', () => { state.weekOffset = 0; state.weekSelectedDate = state.todayISO; refresh(); });
  next.addEventListener('click', () => { state.weekOffset++; refresh(); });

  nav.append(prev, todayBtn, next);
  head.appendChild(nav);
  wrap.append(head, grid, detailWrap);
  refresh();
  return wrap;
}

function fillWeekGrid(grid, onRefresh) {
  grid.innerHTML = '';
  const sel = state.weekSelectedDate || state.todayISO;

  weekDates(state.weekOffset).forEach(d => {
    const isToday = d === state.todayISO;
    const isSel = d === sel;
    let pointHtml = '';
    let rangeArray = [];

    if (state.agentsEnabled.project) {
      state.projects.filter(p => !p.settled).forEach(p => {
        p.stages.forEach(s => {
          const startDate = s.date;
          const endDate = (s.type === 'range' && s.endDate) ? s.endDate : s.date;
          if (startDate && endDate && d >= startDate && d <= endDate) {
            if (s.type === 'range' && startDate !== endDate) {
              const isBoundary = d === startDate || d === endDate;
              rangeArray.push(`<div class="flex items-center justify-center shrink-0" title="「${p.name}」${s.name}">
                <svg width="7" height="7" viewBox="0 0 10 10" fill="none"><path d="M2.5 1.5 L8 5 L2.5 8.5 Z" ${isBoundary ? `fill="${p.color}"` : `stroke="${p.color}" stroke-width="1.4" fill="none"`}/></svg>
              </div>`);
            } else if (!pointHtml) {
              pointHtml = `<div class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${p.color}"></div>`;
            }
          }
        });
      });
    }

    if (!pointHtml) {
      if (countAgentItems('life', d)) pointHtml = `<div class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${state.theme.life}"></div>`;
      else if (countAgentItems('finance', d)) pointHtml = `<div class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${state.theme.finance}"></div>`;
    }

    const cell = el(`<button class="rounded-lg px-2 pt-2 pb-1.5 text-center transition-all relative overflow-hidden flex flex-col justify-between items-center" style="height:64px; background:${isSel ? 'var(--paper-deep)' : 'transparent'}; border:1.5px solid ${isSel ? 'var(--ink)' : (isToday ? 'var(--ink-soft)' : 'var(--line)')};">
      <div class="flex flex-col items-center">
        <div class="text-[10px] leading-none mb-1.5" style="color:var(--ink-soft)">${new Date(d + "T00:00:00").toLocaleDateString('zh-TW', { weekday: 'short' })}</div>
        <div class="text-[13px] font-display font-semibold leading-none">${fmt(d)}</div>
      </div>
      <div class="w-full flex items-center justify-center relative h-3.5">
        <div class="flex items-center justify-center h-full">${pointHtml}</div>
        <div class="absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-end gap-[1px] max-w-[70%] overflow-hidden">${rangeArray.slice(0, 3).join('')}</div>
      </div>
    </button>`);

    cell.addEventListener('click', () => { state.weekSelectedDate = d; onRefresh(); });
    grid.appendChild(cell);
  });
}

function fillWeekDetail(wrapEl) {
  const sel = state.weekSelectedDate || state.todayISO;
  wrapEl.innerHTML = `<div class="text-[12px] font-medium mb-2">${fmt(sel)} 的行程</div>`;
  wrapEl.appendChild(buildDayDetail(sel));
}

function agendaCard(dateISO, title) {
  const card = el(`<div class="card rounded-xl p-5 flex flex-col" style="height:${HOME_COL_H}px;"><div class="flex items-center justify-between mb-3"><div class="text-[13px] font-medium">${title}</div><span class="text-[11px] font-mono" style="color:var(--ink-soft)">${fmt(dateISO)}</span></div><div class="flex flex-col gap-4 overflow-y-auto scrollbar-thin flex-1" id="agenda-body"></div></div>`);
  const body = card.querySelector('#agenda-body');

  ROLE_IDS.filter(id => state.agentsEnabled[id]).forEach(roleId => {
    const color = state.theme[roleId];
    const group = el(`<div></div>`);
    group.innerHTML = `<div class="flex items-center gap-1.5 mb-1.5"><span class="w-1.5 h-1.5 rounded-full" style="background:${color}"></span><span class="text-[11px] font-mono tracking-widest" style="color:${color}">${ROLE_META[roleId].agendaTitle}（${state.nicknames[roleId]}）</span></div>`;
    const itemsWrap = el(`<div class="flex flex-col gap-1"></div>`);
    const isLife = roleId === "life";
    const arr = isLife ? state.personaEvents.filter(e => eventKind(e) === 'todo') : state.todos.filter(t => t.agent === roleId);
    const todos = arr.filter(t => t.date === dateISO);

    const placeholder = () => el(`<div class="text-[12px] pl-[22px] placeholder-row" style="color:var(--ink-soft)">沒有安排</div>`);
    if (!todos.length) itemsWrap.appendChild(placeholder());

    const buildRow = t => {
      const row = el(`<div class="flex items-center gap-2 group"></div>`);
      const cb = checkboxEl(t.done, checked => {
        t.done = checked;
        input.style.color = checked ? 'var(--ink-soft)' : 'var(--ink)';
        input.style.textDecoration = checked ? 'line-through' : 'none';
        saveState();
      });
      const input = el(`<input type="text" placeholder="輸入內容…" value="${String(t.text).replace(/"/g, '&quot;')}" class="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] text-[13px] outline-none py-0.5" style="color:${t.done ? 'var(--ink-soft)' : 'var(--ink)'};${t.done ? 'text-decoration:line-through;' : ''}"/>`);
      input.addEventListener('change', e => { t.text = e.target.value; saveState(); });
      const del = el(`<button class="text-[13px] leading-none opacity-0 group-hover:opacity-100 transition-opacity shrink-0 px-1" style="color:var(--ink-soft)">×</button>`);
      del.addEventListener('click', () => {
        if (isLife) state.personaEvents = state.personaEvents.filter(x => x.id !== t.id);
        else state.todos = state.todos.filter(x => x.id !== t.id);
        row.remove();
        saveState();
        if (!itemsWrap.querySelector('.group')) itemsWrap.appendChild(placeholder());
      });
      row.append(cb, input, del);
      return row;
    };

    todos.forEach(t => itemsWrap.appendChild(buildRow(t)));
    group.appendChild(itemsWrap);

    const addBtn = el(`<button class="text-[11px] pl-[22px] mt-1" style="color:${color}">＋ 新增</button>`);
    addBtn.addEventListener('click', () => {
      const t = { id: uid(), text: "", done: false, date: dateISO };
      if (!isLife) t.agent = roleId; else t.kind = "todo";
      if (isLife) state.personaEvents.push(t); else state.todos.push(t);
      const ph = itemsWrap.querySelector('.placeholder-row');
      if (ph) ph.remove();
      const row = buildRow(t);
      itemsWrap.appendChild(row);
      saveState();
      requestAnimationFrame(() => row.querySelector('input').focus());
    });
    group.appendChild(addBtn);
    body.appendChild(group);
  });
  return card;
}

function overdueCard() {
  const card = el(`<div class="card rounded-xl p-5 flex flex-col" style="height:${HOME_COL_H}px;"><div class="flex items-center justify-between mb-1"><div class="text-[13px] font-medium">累積未完成事項</div><span class="text-[11px] font-mono" style="color:var(--ink-soft)">OVERDUE</span></div><p class="text-[11px] mb-2" style="color:var(--ink-soft)">今日未完成的事項，過了午夜會自動移入這裡</p><div class="flex flex-col gap-4 overflow-y-auto scrollbar-thin flex-1" id="overdueBody"></div></div>`);
  const body = card.querySelector('#overdueBody');

  ROLE_IDS.filter(id => state.agentsEnabled[id]).forEach(roleId => {
    const color = state.theme[roleId];
    const group = el(`<div></div>`);
    group.innerHTML = `<div class="flex items-center gap-1.5 mb-1.5"><span class="w-1.5 h-1.5 rounded-full" style="background:${color}"></span><span class="text-[11px] font-mono tracking-widest" style="color:${color}">${ROLE_META[roleId].agendaTitle}（${state.nicknames[roleId]}）</span></div>`;
    const itemsWrap = el(`<div class="flex flex-col gap-1"></div>`);
    const isLife = roleId === "life";
    const arr = isLife ? state.personaEvents.filter(e => eventKind(e) === 'todo') : state.todos.filter(t => t.agent === roleId);
    const items = arr.filter(t => t.date < state.todayISO && !t.done);

    const placeholder = () => el(`<div class="text-[12px] pl-[22px] placeholder-row" style="color:var(--ink-soft)">沒有累積未完成事項</div>`);
    if (!items.length) itemsWrap.appendChild(placeholder());

    const buildRow = t => {
      const row = el(`<div class="flex items-center gap-2 group"></div>`);
      const cb = checkboxEl(t.done, checked => {
        t.done = checked;
        if (checked) { row.remove(); if (!itemsWrap.querySelector('.group')) itemsWrap.appendChild(placeholder()); }
        saveState();
      });
      const input = el(`<input type="text" value="${String(t.text).replace(/"/g, '&quot;')}" class="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] text-[13px] outline-none py-0.5"/>`);
      input.addEventListener('change', e => { t.text = e.target.value; saveState(); });
      const dateTag = el(`<span class="text-[10px] font-mono shrink-0" style="color:var(--ink-soft)">${fmt(t.date)}</span>`);
      const del = el(`<button class="text-[13px] leading-none opacity-0 group-hover:opacity-100 transition-opacity shrink-0 px-1" style="color:var(--ink-soft)">×</button>`);
      del.addEventListener('click', () => {
        if (isLife) state.personaEvents = state.personaEvents.filter(x => x.id !== t.id);
        else state.todos = state.todos.filter(x => x.id !== t.id);
        row.remove();
        saveState();
        if (!itemsWrap.querySelector('.group')) itemsWrap.appendChild(placeholder());
      });
      row.append(cb, input, dateTag, del);
      return row;
    };

    items.forEach(t => itemsWrap.appendChild(buildRow(t)));
    group.appendChild(itemsWrap);
    body.appendChild(group);
  });
  return card;
}

export function renderToday(onNavigateProject, onCommit) {
  state.weekOffset = 0;
  state.weekSelectedDate = state.todayISO;

  const wrap = el(`<div></div>`);
  const hasTemplateData = state.projects.some(p => ['p1', 'p2'].includes(p.id));

  const headerRow = el(`<div class="flex items-start justify-between gap-6 mb-6 flex-wrap"></div>`);
  const left = el(`<div class="max-w-[380px] shrink-0"></div>`);
  left.innerHTML = `<div class="text-[11px] font-mono tracking-[0.2em] mb-1.5" style="color:var(--ink-soft)">MORNING BRIEF</div>
    <h1 class="font-display font-bold text-[30px] leading-tight">Today’s Scope</h1>
    <p class="text-[13px] mt-1.5" style="color:var(--ink-soft)">${new Date(state.todayISO + "T00:00:00").toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</p>
    <p class="text-[12px] mt-3 mb-2" style="color:var(--ink-soft)">夥伴們正在城市裡巡邏，點一下看看他們想說什麼，也可以直接快速新增事項。</p>
    ${hasTemplateData ? `<button id="btnClearTemplate" class="mt-2 text-[11px] px-2.5 py-1 rounded-md border text-red-600 border-red-200 hover:bg-red-50 transition-colors flex items-center gap-1 font-medium">🗑️ 一鍵清除預設模板資料</button>` : ''}`;

  const btnClear = left.querySelector('#btnClearTemplate');
  if (btnClear) btnClear.addEventListener('click', () => clearDefaultTemplateData(onCommit));

  const scene = el(`<div id="mascotScene" class="scene-box flex-1 min-w-[280px] h-[180px] relative overflow-hidden">${citySkylineSVG()}</div>`);
  headerRow.append(left, scene);
  wrap.appendChild(headerRow);
  wrap.appendChild(weekStrip());

  const grid = el(`<div class="grid grid-cols-3 gap-5 mb-6"></div>`);
  grid.append(agendaCard(state.todayISO, "今日待辦"), agendaCard(addDays(state.todayISO, 1), "明日預備"), overdueCard());
  wrap.appendChild(grid);

  const strip = el(`<div class="mt-6"><div class="text-[13px] font-medium mb-3">專案管線一覽</div></div>`);
  const listCard = el(`<div class="card rounded-xl overflow-hidden"></div>`);
  listCard.appendChild(el(`<div class="flex items-center justify-between px-4 py-2.5 text-[11px] font-mono tracking-widest" style="color:var(--ink-soft);background:var(--paper-deep);"><span>專案名稱</span><span>目前進程</span></div>`));

  state.projects.filter(p => !p.settled).forEach(p => {
    const status = p.stages.every(s => s.done) ? "已完成" : "進行中";
    const sc = status === "已完成" ? "var(--sage)" : "var(--clay)";
    const unfinishedStage = (p.stages && p.stages.length) ? (p.stages.find(s => !s.done) || p.stages[p.stages.length - 1]) : null;
    const doneCount = (p.stages && p.stages.length) ? p.stages.filter(s => s.done).length : 0;
    const progressPercent = (doneCount / ((p.stages && p.stages.length) || 1)) * 100;
    const d = diffDays(state.todayISO, p.constructionDate);

    const row = el(`<button class="w-full flex items-center justify-between gap-4 px-4 py-3.5 text-left border-b last:border-b-0 hover:bg-[color:var(--paper-deep)] transition-colors" style="border-color:var(--line);">
      <div class="flex items-center gap-3 min-w-0">
        <span class="w-2 h-2 rounded-full shrink-0" style="background:${p.color}"></span>
        <span class="tag shrink-0" style="border-color:${sc};color:${sc}">${status}</span>
        <span class="font-display font-medium text-[14px] truncate">${p.name}</span>
      </div>
      <div class="flex items-center gap-4 shrink-0">
        <span class="text-[12px] hidden sm:inline font-medium" style="color:var(--ink-soft)">${unfinishedStage ? unfinishedStage.name : '—'}</span>
        <div class="w-24 h-1.5 rounded-full hidden md:block" style="background:var(--paper-deep)"><div class="h-1.5 rounded-full" style="width:${progressPercent}%;background:${p.color}"></div></div>
        <span class="text-[11px] font-mono w-12 text-right" style="color:var(--ink-soft)">${d >= 0 ? `D-${d}` : `D+${-d}`}</span>
      </div>
    </button>`);
    row.addEventListener('click', () => { if (onNavigateProject) onNavigateProject(p.id); });
    listCard.appendChild(row);
  });

  strip.appendChild(listCard);
  wrap.appendChild(strip);
  return wrap;
}
