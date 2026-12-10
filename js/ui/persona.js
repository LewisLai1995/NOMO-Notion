import { state } from '../state.js';
import { el, addDays, fmt, eventKind, hexToRgba, contrastText, ROLE_META, uid, generateRecurringDates, todayISO } from '../utils.js';
import { saveState } from '../firebase.js';
import { checkboxEl, agentPageHeader } from './components.js';
import { isGoogleCalendarConnected, syncEventToGoogleCalendar, deleteGoogleCalendarEvent, syncGoogleCalendarBothWays } from '../integrations.js';

function upcoming10Strip(onRefreshDay) {
  const color = state.theme.life;
  const days = [...Array(10)].map((_, i) => addDays(state.todayISO, i)).filter(d => state.personaEvents.some(e => e.date === d));
  const wrap = el(`<div class="mb-5"><div class="text-[11px] font-mono tracking-widest mb-2" style="color:var(--ink-soft)">近 10 天速覽 · UPCOMING</div></div>`);
  if (!days.length) {
    wrap.appendChild(el(`<div class="text-[12px]" style="color:var(--ink-soft)">未來 10 天內還沒有安排行程。</div>`));
    return wrap;
  }
  const row = el(`<div class="flex gap-3 overflow-x-auto pb-1 scrollbar-thin"></div>`);
  days.forEach(d => {
    const evts = state.personaEvents.filter(e => e.date === d);
    const card = el(`<button class="rounded-lg p-3 text-left shrink-0 w-40" style="border:1.4px solid ${hexToRgba(color, 0.4)};background:${hexToRgba(color, 0.05)}">
      <div class="text-[11px] font-mono mb-1" style="color:${color}">${fmt(d)}</div>
      ${evts.slice(0, 2).map(e => `<div class="text-[12px] truncate">${e.text || '（未命名）'}</div>`).join('')}${evts.length > 2 ? `<div class="text-[10px] mt-0.5" style="color:var(--ink-soft)">+${evts.length - 2} 筆</div>` : ''}</button>`);
    card.addEventListener('click', () => { state.personaSelectedDate = d; if (onRefreshDay) onRefreshDay(); });
    row.appendChild(card);
  });
  wrap.appendChild(row);
  return wrap;
}

