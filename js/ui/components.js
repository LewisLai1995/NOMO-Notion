import { state, latestPeriod, nextBiweeklyDate, lastReviewDateLabel } from '../state.js';
import { el, hexToRgba, contrastText, ROLE_META, ROLE_IDS, fmt, diffDays, uid } from '../utils.js';
import { saveState } from '../firebase.js';

export function checkboxEl(checked, onToggle) {
  const btn = el(`<button type="button" class="ck ${checked ? 'done' : ''}"><svg viewBox="0 0 16 16" width="10" height="10"><path d="M3 8.5 L6.5 12 L13 4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`);
  btn.addEventListener('click', e => {
    e.stopPropagation();
    checked = !checked;
    btn.classList.toggle('done', checked);
    onToggle(checked, btn);
  });
  return btn;
}

export function openModal(innerEl, onDismiss, lockBackdrop) {
  closeModal();
  const overlay = el(`<div id="modalOverlay" class="fixed inset-0 z-50 flex items-center justify-center p-6" style="background:rgba(43,42,40,0.45);"></div>`);
  const box = el(`<div class="bg-white rounded-2xl p-6 w-full max-w-[500px] max-h-[85vh] overflow-y-auto scrollbar-thin fade-in" style="box-shadow:0 4px 16px rgba(43,42,40,0.06);border:1px solid var(--line);"></div>`);
  box.appendChild(innerEl);
  overlay.appendChild(box);
  if (!lockBackdrop) {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) {
        closeModal();
        if (onDismiss) onDismiss();
      }
    });
  }
  document.body.appendChild(overlay);
}

export function closeModal() {
  const o = document.getElementById('modalOverlay');
  if (o) o.remove();
}

export function promptModal(title, fields, onSubmit) {
  const wrap = el(`<div></div>`);
  wrap.appendChild(el(`<div class="font-display font-bold text-[17px] mb-4">${title}</div>`));
  const inputs = {};
  fields.forEach(f => {
    const row = el(`<label class="text-[12px] block mb-3" style="color:var(--ink-soft)">${f.label}<input type="${f.type || 'text'}" value="${String(f.value || '').replace(/"/g, '&quot;')}" placeholder="${f.placeholder || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>`);
    inputs[f.key] = row.querySelector('input');
    wrap.appendChild(row);
  });
  const footer = el(`<div class="flex justify-end gap-2 mt-2"><button id="pmCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button><button id="pmOk" class="text-[13px] px-4 py-2 rounded-lg" style="background:var(--ink);color:#fff">確認</button></div>`);
  wrap.appendChild(footer);
  footer.querySelector('#pmCancel').addEventListener('click', closeModal);
  const submit = () => {
    const values = {};
    fields.forEach(f => values[f.key] = inputs[f.key].value.trim());
    closeModal();
    onSubmit(values);
  };
  footer.querySelector('#pmOk').addEventListener('click', submit);
  Object.values(inputs).forEach(inp => inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }));
  openModal(wrap);
  requestAnimationFrame(() => { const first = fields[0] && inputs[fields[0].key]; if (first) first.focus(); });
}

export function confirmModal(message, onConfirm, opts = {}) {
  const wrap = el(`<div></div>`);
  wrap.appendChild(el(`<div class="text-[14px] mb-5 leading-relaxed" style="color:var(--ink)">${message}</div>`));
  const footer = el(`<div class="flex justify-end gap-2">
    <button id="cmCancel" class="text-[13px] px-4 py-2 rounded-lg border hover:bg-gray-50" style="border-color:var(--line)">${opts.cancelLabel || '取消'}</button>
    <button id="cmOk" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${opts.color || 'var(--ink)'};color:#fff">${opts.okLabel || '確定'}</button>
  </div>`);
  wrap.appendChild(footer);
  footer.querySelector('#cmCancel').addEventListener('click', () => { closeModal(); if (opts.onCancel) opts.onCancel(); });
  footer.querySelector('#cmOk').addEventListener('click', () => { closeModal(); onConfirm(); });
  openModal(wrap);
}

