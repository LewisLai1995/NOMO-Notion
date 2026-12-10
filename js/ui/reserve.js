import { state, latestPeriod, findOpenPeriod, sumEffective, sumPhase, itemsInPeriod, nextBiweeklyDate, normalizeFinanceShape } from '../state.js';
import { el, fmt, diffDays, uid, contrastText, hexToRgba, FINANCE_DIFF_FORMULA, todayISO, PALETTE, PALETTE_NAMES } from '../utils.js';
import { saveState } from '../firebase.js';
import { openModal, closeModal, confirmModal, alertModal, agentPageHeader } from './components.js';
import { sendLineNotification } from '../integrations.js';

function getCategoryList(group) {
  normalizeFinanceShape();
  return group === 'expense' ? state.finance.expenseCategories : (group === 'plan' ? state.finance.planCategories : []);
}

function getCategoryObj(group, catId) {
  const list = getCategoryList(group);
  return list.find(c => c.id === catId) || list[0] || { id: '', name: '未分類', color: '#6B705C' };
}

// ============================================================
// 🏷️ 自訂分類標籤與顏色管理彈窗
// ============================================================
function openPocketCategoryManager(group, onUpdated) {
  const title = group === 'expense' ? '管理「支出口袋」分類標籤' : '管理「計畫性支出」分類標籤';
  const catList = getCategoryList(group);
  let selectedColor = PALETTE[0];

  const overlay = el(`<div id="subCatOverlay" class="fixed inset-0 z-[60] flex items-center justify-center p-6" style="background:rgba(43,42,40,0.45);"></div>`);
  const box = el(`<div class="bg-white rounded-2xl p-6 w-full max-w-[440px] max-h-[82vh] overflow-y-auto scrollbar-thin fade-in" style="box-shadow:0 8px 28px rgba(43,42,40,0.16);border:1px solid var(--line);">
    <div class="font-display font-bold text-[18px] mb-1" style="color:var(--ink)">${title}</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">新增專屬分類並自訂標籤顏色，讓表格一目了然。</p>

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
          <input type="color" value="${cat.color}" class="cat-color-edit w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0" title="點擊修改顏色"/>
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
// 盤點名目編輯器（支援直接修改現有名目名稱 + 彩色標籤選擇）
// ============================================================
function buildFinanceSectionEditor(wrap, group, title, sColor, inputs, pendingNew, valueForItem) {
  const hasCategories = group === 'expense' || group === 'plan';
  const head = el(`<div class="mt-4 mb-2">
    <div class="flex items-center justify-between">
      <span class="text-[11px] font-mono tracking-widest" style="color:${sColor}">${title}</span>
      <div class="flex items-center gap-3 shrink-0 ml-3">
        ${hasCategories ? `<button type="button" class="manage-cat-btn text-[11px] font-medium hover:underline" style="color:var(--ink-soft)">🏷️ 管理標籤</button>` : ''}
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
        <input type="text" value="${String(item.label).replace(/"/g, '&quot;')}" title="點擊修改項目名稱" class="item-label-edit flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] text-[12px] font-medium outline-none py-0.5" style="color:var(--ink)"/>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 border text-gray-500">上次: ${lastVal != null ? 'NT$ ' + lastVal.toLocaleString() : '—'}</span>
        <input type="number" value="${defaultInpVal}" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-item-btn text-[14px] font-bold px-1" style="color:var(--danger)">×</button>
      </div>
    </div>`);

    // 允許直接在彈窗內修改項目名稱
    const labelEdit = row.querySelector('.item-label-edit');
    labelEdit.addEventListener('change', () => {
      const val = labelEdit.value.trim();
      if (val) item.label = val;
      else labelEdit.value = item.label;
    });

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
        <input type="text" placeholder="項目名稱" class="new-label-inp flex-1 min-w-0 border-b bg-transparent text-[12px] outline-none py-0.5" style="border-color:var(--line)"/>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <input type="number" value="0" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-new-btn text-[14px] font-bold px-1" style="color:var(--danger)">×</button>
      </div>
    </div>`);

    const labelInput = row.querySelector('.new-label-inp');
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
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">薪水進帳，預留卡費與常態支出，剩餘資金劃撥至計畫儲蓄與日常零用。</p>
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
  buildFinanceSectionEditor(wrap, 'expense', 'B．預留常態性支出', color, inputs, pendingNew, item => prev && item.first ? item.first[prev.id] : null);
  buildFinanceSectionEditor(wrap, 'plan', 'C．計畫性支出', 'var(--gold)', inputs, pendingNew, item => prev && item.first ? item.first[prev.id] : null);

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
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">填入當下存款與卡費實繳金額，檢視本期省下的花費（可直接修改項目名稱）。</p>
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
        <input type="text" value="${String(item.label).replace(/"/g, '&quot;')}" class="sec-label-edit flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] outline-none py-0.5"/>
        <span class="w-16 text-right font-mono text-gray-400">${fVal == null ? '—' : fVal.toLocaleString()}</span>
        <input type="number" value="${sVal == null ? (fVal || 0) : sVal}" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
      </div>`);

      const lblEdit = row.querySelector('.sec-label-edit');
      lblEdit.addEventListener('change', () => {
        const val = lblEdit.value.trim();
        if (val) item.label = val;
        else lblEdit.value = item.label;
      });

      inputs[group][item.id] = row.querySelector('input[type="number"]');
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
// 動用計畫性支出資金 Modal（局部即時刷新）
// ============================================================
function openUsePlanModal(item, accumulatedTotal, onPartialRefresh) {
  const color = state.theme.finance;
  const form = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">使用計畫資金</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">項目：「${item.label}」 · 目前累計 NT$ <span class="font-mono font-bold" style="color:var(--ink)">${accumulatedTotal.toLocaleString()}</span></p>
    <label class="text-[12px] block mb-2" style="color:var(--ink-soft)">本次動用金額
      <div class="flex gap-2 mt-1">
        <input id="useAmtInput" type="number" placeholder="請輸入金額" min="1" max="${accumulatedTotal}" class="flex-1 border rounded-lg px-3 py-2 text-[13px] font-mono" style="border-color:var(--line)"/>
        <button type="button" id="btnUseAll" class="text-[12px] px-3 py-2 rounded-lg border shrink-0 font-medium hover:bg-gray-50" style="border-color:var(--line);color:var(--ink)">全額 (${accumulatedTotal.toLocaleString()})</button>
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
// 🖱️ 表格列（<tr>）原生滑鼠拖曳排序 + 局部即時渲染
// ============================================================
function attachTableRowDrag(trEl, groupKey, itemId, tbodyEl, reRenderTableFn) {
  trEl.setAttribute('draggable', 'true');

  trEl.addEventListener('dragstart', e => {
    // 若使用者正在輸入框內編輯文字，則不觸發列拖曳
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({ groupKey, itemId }));
    requestAnimationFrame(() => trEl.classList.add('pocket-dragging'));
  });

  trEl.addEventListener('dragend', () => {
    trEl.classList.remove('pocket-dragging');
    tbodyEl.querySelectorAll('.pocket-drag-over').forEach(el => el.classList.remove('pocket-drag-over'));
  });

  trEl.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!trEl.classList.contains('pocket-dragging')) trEl.classList.add('pocket-drag-over');
  });

  trEl.addEventListener('dragleave', () => trEl.classList.remove('pocket-drag-over'));

  trEl.addEventListener('drop', e => {
    e.preventDefault();
    trEl.classList.remove('pocket-drag-over');

    let payload;
    try { payload = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
    if (!payload || payload.groupKey !== groupKey || payload.itemId === itemId) return;

    const list = state.finance[groupKey];
    const fromIdx = list.findIndex(x => x.id === payload.itemId);
    const toIdx = list.findIndex(x => x.id === itemId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [movedItem] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, movedItem);

    reRenderTableFn(); // 僅局部即時重新繪製表格，不重整畫面
    saveState();       // 背景存檔
  });
}

// ============================================================
// 主視圖：資產 Reserve（經典整齊表格式 + 直接點擊改名 + 彩色標籤 + 拖曳列排序）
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
      <div class="text-[13px] mb-5 max-w-[420px]" style="color:var(--ink-soft)">請先建立你的第一次發薪日預算盤點，記錄帳戶餘額、常態支出與計畫儲蓄。</div>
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

  // 3. 經典整齊明細表（包含 A 現金流 + B 支出口袋，支援直接點擊改名、拖曳列與彩色標籤）
  const mainTableCard = el(`<div class="card rounded-xl p-5 mb-6 overflow-x-auto scrollbar-thin">
    <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
      <div class="text-[13px] font-medium">本期收支盤點明細（${fmt(latest.firstDate)}${latest.secondDate ? ` ～ ${fmt(latest.secondDate)}` : ''}）</div>
      <div class="flex items-center gap-2">
        <button type="button" id="btnTableExpCat" class="text-[11px] px-2.5 py-1 rounded-lg border hover:bg-gray-50 font-medium" style="border-color:var(--line)">🏷️ 管理支出標籤</button>
        <span class="text-[11px] text-gray-400">✏️ 點擊名稱可直接修改 · ✋ 按住列拖曳排序</span>
      </div>
    </div>
    <table class="w-full min-w-[480px]">
      <thead>
        <tr class="border-b" style="border-color:var(--line)">
          <th class="text-left pb-2 text-[11px]" style="color:var(--ink-soft)">項目與分類</th>
          <th class="text-right pb-2 pr-4 text-[11px]" style="color:var(--ink-soft)">第一次預估</th>
          <th class="text-right pb-2 pr-4 text-[11px]" style="color:var(--ink-soft)">第二次實繳</th>
          <th class="text-right pb-2 text-[11px]" style="color:var(--ink-soft)">差額 / 省下</th>
        </tr>
      </thead>
      <tbody id="mainFinanceTbody"></tbody>
    </table>
  </div>`);

  const mainTbody = mainTableCard.querySelector('#mainFinanceTbody');

  const renderMainTable = () => {
    mainTbody.innerHTML = '';

    const appendGroupRows = (title, c, group) => {
      const items = state.finance[group].filter(it => (it.first && it.first[latest.id] != null) || (it.second && it.second[latest.id] != null));
      const diffFn = FINANCE_DIFF_FORMULA[group];
      const hasCat = group === 'expense';

      mainTbody.appendChild(el(`<tr><td colspan="4" class="pt-4 pb-1.5 text-[11px] font-mono tracking-widest font-bold" style="color:${c}">${title}</td></tr>`));

      let sumF = 0, sumS = 0, hasSecond = false;

      items.forEach(item => {
        const f = item.first ? item.first[latest.id] : null;
        const s = item.second ? item.second[latest.id] : null;
        sumF += f || 0;
        if (s != null) { sumS += s; hasSecond = true; }
        const diff = (f != null && s != null) ? diffFn(f, s) : null;

        const cat = hasCat ? getCategoryObj('expense', item.categoryId) : null;
        const badgeHtml = cat
          ? `<span class="cat-pill text-[10px] font-medium px-2 py-0.5 rounded-full cursor-pointer shrink-0" style="background:${hexToRgba(cat.color, 0.15)}; color:${cat.color}; border:1px solid ${hexToRgba(cat.color, 0.35)}" title="點擊切換分類">${cat.name}</span>`
          : '';

        const tr = el(`<tr class="hover:bg-gray-50/70 transition-colors cursor-grab active:cursor-grabbing select-none">
          <td class="py-1.5 text-[12px] pr-4">
            <div class="flex items-center gap-2">
              <span class="text-gray-300 text-[11px] shrink-0" title="按住拖曳排序">⋮⋮</span>
              ${badgeHtml}
              <input type="text" value="${String(item.label).replace(/"/g, '&quot;')}" title="點擊直接修改名稱" class="inline-name-input flex-1 min-w-[100px] bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] text-[12px] outline-none py-0.5 cursor-text" style="color:var(--ink)"/>
            </div>
          </td>
          <td class="py-1.5 text-[12px] font-mono text-right pr-4" style="${f == null ? 'color:var(--line)' : ''}">${f == null ? '—' : f.toLocaleString()}</td>
          <td class="py-1.5 text-[12px] font-mono text-right pr-4" style="${s == null ? 'color:var(--line)' : ''}">${s == null ? '—' : s.toLocaleString()}</td>
          <td class="py-1.5 text-[12px] font-mono text-right" style="color:${diff == null ? 'var(--line)' : (diff >= 0 ? 'var(--good)' : 'var(--danger)')}">${diff == null ? '—' : (diff > 0 ? '+' : '') + diff.toLocaleString()}</td>
        </tr>`);

        // 直接點擊名稱即時編輯與存檔
        const nameInput = tr.querySelector('.inline-name-input');
        nameInput.addEventListener('mousedown', e => e.stopPropagation());
        nameInput.addEventListener('click', e => e.stopPropagation());
        nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
        nameInput.addEventListener('change', () => {
          const newName = nameInput.value.trim();
          if (newName && newName !== item.label) {
            item.label = newName;
            saveState();
          } else {
            nameInput.value = item.label;
          }
        });

        if (hasCat) {
          const pill = tr.querySelector('.cat-pill');
          pill.addEventListener('mousedown', e => e.stopPropagation());
          pill.addEventListener('click', e => {
            e.stopPropagation();
            const list = getCategoryList('expense');
            const idx = list.findIndex(x => x.id === cat.id);
            item.categoryId = list[(idx + 1) % list.length].id;
            renderMainTable();
            saveState();
          });
        }

        attachTableRowDrag(tr, group, item.id, mainTbody, renderMainTable);
        mainTbody.appendChild(tr);
      });

      const sumDiff = hasSecond ? diffFn(sumF, sumS) : null;
      mainTbody.appendChild(el(`<tr class="border-t" style="border-color:var(--line)">
        <td class="py-2 text-[12px] font-semibold pr-4 pl-5">小計</td>
        <td class="py-2 text-[12px] font-mono font-semibold text-right pr-4">${sumF.toLocaleString()}</td>
        <td class="py-2 text-[12px] font-mono font-semibold text-right pr-4">${hasSecond ? sumS.toLocaleString() : '—'}</td>
        <td class="py-2 text-[12px] font-mono font-semibold text-right" style="color:${sumDiff == null ? 'var(--ink-soft)' : (sumDiff >= 0 ? 'var(--good)' : 'var(--danger)')}">${sumDiff == null ? '—' : (sumDiff > 0 ? '+' : '') + sumDiff.toLocaleString()}</td>
      </tr>`));
    };

    appendGroupRows('A．可運用現金流（薪資、配息等收入）', 'var(--sage)', 'bank');
    appendGroupRows('B．支出口袋（卡費、債務、生活與固定預留）', color, 'expense');
  };

  mainTableCard.querySelector('#btnTableExpCat').addEventListener('click', () => {
    openPocketCategoryManager('expense', renderMainTable);
  });

  renderMainTable();
  wrap.appendChild(mainTableCard);

  // 4. 獨立區塊 C：計畫性支出累積表（與支出完全分開，支援直接點擊改名 + 彩色標籤 + 拖曳列 + 動用資金）
  const planTableCard = el(`<div class="card rounded-xl p-5 mb-6 overflow-x-auto scrollbar-thin" style="border-left: 4px solid var(--gold);">
    <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
      <div>
        <div class="text-[11px] font-mono tracking-widest" style="color:var(--gold)">PLAN RESERVES · 區塊 C（獨立儲蓄與目標）</div>
        <div class="text-[14px] font-bold">計畫性支出累積池（儲蓄、旅遊、進修、備用）</div>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" id="btnTablePlanCat" class="text-[11px] px-2.5 py-1 rounded-lg border hover:bg-gray-50 font-medium" style="border-color:var(--line)">🏷️ 管理計畫標籤</button>
        <span class="text-[11px] text-gray-400">✏️ 點擊名稱可直接修改 · ✋ 按住列拖曳排序</span>
      </div>
    </div>
    <table class="w-full min-w-[480px]">
      <thead>
        <tr class="border-b" style="border-color:var(--line)">
          <th class="text-left pb-2 text-[11px]" style="color:var(--ink-soft)">計畫名稱與分類</th>
          <th class="text-right pb-2 pr-4 text-[11px]" style="color:var(--ink-soft)">本期提撥</th>
          <th class="text-right pb-2 pr-4 text-[11px]" style="color:var(--ink-soft)">目前累積總額</th>
          <th class="text-right pb-2 text-[11px]" style="color:var(--ink-soft)">操作</th>
        </tr>
      </thead>
      <tbody id="planFinanceTbody"></tbody>
    </table>
  </div>`);

  const planTbody = planTableCard.querySelector('#planFinanceTbody');

  const renderPlanTable = () => {
    planTbody.innerHTML = '';
    const items = state.finance.plan || [];

    if (!items.length) {
      planTbody.appendChild(el(`<tr><td colspan="4" class="py-4 text-center text-[12px]" style="color:var(--ink-soft)">目前沒有計畫性支出項目，可在「發薪預算劃撥」中新增。</td></tr>`));
      return;
    }

    let grandTotal = 0;

    items.forEach(item => {
      const cat = getCategoryObj('plan', item.categoryId);
      const accumulatedTotal = state.finance.periods.reduce((sum, p) => {
        const sVal = item.second && item.second[p.id] != null ? item.second[p.id] : null;
        const fVal = item.first && item.first[p.id] != null ? item.first[p.id] : null;
        return sum + (sVal != null ? sVal : (fVal || 0));
      }, 0);
      grandTotal += accumulatedTotal;

      const curF = item.first ? (item.first[latest.id] || 0) : 0;
      const curS = item.second && item.second[latest.id] != null ? item.second[latest.id] : null;
      const thisAdded = curS != null ? curS : curF;

      const tr = el(`<tr class="border-b last:border-b-0 hover:bg-amber-50/30 transition-colors cursor-grab active:cursor-grabbing select-none" style="border-color:var(--line)">
        <td class="py-2.5 text-[12px] pr-4">
          <div class="flex items-center gap-2">
            <span class="text-gray-300 text-[11px] shrink-0" title="按住拖曳排序">⋮⋮</span>
            <span class="cat-pill text-[10px] font-medium px-2 py-0.5 rounded-full cursor-pointer shrink-0" style="background:${hexToRgba(cat.color, 0.15)}; color:${cat.color}; border:1px solid ${hexToRgba(cat.color, 0.35)}" title="點擊切換分類">${cat.name}</span>
            <input type="text" value="${String(item.label).replace(/"/g, '&quot;')}" title="點擊直接修改名稱" class="inline-name-input flex-1 min-w-[100px] bg-transparent border-b border-transparent hover:border-[color:var(--line)] focus:border-[color:var(--ink)] text-[12px] font-medium outline-none py-0.5 cursor-text" style="color:var(--ink)"/>
          </div>
        </td>
        <td class="py-2.5 text-[12px] font-mono text-right pr-4" style="color:var(--ink-soft)">+${thisAdded.toLocaleString()}</td>
        <td class="py-2.5 text-[13px] font-mono font-bold text-right pr-4" style="color:${cat.color}">NT$ ${accumulatedTotal.toLocaleString()}</td>
        <td class="py-2.5 text-right">
          <button type="button" class="use-plan-btn text-[11px] px-2.5 py-1 rounded border font-medium hover:bg-white transition-colors" style="border-color:var(--line);color:var(--ink)">動用資金</button>
        </td>
      </tr>`);

      // 直接點擊名稱即時編輯與存檔
      const nameInput = tr.querySelector('.inline-name-input');
      nameInput.addEventListener('mousedown', e => e.stopPropagation());
      nameInput.addEventListener('click', e => e.stopPropagation());
      nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
      nameInput.addEventListener('change', () => {
        const newName = nameInput.value.trim();
        if (newName && newName !== item.label) {
          item.label = newName;
          saveState();
        } else {
          nameInput.value = item.label;
        }
      });

      const pill = tr.querySelector('.cat-pill');
      pill.addEventListener('mousedown', e => e.stopPropagation());
      pill.addEventListener('click', e => {
        e.stopPropagation();
        const list = getCategoryList('plan');
        const idx = list.findIndex(x => x.id === cat.id);
        item.categoryId = list[(idx + 1) % list.length].id;
        renderPlanTable();
        saveState();
      });

      const useBtn = tr.querySelector('.use-plan-btn');
      useBtn.addEventListener('mousedown', e => e.stopPropagation());
      useBtn.addEventListener('click', e => {
        e.stopPropagation();
        openUsePlanModal(item, accumulatedTotal, renderPlanTable);
      });

      attachTableRowDrag(tr, 'plan', item.id, planTbody, renderPlanTable);
      planTbody.appendChild(tr);
    });

    planTbody.appendChild(el(`<tr class="border-t" style="border-color:var(--line)">
      <td colspan="2" class="py-2 text-[12px] font-semibold pl-5">計畫累積總資產</td>
      <td class="py-2 text-[13px] font-mono font-bold text-right pr-4" style="color:var(--gold)">NT$ ${grandTotal.toLocaleString()}</td>
      <td></td>
    </tr>`));
  };

  planTableCard.querySelector('#btnTablePlanCat').addEventListener('click', () => {
    openPocketCategoryManager('plan', renderPlanTable);
  });

  renderPlanTable();
  wrap.appendChild(planTableCard);

  return wrap;
}