function personaMonthCalendar(onCommit) {
  const [y, mo] = state.personaCalMonth.split('-').map(Number);
  const first = new Date(y, mo - 1, 1);
  const startWeekday = first.getDay();
  const daysInMonth = new Date(y, mo, 0).getDate();
  const color = state.theme.life;

  const counts = {};
  state.personaEvents.forEach(e => counts[e.date] = (counts[e.date] || 0) + 1);

  const wrap = el(`<div class="card rounded-xl p-5 mb-5"></div>`);
  const head = el(`<div class="flex items-center justify-between mb-3"><div class="text-[13px] font-medium">日常行事曆</div></div>`);
  const nav = el(`<div class="flex items-center gap-2"></div>`);
  const prev = el(`<button class="text-[12px] px-2 py-1 rounded border hover:bg-gray-100" style="border-color:var(--line)">‹</button>`);
  const label = el(`<span class="text-[12px] font-mono w-16 text-center font-bold">${y}/${String(mo).padStart(2, '0')}</span>`);
  const next = el(`<button class="text-[12px] px-2 py-1 rounded border hover:bg-gray-100" style="border-color:var(--line)">›</button>`);
  const todayBtn = el(`<button class="text-[12px] px-2.5 py-1 rounded border font-medium hover:bg-[color:var(--paper-deep)]" style="border-color:var(--ink);background:#fff;color:var(--ink)">今天</button>`);

  prev.addEventListener('click', () => { const d = new Date(y, mo - 2, 1); state.personaCalMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; if (onCommit) onCommit(false); });
  next.addEventListener('click', () => { const d = new Date(y, mo, 1); state.personaCalMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; if (onCommit) onCommit(false); });
  todayBtn.addEventListener('click', () => {
    const now = new Date();
    state.personaCalMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    state.personaSelectedDate = state.todayISO;
    if (onCommit) onCommit(false);
  });

  nav.append(prev, label, next, todayBtn);
  head.appendChild(nav);
  wrap.appendChild(head);

  const grid = el(`<div class="grid grid-cols-7 gap-1" id="personaGrid"></div>`);
  ["日","一","二","三","四","五","六"].forEach(w => grid.appendChild(el(`<div class="text-[9px] text-center pb-1" style="color:var(--ink-soft)">${w}</div>`)));
  for (let i = 0; i < startWeekday; i++) grid.appendChild(el(`<div></div>`));

  const dayWrap = el(`<div class="mt-4 pt-4 border-t" style="border-color:var(--line)" id="personaDayWrap"></div>`);

  const refreshDayWrap = () => {
    const dateISO = state.personaSelectedDate || state.todayISO;
    dayWrap.innerHTML = `<div class="text-[12px] font-medium mb-2">${fmt(dateISO)} 的預定行程</div>`;
    const schedList = el(`<div class="flex flex-col gap-1 mb-3"></div>`);
    const schedEvents = state.personaEvents.filter(e => e.date === dateISO && eventKind(e) === 'schedule');

    if (!schedEvents.length) schedList.appendChild(el(`<div class="text-[12px]" style="color:var(--ink-soft)">這天還沒有安排行程。</div>`));
    else {
      schedEvents.forEach(t => {
        const row = el(`<div class="flex items-center gap-2 group"><span class="flex-1 text-[13px]" style="color:var(--ink)">・${t.text || '（未命名）'}</span><button class="text-[13px] leading-none opacity-0 group-hover:opacity-100 transition-opacity shrink-0 px-1" style="color:var(--ink-soft)">×</button></div>`);
        row.querySelector('button').addEventListener('click', async () => {
          if (t.googleEventId) await deleteGoogleCalendarEvent(t.googleEventId);
          state.personaEvents = state.personaEvents.filter(x => x.id !== t.id);
          if (onCommit) onCommit();
        });
        schedList.appendChild(row);
      });
    }
    dayWrap.appendChild(schedList);

    const defaultEndISO = addDays(dateISO, 90);
    const schedAddRow = el(`<div class="flex flex-col gap-2 pt-2 border-t" style="border-color:var(--line)">
      <div class="flex gap-1.5">
        <input id="newEvt" type="text" placeholder="新增 ${fmt(dateISO)} 行程（時間/地點）…" class="flex-1 text-[13px] border rounded-lg px-3 py-1.5" style="border-color:var(--line)"/>
        <button id="newEvtAdd" class="text-[12px] px-3.5 rounded-lg font-medium shrink-0" style="background:${color};color:${contrastText(color)}">＋</button>
      </div>
      <div class="flex items-center gap-2 text-[11px] flex-wrap" style="color:var(--ink-soft)">
        <span>重複週期：</span>
        <select id="evtRecurrence" class="text-[11px] border rounded px-2 py-1 bg-white outline-none" style="border-color:var(--line)">
          <option value="none" selected>單次事件（不重複）</option>
          <option value="daily">每天重複</option>
          <option value="weekly">每週重複 (同星期)</option>
          <option value="biweekly">每兩週重複</option>
          <option value="monthly">每月重複 (同日期)</option>
        </select>
        <div id="untilWrap" class="hidden items-center gap-1"><span>重複至：</span><input id="evtUntilDate" type="date" value="${defaultEndISO}" class="text-[11px] border rounded px-1.5 py-0.5 bg-white" style="border-color:var(--line)"/></div>
      </div>
    </div>`);

    const recSelect = schedAddRow.querySelector('#evtRecurrence');
    const untilWrap = schedAddRow.querySelector('#untilWrap');
    recSelect.addEventListener('change', () => {
      untilWrap.classList.toggle('hidden', recSelect.value === 'none');
      untilWrap.classList.toggle('flex', recSelect.value !== 'none');
    });

    const submitSched = async () => {
      const v = schedAddRow.querySelector('#newEvt').value.trim();
      if (!v) return;
      const targetDates = generateRecurringDates(dateISO, recSelect.value, schedAddRow.querySelector('#evtUntilDate').value);
      for (const d of targetDates) {
        let gEventId = isGoogleCalendarConnected() ? await syncEventToGoogleCalendar(v, d) : null;
        state.personaEvents.push({ id: uid(), text: v, done: false, date: d, kind: "schedule", recurrence: recSelect.value !== 'none' ? recSelect.value : null, googleEventId: gEventId });
      }
      if (onCommit) onCommit();
    };

    schedAddRow.querySelector('#newEvtAdd').addEventListener('click', submitSched);
    schedAddRow.querySelector('#newEvt').addEventListener('keydown', e => { if (e.key === 'Enter') submitSched(); });
    dayWrap.appendChild(schedAddRow);
  };

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const n = counts[iso] || 0;
    const isToday = iso === state.todayISO;
    const isSel = iso === state.personaSelectedDate;
    const cell = el(`<button class="cal-cell rounded-md flex flex-col items-center justify-center cursor-pointer" data-date="${iso}" style="border:1.4px solid ${isSel ? color : (isToday ? 'var(--ink)' : 'var(--line)')}; background:${isSel ? hexToRgba(color, 0.14) : (n ? hexToRgba(color, 0.06) : 'transparent')};"><span>${d}</span>${n ? `<span class="w-1 h-1 rounded-full mt-0.5" style="background:${color}"></span>` : ''}</button>`);
    cell.addEventListener('click', () => {
      state.personaSelectedDate = iso;
      grid.querySelectorAll('[data-date]').forEach(c => {
        const cIso = c.dataset.date;
        c.style.borderColor = cIso === state.todayISO ? 'var(--ink)' : 'var(--line)';
        c.style.background = counts[cIso] > 0 ? hexToRgba(color, 0.06) : 'transparent';
      });
      cell.style.borderColor = color;
      cell.style.background = hexToRgba(color, 0.14);
      const ptDateInput = document.querySelector('#personaTodoCard #ptDate');
      if (ptDateInput) ptDateInput.value = iso;
      refreshDayWrap();
    });
    grid.appendChild(cell);
  }

  wrap.append(grid, dayWrap);
  wrap._refreshDayWrap = refreshDayWrap;
  refreshDayWrap();
  return wrap;
}

