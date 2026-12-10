import { state } from '../state.js';
import { el, hexToRgba, contrastText, PALETTE, PALETTE_NAMES, ROLE_META, ROLE_IDS } from '../utils.js';
import { pageHead, ANIMAL_LABEL, nomoBlobSVG, roleSVG, openModal, closeModal } from './components.js';
import { sendLineNotification } from '../integrations.js';

export function renderFellows(onCommit) {
  const wrap = el(`<div>${pageHead('AGENT HUB', '夥伴 Fellows', '自由指定 NOMO Blob 人格、暱稱與主題色，一切即時同步到全站')}</div>`);
  const grid = el(`<div class="grid grid-cols-3 gap-4"></div>`);
  const animalKeys = Object.keys(ANIMAL_LABEL);
  const totalAnimals = animalKeys.length;

  ROLE_IDS.forEach(roleId => {
    const color = state.theme[roleId] || (roleId === 'vendor' ? '#3B4A5A' : 'var(--ink)');
    const nick = state.nicknames[roleId];
    const enabled = state.agentsEnabled[roleId];

    const card = el(`<div class="card rounded-xl p-5 flex flex-col justify-between" style="opacity:${enabled ? 1 : 0.55}"></div>`);
    const top = el(`<div class="flex items-center justify-between mb-2"><div class="text-[11px] font-mono tracking-widest" style="color:var(--ink-soft)">${ROLE_META[roleId].label} · ${ROLE_META[roleId].desc}</div></div>`);
    const toggle = el(`<div class="toggle ${enabled ? 'on' : ''}"><div class="knob"></div></div>`);
    toggle.addEventListener('click', () => {
      state.agentsEnabled[roleId] = !state.agentsEnabled[roleId];
      if (!state.agentsEnabled[roleId] && state.route === ROLE_META[roleId].route) state.route = 'today';
      if (onCommit) onCommit();
    });
    top.appendChild(toggle);
    card.appendChild(top);

    card.appendChild(el(`<div class="w-20 h-20 mx-auto rounded-full flex items-center justify-center mb-2 overflow-hidden shadow-inner" style="background:${hexToRgba(color, 0.14)};">${roleSVG(roleId, color, 58, 53)}</div>`));

    const nickInput = el(`<input type="text" value="${nick}" class="w-full text-center font-display font-semibold text-[16px] border-b bg-transparent outline-none mb-3 pb-1" style="border-color:var(--line)"/>`);
    nickInput.addEventListener('change', e => { state.nicknames[roleId] = e.target.value.trim() || nick; if (onCommit) onCommit(); });
    card.appendChild(nickInput);

    const carouselBox = el(`<div class="mb-3">
      <div class="text-[10px] font-mono tracking-widest mb-1.5" style="color:var(--ink-soft)">選擇 NOMO BLOB 人格</div>
      <div class="relative flex items-center justify-between rounded-xl p-2 border overflow-hidden" style="border-color:var(--line); background:var(--paper-deep);">
        <button type="button" class="btn-prev-blob w-7 h-7 rounded-lg flex items-center justify-center bg-white shadow-sm hover:bg-gray-100 shrink-0 text-[12px] font-bold z-10" style="color:var(--ink)">‹</button>
        <div class="blob-banner-content flex flex-col items-center justify-center flex-1 px-2 py-1 select-none"></div>
        <button type="button" class="btn-next-blob w-7 h-7 rounded-lg flex items-center justify-center bg-white shadow-sm hover:bg-gray-100 shrink-0 text-[12px] font-bold z-10" style="color:var(--ink)">›</button>
      </div>
    </div>`);

    let currentIdx = Math.max(0, animalKeys.indexOf(state.roles[roleId] || 'sprout'));
    const bannerContent = carouselBox.querySelector('.blob-banner-content');
    const refreshBanner = () => {
      const activeKey = animalKeys[currentIdx];
      bannerContent.innerHTML = `<div class="flex items-center justify-center h-10 mb-1" style="color:${color}">${nomoBlobSVG(activeKey, 38, 34)}</div>
        <div class="text-[12px] font-medium leading-none mb-1" style="color:var(--ink)">${ANIMAL_LABEL[activeKey]}</div>
        <div class="text-[9px] font-mono tracking-widest" style="color:var(--ink-soft)">${currentIdx + 1} / ${totalAnimals}</div>`;
    };

    carouselBox.querySelector('.btn-prev-blob').addEventListener('click', () => {
      currentIdx = (currentIdx - 1 + totalAnimals) % totalAnimals;
      state.roles[roleId] = animalKeys[currentIdx];
      refreshBanner();
      if (onCommit) onCommit();
    });
    carouselBox.querySelector('.btn-next-blob').addEventListener('click', () => {
      currentIdx = (currentIdx + 1) % totalAnimals;
      state.roles[roleId] = animalKeys[currentIdx];
      refreshBanner();
      if (onCommit) onCommit();
    });

    refreshBanner();
    card.appendChild(carouselBox);

    const colorRow = el(`<div><div class="text-[10px] font-mono tracking-widest mb-1.5" style="color:var(--ink-soft)">主題色</div><div class="grid grid-cols-6 gap-1.5" id="swGrid"></div></div>`);
    const swGrid = colorRow.querySelector('#swGrid');
    PALETTE.forEach(hex => {
      const sw = el(`<div class="swatch ${color.toLowerCase() === hex.toLowerCase() ? 'sel' : ''}" style="background:${hex};" title="${PALETTE_NAMES[hex]}"></div>`);
      sw.addEventListener('click', () => { state.theme[roleId] = hex; if (onCommit) onCommit(); });
      swGrid.appendChild(sw);
    });
    card.appendChild(colorRow);
    grid.appendChild(card);
  });

  wrap.appendChild(grid);
  return wrap;
}

