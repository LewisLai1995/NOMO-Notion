import { state } from '../state.js';
import { el, addDays, fmt, diffDays, uid, PALETTE, contrastText, hexToRgba, csvDownload, vcfDownload } from '../utils.js';
import { saveState } from '../firebase.js';
import { checkboxEl, openModal, closeModal, promptModal, confirmModal, alertModal, pageHead, agentPageHeader } from './components.js';
import { sendLineNotification } from '../integrations.js';

function statusColor(status) {
  return { "未開始":"var(--ink-soft)", "進行中":"var(--clay)", "待確認":"var(--gold)", "已完成":"var(--sage)", "延遲":"#B23A3A", "已結案":"#6B705C" }[status] || "var(--ink)";
}

function projectStatus(p) {
  if (p.settled) return "已結案";
  return p.stages.every(s => s.done) ? "已完成" : "進行中";
}

function projectCard(p, onCommit) {
  const status = projectStatus(p);
  const sc = statusColor(status);
  const unfinishedStage = (p.stages && p.stages.length) ? (p.stages.find(s => !s.done) || p.stages[p.stages.length - 1]) : null;
  const currentStageName = unfinishedStage ? unfinishedStage.name : '—';
  const doneCount = (p.stages && p.stages.length) ? p.stages.filter(s => s.done).length : 0;
  const totalCount = (p.stages && p.stages.length) || 1;
  const progressPercent = (doneCount / totalCount) * 100;
  const d = diffDays(state.todayISO, p.constructionDate);

  const card = el(`<div class="card rounded-xl p-4 text-left relative group cursor-pointer" style="border-left:3px solid ${p.color};">
    <div class="flex items-center justify-between mb-2">
      <span class="tag" style="border-color:${sc};color:${sc}">${status}</span>
      <div class="flex items-center gap-2">
        <span class="text-[11px] font-mono" style="color:var(--ink-soft)">${d >= 0 ? `D-${d}` : `D+${-d}`}</span>
        <button type="button" class="del-proj-btn text-[14px] font-bold px-1 text-gray-400 hover:text-red-600 transition-colors" title="刪除此專案">×</button>
      </div>
    </div>
    <div class="font-display font-semibold text-[15px] mb-1 pr-4">${p.name}</div>
    <div class="text-[11px] mb-3" style="color:var(--ink-soft)">${p.client || '—'}</div>
    <div class="text-[11px] mb-1 font-medium" style="color:var(--ink-soft)">現階段：${currentStageName}</div>
    <div class="w-full h-1.5 rounded-full" style="background:var(--paper-deep)">
      <div class="h-1.5 rounded-full" style="width:${progressPercent}%;background:${p.color}"></div>
    </div>
  </div>`);

  card.addEventListener('click', e => {
    if (e.target.closest('.del-proj-btn')) return;
    state.detailProjectId = p.id;
    state.detailTab = "main";
    if (onCommit) onCommit(false);
  });

  card.querySelector('.del-proj-btn').addEventListener('click', e => {
    e.stopPropagation();
    confirmModal(`確定要刪除專案「${p.name}」嗎？刪除後所有相關時程與工班資料都將無法復原。`, () => {
      state.projects = state.projects.filter(x => x.id !== p.id);
      if (onCommit) onCommit();
    }, { okLabel: '確定刪除', color: 'var(--danger)' });
  });

  return card;
}