function personaTodoCard() {
  const color = state.theme.life;
  const card = el(`<div class="card rounded-xl p-5 flex flex-col" id="personaTodoCard" style="height:440px;"><div class="text-[13px] font-medium mb-3">${ROLE_META.life.agendaTitle}（${state.nicknames.life}）· 可指定任意日期</div><div class="flex flex-col gap-1.5 overflow-y-auto scrollbar-thin flex-1" id="personaTodoBody"></div></div>`);
  const body = card.querySelector('#personaTodoBody');
  const placeholder = () => el(`<div class="text-[12px] placeholder-row" style="color:var(--ink-soft)">尚未新增日常待辦事項</div>`);

  const buildRow = t => {
    const row = el(`<div class="flex items-center gap-2 group"></div>`);
    const cb = checkboxEl(t.done, checked => { t.done = checked; input.style.color = checked ? 'var(--ink-soft)' : 'var(--ink)'; input.style.textDecoration = checked ? 'line-through' : 'none'; saveState(); });
    const dateTag = el(`<span class="text-[10px] font-mono shrink-0" style="color:var(--ink-soft)">${fmt(t.date)}</span>`);
    const input = el(`<input type="text" value="${String(t.text).replace(/"/g, '&quot;')}" class="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] text-[13px] outline-none py-0.5" style="color:${t.done ? 'var(--ink-soft)' : 'var(--ink)'};${t.done ? 'text-decoration:line-through;' : ''}"/>`);
    input.addEventListener('change', e => { t.text = e.target.value; saveState(); });
    const del = el(`<button class="text-[13px] leading-none opacity-0 group-hover:opacity-100 transition-opacity shrink-0 px-1" style="color:var(--ink-soft)">×</button>`);
    del.addEventListener('click', () => { state.personaEvents = state.personaEvents.filter(x => x.id !== t.id); row.remove(); saveState(); if (!body.querySelector('.group')) body.appendChild(placeholder()); });
    row.append(cb, dateTag, input, del);
    return row;
  };

  const items = state.personaEvents.filter(e => eventKind(e) === 'todo').sort((a, b) => a.date.localeCompare(b.date));
  if (!items.length) body.appendChild(placeholder());
  items.forEach(t => body.appendChild(buildRow(t)));

  const addRow = el(`<div class="flex flex-wrap gap-2 items-center pt-2 mt-2 border-t" style="border-color:var(--line)">
    <input id="ptDate" type="date" value="${todayISO()}" class="text-[12px] border rounded px-2 py-1.5" style="border-color:var(--line)"/>
    <input id="ptText" type="text" placeholder="輸入待辦內容…" class="flex-1 text-[13px] border rounded-lg px-3 py-2 min-w-[120px]" style="border-color:var(--line)"/>
    <button id="ptAdd" class="text-[12px] px-3 py-1.5 rounded" style="background:${color};color:${contrastText(color)}">＋ 新增</button></div>`);

  const submit = () => {
    const d = addRow.querySelector('#ptDate').value || state.todayISO;
    const v = addRow.querySelector('#ptText').value.trim();
    if (!v) return;
    const t = { id: uid(), text: v, done: false, date: d, kind: "todo" };
    state.personaEvents.push(t);
    const ph = body.querySelector('.placeholder-row'); if (ph) ph.remove();
    body.appendChild(buildRow(t));
    addRow.querySelector('#ptText').value = '';
    saveState();
  };
  addRow.querySelector('#ptAdd').addEventListener('click', submit);
  addRow.querySelector('#ptText').addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  card.appendChild(addRow);
  return card;
}

export function renderPersona(onCommit) {
  syncGoogleCalendarBothWays(onCommit);
  const wrap = el(`<div></div>`);
  wrap.appendChild(agentPageHeader('life', 'PERSONAL CALENDAR', '日常 Persona'));
  const cal = personaMonthCalendar(onCommit);
  wrap.appendChild(upcoming10Strip(() => { if (cal._refreshDayWrap) cal._refreshDayWrap(); }));
  const grid = el(`<div class="grid grid-cols-2 gap-5"></div>`);
  grid.append(cal, personaTodoCard());
  wrap.appendChild(grid);
  return wrap;
}
