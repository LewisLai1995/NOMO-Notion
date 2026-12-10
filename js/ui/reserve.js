import { state, latestPeriod, findOpenPeriod, sumEffective, sumPhase, itemsInPeriod, nextBiweeklyDate, normalizeFinanceShape } from '../state.js';
import { el, fmt, diffDays, uid, contrastText, hexToRgba, FINANCE_DIFF_FORMULA, todayISO, PALETTE, PALETTE_NAMES } from '../utils.js';
import { saveState } from '../firebase.js';
import { openModal, closeModal, confirmModal, alertModal, agentPageHeader } from './components.js';
import { sendLineNotification } from '../integrations.js';

// 取得指定群組的分類標籤清單與查詢函式
function getCategoryList(group) {
  normalizeFinanceShape();
  return group === 'expense' ? state.finance.expenseCategories : (group === 'plan' ? state.finance.planCategories : []);
}

function getCategoryObj(group, catId) {
  const list = getCategoryList(group);
  return list.find(c => c.id === catId) || list[0] || { id: '', name: '未分類', color: '#6B705C' };
}

// ============================================================
// 🏷️ 自訂分類標籤與顏色管理彈窗（不關閉底層盤點視窗，支援疊加與即時刷新）
// ============================================================
function openPocketCategoryManager(group, onUpdated) {
  const title = group === 'expense' ? '管理「支出口袋」分類標籤' : '管理「計畫口袋」分類標籤';
  const catList = getCategoryList(group);
  let selectedColor = PALETTE[0];

  const overlay = el(`<div id="subCatOverlay" class="fixed inset-0 z-[60] flex items-center justify-center p-6" style="background:rgba(43,42,40,0.45);"></div>`);
  const box = el(`<div class="bg-white rounded-2xl p-6 w-full max-w-[440px] max-h-[82vh] overflow-y-auto scrollbar-thin fade-in" style="box-shadow:0 8px 28px rgba(43,42,40,0.16);border:1px solid var(--line);">
    <div class="font-display font-bold text-[18px] mb-1" style="color:var(--ink)">${title}</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">新增專屬分類並自訂標籤顏色，讓口袋用途一目了然。</p>

    <!-- 新增標籤表單 -->
    <div class="p-3.5 rounded-xl border bg-gray-50/70 mb-4 space-y-2.5" style="border-color:var(--line)">
      <div class="flex gap-2">
        <input id="newPocketCatName" type="text" placeholder="輸入標籤名稱（如：卡費、旅遊、孝親）" class="flex-1 border rounded-lg px-3 py-1.5 text-[13px] bg-white outline-none focus:border-[color:var(--ink)]" style="border-color:var(--line)"/>
        <button type="button" id="btnCreatePocketCat" class="px-3.5 py-1.5 rounded-lg text-[12px] font-medium shrink-0" style="background:var(--ink);color:#fff">＋ 新增</button>
      </div>
      <div>
        <div class="text-[10px] font-mono tracking-widest mb-1.5" style="color:var(--ink-soft)">選擇標籤顏色</div>
        <div id="catColorPalette" class="flex flex-wrap gap-1.5 items-center"></div>
      </div>
    </div>

    <!-- 現有標籤清單 -->
    <div class="text-[11px] font-mono tracking-widest mb-2" style="color:var(--ink-soft)">現有標籤（點擊色點可隨時換色）</div>
    <div id="existingCatList" class="space-y-1.5 max-h-[34vh] overflow-y-auto pr-1 scrollbar-thin"></div>

    <div class="flex justify-end mt-5 pt-3 border-t" style="border-color:var(--line)">
      <button type="button" id="btnCloseSubCat" class="text-[13px] px-4 py-1.5 rounded-lg border font-medium hover:bg-gray-50" style="border-color:var(--line)">完成</button>
    </div>
  </div>`);

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  const paletteWrap = box.querySelector('#catColorPalette');
  const renderPalette = () => {
    paletteWrap.innerHTML = '';
    PALETTE.forEach(hex => {
      const sw = el(`<button type="button" class="swatch ${selectedColor.toLowerCase() === hex.toLowerCase() ? 'sel' : ''}" style="background:${hex}; width:22px; height:22px;" title="${PALETTE_NAMES[hex] || hex}"></button>`);
      sw.addEventListener('click', () => { selectedColor = hex; renderPalette(); });
      paletteWrap.appendChild(sw);
    });
    // 支援自訂任意 HEX 顏色選擇器
    const customPicker = el(`<label class="w-[22px] h-[22px] rounded-full border flex items-center justify-center cursor-pointer overflow-hidden text-[10px] bg-white" style="border-color:var(--line)" title="自訂任意色碼">🎨<input type="color" value="${selectedColor}" class="opacity-0 w-0 h-0"/></label>`);
    customPicker.querySelector('input').addEventListener('input', e => { selectedColor = e.target.value; renderPalette(); });
    paletteWrap.appendChild(customPicker);
  };

  const listWrap = box.querySelector('#existingCatList');
  const renderList = () => {
    listWrap.innerHTML = '';
    catList.forEach((cat, idx) => {
      const row = el(`<div class="flex items-center justify-between p-2 rounded-lg border bg-white" style="border-color:var(--line)">
        <div class="flex items-center gap-2">
          <input type="color" value="${cat.color}" class="cat-color-edit w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0" title="點擊修改此標籤顏色"/>
          <span class="text-[12px] px-2.5 py-0.5 rounded-full font-medium" style="background:${hexToRgba(cat.color, 0.16)}; color:${cat.color}; border:1px solid ${hexToRgba(cat.color, 0.35)}">${cat.name}</span>
        </div>
        <button type="button" class="btn-del-cat text-[14px] font-bold px-1.5 text-gray-400 hover:text-red-600" title="刪除標籤">×</button>
      </div>`);

      row.querySelector('.cat-color-edit').addEventListener('change', e => {
        cat.color = e.target.value;
        saveState();
        renderList();
        if (onUpdated) onUpdated();
      });

      row.querySelector('.btn-del-cat').addEventListener('click', () => {
        if (catList.length <= 1) return;
        catList.splice(idx, 1);
        saveState();
        renderList();
        if (onUpdated) onUpdated();
      });

      listWrap.appendChild(row);
    });
  };

  const nameInp = box.querySelector('#newPocketCatName');
  const createCat = () => {
    const name = nameInp.value.trim();
    if (!name) return;
    catList.push({ id: (group === 'expense' ? 'ec_' : 'pc_') + uid(), name, color: selectedColor });
    nameInp.value = '';
    saveState();
    renderList();
    if (onUpdated) onUpdated();
  };

  box.querySelector('#btnCreatePocketCat').addEventListener('click', createCat);
  nameInp.addEventListener('keydown', e => { if (e.key === 'Enter') createCat(); });

  const closeSub = () => { overlay.remove(); if (onUpdated) onUpdated(); };
  box.querySelector('#btnCloseSubCat').addEventListener('click', closeSub);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeSub(); });

  renderPalette();
  renderList();
}