function projectCreateModal(onCommit) {
  const randomColor = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const getNextFriday = isoDate => {
    const [y, m, d] = isoDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + 1);
    while (date.getDay() !== 5) date.setDate(date.getDate() + 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  let startDate = addDays(state.todayISO, 30);
  let endDate = addDays(state.todayISO, 35);
  let currYear = new Date().getFullYear();
  let currMonth = new Date().getMonth();

  const form = el(`<div>
    <div class="font-display font-bold text-[19px] mb-3" style="color:${state.theme.project}">建立新專案</div>
    <div class="flex flex-col gap-2.5">
      <label class="text-[12px]" style="color:var(--ink-soft)">專案名稱 <span style="color:#B23A3A">*</span>
        <input id="fName" type="text" placeholder="例如：森之光 — 台北當代館特展" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/>
        <span id="fNameErr" class="text-[11px] hidden" style="color:#B23A3A">請輸入專案名稱</span>
      </label>
      <label class="text-[12px]" style="color:var(--ink-soft)">客戶<input id="fClient" type="text" placeholder="請輸入客戶名稱" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/></label>
      <div class="grid grid-cols-2 gap-2.5">
        <label class="text-[12px]" style="color:var(--ink-soft)">預算成本<input id="fBudget" type="number" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/></label>
        <label class="text-[12px]" style="color:var(--ink-soft)">談定金額<input id="fDeal" type="number" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/></label>
      </div>
      <div class="grid grid-cols-2 gap-2.5">
        <label class="text-[12px]" style="color:var(--ink-soft)">窗口姓名<input id="fContact" type="text" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/></label>
        <label class="text-[12px]" style="color:var(--ink-soft)">窗口電話<input id="fPhone" type="text" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/></label>
      </div>
      <div class="border-t pt-2.5 mt-1" style="border-color:var(--line)">
        <div class="flex items-center justify-between mb-1.5">
          <div class="text-[12px] font-medium" style="color:var(--ink)">選擇展覽日期區間：</div>
          <div id="rangeDisplay" class="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">${startDate} ➔ ${endDate}</div>
        </div>
        <div class="border rounded-xl p-2.5 bg-white" style="border-color:var(--line)">
          <div class="flex items-center justify-between mb-1.5 px-1">
            <button type="button" id="prevM" class="text-[11px] px-2 py-0.5 border rounded hover:bg-gray-100">‹ 上個月</button>
            <span id="mTitle" class="text-[12px] font-bold font-mono"></span>
            <button type="button" id="nextM" class="text-[11px] px-2 py-0.5 border rounded hover:bg-gray-100">下個月 ›</button>
          </div>
          <div class="grid grid-cols-7 text-center text-[10px] text-gray-400 font-medium mb-1"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div id="calGrid" class="grid grid-cols-7 gap-y-1 text-center text-[11px] font-mono"></div>
        </div>
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-4">
      <button id="fCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="fSubmit" class="text-[13px] px-4 py-2 rounded-lg" style="background:${state.theme.project};color:${contrastText(state.theme.project)}">建立專案</button>
    </div>
  </div>`);

  const renderCalendar = () => {
    const grid = form.querySelector('#calGrid');
    grid.innerHTML = '';
    form.querySelector('#mTitle').textContent = `${currYear} 年 ${currMonth + 1} 月`;
    form.querySelector('#rangeDisplay').textContent = startDate === endDate ? `${startDate} (請點選結束日)` : `${startDate}  ➔  ${endDate}`;

    const firstDay = new Date(currYear, currMonth, 1).getDay();
    const daysInMonth = new Date(currYear, currMonth + 1, 0).getDate();
    for (let i = 0; i < firstDay; i++) grid.appendChild(el(`<div></div>`));

    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = `${currYear}-${String(currMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isStart = dStr === startDate, isEnd = dStr === endDate;
      const isInRange = startDate && endDate && dStr > startDate && dStr < endDate;
      let cls = "py-1 cursor-pointer rounded-md transition-all ";
      if (isStart && isEnd) cls += "bg-[#B07736] text-white font-bold";
      else if (isStart) cls += "bg-[#B07736] text-white font-bold rounded-l-md rounded-r-none";
      else if (isEnd) cls += "bg-[#B07736] text-white font-bold rounded-r-md rounded-l-none";
      else if (isInRange) cls += "bg-amber-100 text-amber-900 rounded-none";
      else cls += "hover:bg-gray-100 text-gray-700";

      const dayCell = el(`<div class="${cls}">${d}</div>`);
      dayCell.addEventListener('click', () => {
        if (!startDate || (startDate && endDate !== startDate) || dStr < startDate) { startDate = dStr; endDate = dStr; }
        else endDate = dStr;
        renderCalendar();
      });
      grid.appendChild(dayCell);
    }
  };

  form.querySelector('#prevM').addEventListener('click', () => { currMonth--; if (currMonth < 0) { currMonth = 11; currYear--; } renderCalendar(); });
  form.querySelector('#nextM').addEventListener('click', () => { currMonth++; if (currMonth > 11) { currMonth = 0; currYear++; } renderCalendar(); });

  const nameInput = form.querySelector('#fName');
  form.querySelector('#fCancel').addEventListener('click', closeModal);
  form.querySelector('#fSubmit').addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (!name) { form.querySelector('#fNameErr').classList.remove('hidden'); nameInput.focus(); return; }
    if (endDate < startDate) endDate = startDate;
    const fridaySettlementDate = getNextFriday(endDate);

    state.projects.push({
      id: "p" + uid(),
      name,
      client: form.querySelector('#fClient').value.trim(),
      budget: parseFloat(form.querySelector('#fBudget').value) || 0,
      dealAmount: parseFloat(form.querySelector('#fDeal').value) || 0,
      contactName: form.querySelector('#fContact').value.trim(),
      contactPhone: form.querySelector('#fPhone').value.trim(),
      constructionDate: startDate,
      viewStageIndex: 0,
      color: randomColor,
      settled: false,
      settlement: null,
      contractors: [],
      stages: [
        { name: "展覽展期", type: "range", date: startDate, endDate: endDate, done: false, note: "現場展出營運期，包含每日展場巡視與現場維護。", checklist: [{ label: "確認展場燈光與影音設備開啟", done: false }, { label: "展品狀況每日巡檢記錄", done: false }] },
        { name: "結案", type: "point", date: fridaySettlementDate, endDate: null, done: false, note: "展後結算與款項歸檔，包含發票開立、尾款追蹤與實際成本/毛利核對。", checklist: [{ label: "確認發票開立抬頭與統編", done: false }, { label: "確認客戶尾款已撥款入帳", done: false }, { label: "核對施工與工班實際花費發票/收據", done: false }] }
      ]
    });

    closeModal();
    const lineConfig = state.integrations.find(it => it.id === 'line');
    if (lineConfig && lineConfig.notifySettings && lineConfig.notifySettings.projectCreatedNotify !== false) {
      sendLineNotification(`🏗️ ${(state.nicknames && state.nicknames.project) || "坦坦"}專案通知：\n已成功建立新專案「${name}」！\n預計展期：${startDate} ➔ ${endDate}`);
    }
    if (onCommit) onCommit();
  });

  renderCalendar();
  return form;
}

function editProjectModal(p, onCommit) {
  const color = state.theme.project;
  const form = el(`<div>
    <div class="font-display font-bold text-[19px] mb-4" style="color:${color}">編輯專案</div>
    <div class="flex flex-col gap-3">
      <label class="text-[12px]" style="color:var(--ink-soft)">專案名稱<input id="eName" type="text" value="${p.name}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
      <label class="text-[12px]" style="color:var(--ink-soft)">客戶名稱<input id="eClient" type="text" value="${p.client || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
      <div class="grid grid-cols-2 gap-3">
        <label class="text-[12px]" style="color:var(--ink-soft)">預算成本<input id="eBudget" type="number" value="${p.budget}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
        <label class="text-[12px]" style="color:var(--ink-soft)">談定金額<input id="eDeal" type="number" value="${p.dealAmount}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <label class="text-[12px]" style="color:var(--ink-soft)">窗口姓名<input id="eContact" type="text" value="${p.contactName || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
        <label class="text-[12px]" style="color:var(--ink-soft)">窗口電話<input id="ePhone" type="text" value="${p.contactPhone || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-5">
      <button id="eCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="eSubmit" class="text-[13px] px-4 py-2 rounded-lg" style="background:${color};color:${contrastText(color)}">儲存</button>
    </div>
  </div>`);

  form.querySelector('#eCancel').addEventListener('click', closeModal);
  form.querySelector('#eSubmit').addEventListener('click', () => {
    p.name = form.querySelector('#eName').value.trim() || p.name;
    p.client = form.querySelector('#eClient').value.trim();
    p.budget = parseFloat(form.querySelector('#eBudget').value) || 0;
    p.dealAmount = parseFloat(form.querySelector('#eDeal').value) || 0;
    p.contactName = form.querySelector('#eContact').value.trim();
    p.contactPhone = form.querySelector('#ePhone').value.trim();
    closeModal();
    if (onCommit) onCommit();
  });
  return form;
}

function addStageModal(p, onCommit) {
  const color = state.theme.project;
  let selectedType = 'point', startDate = state.todayISO, endDate = state.todayISO;
  let currYear = new Date().getFullYear(), currMonth = new Date().getMonth();

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-3" style="color:${color}">新增專案時程</div>
    <div class="flex gap-4 mb-3 pb-3 border-b" style="border-color:var(--line)">
      <label class="flex items-center gap-1.5 text-[13px] cursor-pointer font-medium"><input type="radio" name="stgType" value="point" checked/> 單日節點</label>
      <label class="flex items-center gap-1.5 text-[13px] cursor-pointer font-medium"><input type="radio" name="stgType" value="range"/> 跨日區間</label>
    </div>
    <label class="text-[12px] block mb-3" style="color:var(--ink-soft)">階段/事件名稱<input id="sName" type="text" placeholder="例如：進場施工 或 特展展期" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    <div class="mb-4">
      <div class="flex items-center justify-between mb-2">
        <div class="text-[12px] font-medium" style="color:var(--ink-soft)">選擇日期區間：</div>
        <div id="rangeDisplay" class="text-[12px] font-mono font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">${startDate}</div>
      </div>
      <div class="border rounded-xl p-3 bg-white" style="border-color:var(--line)">
        <div class="flex items-center justify-between mb-2 px-1">
          <button type="button" id="prevM" class="text-[12px] px-2 py-0.5 border rounded hover:bg-gray-100">‹ 上個月</button>
          <span id="mTitle" class="text-[13px] font-bold font-mono"></span>
          <button type="button" id="nextM" class="text-[12px] px-2 py-0.5 border rounded hover:bg-gray-100">下個月 ›</button>
        </div>
        <div class="grid grid-cols-7 text-center text-[10px] text-gray-400 font-medium mb-1"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
        <div id="calGrid" class="grid grid-cols-7 gap-y-1 text-center text-[12px] font-mono"></div>
      </div>
    </div>
    <div class="flex justify-end gap-2">
      <button id="sCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="sSubmit" class="text-[13px] px-4 py-2 rounded-lg" style="background:${color};color:${contrastText(color)}">新增時程</button>
    </div>
  </div>`);

  const renderCalendar = () => {
    const grid = wrap.querySelector('#calGrid');
    grid.innerHTML = '';
    wrap.querySelector('#mTitle').textContent = `${currYear} 年 ${currMonth + 1} 月`;
    wrap.querySelector('#rangeDisplay').textContent = selectedType === 'point' ? `${startDate}` : (startDate === endDate ? `${startDate} (請點選結束日)` : `${startDate}  ➔  ${endDate}`);

    const firstDay = new Date(currYear, currMonth, 1).getDay();
    const daysInMonth = new Date(currYear, currMonth + 1, 0).getDate();
    for (let i = 0; i < firstDay; i++) grid.appendChild(el(`<div></div>`));

    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = `${currYear}-${String(currMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isStart = dStr === startDate, isEnd = dStr === endDate;
      const isInRange = selectedType === 'range' && startDate && endDate && dStr > startDate && dStr < endDate;
      let cls = "py-1.5 cursor-pointer rounded-md transition-all ";
      if (isStart && isEnd) cls += "bg-[#B07736] text-white font-bold";
      else if (isStart) cls += "bg-[#B07736] text-white font-bold rounded-l-md rounded-r-none";
      else if (isEnd) cls += "bg-[#B07736] text-white font-bold rounded-r-md rounded-l-none";
      else if (isInRange) cls += "bg-amber-100 text-amber-900 rounded-none";
      else cls += "hover:bg-gray-100 text-gray-700";

      const dayCell = el(`<div class="${cls}">${d}</div>`);
      dayCell.addEventListener('click', () => {
        if (selectedType === 'point') { startDate = dStr; endDate = dStr; }
        else if (!startDate || (startDate && endDate !== startDate) || dStr < startDate) { startDate = dStr; endDate = dStr; }
        else endDate = dStr;
        renderCalendar();
      });
      grid.appendChild(dayCell);
    }
  };

  wrap.querySelectorAll('input[name="stgType"]').forEach(r => r.addEventListener('change', e => {
    selectedType = e.target.value;
    if (selectedType === 'point') endDate = startDate;
    renderCalendar();
  }));
  wrap.querySelector('#prevM').addEventListener('click', () => { currMonth--; if (currMonth < 0) { currMonth = 11; currYear--; } renderCalendar(); });
  wrap.querySelector('#nextM').addEventListener('click', () => { currMonth++; if (currMonth > 11) { currMonth = 0; currYear++; } renderCalendar(); });
  wrap.querySelector('#sCancel').addEventListener('click', closeModal);
  wrap.querySelector('#sSubmit').addEventListener('click', () => {
    const name = wrap.querySelector('#sName').value.trim();
    if (!name) return;
    p.stages.push({ name, type: selectedType, date: startDate, endDate: selectedType === 'range' ? endDate : null, done: false, note: "", checklist: [] });
    p.stages.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    p.viewStageIndex = p.stages.findIndex(s => s.name === name && s.date === startDate);
    closeModal();
    if (onCommit) onCommit();
  });

  renderCalendar();
  return wrap;
}

function settlementModal(p, onCancel, onCommit, isEditMode = false) {
  const color = state.theme.finance;
  const st = p.settlement || {};
  const inv = st.invoice || {};
  const form = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">${isEditMode ? '編輯專案財務結算' : '專案財務結算'}</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">請完整填寫以下結算與發票資訊。</p>
    <label class="text-[12px] block mb-3" style="color:var(--ink-soft)">主案議定金額 <span style="color:#B23A3A">*</span><input id="stDeal" type="number" value="${p.dealAmount || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    <label class="text-[12px] block mb-3" style="color:var(--ink-soft)">追加金額<input id="stAdd" type="number" value="${st.additionalAmount || 0}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    <label class="text-[12px] block mb-4" style="color:var(--ink-soft)">實際成本 <span style="color:#B23A3A">*</span><input id="stCost" type="number" value="${st.actualCost ?? (p.budget || '')}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    <div class="border-t pt-4 mb-3" style="border-color:var(--line)"><div class="text-[11px] font-mono tracking-widest mb-3" style="color:${color}">發票資訊</div></div>
    <div class="grid grid-cols-2 gap-3 mb-1">
      <label class="text-[12px]" style="color:var(--ink-soft)">抬頭 <span style="color:#B23A3A">*</span><input id="stInvTitle" type="text" value="${inv.title || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
      <label class="text-[12px]" style="color:var(--ink-soft)">統一編號 <span style="color:#B23A3A">*</span><input id="stInvTax" type="text" value="${inv.taxId || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    </div>
    <label class="text-[12px] block mb-1" style="color:var(--ink-soft)">地址 <span style="color:#B23A3A">*</span><input id="stInvAddr" type="text" value="${inv.address || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    <label class="text-[12px] block mb-2" style="color:var(--ink-soft)">含稅金額 <span style="color:#B23A3A">*</span><input id="stInvAmt" type="number" value="${inv.amountWithTax || ''}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/></label>
    <div id="stErr" class="text-[12px] mb-2 hidden" style="color:#B23A3A">請完整填寫所有必填欄位（含發票資訊）。</div>
    <div class="flex justify-end gap-2 mt-4">
      <button id="stCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="stSubmit" class="text-[13px] px-4 py-2 rounded-lg" style="background:${color};color:${contrastText(color)}">${isEditMode ? '儲存修改' : '確認結案'}</button>
    </div>
  </div>`);

  form.querySelector('#stCancel').addEventListener('click', () => { closeModal(); if (onCancel) onCancel(); });
  form.querySelector('#stSubmit').addEventListener('click', () => {
    const dealAmountFinal = parseFloat(form.querySelector('#stDeal').value);
    const additionalAmount = parseFloat(form.querySelector('#stAdd').value) || 0;
    const actualCost = parseFloat(form.querySelector('#stCost').value);
    const invoiceTitle = form.querySelector('#stInvTitle').value.trim();
    const invoiceTax = form.querySelector('#stInvTax').value.trim();
    const invoiceAddr = form.querySelector('#stInvAddr').value.trim();
    const invoiceAmt = parseFloat(form.querySelector('#stInvAmt').value);

    if (!(dealAmountFinal > 0 && actualCost >= 0 && !isNaN(actualCost) && invoiceTitle && invoiceTax && invoiceAddr && invoiceAmt > 0)) {
      form.querySelector('#stErr').classList.remove('hidden');
      return;
    }
    p.dealAmount = dealAmountFinal;
    p.settled = true;
    p.settledAt = state.todayISO;
    p.settlement = { additionalAmount, actualCost, invoice: { title: invoiceTitle, taxId: invoiceTax, address: invoiceAddr, amountWithTax: invoiceAmt } };
    closeModal();

    const lineConfig = state.integrations.find(it => it.id === 'line');
    if (lineConfig && lineConfig.notifySettings && lineConfig.notifySettings.projectSettledNotify !== false) {
      const revenue = p.dealAmount + additionalAmount;
      const profit = revenue - actualCost;
      const margin = revenue ? ((profit / revenue) * 100).toFixed(1) : "0.0";
      sendLineNotification(`📊 專案結案數據簡報\n【${p.name}】\n・總收入：NT$ ${revenue.toLocaleString()}\n・實際支出：NT$ ${actualCost.toLocaleString()}\n・專案利潤：NT$ ${profit.toLocaleString()} (${margin}%)`);
    }
    if (onCommit) onCommit();
  });
  return form;
}

function projectMiniCalendar(onCommit) {
  state.todayISO = state.todayISO;
  const todayDateObj = new Date(state.todayISO + "T00:00:00");
  if (!state.projectCalMonth) state.projectCalMonth = `${todayDateObj.getFullYear()}-${String(todayDateObj.getMonth() + 1).padStart(2, '0')}`;
  if (!state.projectCalSelected) state.projectCalSelected = state.todayISO;

  const [y, mo] = state.projectCalMonth.split('-').map(Number);
  const startWeekday = new Date(y, mo - 1, 1).getDay();
  const daysInMonth = new Date(y, mo, 0).getDate();

  const eventsByDate = {};
  state.projects.forEach(p => p.stages.forEach(s => {
    const startDate = s.date, endDate = (s.type === 'range' && s.endDate) ? s.endDate : s.date;
    if (startDate && endDate && startDate !== endDate && s.type === 'range') {
      const duration = diffDays(startDate, endDate);
      for (let i = 0; i <= duration; i++) {
        const d = addDays(startDate, i);
        (eventsByDate[d] = eventsByDate[d] || []).push({ name: `「${p.name}」${s.name} (${i + 1}/${duration + 1}天)`, color: p.color, type: 'range', done: s.done, isStart: i === 0, isEnd: i === duration });
      }
    } else if (startDate) {
      (eventsByDate[startDate] = eventsByDate[startDate] || []).push({ name: `「${p.name}」${s.name}`, color: p.color, type: 'point', done: s.done });
    }
  }));

  const wrap = el(`<div class="card rounded-xl p-5 mb-6 w-full"></div>`);
  const head = el(`<div class="flex items-center justify-between mb-4"><div class="text-[13px] font-medium">${state.nicknames.project}的行事曆 · 專案進度總覽</div></div>`);
  const nav = el(`<div class="flex items-center gap-2"></div>`);
  const prev = el(`<button class="text-[12px] px-2 py-1 rounded border hover:bg-gray-100" style="border-color:var(--line)">‹</button>`);
  const label = el(`<span class="text-[12px] font-mono w-16 text-center font-bold">${y}/${String(mo).padStart(2, '0')}</span>`);
  const next = el(`<button class="text-[12px] px-2 py-1 rounded border hover:bg-gray-100" style="border-color:var(--line)">›</button>`);
  const todayBtn = el(`<button class="text-[12px] px-2.5 py-1 rounded border font-medium hover:bg-[color:var(--paper-deep)]" style="border-color:var(--ink);background:#fff;color:var(--ink)">今天</button>`);

  prev.addEventListener('click', () => { const d = new Date(y, mo - 2, 1); state.projectCalMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; if (onCommit) onCommit(false); });
  next.addEventListener('click', () => { const d = new Date(y, mo, 1); state.projectCalMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; if (onCommit) onCommit(false); });
  todayBtn.addEventListener('click', () => {
    const now = new Date();
    state.projectCalMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    state.projectCalSelected = state.todayISO;
    if (onCommit) onCommit(false);
  });

  nav.append(prev, label, next, todayBtn);
  head.appendChild(nav);
  wrap.appendChild(head);

  const grid = el(`<div class="grid grid-cols-7 gap-2 text-center"></div>`);
  ["日","一","二","三","四","五","六"].forEach(w => grid.appendChild(el(`<div class="text-[11px] font-medium py-1" style="color:var(--ink-soft)">${w}</div>`)));
  for (let i = 0; i < startWeekday; i++) grid.appendChild(el(`<div></div>`));

  const panel = el(`<div class="mt-4 pt-3 border-t" style="border-color:var(--line)"></div>`);
  const refreshPanel = () => {
    const sel = state.projectCalSelected;
    panel.innerHTML = `<div class="text-[12px] font-medium mb-2">${fmt(sel)} 的專案節點</div>`;
    const items = eventsByDate[sel] || [];
    if (!items.length) panel.appendChild(el(`<div class="text-[12px]" style="color:var(--ink-soft)">這天沒有專案節點。</div>`));
    items.forEach(it => {
      const doneTag = it.done ? `<span class="text-[9px] px-1.5 py-0.5 rounded font-medium bg-emerald-50 text-green-700 border border-green-200 shrink-0 ml-1">已完成</span>` : '';
      panel.appendChild(el(`<div class="text-[12px] mb-1.5 flex items-center justify-start gap-1.5" style="color:var(--ink-soft)"><span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${it.color}"></span><span class="truncate">${it.name}</span>${doneTag}</div>`));
    });
  };

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const evts = eventsByDate[iso] || [];
    const isToday = iso === state.todayISO, isSel = iso === state.projectCalSelected;
    let pointHtml = '', rangeArray = [];

    evts.forEach(e => {
      if (e.type === 'range') {
        const isBoundary = e.isStart || e.isEnd;
        rangeArray.push(`<div class="flex items-center justify-center shrink-0"><svg width="7" height="7" viewBox="0 0 10 10" fill="none"><path d="M2.5 1.5 L8 5 L2.5 8.5 Z" ${isBoundary ? `fill="${e.color}"` : `stroke="${e.color}" stroke-width="1.4" fill="none"`}/></svg></div>`);
      } else if (e.type === 'point' && !pointHtml) {
        pointHtml = `<div class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${e.color};"></div>`;
      }
    });

    const cell = el(`<button type="button" data-date="${iso}" class="rounded-lg border p-1 flex flex-col justify-between items-center transition-all relative overflow-hidden" style="height:48px; border-color:${isSel ? state.theme.project : (isToday ? 'var(--ink)' : 'var(--line)')}; background:${isSel ? hexToRgba(state.theme.project, 0.12) : 'transparent'};">
      <span class="text-[11px] font-medium leading-none mt-1">${d}</span>
      <div class="w-full flex items-center justify-center relative h-3.5 mb-0.5">
        <div class="flex items-center justify-center">${pointHtml}</div>
        <div class="absolute right-0.5 bottom-0 flex items-center justify-end gap-[1px] max-w-[70%] overflow-hidden">${rangeArray.slice(0, 3).join('')}</div>
      </div>
    </button>`);

    cell.addEventListener('click', () => {
      state.projectCalSelected = iso;
      grid.querySelectorAll('[data-date]').forEach(c => {
        c.style.borderColor = c.dataset.date === state.todayISO ? 'var(--ink)' : 'var(--line)';
        c.style.background = 'transparent';
      });
      cell.style.borderColor = state.theme.project;
      cell.style.background = hexToRgba(state.theme.project, 0.12);
      refreshPanel();
    });
    grid.appendChild(cell);
  }

  wrap.append(grid, panel);
  refreshPanel();
  return wrap;
}

export function renderProjectLog(onCommit) {
  const color = state.theme.project;
  const wrap = el(`<div></div>`);
  wrap.appendChild(agentPageHeader('project', 'PROJECT PIPELINE', '專案 Project Log'));

  const topRow = el(`<div class="flex items-center justify-between mb-6 flex-wrap gap-3"></div>`);
  const addBtn = el(`<button class="rounded-lg px-4 py-2.5 text-[13px] font-medium border flex items-center gap-2" style="border-color:${color};color:${color};">＋ 建立新專案</button>`);
  addBtn.addEventListener('click', () => openModal(projectCreateModal(onCommit)));

  const tabs = el(`<div class="flex items-center gap-1 rounded-lg p-1" style="background:var(--paper-deep);"></div>`);
  const tabActive = el(`<button class="text-[12px] px-3 py-1.5 rounded-md" style="background:${state.projectListTab === 'active' ? '#fff' : 'transparent'};box-shadow:${state.projectListTab === 'active' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'}">進行中專案</button>`);
  const tabArchive = el(`<button class="text-[12px] px-3 py-1.5 rounded-md" style="background:${state.projectListTab === 'archive' ? '#fff' : 'transparent'};box-shadow:${state.projectListTab === 'archive' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'}">已結案存檔</button>`);
  tabActive.addEventListener('click', () => { state.projectListTab = 'active'; if (onCommit) onCommit(false); });
  tabArchive.addEventListener('click', () => { state.projectListTab = 'archive'; if (onCommit) onCommit(false); });
  tabs.append(tabActive, tabArchive);
  topRow.append(addBtn, tabs);
  wrap.appendChild(topRow);

  if (state.projectListTab === 'active') {
    wrap.appendChild(projectMiniCalendar(onCommit));
    const grid = el(`<div class="grid grid-cols-3 gap-4"></div>`);
    const list = state.projects.filter(p => !p.settled);
    if (!list.length) grid.appendChild(el(`<div class="text-[13px] col-span-3" style="color:var(--ink-soft)">目前沒有進行中的專案。</div>`));
    list.forEach(p => grid.appendChild(projectCard(p, onCommit)));
    wrap.appendChild(grid);
    return wrap;
  }

  const thisYear = new Date(state.todayISO + "T00:00:00").getFullYear();
  const archived = state.projects.filter(p => p.settled && p.settlement)
    .map(p => {
      const revenue = p.dealAmount + (p.settlement.additionalAmount || 0);
      const cost = p.settlement.actualCost || 0;
      const margin = revenue ? ((revenue - cost) / revenue * 100) : 0;
      return { p, revenue, margin, settledAt: p.settledAt || p.constructionDate };
    })
    .sort((a, b) => b.settledAt.localeCompare(a.settledAt));

  const yearOnes = archived.filter(a => a.settledAt.slice(0, 4) === String(thisYear));
  const totalRevenue = yearOnes.reduce((s, a) => s + a.revenue, 0);
  const avgMargin = yearOnes.length ? yearOnes.reduce((s, a) => s + a.margin, 0) / yearOnes.length : 0;

  const perfBar = el(`<div class="card rounded-xl p-5 mb-6 grid grid-cols-3 gap-4"></div>`);
  const stat = (l, v) => `<div><div class="text-[10px] font-mono tracking-widest mb-0.5" style="color:var(--ink-soft)">${l}</div><div class="text-[20px] font-display font-bold">${v}</div></div>`;
  perfBar.innerHTML = stat(`${thisYear} 累計總收入`, `NT$ ${Math.round(totalRevenue).toLocaleString()}`) + stat('平均毛利率', `${avgMargin.toFixed(1)}%`) + stat('已結案專案數', `${yearOnes.length} 件`);
  wrap.appendChild(perfBar);

  const list = el(`<div class="flex flex-col gap-3"></div>`);
  if (!archived.length) list.appendChild(el(`<div class="text-[13px]" style="color:var(--ink-soft)">目前沒有已結案的專案。</div>`));
  archived.forEach(({ p, revenue, margin, settledAt }) => {
    const marginColor = margin >= 31 ? '#4C8B5C' : '#B23A3A';
    const row = el(`<button class="card rounded-xl p-4 flex items-center justify-between text-left" style="border-left:3px solid ${p.color};">
      <div class="min-w-0"><div class="font-display font-medium text-[14px] truncate">${p.name}</div><div class="text-[11px]" style="color:var(--ink-soft)">${p.client || '—'} · 結案於 ${settledAt.slice(0, 7).replace('-', '/')}</div></div>
      <div class="flex items-center gap-5 shrink-0">
        <div class="text-right"><div class="text-[10px] font-mono" style="color:var(--ink-soft)">總收入</div><div class="text-[13px] font-mono font-medium">NT$ ${Math.round(revenue).toLocaleString()}</div></div>
        <div class="text-right"><div class="text-[10px] font-mono" style="color:var(--ink-soft)">毛利率</div><div class="text-[13px] font-mono font-semibold" style="color:${marginColor}">${margin.toFixed(1)}%</div></div>
      </div></button>`);
    row.addEventListener('click', () => { state.detailProjectId = p.id; state.detailTab = 'main'; if (onCommit) onCommit(false); });
    list.appendChild(row);
  });
  wrap.appendChild(list);
  return wrap;
}

export function renderProjectDetail(id, onCommit) {
  const p = state.projects.find(x => x.id === id);
  if (!p) { state.detailProjectId = null; return renderProjectLog(onCommit); }
  const color = state.theme.project;

  if (!p.stages || p.stages.length === 0) p.viewStageIndex = 0;
  else if (p.viewStageIndex == null) {
    const idx = p.stages.findIndex(s => !s.done);
    p.viewStageIndex = idx !== -1 ? idx : p.stages.length - 1;
  }

  const wrap = el(`<div></div>`);
  const back = el(`<button class="text-[12px] mb-4 flex items-center gap-1" style="color:var(--ink-soft)">← 返回專案列表</button>`);
  back.addEventListener('click', () => { state.detailProjectId = null; if (onCommit) onCommit(false); });
  wrap.appendChild(back);

  const headRow = el(`<div class="flex items-start justify-between gap-4 flex-wrap mb-6"></div>`);
  headRow.innerHTML = pageHead('PROJECT DETAIL', p.name, p.client, color);

  const btnRow = el(`<div class="flex items-center gap-2"></div>`);
  const editBtn = el(`<button class="text-[12px] px-3 py-2 rounded-lg border" style="border-color:var(--line)">編輯專案</button>`);
  editBtn.addEventListener('click', () => openModal(editProjectModal(p, onCommit)));

  const delProjBtn = el(`<button class="text-[12px] px-3 py-2 rounded-lg border text-red-600 border-red-200 hover:bg-red-50">刪除專案</button>`);
  delProjBtn.addEventListener('click', () => {
    confirmModal(`確定要刪除專案「${p.name}」嗎？刪除後所有資料都將無法復原。`, () => {
      state.projects = state.projects.filter(x => x.id !== p.id);
      state.detailProjectId = null;
      if (onCommit) onCommit();
    }, { okLabel: '確定刪除', color: 'var(--danger)' });
  });

  btnRow.append(editBtn, delProjBtn);
  headRow.appendChild(btnRow);
  wrap.appendChild(headRow);

  // 已結案經營績效卡片
  if (p.settled && p.settlement) {
    const revenue = p.dealAmount + (p.settlement.additionalAmount || 0);
    const cost = p.settlement.actualCost || 0;
    const profit = revenue - cost;
    const margin = revenue ? (profit / revenue * 100) : 0;
    const perf = el(`<div class="card rounded-xl p-5 mb-6">
      <div class="flex items-center justify-between mb-3">
        <div class="text-[13px] font-medium">經營績效</div>
        <button id="editSettlementBtn" class="text-[11px] px-2.5 py-1 rounded border font-medium hover:bg-[color:var(--paper-deep)]" style="border-color:var(--line);color:var(--ink)">✏️ 編輯結算資料</button>
      </div>
      <div class="grid grid-cols-3 gap-4 mb-4">
        <div><div class="text-[10px] font-mono tracking-widest mb-0.5" style="color:var(--ink-soft)">總營收</div><div class="text-[18px] font-display font-bold">NT$ ${Math.round(revenue).toLocaleString()}</div></div>
        <div><div class="text-[10px] font-mono tracking-widest mb-0.5" style="color:var(--ink-soft)">利潤</div><div class="text-[18px] font-display font-bold">NT$ ${Math.round(profit).toLocaleString()}</div></div>
        <div><div class="text-[10px] font-mono tracking-widest mb-0.5" style="color:var(--ink-soft)">毛利率</div><div class="text-[18px] font-display font-bold">${margin.toFixed(1)}%</div></div>
      </div>
      <div style="max-width:220px;"><canvas id="perfChart"></canvas></div>
    </div>`);
    perf.querySelector('#editSettlementBtn').addEventListener('click', () => openModal(settlementModal(p, null, onCommit, true)));
    wrap.appendChild(perf);
    setTimeout(() => new Chart(perf.querySelector('canvas'), { type: 'pie', data: { labels: ['成本', '利潤'], datasets: [{ data: [cost, Math.max(profit, 0)], backgroundColor: [hexToRgba('#B5654A', 0.75), hexToRgba('#7A8B6F', 0.8)] }] } }), 0);
  }

  // 資訊列
  const infoBar = el(`<div class="card rounded-xl p-5 mb-6"></div>`);
  const infoItem = (l, v) => `<div><div class="text-[10px] font-mono tracking-widest mb-0.5" style="color:var(--ink-soft)">${l}</div><div class="text-[14px] font-medium">${v || '—'}</div></div>`;
  const mainRow = el(`<div class="grid grid-cols-4 gap-4"></div>`);
  mainRow.innerHTML = infoItem('預算成本', p.budget ? `NT$ ${p.budget.toLocaleString()}` : '') + infoItem('談定金額', p.dealAmount ? `NT$ ${p.dealAmount.toLocaleString()}` : '') + infoItem('窗口聯絡人', p.contactName) + infoItem('聯絡電話', p.contactPhone);
  infoBar.appendChild(mainRow);
  wrap.appendChild(infoBar);

  // 頁籤切換
  const tabRow = el(`<div class="flex items-center gap-1 rounded-lg p-1 mb-6 w-fit" style="background:var(--paper-deep);"></div>`);
  const tabMain = el(`<button class="text-[12px] px-4 py-1.5 rounded-md" style="background:${state.detailTab === 'main' ? '#fff' : 'transparent'};box-shadow:${state.detailTab === 'main' ? '0 1px 3px rgba(0,0,0,.08)' : 'none'}">專案主頁</button>`);
  const tabCal = el(`<button class="text-[12px] px-4 py-1.5 rounded-md" style="background:${state.detailTab === 'calendar' ? '#fff' : 'transparent'};box-shadow:${state.detailTab === 'calendar' ? '0 1px 3px rgba(0,0,0,.08)' : 'none'}">專案專屬甘特圖</button>`);
  tabMain.addEventListener('click', () => { state.detailTab = 'main'; if (onCommit) onCommit(false); });
  tabCal.addEventListener('click', () => { state.detailTab = 'calendar'; if (onCommit) onCommit(false); });
  tabRow.append(tabMain, tabCal);
  wrap.appendChild(tabRow);

  if (state.detailTab === 'calendar') {
    wrap.appendChild(projectGanttTimeline(p));
    return wrap;
  }

  // 階段時程軸 + 筆記與清單
  const timelineCard = el(`<div class="card rounded-xl p-5 mb-6">
    <div class="flex items-center justify-between gap-3 mb-4">
      <div class="text-[13px] font-medium">階段時程軸</div>
      <button id="cardAddStageBtn" class="text-[12px] px-3 py-1.5 rounded-lg border shrink-0 font-medium hover:bg-[color:var(--paper-deep)]" style="border-color:${color};color:${color};">＋</button>
    </div>
    <div class="stage-track overflow-x-auto pb-2 select-none"><div class="flex gap-3" style="min-width:900px;"></div></div>
  </div>`);
  timelineCard.querySelector('#cardAddStageBtn').addEventListener('click', () => openModal(addStageModal(p, onCommit)));

  const noteWrap = el(`<div class="grid grid-cols-2 gap-5 mb-6">
    <div class="card rounded-xl p-5">
      <div class="flex items-center justify-between mb-3">
        <div class="text-[13px] font-medium" id="stageTitle"></div>
        <div class="flex items-center gap-2"><button id="prevStage" class="w-6 h-6 rounded border text-[12px]" style="border-color:var(--line)">‹</button><span id="stagePos" class="text-[11px] font-mono" style="color:var(--ink-soft)"></span><button id="nextStage" class="w-6 h-6 rounded border text-[12px]" style="border-color:var(--line)">›</button></div>
      </div>
      <textarea class="w-full h-28 text-[13px] border rounded-lg p-3 resize-none" style="border-color:var(--line)" placeholder="輸入這個階段的筆記..."></textarea>
    </div>
    <div class="card rounded-xl p-5">
      <div class="text-[13px] font-medium mb-3">確認清單</div>
      <div class="flex flex-col gap-2" id="clist"></div>
      <div class="flex gap-1.5 pt-3 mt-2 border-t" style="border-color:var(--line)">
        <input id="newCheckText" type="text" placeholder="新增確認事項…" class="flex-1 text-[12px] border rounded-lg px-2.5 py-1.5 outline-none" style="border-color:var(--line)"/>
        <button id="newCheckSubmit" class="text-[12px] px-3 py-1.5 rounded-lg font-medium shrink-0" style="background:${color};color:${contrastText(color)}">＋</button>
      </div>
    </div>
  </div>`);

  const inner = timelineCard.querySelector('.stage-track > div');
  const refreshPanel = () => {
    if (!p.stages.length) return;
    const cur = p.stages[p.viewStageIndex] || p.stages[0];
    noteWrap.querySelector('#stageTitle').textContent = `「${cur.name}」階段筆記`;
    const ta = noteWrap.querySelector('textarea');
    ta.value = cur.note || '';
    ta.oninput = e => { cur.note = e.target.value; };
    ta.onchange = () => saveState();

    const clist = noteWrap.querySelector('#clist');
    clist.innerHTML = '';
    (cur.checklist || []).forEach((item, idx) => {
      const row = el(`<div class="flex items-center gap-2 text-[13px] group py-0.5"></div>`);
      const cb = checkboxEl(item.done, checked => { item.done = checked; refreshPanel(); saveState(); });
      const span = el(`<span class="flex-1 truncate ${item.done ? 'line-through opacity-60' : ''}">${item.label}</span>`);
      const del = el(`<button class="text-[13px] opacity-0 group-hover:opacity-100 px-1" style="color:var(--ink-soft)">×</button>`);
      del.addEventListener('click', () => { cur.checklist.splice(idx, 1); refreshPanel(); saveState(); });
      row.append(cb, span, del);
      clist.appendChild(row);
    });
    noteWrap.querySelector('#stagePos').textContent = `${p.viewStageIndex + 1} / ${p.stages.length}`;
  };

  const rebuildTrack = () => {
    inner.innerHTML = '';
    p.stages.forEach((s, i) => {
      const isSelected = i === p.viewStageIndex;
      const item = el(`<div class="w-[150px] shrink-0 rounded-lg p-3 border relative cursor-pointer flex flex-col justify-between" style="border-color:${isSelected ? '#B07736' : (s.done ? p.color : 'var(--line)')};background:${isSelected ? '#B07736' : (s.done ? hexToRgba(p.color, 0.06) : '#fff')};color:${isSelected ? '#fff' : 'inherit'};">
        <div>
          <div class="flex items-center justify-between mb-1"><span class="stage-pill">${String(i + 1).padStart(2, '0')}</span><div class="stage-cb-wrap"></div></div>
          <div class="text-[12px] font-medium mb-2">${s.name}</div>
          <input type="date" value="${s.date}" class="stage-date text-[11px] font-mono w-full border rounded px-1 py-0.5 bg-transparent"/>
        </div>
        <div class="flex items-center justify-between mt-2 pt-1 border-t" style="border-color:rgba(0,0,0,0.08)">
          <span class="text-[10px]">${s.done ? '已完成' : '進行中'}</span>
          <button type="button" class="del-stage text-[13px] font-bold px-1">×</button>
        </div>
      </div>`);

      const cb = checkboxEl(s.done, checked => {
        s.done = checked;
        saveState();
        rebuildTrack();
        if (s.name === "結案" && checked && !p.settled) {
          openModal(settlementModal(p, () => { s.done = false; rebuildTrack(); }, onCommit, false), null, true);
        }
      });
      item.querySelector('.stage-cb-wrap').appendChild(cb);
      item.querySelector('.stage-date').addEventListener('click', e => e.stopPropagation());
      item.querySelector('.stage-date').addEventListener('change', e => { s.date = e.target.value; saveState(); });
      item.querySelector('.del-stage').addEventListener('click', e => { e.stopPropagation(); p.stages.splice(i, 1); rebuildTrack(); saveState(); });
      item.addEventListener('click', () => { p.viewStageIndex = i; rebuildTrack(); refreshPanel(); });
      inner.appendChild(item);
    });
  };

  noteWrap.querySelector('#prevStage').addEventListener('click', () => { if (p.viewStageIndex > 0) { p.viewStageIndex--; rebuildTrack(); refreshPanel(); } });
  noteWrap.querySelector('#nextStage').addEventListener('click', () => { if (p.viewStageIndex < p.stages.length - 1) { p.viewStageIndex++; rebuildTrack(); refreshPanel(); } });
  noteWrap.querySelector('#newCheckSubmit').addEventListener('click', () => {
    const inp = noteWrap.querySelector('#newCheckText');
    if (inp.value.trim() && p.stages[p.viewStageIndex]) {
      p.stages[p.viewStageIndex].checklist.push({ label: inp.value.trim(), done: false });
      inp.value = '';
      refreshPanel();
      saveState();
    }
  });

  rebuildTrack();
  refreshPanel();
  wrap.append(timelineCard, noteWrap);

  // 工班通訊錄
  const contractorCard = el(`<div class="card rounded-xl p-5"><div class="flex items-center justify-between mb-3"><div class="text-[13px] font-medium">專案工班通訊錄</div><button id="shareBtn" class="text-[12px] px-2 py-1 rounded border" style="border-color:var(--line)">匯出 CSV / VCF</button></div><div id="clRows" class="mb-3"></div></div>`);
  contractorCard.querySelector('#shareBtn').addEventListener('click', () => {
    csvDownload(`${p.name}-工班通訊錄.csv`, [["姓名", "工種", "電話", "預計進場時間"], ...p.contractors.map(c => [c.name, c.trade, c.phone, c.arrival || ''])]);
    vcfDownload(`${p.name}-新工班通訊錄.vcf`, p.contractors, p.name);
  });

  const clRows = contractorCard.querySelector('#clRows');
  p.contractors.forEach(c => {
    const row = el(`<div class="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 text-[13px]" style="border-color:var(--line);">
      <div class="flex items-center gap-2"><span class="tag">${c.trade || '工班'}</span><span class="font-medium">${c.name}</span></div>
      <div class="flex items-center gap-3"><span class="font-mono text-[11px]" style="color:var(--ink-soft)">進場 ${c.arrival ? fmt(c.arrival) : '—'}</span><span class="font-mono text-[12px]">${c.phone}</span><button class="del-c text-[14px] text-gray-400 hover:text-red-600">×</button></div>
    </div>`);
    row.querySelector('.del-c').addEventListener('click', () => { p.contractors = p.contractors.filter(x => x.id !== c.id); if (onCommit) onCommit(); });
    clRows.appendChild(row);
  });

  const addRow = el(`<div class="flex flex-wrap gap-2 items-center pt-2 border-t" style="border-color:var(--line)">
    <input id="cName" type="text" placeholder="師傅/公司名稱" class="text-[12px] border rounded px-2 py-1.5 flex-1" style="border-color:var(--line)"/>
    <input id="cTrade" type="text" placeholder="工種" class="text-[12px] border rounded px-2 py-1.5 w-24" style="border-color:var(--line)"/>
    <input id="cPhone" type="text" placeholder="電話" class="text-[12px] border rounded px-2 py-1.5 w-28" style="border-color:var(--line)"/>
    <input id="cArrival" type="date" class="text-[12px] border rounded px-2 py-1.5" style="border-color:var(--line)"/>
    <button id="cAdd" class="text-[12px] px-3 py-1.5 rounded" style="background:${color};color:${contrastText(color)}">＋ 新增</button></div>`);
  addRow.querySelector('#cAdd').addEventListener('click', () => {
    const name = addRow.querySelector('#cName').value.trim();
    if (name) { p.contractors.push({ id: uid(), name, trade: addRow.querySelector('#cTrade').value.trim(), phone: addRow.querySelector('#cPhone').value.trim(), arrival: addRow.querySelector('#cArrival').value }); if (onCommit) onCommit(); }
  });
  contractorCard.appendChild(addRow);
  wrap.appendChild(contractorCard);

  return wrap;
}

function projectGanttTimeline(p) {
  const wrap = el(`<div class="card rounded-xl p-5 overflow-hidden"><div class="text-[13px] font-medium mb-3">「${p.name}」專屬時間軸 Timeline</div></div>`);
  if (!p.stages || !p.stages.length) return wrap;

  const allDates = [];
  p.stages.forEach(s => { if (s.date) allDates.push(s.date); if (s.endDate) allDates.push(s.endDate); });
  allDates.sort();
  const minDate = addDays(allDates[0], -2), maxDate = addDays(allDates[allDates.length - 1], 2);
  const totalDays = Math.max(7, diffDays(minDate, maxDate) + 1);
  const dateList = [...Array(totalDays)].map((_, i) => addDays(minDate, i));

  const trackWrap = el(`<div class="overflow-x-auto scrollbar-thin pb-2"></div>`);
  const table = el(`<div class="inline-block min-w-full" style="width:${192 + totalDays * 36}px"></div>`);
  const headerRow = el(`<div class="flex items-center border-b pb-2 mb-1 text-[10px] font-mono" style="border-color:var(--line)"><div class="w-48 shrink-0 font-bold sticky left-0 bg-white z-20 pr-2 border-r">階段項目</div><div class="flex-1 grid" style="grid-template-columns: repeat(${totalDays}, minmax(36px, 1fr));"></div></div>`);
  dateList.forEach(d => headerRow.querySelector('.grid').appendChild(el(`<div class="text-center ${d === state.todayISO ? 'font-bold text-amber-800' : ''}">${d.slice(8)}</div>`)));
  table.appendChild(headerRow);

  p.stages.forEach((s, i) => {
    const startDate = s.date, endDate = s.type === 'range' && s.endDate ? s.endDate : s.date;
    const startOffset = Math.max(0, diffDays(minDate, startDate));
    const duration = Math.max(1, diffDays(startDate, endDate) + 1);
    const statusBg = s.done ? '#BDC0BA' : (state.todayISO >= startDate && state.todayISO <= endDate ? '#CA7A2C' : '#D9CD90');

    const row = el(`<div class="flex items-center py-2 border-b text-[12px] relative" style="border-color:var(--line)">
      <div class="w-48 shrink-0 pr-3 truncate font-medium sticky left-0 bg-white z-20 border-r">${String(i + 1).padStart(2, '0')} ${s.name}</div>
      <div class="flex-1 grid relative items-center h-7" style="grid-template-columns: repeat(${totalDays}, minmax(36px, 1fr));"></div>
    </div>`);
    const grid = row.querySelector('.grid');
    dateList.forEach(d => grid.appendChild(el(`<div class="h-7 border-r border-[var(--line)] ${d === state.todayISO ? 'bg-amber-100/60' : ''}"></div>`)));
    grid.appendChild(el(`<div class="absolute h-5 rounded-full text-[9px] text-white flex items-center justify-center font-mono" style="background:${statusBg}; left:calc(${(startOffset / totalDays) * 100}% + 4px); width:calc(${(duration / totalDays) * 100}% - 8px);">${duration > 1 ? duration + '天' : ''}</div>`));
    table.appendChild(row);
  });

  trackWrap.appendChild(table);
  wrap.appendChild(trackWrap);
  return wrap;
}