export function alertModal(message) {
  const wrap = el(`<div></div>`);
  wrap.appendChild(el(`<div class="text-[14px] mb-5 leading-relaxed" style="color:var(--ink)">${message}</div>`));
  const footer = el(`<div class="flex justify-end"><button id="amOk" class="text-[13px] px-4 py-2 rounded-lg" style="background:var(--ink);color:#fff">知道了</button></div>`);
  wrap.appendChild(footer);
  footer.querySelector('#amOk').addEventListener('click', closeModal);
  openModal(wrap);
}

export function pageHead(eyebrow, title, sub, color = 'var(--ink)') {
  return `<div class="mb-8"><div class="text-[11px] font-mono tracking-[0.2em] mb-1.5" style="color:${color === 'var(--ink)' ? 'var(--ink-soft)' : color}">${eyebrow}</div>
  <h1 class="font-display font-bold text-[30px]" style="color:${color}">${title}</h1>${sub ? `<p class="text-[13px] mt-1.5" style="color:var(--ink-soft)">${sub}</p>` : ''}</div>`;
}

// ============================================================
// 🪨 ZEN PEBBLE MASCOT SYSTEM
// ============================================================
export const PEBBLE_SVG = {
  architect: () => `<path d="M 12 18 C 12 12, 38 12, 38 18 L 42 38 C 42 43, 36 45, 25 45 C 14 45, 8 43, 8 38 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 14 14 L 36 14 C 36 14, 38 18, 25 18 Z M 10 18 H 40" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>
    <circle cx="18" cy="28" r="2.2" fill="currentColor"/><circle cx="18.6" cy="27.4" r="0.7" fill="#FFF"/>
    <circle cx="32" cy="28" r="2.2" fill="currentColor"/><circle cx="32.6" cy="27.4" r="0.7" fill="#FFF"/>
    <path d="M 22 35 H 28" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  sprout: () => `<path d="M 25 14 C 36 14, 45 22, 45 32 C 45 42, 36 45, 25 45 C 14 45, 5 42, 5 32 C 5 22, 14 14, 25 14 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 25 14 Q 22 7 17 9 M 25 14 Q 28 6 33 8 M 25 14 V 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <circle cx="17" cy="28" r="2.5" fill="currentColor"/><circle cx="17.8" cy="27.2" r="0.8" fill="#FFF"/>
    <circle cx="33" cy="28" r="2.5" fill="currentColor"/><circle cx="33.8" cy="27.2" r="0.8" fill="#FFF"/>
    <path d="M 21 34 Q 25 37 29 34" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  stacked: () => `<path d="M 25 22 C 38 22, 44 28, 44 36 C 44 43, 36 45, 25 45 C 14 45, 6 43, 6 36 C 6 28, 12 22, 25 22 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="25" cy="14" r="8" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
    <circle cx="22" cy="13" r="1.5" fill="currentColor"/><circle cx="28" cy="13" r="1.5" fill="currentColor"/>
    <path d="M 23 17 Q 25 18.5 27 17" stroke="currentColor" stroke-width="1.4" fill="none"/>
    <circle cx="18" cy="33" r="2" fill="currentColor"/><circle cx="32" cy="33" r="2" fill="currentColor"/>
    <path d="M 22 38 Q 25 40 28 38" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/>`,
  catear: () => `<g transform="rotate(8 25 25)">
    <path d="M 16 12 L 20 18 C 22 16, 28 16, 30 18 L 34 12 C 42 18, 43 32, 40 40 C 36 46, 14 46, 10 40 C 7 32, 8 18, 16 12 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="19" cy="27" r="2.2" fill="currentColor"/><circle cx="31" cy="27" r="2.2" fill="currentColor"/>
    <path d="M 22 34 Q 25 36 28 34" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>`,
  shiba: () => `<path d="M 25 16 C 40 16, 47 24, 47 33 C 47 42, 38 44, 25 44 C 12 44, 3 42, 3 33 C 3 24, 10 16, 25 16 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2.2"/>
    <path d="M 15 22 H 19 M 31 22 H 35" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="17" cy="28" r="2.2" fill="currentColor"/><circle cx="33" cy="28" r="2.2" fill="currentColor"/>
    <ellipse cx="25" cy="32" rx="2" ry="1.3" fill="currentColor"/>
    <path d="M 22 36 Q 25 38 28 36" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/>`,
  scholar: () => `<path d="M 25 6 C 33 6, 38 18, 38 34 C 38 43, 33 46, 25 46 C 17 46, 12 43, 12 34 C 12 18, 17 6, 25 6 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="18" cy="24" r="5" stroke="currentColor" stroke-width="1.5" fill="none"/>
    <circle cx="32" cy="24" r="5" stroke="currentColor" stroke-width="1.5" fill="none"/>
    <line x1="23" y1="24" x2="27" y2="24" stroke="currentColor" stroke-width="1.5"/>
    <circle cx="18" cy="24" r="1.8" fill="currentColor"/><circle cx="32" cy="24" r="1.8" fill="currentColor"/>
    <path d="M 22 35 L 25 38 L 28 35" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
};

export const PEBBLE_SIZE = { architect:[48,48], sprout:[44,44], stacked:[44,44], catear:[50,50], shiba:[48,44], scholar:[40,48] };
export const ANIMAL_LABEL = { architect:"工程方角石", sprout:"萌芽圓胖石", stacked:"財富疊疊石", catear:"靈感貓耳石", shiba:"長平柴犬石", scholar:"學者眼鏡石" };

export function nomoBlobSVG(variant, w, h) {
  const size = PEBBLE_SIZE[variant] || [44, 44];
  w = w || size[0];
  h = h || size[1];
  return `<svg width="${w}" height="${h}" viewBox="0 0 50 47.5" preserveAspectRatio="none" fill="none">${(PEBBLE_SVG[variant] || PEBBLE_SVG.sprout)()}</svg>`;
}

export function roleSVG(roleId, color, w, h) {
  const key = state.roles[roleId] || 'sprout';
  return `<span style="color:${color};display:inline-flex;">${nomoBlobSVG(key, w, h)}</span>`;
}

export function roleMsgPage(roleId) {
  if (roleId === "project") { const n = state.projects.filter(p => !p.settled).length; return `目前手上有 ${n} 個進行中的專案，記得盯緊發包與時程進度喔！`; }
  if (roleId === "life") { const n = state.personaEvents.filter(e => (e.kind || 'todo') === 'schedule' && e.date.slice(0, 7) === state.personaCalMonth).length; return `這個月已經安排了 ${n} 筆行程，點日曆上的日期就能直接新增行程或待辦喔！`; }
  if (roleId === "finance") { const last = lastReviewDateLabel(); return last ? `上次盤點在 ${fmt(last)}，別忘了每半個月回來記一次帳喔！` : '還沒有任何盤點紀錄，點進去開始第一次盤點吧！'; }
  if (roleId === "vendor") { const n = (state.vendors || []).length; return `資料庫目前收錄了 ${n} 家合作廠商，隨時可以點選查看歷史詢價紀錄！`; }
}

export function agentPageHeader(roleId, eyebrow, title) {
  const color = state.theme[roleId];
  const nick = state.nicknames[roleId];
  const row = el(`<div class="flex items-start justify-between gap-6 mb-8 flex-wrap"></div>`);
  const left = el(`<div class="max-w-[380px]"></div>`);
  left.innerHTML = `<div class="text-[11px] font-mono tracking-[0.2em] mb-1.5" style="color:${color}">${eyebrow}</div><h1 class="font-display font-bold text-[30px]" style="color:${color}">${title}</h1>`;
  const bubble = el(`<div class="card rounded-2xl p-4 flex items-center gap-3 max-w-[360px]" style="background:${hexToRgba(color, 0.07)};">
    <div class="shrink-0 rounded-full w-16 h-16 flex items-center justify-center overflow-hidden" style="background:${hexToRgba(color, 0.16)};">${roleSVG(roleId, color, 46, 42)}</div>
    <div class="text-[12px] leading-relaxed"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:${color}">${ROLE_META[roleId].label} · ${nick}</div>${roleMsgPage(roleId)}</div></div>`);
  row.append(left, bubble);
  return row;
}