// ============================================================
// 盤點名目編輯器（支援為每筆支出 / 計畫選擇彩色分類標籤）
// ============================================================
function buildFinanceSectionEditor(wrap, group, title, sColor, inputs, pendingNew, valueForItem) {
  const hasCategories = group === 'expense' || group === 'plan';
  const head = el(`<div class="mt-4 mb-2">
    <div class="flex items-center justify-between">
      <span class="text-[11px] font-mono tracking-widest" style="color:${sColor}">${title}</span>
      <div class="flex items-center gap-3 shrink-0 ml-3">
        ${hasCategories ? `<button type="button" class="manage-cat-btn text-[11px] font-medium hover:underline" style="color:var(--ink-soft)">🏷️ 管理分類標籤</button>` : ''}
        <button type="button" class="add-btn text-[11px] font-medium" style="color:${sColor}">＋ 新增名目</button>
      </div>
    </div>
    <div class="stat-calc-bar stat-bar-${group} text-[11px] font-mono mt-1 px-2.5 py-1 rounded bg-gray-50 border flex items-center justify-between" style="border-color:var(--line); color:var(--ink-soft)"><span>計算中...</span></div>
  </div>`);
  wrap.appendChild(head);

  const rowsWrap = el(`<div class="section-rows-${group}"></div>`);
  wrap.appendChild(rowsWrap);

  const buildCatSelectHtml = (selectedId) => {
    const list = getCategoryList(group);
    const activeId = list.some(c => c.id === selectedId) ? selectedId : (list[0]?.id || '');
    return list.map(c => `<option value="${c.id}" ${c.id === activeId ? 'selected' : ''}>${c.name}</option>`).join('');
  };

  const refreshAllSelects = () => {
    rowsWrap.querySelectorAll('.cat-select').forEach(sel => {
      const prevVal = sel.value;
      sel.innerHTML = buildCatSelectHtml(prevVal);
      const catObj = getCategoryObj(group, sel.value);
      sel.style.color = catObj.color;
      sel.style.borderColor = hexToRgba(catObj.color, 0.5);
      sel.style.backgroundColor = hexToRgba(catObj.color, 0.08);
    });
  };

  if (hasCategories) {
    head.querySelector('.manage-cat-btn').addEventListener('click', () => {
      openPocketCategoryManager(group, refreshAllSelects);
    });
  }

  state.finance[group].forEach(item => {
    const lastVal = valueForItem(item);
    const defaultInpVal = (lastVal != null && !isNaN(lastVal)) ? lastVal : 0;
    const catObj = hasCategories ? getCategoryObj(group, item.categoryId) : null;
    if (hasCategories && !item.categoryId && catObj) item.categoryId = catObj.id;

    const row = el(`<div class="flex items-center justify-between gap-2 text-[12px] mb-2">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        ${hasCategories ? `<select class="cat-select text-[11px] font-medium rounded-md px-1.5 py-1 border outline-none shrink-0 cursor-pointer" style="color:${catObj.color}; border-color:${hexToRgba(catObj.color, 0.5)}; background:${hexToRgba(catObj.color, 0.08)};">${buildCatSelectHtml(item.categoryId)}</select>` : ''}
        <span style="color:var(--ink)" class="truncate min-w-0 flex-1 font-medium">${item.label}</span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 border text-gray-500">上次: ${lastVal != null ? 'NT$ ' + lastVal.toLocaleString() : '—'}</span>
        <input type="number" value="${defaultInpVal}" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-item-btn text-[14px] font-bold px-1" style="color:var(--danger)">×</button>
      </div>
    </div>`);

    if (hasCategories) {
      const catSel = row.querySelector('.cat-select');
      catSel.addEventListener('change', () => {
        item.categoryId = catSel.value;
        const c = getCategoryObj(group, catSel.value);
        catSel.style.color = c.color;
        catSel.style.borderColor = hexToRgba(c.color, 0.5);
        catSel.style.backgroundColor = hexToRgba(c.color, 0.08);
      });
    }

    const numInput = row.querySelector('input[type="number"]');
    inputs[group][item.id] = numInput;
    numInput.addEventListener('input', () => { if (window.updateModalLiveCalc) window.updateModalLiveCalc(); });

    row.querySelector('.del-item-btn').addEventListener('click', () => {
      state.finance[group] = state.finance[group].filter(x => x.id !== item.id);
      delete inputs[group][item.id];
      row.remove();
      if (window.updateModalLiveCalc) window.updateModalLiveCalc();
    });
    rowsWrap.appendChild(row);
  });

  head.querySelector('.add-btn').addEventListener('click', () => {
    const defaultCat = hasCategories ? getCategoryList(group)[0] : null;
    const row = el(`<div class="flex items-center justify-between gap-2 text-[12px] mb-2">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        ${hasCategories ? `<select class="cat-select text-[11px] font-medium rounded-md px-1.5 py-1 border outline-none shrink-0 cursor-pointer" style="color:${defaultCat.color}; border-color:${hexToRgba(defaultCat.color, 0.5)}; background:${hexToRgba(defaultCat.color, 0.08)};">${buildCatSelectHtml(defaultCat.id)}</select>` : ''}
        <input type="text" placeholder="項目名稱" class="flex-1 min-w-0 border-b bg-transparent text-[12px] outline-none py-0.5" style="border-color:var(--line)"/>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <input type="number" value="0" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-new-btn text-[14px] font-bold px-1" style="color:var(--danger)">×</button>
      </div>
    </div>`);

    const labelInput = row.querySelector('input[type="text"]');
    const amountInput = row.querySelector('input[type="number"]');
    const entry = { label: '', input: amountInput, categoryId: defaultCat ? defaultCat.id : null };

    if (hasCategories) {
      const catSel = row.querySelector('.cat-select');
      catSel.addEventListener('change', () => {
        entry.categoryId = catSel.value;
        const c = getCategoryObj(group, catSel.value);
        catSel.style.color = c.color;
        catSel.style.borderColor = hexToRgba(c.color, 0.5);
        catSel.style.backgroundColor = hexToRgba(c.color, 0.08);
      });
    }

    labelInput.addEventListener('input', () => { entry.label = labelInput.value.trim(); });
    pendingNew[group].push(entry);
    amountInput.addEventListener('input', () => { if (window.updateModalLiveCalc) window.updateModalLiveCalc(); });
    row.querySelector('.del-new-btn').addEventListener('click', () => {
      pendingNew[group] = pendingNew[group].filter(x => x !== entry);
      row.remove();
      if (window.updateModalLiveCalc) window.updateModalLiveCalc();
    });
    rowsWrap.appendChild(row);
    requestAnimationFrame(() => labelInput.focus());
  });
}