export function openLineTokenModal(onCommit) {
  const lineConfig = state.integrations.find(it => it.id === 'line');
  if (!lineConfig.notifySettings) lineConfig.notifySettings = {};
  const ns = lineConfig.notifySettings;

  const nickProject = (state.nicknames && state.nicknames.project) || "坦坦";
  const nickLife = (state.nicknames && state.nicknames.life) || "露米";
  const nickFinance = (state.nicknames && state.nicknames.finance) || "諾米";

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-3" style="color:var(--ink)">LINE 通知偏好與連動設定</div>
    <div class="flex border-b mb-4" style="border-color:var(--line)">
      <button type="button" id="tabBtnNotify" class="px-4 py-2 text-[13px] font-medium border-b-2 -mb-px" style="border-color:var(--ink); color:var(--ink)">🔔 提醒項目設定</button>
      <button type="button" id="tabBtnApi" class="px-4 py-2 text-[13px] font-medium border-b-2 border-transparent -mb-px" style="color:var(--ink-soft)">🔑 Messaging API 金鑰</button>
    </div>

    <div id="tabContentNotify" class="space-y-3 py-1">
      <div class="card rounded-xl border p-3.5 space-y-2" style="border-color:var(--line)">
        <div class="text-[13px] font-bold">🏗️ 專案 · ${nickProject}</div>
        <div class="flex items-center gap-2 text-[12px]">
          <input type="checkbox" id="chkProjStage" ${ns.projectStageReminder !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-amber-600"/>
          <span>時程節點於 <select id="selProjDays" class="border rounded px-1.5 py-0.5 bg-white font-mono">${[1,2,3,5].map(d => `<option value="${d}" ${(ns.projectDaysBefore || 3) == d ? 'selected' : ''}>${d}</option>`).join('')}</select> 天前通知</span>
        </div>
        <label class="flex items-center gap-2 text-[12px]"><input type="checkbox" id="chkProjCreated" ${ns.projectCreatedNotify !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-amber-600"/><span>專案建立時發送通知</span></label>
        <label class="flex items-center gap-2 text-[12px]"><input type="checkbox" id="chkProjSettled" ${ns.projectSettledNotify !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-amber-600"/><span>專案結案時傳送累積數據</span></label>
      </div>

      <div class="card rounded-xl border p-3.5 space-y-2" style="border-color:var(--line)">
        <div class="text-[13px] font-bold">🌿 生活 · ${nickLife}</div>
        <div class="flex items-center gap-2 text-[12px]">
          <input type="checkbox" id="chkLifeSchedule" ${ns.lifeScheduleReminder !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-teal-600"/>
          <span>行程開始前 <select id="selLifeDays" class="border rounded px-1.5 py-0.5 bg-white font-mono"><option value="0" ${ns.lifeDaysBefore == 0 ? 'selected' : ''}>當天早晨</option><option value="1" ${(ns.lifeDaysBefore ?? 1) == 1 ? 'selected' : ''}>1 天</option><option value="2" ${ns.lifeDaysBefore == 2 ? 'selected' : ''}>2 天</option></select> 發送通知</span>
        </div>
        <label class="flex items-center gap-2 text-[12px]"><input type="checkbox" id="chkLifeTodo" ${ns.lifeTodoReminder !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-teal-600"/><span>每日推播當天未完成待辦</span></label>
      </div>

      <div class="card rounded-xl border p-3.5 space-y-2" style="border-color:var(--line)">
        <div class="text-[13px] font-bold">💰 資產 · ${nickFinance}</div>
        <div class="flex items-center gap-2 text-[12px]">
          <input type="checkbox" id="chkFinanceReview" ${ns.financeReviewReminder !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-yellow-600"/>
          <span>雙週盤點日前 <select id="selFinanceDays" class="border rounded px-1.5 py-0.5 bg-white font-mono"><option value="0" ${ns.financeDaysBefore == 0 ? 'selected' : ''}>當天</option><option value="1" ${(ns.financeDaysBefore ?? 1) == 1 ? 'selected' : ''}>1 天</option><option value="2" ${ns.financeDaysBefore == 2 ? 'selected' : ''}>2 天</option></select> 發送提醒</span>
        </div>
        <label class="flex items-center gap-2 text-[12px]"><input type="checkbox" id="chkFinanceCompleted" ${ns.financeCompletedNotify !== false ? 'checked' : ''} class="rounded w-4 h-4 accent-yellow-600"/><span>盤點完畢後傳送資產簡報</span></label>
      </div>
    </div>

    <div id="tabContentApi" class="hidden space-y-3 py-1">
      <label class="text-[12px] block" style="color:var(--ink-soft)">Channel Access Token<textarea id="lineTokenInput" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[11px] font-mono h-16 resize-none" style="border-color:var(--line)">${lineConfig.token || ''}</textarea></label>
      <label class="text-[12px] block" style="color:var(--ink-soft)">Your User ID<input id="lineUserIdInput" type="text" value="${lineConfig.userId || ''}" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[12px] font-mono" style="border-color:var(--line)"/></label>
      <div id="lineTokenMsg" class="text-[12px] hidden"></div>
      <button type="button" id="btnTestLine" class="text-[12px] px-3 py-1.5 rounded-lg border font-medium hover:bg-gray-50" style="border-color:var(--line)">🧪 發送測試推播</button>
    </div>

    <div class="flex justify-end gap-2 mt-6 pt-3 border-t" style="border-color:var(--line)">
      <button type="button" id="btnCancelLine" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button type="button" id="btnSaveLine" class="text-[13px] px-4 py-2 rounded-lg bg-[color:var(--ink)] text-white font-medium">儲存偏好設定</button>
    </div>
  </div>`);

  const tabNotify = wrap.querySelector('#tabBtnNotify'), tabApi = wrap.querySelector('#tabBtnApi');
  const contentNotify = wrap.querySelector('#tabContentNotify'), contentApi = wrap.querySelector('#tabContentApi');
  tabNotify.addEventListener('click', () => { tabNotify.style.borderColor = 'var(--ink)'; tabApi.style.borderColor = 'transparent'; contentNotify.classList.remove('hidden'); contentApi.classList.add('hidden'); });
  tabApi.addEventListener('click', () => { tabApi.style.borderColor = 'var(--ink)'; tabNotify.style.borderColor = 'transparent'; contentApi.classList.remove('hidden'); contentNotify.classList.add('hidden'); });

  const tokenInput = wrap.querySelector('#lineTokenInput'), userIdInput = wrap.querySelector('#lineUserIdInput'), msg = wrap.querySelector('#lineTokenMsg');
  wrap.querySelector('#btnTestLine').addEventListener('click', async () => {
    lineConfig.token = tokenInput.value.trim();
    lineConfig.userId = userIdInput.value.trim();
    lineConfig.connected = !!(lineConfig.token && lineConfig.userId);
    msg.textContent = "⏳ 測試推播發送中..."; msg.classList.remove('hidden');
    const ok = await sendLineNotification("🎉 NOMO.notion LINE 通知連動測試成功！");
    msg.textContent = ok ? "✨ 測試推播成功！" : "❌ 發送失敗，請確認欄位是否正確。";
  });

  wrap.querySelector('#btnCancelLine').addEventListener('click', closeModal);
  wrap.querySelector('#btnSaveLine').addEventListener('click', () => {
    lineConfig.token = tokenInput.value.trim();
    lineConfig.userId = userIdInput.value.trim();
    lineConfig.connected = !!(lineConfig.token && lineConfig.userId);
    lineConfig.notifySettings = {
      projectStageReminder: wrap.querySelector('#chkProjStage').checked,
      projectDaysBefore: parseInt(wrap.querySelector('#selProjDays').value, 10),
      projectCreatedNotify: wrap.querySelector('#chkProjCreated').checked,
      projectSettledNotify: wrap.querySelector('#chkProjSettled').checked,
      lifeScheduleReminder: wrap.querySelector('#chkLifeSchedule').checked,
      lifeDaysBefore: parseInt(wrap.querySelector('#selLifeDays').value, 10),
      lifeTodoReminder: wrap.querySelector('#chkLifeTodo').checked,
      financeReviewReminder: wrap.querySelector('#chkFinanceReview').checked,
      financeDaysBefore: parseInt(wrap.querySelector('#selFinanceDays').value, 10),
      financeCompletedNotify: wrap.querySelector('#chkFinanceCompleted').checked
    };
    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap);
}

export function renderConnections(onCommit) {
  const wrap = el(`<div>${pageHead('INTEGRATION HUB', '系統 Connections', '管理與外部服務的連線狀態（Gemini API 金鑰已安全託管於雲端後端）')}</div>`);
  const grid = el(`<div class="grid grid-cols-2 gap-4"></div>`);

  state.integrations.forEach(it => {
    const isLine = it.id === 'line';
    const card = el(`<div class="card rounded-xl p-5 flex items-center justify-between">
      <div>
        <div class="font-medium text-[14px] mb-1 flex items-center gap-2">
          <span>${it.name}</span>
          ${isLine && it.token ? `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-green-50 text-green-700 border border-green-200">Token 已設定</span>` : ''}
        </div>
        <div class="text-[12px]" style="color:var(--ink-soft)">${it.desc}</div>
      </div>
      <div class="flex items-center gap-2">
        ${isLine ? `<button type="button" id="btnConfigLine" class="text-[11px] px-2.5 py-1 rounded border font-medium hover:bg-gray-50" style="border-color:var(--line)">⚙️ 設定</button>` : ''}
        <button type="button" id="btnToggleConn" class="text-[12px] rounded-full px-3 py-1.5 transition-colors" style="background:${it.connected ? '#E7EBE2' : 'var(--paper-deep)'};color:${it.connected ? 'var(--sage)' : 'var(--ink-soft)'}">
          ${it.connected ? '● 已連接' : '○ 未連接'}
        </button>
      </div>
    </div>`);

    if (isLine) card.querySelector('#btnConfigLine').addEventListener('click', e => { e.stopPropagation(); openLineTokenModal(onCommit); });
    card.querySelector('#btnToggleConn').addEventListener('click', () => {
      if (isLine && !it.token) openLineTokenModal(onCommit);
      else { it.connected = !it.connected; if (onCommit) onCommit(); }
    });
    grid.appendChild(card);
  });

  // 額外顯示 Gemini 安全代理狀態卡片
  grid.appendChild(el(`<div class="card rounded-xl p-5 flex items-center justify-between" style="border-left: 3px solid var(--good)">
    <div>
      <div class="font-medium text-[14px] mb-1 flex items-center gap-2">
        <span>Gemini AI 雲端安全代理</span>
        <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">Zero-Exposure</span>
      </div>
      <div class="text-[12px]" style="color:var(--ink-soft)">API 金鑰已安全鎖定於 Google Apps Script 後端，前端原始碼零暴露</div>
    </div>
    <span class="text-[12px] rounded-full px-3 py-1.5" style="background:#E7EBE2;color:var(--sage)">● 保護中</span>
  </div>`));

  wrap.appendChild(grid);
  return wrap;
}
