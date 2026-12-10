import { state, latestPeriod, findOpenPeriod, sumEffective, sumPhase, itemsInPeriod, nextBiweeklyDate } from '../state.js';
import { el, fmt, diffDays, uid, contrastText, hexToRgba, FINANCE_DIFF_FORMULA, todayISO } from '../utils.js';
import { openModal, closeModal, confirmModal, alertModal, agentPageHeader } from './components.js';
import { sendLineNotification } from '../integrations.js';

function buildFinanceSectionEditor(wrap, group, title, sColor, inputs, pendingNew, valueForItem) {
  const head = el(`<div class="mt-4 mb-2">
    <div class="flex items-center justify-between"><span class="text-[11px] font-mono tracking-widest" style="color:${sColor}">${title}</span><button type="button" class="add-btn text-[11px] shrink-0 ml-3 font-medium" style="color:${sColor}">＋ 新增名目</button></div>
    <div class="stat-calc-bar stat-bar-${group} text-[11px] font-mono mt-1 px-2.5 py-1 rounded bg-gray-50 border flex items-center justify-between" style="border-color:var(--line); color:var(--ink-soft)"><span>計算中...</span></div>
  </div>`);
  wrap.appendChild(head);

  const rowsWrap = el(`<div class="section-rows-${group}"></div>`);
  wrap.appendChild(rowsWrap);

  state.finance[group].forEach(item => {
    const lastVal = valueForItem(item);
    const defaultInpVal = (lastVal != null && !isNaN(lastVal)) ? lastVal : 0;
    const row = el(`<div class="flex items-center justify-between gap-2 text-[12px] mb-2">
      <span style="color:var(--ink-soft)" class="truncate min-w-0 flex-1 font-medium">${item.label}</span>
      <div class="flex items-center gap-2 shrink-0">
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 border text-gray-500">上次: ${lastVal != null ? 'NT$ ' + lastVal.toLocaleString() : '—'}</span>
        <input type="number" value="${defaultInpVal}" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-item-btn text-[14px] font-bold px-1" style="color:var(--danger)">×</button>
      </div>
    </div>`);
    const numInput = row.querySelector('input');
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
    const row = el(`<div class="flex items-center justify-between gap-2 text-[12px] mb-2">
      <input type="text" placeholder="項目名稱" class="flex-1 min-w-0 border-b bg-transparent text-[12px] outline-none py-0.5" style="border-color:var(--line)"/>
      <div class="flex items-center gap-2 shrink-0">
        <input type="number" value="0" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-new-btn text-[14px] font-bold px-1" style="color:var(--danger)">×</button>
      </div>
    </div>`);
    const [labelInput, amountInput] = row.querySelectorAll('input');
    const entry = { label: '', input: amountInput };
    labelInput.addEventListener('input', () => { entry.label = labelInput.value.trim(); });
    pendingNew[group].push(entry);
    amountInput.addEventListener('input', () => { if (window.updateModalLiveCalc) window.updateModalLiveCalc(); });
    row.querySelector('.del-new-btn').addEventListener('click', () => { pendingNew[group] = pendingNew[group].filter(x => x !== entry); row.remove(); if (window.updateModalLiveCalc) window.updateModalLiveCalc(); });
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
      state.finance[group].forEach(item => { const inp = inputs[group][item.id]; if (inp && inp.value !== '') item.first[period.id] = parseFloat(inp.value) || 0; });
      pendingNew[group].forEach(entry => { if (entry.label) state.finance[group].push({ id: 'x' + uid(), label: entry.label, first: { [period.id]: parseFloat(entry.input.value) || 0 }, second: {} }); });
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
    const titles = { bank: 'A．當下實質金流', expense: 'B．實際花費', plan: 'C．計畫性支出' };
    wrap.appendChild(el(`<div class="mt-3 mb-1 text-[11px] font-mono tracking-widest" style="color:${color}">${titles[group]}</div>`));
    itemsInPeriod(group, period.id).forEach(item => {
      const fVal = item.first[period.id];
      const sVal = item.second[period.id];
      const row = el(`<div class="flex items-center gap-2 text-[12px] mb-1.5">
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
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

export function renderReserve(onCommit) {
  const color = state.theme.finance;
  const wrap = el(`<div></div>`);
  wrap.appendChild(agentPageHeader('finance', 'BI-WEEKLY REVIEW', '資產 Reserve'));

  const F = state.finance;
  const latest = latestPeriod();

  if (!latest) {
    const initCard = el(`<div class="card rounded-xl p-8 mb-6 text-center flex flex-col items-center">
      <div class="text-[15px] font-medium mb-2">👋 歡迎使用資產盤點系統</div>
      <div class="text-[13px] mb-5 max-w-[420px]" style="color:var(--ink-soft)">請先建立你的第一次發薪日預算盤點，記錄帳戶餘額與計畫儲蓄。</div>
      <button id="btnInitSetup" class="rounded-lg px-5 py-2.5 text-[13px] font-medium" style="background:${color};color:${contrastText(color)};">＋ 開始第一次盤點</button>
    </div>`);
    initCard.querySelector('#btnInitSetup').addEventListener('click', () => openFirstReviewModal(onCommit));
    wrap.appendChild(initCard);
    return wrap;
  }

  const firstBankSum = itemsInPeriod('bank', latest.id).reduce((s, it) => s + (it.first[latest.id] || 0), 0);
  const expenseEff = sumEffective('expense', latest.id);
  const firstExpenseSum = itemsInPeriod('expense', latest.id).reduce((s, it) => s + (it.first[latest.id] || 0), 0);
  const secondExpenseSum = sumPhase('expense', latest.id, 'second');
  const hasSecondReview = latest.secondDate != null;
  const savedMoney = hasSecondReview ? (firstExpenseSum - secondExpenseSum) : 0;
  const nextDate = nextBiweeklyDate(state.todayISO);
  const countdownDays = diffDays(state.todayISO, nextDate);

  wrap.appendChild(el(`<div class="grid grid-cols-4 gap-4 mb-6">
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">本月總收入</div><div class="text-[20px] font-display font-bold">NT$ ${firstBankSum.toLocaleString()}</div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">本月總支出</div><div class="text-[20px] font-display font-bold" style="color:${color}">NT$ ${expenseEff.toLocaleString()}</div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">本月預算損益</div><div class="text-[20px] font-display font-bold" style="color:${savedMoney >= 0 ? 'var(--good)' : 'var(--danger)'}">${hasSecondReview ? (savedMoney >= 0 ? '+' : '') + 'NT$ ' + savedMoney.toLocaleString() : '待二盤結算'}</div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">下一次盤點倒數</div><div class="text-[20px] font-display font-bold" style="color:${color}">${countdownDays === 0 ? '今天盤點！' : countdownDays + ' 天'}</div></div>
  </div>`));

  const open = findOpenPeriod();
  const heroBtnRow = el(`<div class="grid grid-cols-2 gap-4 mb-6">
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

  // 明細表
  const table = el(`<div class="card rounded-xl p-5 mb-6 overflow-x-auto scrollbar-thin"></div>`);
  const sectionRows = (title, c, group) => {
    const items = itemsInPeriod(group, latest.id);
    const diffFn = FINANCE_DIFF_FORMULA[group];
    let rows = `<tr><td colspan="4" class="pt-4 pb-1 text-[11px] font-mono tracking-widest" style="color:${c}">${title}</td></tr>`;
    items.forEach(item => {
      const f = item.first[latest.id], s = item.second[latest.id];
      const diff = (f != null && s != null) ? diffFn(f, s) : null;
      rows += `<tr><td class="py-1 text-[12px] pr-4" style="color:var(--ink-soft)">${item.label}</td><td class="py-1 text-[12px] font-mono text-right pr-4">${f == null ? '—' : f.toLocaleString()}</td><td class="py-1 text-[12px] font-mono text-right pr-4">${s == null ? '—' : s.toLocaleString()}</td><td class="py-1 text-[12px] font-mono text-right" style="color:${diff == null ? 'var(--line)' : (diff >= 0 ? 'var(--good)' : 'var(--danger)')}">${diff == null ? '—' : (diff > 0 ? '+' : '') + diff.toLocaleString()}</td></tr>`;
    });
    return rows;
  };
  table.innerHTML = `<table class="w-full min-w-[460px]"><thead><tr><th class="text-left pb-2 text-[11px]" style="color:var(--ink-soft)">項目</th><th class="text-right pb-2 pr-4 text-[11px]" style="color:var(--ink-soft)">第一次預估</th><th class="text-right pb-2 pr-4 text-[11px]" style="color:var(--ink-soft)">第二次實繳</th><th class="text-right pb-2 text-[11px]" style="color:var(--ink-soft)">差額</th></tr></thead><tbody>
    ${sectionRows('A．可運用現金流', 'var(--sage)', 'bank')}
    ${sectionRows('B．預留常態性支出', color, 'expense')}
    ${sectionRows('C．計畫性支出', 'var(--gold)', 'plan')}
  </tbody></table>`;
  wrap.appendChild(table);

  return wrap;
}