function openFirstReviewModal(onCommit) {
  const color = state.theme.finance;
  const inputs = { bank: {}, expense: {}, plan: {} };
  const pendingNew = { bank: [], expense: [], plan: [] };
  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">第一次盤點（發薪日：預算劃撥）</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">薪水進帳，可為各筆支出與計畫指定彩色分類標籤（如卡費、債務、旅遊、儲蓄）。</p>
    <label class="text-[12px] block" style="color:var(--ink-soft)">盤點日期</label>
  </div>`);

  const dateInput = el(`<input type="date" value="${todayISO()}" class="w-full mt-1 mb-4 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/>`);
  wrap.appendChild(dateInput);

  window.updateModalLiveCalc = () => {
    const getSum = g => [...wrap.querySelectorAll(`.section-rows-${g} input[type="number"]`)].reduce((s, inp) => s + (parseFloat(inp.value) || 0), 0);
    const sumA = getSum('bank'), sumB = getSum('expense'), sumC = getSum('plan');
    const barA = wrap.querySelector('.stat-bar-bank'), barB = wrap.querySelector('.stat-bar-expense'), barC = wrap.querySelector('.stat-bar-plan');
    if (barA) barA.innerHTML = `<span>現有金流總額 (A)</span><span class="font-bold font-mono">NT$ ${sumA.toLocaleString()}</span>`;
    if (barB) barB.innerHTML = `<span>預留常態支出 (B)</span><span class="font-bold font-mono">NT$ ${sumB.toLocaleString()}</span>`;
    if (barC) barC.innerHTML = `<span>可分配餘額 (A − B)</span><span class="font-bold font-mono">NT$ ${(sumA - sumB).toLocaleString()}</span>`;
  };

  const prev = latestPeriod();
  buildFinanceSectionEditor(wrap, 'bank', 'A．可運用現金流', 'var(--sage)', inputs, pendingNew, item => prev && item.first ? item.first[prev.id] : null);
  buildFinanceSectionEditor(wrap, 'expense', 'B．支出口袋明細', color, inputs, pendingNew, item => prev && item.first ? item.first[prev.id] : null);
  buildFinanceSectionEditor(wrap, 'plan', 'C．計畫口袋明細', 'var(--gold)', inputs, pendingNew, item => prev && item.first ? item.first[prev.id] : null);

  const footer = el(`<div class="flex justify-end gap-2 mt-4"><button id="rvCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button><button id="rvSubmit" class="text-[13px] px-4 py-2 rounded-lg" style="background:${color};color:${contrastText(color)}">送出第一次盤點</button></div>`);
  wrap.appendChild(footer);

  footer.querySelector('#rvCancel').addEventListener('click', closeModal);
  footer.querySelector('#rvSubmit').addEventListener('click', () => {
    const period = { id: 'pr' + uid(), month: (dateInput.value || state.todayISO).slice(0, 7), firstDate: dateInput.value || state.todayISO, secondDate: null };
    state.finance.periods.push(period);
    ['bank', 'expense', 'plan'].forEach(group => {
      state.finance[group].forEach(item => {
        const inp = inputs[group][item.id];
        if (inp && inp.value !== '') item.first[period.id] = parseFloat(inp.value) || 0;
      });
      pendingNew[group].forEach(entry => {
        if (!entry.label) return;
        const newItem = { id: 'x' + uid(), label: entry.label, first: { [period.id]: parseFloat(entry.input.value) || 0 }, second: {} };
        if (entry.categoryId) newItem.categoryId = entry.categoryId;
        state.finance[group].push(newItem);
      });
    });
    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
  window.updateModalLiveCalc();
}

function openSecondReviewModal(period, onCommit) {
  const color = state.theme.finance;
  const inputs = { bank: {}, expense: {}, plan: {} };
  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">第二次盤點（檢視實際花費）</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">填入當下存款與卡費實繳金額，檢視本期省下的花費。</p>
  </div>`);
  const dateInput = el(`<input type="date" value="${period.secondDate || state.todayISO}" class="w-full mt-1 mb-4 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/>`);
  wrap.appendChild(dateInput);

  ['bank', 'expense', 'plan'].forEach(group => {
    const titles = { bank: 'A．當下實質金流', expense: 'B．支出口袋實繳', plan: 'C．計畫口袋實存' };
    const hasCat = group === 'expense' || group === 'plan';
    wrap.appendChild(el(`<div class="mt-3 mb-1.5 text-[11px] font-mono tracking-widest" style="color:${color}">${titles[group]}</div>`));

    itemsInPeriod(group, period.id).forEach(item => {
      const fVal = item.first[period.id];
      const sVal = item.second[period.id];
      const cat = hasCat ? getCategoryObj(group, item.categoryId) : null;
      const badge = cat ? `<span class="text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0" style="background:${hexToRgba(cat.color, 0.14)}; color:${cat.color};">${cat.name}</span>` : '';

      const row = el(`<div class="flex items-center gap-2 text-[12px] mb-1.5">
        ${badge}
        <span class="flex-1 truncate">${item.label}</span>
        <span class="w-16 text-right font-mono text-gray-400">${fVal == null ? '—' : fVal.toLocaleString()}</span>
        <input type="number" value="${sVal == null ? (fVal || 0) : sVal}" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
      </div>`);
      inputs[group][item.id] = row.querySelector('input');
      wrap.appendChild(row);
    });
  });

  const footer = el(`<div class="flex justify-end gap-2 mt-4"><button id="rvCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button><button id="rvSubmit" class="text-[13px] px-4 py-2 rounded-lg" style="background:${color};color:${contrastText(color)}">送出第二次盤點</button></div>`);
  wrap.appendChild(footer);
  footer.querySelector('#rvCancel').addEventListener('click', closeModal);
  footer.querySelector('#rvSubmit').addEventListener('click', () => {
    period.secondDate = dateInput.value || state.todayISO;
    ['bank', 'expense', 'plan'].forEach(group => {
      state.finance[group].forEach(item => { const inp = inputs[group][item.id]; if (inp && inp.value !== '') item.second[period.id] = parseFloat(inp.value) || 0; });
    });
    closeModal();

    const lineConfig = state.integrations.find(it => it.id === 'line');
    if (lineConfig && lineConfig.notifySettings && lineConfig.notifySettings.financeCompletedNotify !== false) {
      const nickFinance = (state.nicknames && state.nicknames.finance) || "諾米";
      const firstBankSum = itemsInPeriod('bank', period.id).reduce((s, it) => s + (it.first[period.id] || 0), 0);
      const expenseEff = sumEffective('expense', period.id);
      const firstExpenseSum = itemsInPeriod('expense', period.id).reduce((s, it) => s + (it.first[period.id] || 0), 0);
      const secondExpenseSum = sumPhase('expense', period.id, 'second');
      const savedMoney = firstExpenseSum - secondExpenseSum;
      sendLineNotification(`💰 ${nickFinance}資產盤點簡報\n・總收入：NT$ ${firstBankSum.toLocaleString()}\n・總支出：NT$ ${expenseEff.toLocaleString()}\n・預算損益：${savedMoney >= 0 ? '+' : ''}NT$ ${savedMoney.toLocaleString()}`);
    }

    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

// ============================================================
// 動用計畫口袋資金 Modal（局部即時更新，不重整畫面）
// ============================================================
function openUsePlanModal(item, accumulatedTotal, onPartialRefresh) {
  const color = state.theme.finance;
  const form = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">使用計畫口袋資金</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">項目：「${item.label}」 · 目前累計 NT$ <span class="font-mono font-bold" style="color:var(--ink)">${accumulatedTotal.toLocaleString()}</span></p>
    <label class="text-[12px] block mb-2" style="color:var(--ink-soft)">本次動用金額
      <div class="flex gap-2 mt-1">
        <input id="useAmtInput" type="number" placeholder="請輸入金額" min="1" max="${accumulatedTotal}" class="flex-1 border rounded-lg px-3 py-2 text-[13px] font-mono" style="border-color:var(--line)"/>
        <button type="button" id="btnUseAll" class="text-[12px] px-3 py-2 rounded-lg border shrink-0 font-medium hover:bg-gray-50" style="border-color:var(--line);color:var(--ink)">全額動用 (${accumulatedTotal.toLocaleString()})</button>
      </div>
    </label>
    <div id="usePlanErr" class="text-[12px] mb-2 hidden" style="color:#B23A3A">請輸入大於 0 的有效金額。</div>
    <div class="flex justify-end gap-2 mt-5">
      <button id="useCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="useSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${color};color:${contrastText(color)}">確認扣抵</button>
    </div>
  </div>`);

  const amtInput = form.querySelector('#useAmtInput');
  const errDiv = form.querySelector('#usePlanErr');
  form.querySelector('#btnUseAll').addEventListener('click', () => { amtInput.value = accumulatedTotal; errDiv.classList.add('hidden'); });
  form.querySelector('#useCancel').addEventListener('click', closeModal);

  form.querySelector('#useSubmit').addEventListener('click', () => {
    const useVal = parseFloat(amtInput.value);
    if (isNaN(useVal) || useVal <= 0 || useVal > accumulatedTotal) {
      errDiv.textContent = `請輸入 1 至 ${accumulatedTotal.toLocaleString()} 之間的有效金額。`;
      errDiv.classList.remove('hidden');
      return;
    }

    if (useVal >= accumulatedTotal) {
      state.finance.plan = state.finance.plan.filter(x => x.id !== item.id);
    } else {
      let remain = useVal;
      const sortedPeriods = [...state.finance.periods].sort((a, b) => new Date(b.firstDate) - new Date(a.firstDate));
      for (const p of sortedPeriods) {
        if (remain <= 0) break;
        const key = (item.second && item.second[p.id] != null) ? 'second' : 'first';
        const curVal = item[key][p.id] || 0;
        if (curVal > 0) {
          if (curVal >= remain) { item[key][p.id] = curVal - remain; remain = 0; }
          else { remain -= curVal; item[key][p.id] = 0; }
        }
      }
    }

    closeModal();
    saveState();
    if (onPartialRefresh) onPartialRefresh();
  });

  openModal(form);
}

// ============================================================
// 🖱️ 原生滑鼠拖曳排序（Drag & Drop）+ 即時局部渲染
// ============================================================
function attachPocketDragAndDrop(cardEl, groupKey, itemId, containerEl, reRenderGroupFn) {
  cardEl.setAttribute('draggable', 'true');

  cardEl.addEventListener('dragstart', e => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({ groupKey, itemId }));
    requestAnimationFrame(() => cardEl.classList.add('pocket-dragging'));
  });

  cardEl.addEventListener('dragend', () => {
    cardEl.classList.remove('pocket-dragging');
    containerEl.querySelectorAll('.pocket-drag-over').forEach(el => el.classList.remove('pocket-drag-over'));
  });

  cardEl.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!cardEl.classList.contains('pocket-dragging')) cardEl.classList.add('pocket-drag-over');
  });

  cardEl.addEventListener('dragleave', () => cardEl.classList.remove('pocket-drag-over'));

  cardEl.addEventListener('drop', e => {
    e.preventDefault();
    cardEl.classList.remove('pocket-drag-over');

    let payload;
    try { payload = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
    if (!payload || payload.groupKey !== groupKey || payload.itemId === itemId) return;

    const list = state.finance[groupKey];
    const fromIdx = list.findIndex(x => x.id === payload.itemId);
    const toIdx = list.findIndex(x => x.id === itemId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [movedItem] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, movedItem);

    reRenderGroupFn(); // 僅局部即時重新繪製該口袋網格
    saveState();       // 背景存檔
  });
}

// ============================================================
// 渲染：支出口袋卡片區（區塊 B，支援彩色分類標籤 + 即時切換標籤）
// ============================================================
function buildExpensePocketsSection(latest, color) {
  const section = el(`<div class="mb-8">
    <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
      <div>
        <div class="text-[11px] font-mono tracking-widest" style="color:${color}">EXPENSE POCKETS · 區塊 B</div>
        <h2 class="font-display font-bold text-[18px]" style="color:var(--ink)">支出口袋（卡費、債務、生活與固定預留）</h2>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" id="btnManageExpCat" class="text-[11px] px-2.5 py-1 rounded-full border bg-white font-medium hover:bg-gray-50 transition-colors" style="border-color:var(--line);color:var(--ink)">🏷️ 分類與顏色設定</button>
        <span class="text-[11px] hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border bg-white" style="border-color:var(--line);color:var(--ink-soft)">✋ 按住卡片拖曳排序</span>
      </div>
    </div>
    <div id="expenseCardsGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"></div>
  </div>`);

  const grid = section.querySelector('#expenseCardsGrid');

  const renderExpenseCards = () => {
    grid.innerHTML = '';
    const items = state.finance.expense || [];

    if (!items.length) {
      grid.appendChild(el(`<div class="col-span-full card rounded-xl p-6 text-center text-[13px]" style="color:var(--ink-soft)">尚未建立任何支出口袋，請點擊上方「發薪預算劃撥」新增項目。</div>`));
      return;
    }

    const diffFn = FINANCE_DIFF_FORMULA.expense;

    items.forEach(item => {
      const cat = getCategoryObj('expense', item.categoryId);
      const f = item.first ? item.first[latest.id] : null;
      const s = item.second ? item.second[latest.id] : null;
      const diff = (f != null && s != null) ? diffFn(f, s) : null;
      const effVal = s != null ? s : (f != null ? f : 0);
      const ratio = (f && f > 0 && s != null) ? Math.min(100, Math.round((s / f) * 100)) : (f != null ? 100 : 0);
      const isOver = diff != null && diff < 0;

      const statusBadge = diff == null
        ? `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 shrink-0">待二盤實繳</span>`
        : (diff >= 0
            ? `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0" style="background:#E7EBE2;color:var(--good)">省下 +${diff.toLocaleString()}</span>`
            : `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0" style="background:#FDECEC;color:var(--danger)">超支 ${diff.toLocaleString()}</span>`);

      const card = el(`<div class="card rounded-xl p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing select-none transition-all" style="border-top: 4px solid ${cat.color};">
        <div>
          <!-- 頂部：分類彩色膠囊標籤 + 結算狀態 -->
          <div class="flex items-center justify-between gap-2 mb-2.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-gray-300 text-[12px] shrink-0" title="拖曳排序">⋮⋮</span>
              <span class="cat-badge text-[10px] font-bold px-2.5 py-0.5 rounded-full cursor-pointer transition-transform hover:scale-105" style="background:${hexToRgba(cat.color, 0.15)}; color:${cat.color}; border:1px solid ${hexToRgba(cat.color, 0.35)}" title="點擊快速切換分類">${cat.name}</span>
            </div>
            ${statusBadge}
          </div>

          <!-- 名目與金額 -->
          <div class="font-display font-bold text-[15px] truncate mb-2" style="color:var(--ink)">${item.label}</div>
          <div class="mb-3">
            <div class="text-[10px] font-mono" style="color:var(--ink-soft)">${s != null ? '二盤實際支出' : '一盤預留預算'}</div>
            <div class="text-[20px] font-mono font-bold" style="color:${isOver ? 'var(--danger)' : 'var(--ink)'}">NT$ ${effVal.toLocaleString()}</div>
          </div>
        </div>

        <div>
          <div class="w-full h-1.5 rounded-full mb-2.5 overflow-hidden" style="background:var(--paper-deep)">
            <div class="h-1.5 rounded-full transition-all duration-300" style="width:${ratio}%; background:${isOver ? 'var(--danger)' : cat.color};"></div>
          </div>
          <div class="flex items-center justify-between text-[11px] font-mono pt-2 border-t" style="border-color:var(--line); color:var(--ink-soft)">
            <span>預估：${f != null ? f.toLocaleString() : '—'}</span>
            <span>實繳：${s != null ? s.toLocaleString() : '—'}</span>
          </div>
        </div>
      </div>`);

      // 點擊彩色標籤可直接輪替切換分類，局部即時渲染
      const badgeEl = card.querySelector('.cat-badge');
      badgeEl.addEventListener('mousedown', e => e.stopPropagation());
      badgeEl.addEventListener('click', e => {
        e.stopPropagation();
        const list = getCategoryList('expense');
        const curIdx = list.findIndex(c => c.id === cat.id);
        const nextCat = list[(curIdx + 1) % list.length];
        item.categoryId = nextCat.id;
        renderExpenseCards();
        saveState();
      });

      attachPocketDragAndDrop(card, 'expense', item.id, grid, renderExpenseCards);
      grid.appendChild(card);
    });
  };

  section.querySelector('#btnManageExpCat').addEventListener('click', () => {
    openPocketCategoryManager('expense', renderExpenseCards);
  });

  renderExpenseCards();
  return section;
}

// ============================================================
// 渲染：計畫口袋獨立卡片區（區塊 C，完全與支出口袋分離 + 自訂彩色標籤）
// ============================================================
function buildPlanPocketsSection(latest) {
  const section = el(`<div class="mb-8 pt-6 border-t" style="border-color:var(--line)">
    <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
      <div>
        <div class="text-[11px] font-mono tracking-widest" style="color:var(--gold)">PLAN POCKETS · 區塊 C（獨立儲蓄與目標）</div>
        <h2 class="font-display font-bold text-[18px]" style="color:var(--ink)">計畫口袋（儲蓄、旅遊、進修、備用累積池）</h2>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" id="btnManagePlanCat" class="text-[11px] px-2.5 py-1 rounded-full border bg-white font-medium hover:bg-gray-50 transition-colors" style="border-color:var(--line);color:var(--ink)">🏷️ 分類與顏色設定</button>
        <span class="text-[11px] hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border bg-white" style="border-color:var(--line);color:var(--ink-soft)">✋ 按住卡片拖曳排序</span>
      </div>
    </div>
    <div id="planCardsGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"></div>
  </div>`);

  const grid = section.querySelector('#planCardsGrid');

  const renderPlanCards = () => {
    grid.innerHTML = '';
    const items = state.finance.plan || [];

    if (!items.length) {
      grid.appendChild(el(`<div class="col-span-full card rounded-xl p-6 text-center text-[13px]" style="color:var(--ink-soft)">目前沒有計畫口袋項目，可在「發薪預算劃撥」中新增儲蓄或旅遊計畫。</div>`));
      return;
    }

    items.forEach(item => {
      const cat = getCategoryObj('plan', item.categoryId);
      const accumulatedTotal = state.finance.periods.reduce((sum, p) => {
        const sVal = item.second && item.second[p.id] != null ? item.second[p.id] : null;
        const fVal = item.first && item.first[p.id] != null ? item.first[p.id] : null;
        return sum + (sVal != null ? sVal : (fVal || 0));
      }, 0);

      const curF = item.first ? (item.first[latest.id] || 0) : 0;
      const curS = item.second && item.second[latest.id] != null ? item.second[latest.id] : null;
      const thisPeriodAdded = curS != null ? curS : curF;

      const card = el(`<div class="card rounded-xl p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing select-none transition-all" style="border-top: 4px solid ${cat.color}; background: linear-gradient(to bottom, #ffffff, #FDFBF7);">
        <div>
          <!-- 頂部：計畫分類彩色膠囊標籤 + 本期提撥 -->
          <div class="flex items-center justify-between gap-2 mb-2.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-gray-300 text-[12px] shrink-0" title="拖曳排序">⋮⋮</span>
              <span class="cat-badge text-[10px] font-bold px-2.5 py-0.5 rounded-full cursor-pointer transition-transform hover:scale-105" style="background:${hexToRgba(cat.color, 0.15)}; color:${cat.color}; border:1px solid ${hexToRgba(cat.color, 0.35)}" title="點擊快速切換分類">${cat.name}</span>
            </div>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full font-medium shrink-0" style="background:${hexToRgba(cat.color, 0.12)};color:${cat.color}">本期 +${thisPeriodAdded.toLocaleString()}</span>
          </div>

          <div class="font-display font-bold text-[15px] truncate mb-2" style="color:var(--ink)">${item.label}</div>
          <div class="mb-4">
            <div class="text-[10px] font-mono" style="color:var(--ink-soft)">口袋目前累積總額</div>
            <div class="text-[22px] font-mono font-bold" style="color:${cat.color}">NT$ ${accumulatedTotal.toLocaleString()}</div>
          </div>
        </div>

        <div class="pt-2.5 border-t flex items-center justify-between" style="border-color:var(--line)">
          <span class="text-[11px]" style="color:var(--ink-soft)">專款專用資金池</span>
          <button type="button" class="use-plan-btn text-[11px] px-3 py-1.5 rounded-lg border font-medium transition-colors hover:bg-gray-50" style="border-color:${cat.color};color:${cat.color}">動用計畫現金</button>
        </div>
      </div>`);

      // 點擊彩色標籤可直接輪替切換分類，局部即時渲染
      const badgeEl = card.querySelector('.cat-badge');
      badgeEl.addEventListener('mousedown', e => e.stopPropagation());
      badgeEl.addEventListener('click', e => {
        e.stopPropagation();
        const list = getCategoryList('plan');
        const curIdx = list.findIndex(c => c.id === cat.id);
        const nextCat = list[(curIdx + 1) % list.length];
        item.categoryId = nextCat.id;
        renderPlanCards();
        saveState();
      });

      const useBtn = card.querySelector('.use-plan-btn');
      useBtn.addEventListener('mousedown', e => e.stopPropagation());
      useBtn.addEventListener('click', e => {
        e.stopPropagation();
        openUsePlanModal(item, accumulatedTotal, renderPlanCards);
      });

      attachPocketDragAndDrop(card, 'plan', item.id, grid, renderPlanCards);
      grid.appendChild(card);
    });
  };

  section.querySelector('#btnManagePlanCat').addEventListener('click', () => {
    openPocketCategoryManager('plan', renderPlanCards);
  });

  renderPlanCards();
  return section;
}

// ============================================================
// 主視圖：資產 Reserve
// ============================================================
export function renderReserve(onCommit) {
  normalizeFinanceShape();
  const color = state.theme.finance;
  const wrap = el(`<div></div>`);
  wrap.appendChild(agentPageHeader('finance', 'BI-WEEKLY REVIEW', '資產 Reserve'));

  const latest = latestPeriod();

  if (!latest) {
    const initCard = el(`<div class="card rounded-xl p-8 mb-6 text-center flex flex-col items-center">
      <div class="text-[15px] font-medium mb-2">👋 歡迎使用資產盤點系統</div>
      <div class="text-[13px] mb-5 max-w-[420px]" style="color:var(--ink-soft)">請先建立你的第一次發薪日預算盤點，記錄帳戶餘額、支出口袋與計畫儲蓄。</div>
      <button id="btnInitSetup" class="rounded-lg px-5 py-2.5 text-[13px] font-medium" style="background:${color};color:${contrastText(color)};">＋ 開始第一次盤點</button>
    </div>`);
    initCard.querySelector('#btnInitSetup').addEventListener('click', () => openFirstReviewModal(onCommit));
    wrap.appendChild(initCard);
    return wrap;
  }

  // 1. 頂部四大核心數據儀表板
  const firstBankSum = itemsInPeriod('bank', latest.id).reduce((s, it) => s + (it.first[latest.id] || 0), 0);
  const expenseEff = sumEffective('expense', latest.id);
  const firstExpenseSum = itemsInPeriod('expense', latest.id).reduce((s, it) => s + (it.first[latest.id] || 0), 0);
  const secondExpenseSum = sumPhase('expense', latest.id, 'second');
  const hasSecondReview = latest.secondDate != null;
  const savedMoney = hasSecondReview ? (firstExpenseSum - secondExpenseSum) : 0;
  const nextDate = nextBiweeklyDate(state.todayISO);
  const countdownDays = diffDays(state.todayISO, nextDate);

  wrap.appendChild(el(`<div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">本月總收入 (區塊 A)</div><div class="text-[20px] font-display font-bold">NT$ ${firstBankSum.toLocaleString()}</div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">本月總支出 (區塊 B)</div><div class="text-[20px] font-display font-bold" style="color:${color}">NT$ ${expenseEff.toLocaleString()}</div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">本月預算損益</div><div class="text-[20px] font-display font-bold" style="color:${savedMoney >= 0 ? 'var(--good)' : 'var(--danger)'}">${hasSecondReview ? (savedMoney >= 0 ? '+' : '') + 'NT$ ' + savedMoney.toLocaleString() : '待二盤結算'}</div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">下一次盤點倒數</div><div class="text-[20px] font-display font-bold" style="color:${color}">${countdownDays === 0 ? '今天盤點！' : countdownDays + ' 天'}</div></div>
  </div>`));

  // 2. 雙週盤點操作按鈕列
  const open = findOpenPeriod();
  const heroBtnRow = el(`<div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
    <button id="heroFirstBtn" class="card rounded-xl p-5 text-left hover:shadow-md flex items-center justify-between border-l-4" style="border-left-color:var(--sage)">
      <div><div class="text-[11px] font-mono mb-1" style="color:var(--sage)">① 月初發薪日盤點</div><div class="text-[15px] font-bold">發薪預算劃撥</div></div><span class="text-[18px]">➔</span>
    </button>
    <button id="heroSecondBtn" class="card rounded-xl p-5 text-left hover:shadow-md flex items-center justify-between border-l-4 ${!open ? 'opacity-50 cursor-not-allowed' : ''}" style="border-left-color:${color}">
      <div><div class="text-[11px] font-mono mb-1" style="color:${color}">② 每月 18 號結算盤點</div><div class="text-[15px] font-bold">卡費實繳與餘額加碼</div></div><span class="text-[18px]">➔</span>
    </button>
  </div>`);
  heroBtnRow.querySelector('#heroFirstBtn').addEventListener('click', () => openFirstReviewModal(onCommit));
  if (open) heroBtnRow.querySelector('#heroSecondBtn').addEventListener('click', () => openSecondReviewModal(open, onCommit));
  wrap.appendChild(heroBtnRow);

  // 3. 區塊 A：可運用現金流
  const bankItems = itemsInPeriod('bank', latest.id);
  wrap.appendChild(el(`<div class="card rounded-xl p-4 mb-8 flex items-center justify-between flex-wrap gap-3" style="border-left: 4px solid var(--sage);">
    <div class="flex items-center gap-2">
      <span class="text-[11px] font-mono tracking-widest font-bold" style="color:var(--sage)">A．可運用現金流帳戶</span>
      <span class="text-[11px] text-gray-400">(${fmt(latest.firstDate)})</span>
    </div>
    <div class="flex items-center gap-4 flex-wrap">
      ${bankItems.map(b => {
        const val = b.second && b.second[latest.id] != null ? b.second[latest.id] : (b.first[latest.id] || 0);
        return `<div class="text-[12px] font-mono"><span class="text-gray-500">${b.label}：</span><span class="font-bold">NT$ ${val.toLocaleString()}</span></div>`;
      }).join('')}
    </div>
  </div>`));

  // 4. 區塊 B：支出口袋卡片式網格（含彩色標籤 + 拖曳局部渲染）
  wrap.appendChild(buildExpensePocketsSection(latest, color));

  // 5. 區塊 C：計畫口袋獨立卡片區（與支出完全分離 + 含彩色標籤 + 拖曳局部渲染）
  wrap.appendChild(buildPlanPocketsSection(latest));

  return wrap;
}
