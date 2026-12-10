import { state, latestPeriod, findOpenPeriod, nextBiweeklyDate } from '../state.js';
import { el, diffDays, uid, contrastText, todayISO } from '../utils.js';
import { openModal, closeModal, agentPageHeader } from './components.js';
import { sendLineNotification } from '../integrations.js';

const SVG = {
  wallet: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>`,
  trendUp: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`,
  scale: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="m5 7-3 7h6l-3-7Z"/><path d="m19 7-3 7h6l-3-7Z"/></svg>`,
  piggy: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5Z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><circle cx="16" cy="11" r="1"/></svg>`,
  calendar: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`,
  pocket: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v6a8 8 0 0 1-16 0V4Z"/><line x1="12" x2="12" y1="18" y2="22"/></svg>`,
  edit: `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
  up: `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
  down: `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
  plus: `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  minus: `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>`,
  trash: `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  checkCircle: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`
};

const INCOME_SOURCES = {
  salary: '薪資',
  bonus: '獎金',
  coins: '零錢存入',
  dividend: '股票配息',
  interest: '銀行利息',
  other: '其他收入'
};

function ensureFinanceModel() {
  state.finance ??= {};
  const F = state.finance;
  F.periods ??= [];
  F.settings ??= { usStockTarget: 3000, usStockDay: 9, settlementDay: 18 };

  if (!Array.isArray(F.pockets) || F.pockets.length === 0) {
    F.pockets = [
      { id: 'pk_fubon_atm', name: '第一銀行日常提款（8,000）', kind: 'expense', estAmount: 8000, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_cathay_cc', name: '國泰信用卡費預留', kind: 'expense', estAmount: 0, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_friend_loan', name: '轉帳朋友：還款支出', kind: 'expense', estAmount: 6000, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_friend_furn', name: '轉帳朋友：家具維護', kind: 'expense', estAmount: 2000, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_friend_joint', name: '轉帳朋友：共同投資帳戶', kind: 'expense', estAmount: 4000, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_us_dca', name: '美股定期定額保留（9號扣3,000）', kind: 'expense', estAmount: 3100, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_emerg', name: '緊急備用金', kind: 'plan', estAmount: 0, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_travel', name: '旅遊基金', kind: 'plan', estAmount: 0, actualAmount: null, balance: 0, logs: [] },
      { id: 'pk_study', name: '進修課程學費分期預留', kind: 'plan', estAmount: 0, actualAmount: null, balance: 0, logs: [] }
    ];
  } else {
    F.pockets.forEach(p => {
      p.kind ??= 'expense';
      p.estAmount = Number(p.estAmount) || 0;
      p.actualAmount = p.actualAmount == null ? null : Number(p.actualAmount);
      p.balance = Number(p.balance) || 0;
      p.logs ??= [];
    });
  }

  F.periods.forEach(pr => {
    pr.incomes ??= [];
    pr.settledSaved ??= 0;
  });
}

function getDateSafe(val) {
  return val || todayISO() || state.todayISO || '';
}

function periodIncomeSum(period) {
  return (period?.incomes || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
}

function expensePockets() {
  return state.finance.pockets.filter(p => p.kind === 'expense');
}

function planPockets() {
  return state.finance.pockets.filter(p => p.kind === 'plan');
}

function movePocket(pocketId, delta) {
  const list = state.finance.pockets;
  const idx = list.findIndex(p => p.id === pocketId);
  if (idx < 0) return;
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= list.length) return;
  [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
}

// --- 彈窗 1：月初（1-7號）收入登記與口袋分配 ---
function openFirstReviewModal(periodToEdit, onCommit) {
  ensureFinanceModel();
  const color = state.theme.finance;
  const isNew = !periodToEdit;
  const period = periodToEdit || {
    id: 'pr' + uid(),
    month: getDateSafe('').slice(0, 7),
    firstDate: getDateSafe(''),
    secondDate: null,
    incomes: [{ id: 'inc' + uid(), source: 'salary', label: '本月薪資', amount: 0 }],
    settledSaved: 0
  };
  period.incomes ??= [];

  const workingIncomes = period.incomes.map(x => ({ ...x }));
  if (workingIncomes.length === 0) {
    workingIncomes.push({ id: 'inc' + uid(), source: 'salary', label: '本月薪資', amount: 0 });
  }

  const workingEst = {};
  state.finance.pockets.forEach(p => {
    workingEst[p.id] = Number(p.estAmount) || 0;
  });

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">${isNew ? '月初發薪日分配（1–7 號）' : '編輯本月收入與口袋分配'}</div>
    <p class="text-[12px] mb-3" style="color:var(--ink-soft)">登記薪資、獎金、零錢或配息/利息，分配各口袋與計畫，最後留出美股定期定額預留（建議 3,100 左右）。</p>
    <label class="text-[12px] block mb-3" style="color:var(--ink-soft)">盤點日期
      <input type="date" id="rvDate" value="${period.firstDate || getDateSafe('')}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/>
    </label>
    <div class="flex items-center justify-between mt-3 mb-1.5">
      <span class="text-[11px] font-mono tracking-widest" style="color:var(--sage)">A．本月收入來源</span>
      <button type="button" id="addIncBtn" class="text-[11px] font-medium" style="color:var(--sage)">＋ 新增收入筆數</button>
    </div>
    <div id="incRows" class="space-y-2 mb-3"></div>
    <div id="liveSummaryBox" class="p-3 rounded-lg border text-[12px] font-mono mb-4 space-y-1" style="border-color:var(--line); background:rgba(0,0,0,0.02)"></div>
    <div class="text-[11px] font-mono tracking-widest mb-2" style="color:${color}">B．支出／預留口袋分配</div>
    <div id="expAllocRows" class="space-y-2 mb-4"></div>
    <div class="text-[11px] font-mono tracking-widest mb-2" style="color:var(--gold)">C．本月計畫口袋分配（分配後會加進各計畫存量）</div>
    <div id="planAllocRows" class="space-y-2 mb-4"></div>
    <div class="flex justify-end gap-2 pt-2 border-t" style="border-color:var(--line)">
      <button type="button" id="rvCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button type="button" id="rvSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${color};color:${contrastText(color)}">確認儲存分配</button>
    </div>
  </div>`);

  const incRowsEl = wrap.querySelector('#incRows');
  const expAllocEl = wrap.querySelector('#expAllocRows');
  const planAllocEl = wrap.querySelector('#planAllocRows');
  const summaryBox = wrap.querySelector('#liveSummaryBox');

  const recalc = () => {
    const incTotal = workingIncomes.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const expTotal = expensePockets().reduce((s, p) => s + (Number(workingEst[p.id]) || 0), 0);
    const planTotal = planPockets().reduce((s, p) => s + (Number(workingEst[p.id]) || 0), 0);
    const net = incTotal - expTotal - planTotal;

    summaryBox.innerHTML = `
      <div class="flex justify-between"><span>本月收入合計</span><span class="font-bold" style="color:var(--sage)">NT$ ${incTotal.toLocaleString()}</span></div>
      <div class="flex justify-between"><span>支出/預留口袋合計</span><span>NT$ ${expTotal.toLocaleString()}</span></div>
      <div class="flex justify-between"><span>計畫口袋分配合計</span><span>NT$ ${planTotal.toLocaleString()}</span></div>
      <div class="flex justify-between pt-1 border-t" style="border-color:var(--line)">
        <span>分配後剩餘差額（正為餘額，負為超配）</span>
        <span class="font-bold" style="color:${net >= 0 ? 'var(--good)' : 'var(--danger)'}">${net >= 0 ? '+' : ''}NT$ ${net.toLocaleString()}</span>
      </div>
    `;
  };

  const renderIncomes = () => {
    incRowsEl.innerHTML = '';
    workingIncomes.forEach(inc => {
      const optionsHtml = Object.entries(INCOME_SOURCES)
        .map(([k, v]) => `<option value="${k}" ${inc.source === k ? 'selected' : ''}>${v}</option>`)
        .join('');
      const row = el(`<div class="flex items-center gap-2 text-[12px]">
        <select class="border rounded px-2 py-1.5 text-[12px]" style="border-color:var(--line)">${optionsHtml}</select>
        <input type="text" value="${inc.label || ''}" placeholder="備註（如：12月薪資/年終）" class="flex-1 min-w-0 border rounded px-2 py-1.5 text-[12px]" style="border-color:var(--line)"/>
        <input type="number" value="${inc.amount || 0}" class="w-28 border rounded px-2 py-1.5 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <button type="button" class="del-inc px-1.5 py-1" style="color:var(--danger)" title="刪除">${SVG.trash}</button>
      </div>`);
      const [sel, lblInp, amtInp] = row.querySelectorAll('select, input');
      sel.addEventListener('change', () => { inc.source = sel.value; if (!lblInp.value.trim()) lblInp.value = INCOME_SOURCES[sel.value]; });
      lblInp.addEventListener('input', () => { inc.label = lblInp.value.trim(); });
      amtInp.addEventListener('input', () => { inc.amount = parseFloat(amtInp.value) || 0; recalc(); });
      row.querySelector('.del-inc').addEventListener('click', () => {
        const idx = workingIncomes.findIndex(x => x.id === inc.id);
        if (idx >= 0) workingIncomes.splice(idx, 1);
        renderIncomes();
        recalc();
      });
      incRowsEl.appendChild(row);
    });
  };

  const renderPocketAllocList = (container, list) => {
    container.innerHTML = '';
    list.forEach(p => {
      const row = el(`<div class="flex items-center justify-between gap-2 text-[12px] py-1 border-b" style="border-color:var(--line)">
        <span class="truncate flex-1 font-medium">${p.name}</span>
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="text-[11px]" style="color:var(--ink-soft)">NT$</span>
          <input type="number" value="${workingEst[p.id] ?? 0}" class="w-28 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        </div>
      </div>`);
      const inp = row.querySelector('input');
      inp.addEventListener('input', () => { workingEst[p.id] = parseFloat(inp.value) || 0; recalc(); });
      container.appendChild(row);
    });
  };

  renderIncomes();
  renderPocketAllocList(expAllocEl, expensePockets());
  renderPocketAllocList(planAllocEl, planPockets());
  recalc();

  wrap.querySelector('#addIncBtn').addEventListener('click', () => {
    workingIncomes.push({ id: 'inc' + uid(), source: 'bonus', label: '獎金／其他', amount: 0 });
    renderIncomes();
    recalc();
  });

  wrap.querySelector('#rvCancel').addEventListener('click', closeModal);
  wrap.querySelector('#rvSubmit').addEventListener('click', () => {
    const d = getDateSafe(wrap.querySelector('#rvDate').value);
    period.firstDate = d;
    period.month = d.slice(0, 7);
    period.incomes = workingIncomes.filter(x => (Number(x.amount) || 0) !== 0 || (x.label && x.label.trim() !== ''));

    const prevEstMap = {};
    state.finance.pockets.forEach(p => {
      prevEstMap[p.id] = Number(p.estAmount) || 0;
      p.estAmount = Number(workingEst[p.id]) || 0;
      if (isNew) p.actualAmount = null;
    });

    // 若是新建期別，計畫口袋直接加上本次分配金額
    if (isNew) {
      planPockets().forEach(p => {
        if (p.estAmount > 0) {
          p.balance = (Number(p.balance) || 0) + p.estAmount;
          p.logs.unshift({ date: d, type: 'deposit', amount: p.estAmount, note: `${period.month} 月初分配` });
        }
      });
      state.finance.periods.push(period);
    }

    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

// --- 彈窗 2：月中（18號）實際支出結算與剩餘加碼 ---
function openMidSettlementModal(period, onCommit) {
  ensureFinanceModel();
  const color = state.theme.finance;
  const expList = expensePockets();
  const plans = planPockets();

  const actualMap = {};
  expList.forEach(p => {
    actualMap[p.id] = p.actualAmount != null ? Number(p.actualAmount) : Number(p.estAmount) || 0;
  });

  const bonusMap = {};
  plans.forEach(p => { bonusMap[p.id] = 0; });

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">月中實際支出結算（約 18 號）</div>
    <p class="text-[12px] mb-3" style="color:var(--ink-soft)">填入實際繳出或花掉的金額（例如國泰卡費），比對月初預估差額，並可把省下的錢加碼到計畫口袋。</p>
    <label class="text-[12px] block mb-3" style="color:var(--ink-soft)">結算日期
      <input type="date" id="settleDate" value="${period.secondDate || getDateSafe('')}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/>
    </label>
    <div class="text-[11px] font-mono tracking-widest mb-2" style="color:${color}">支出／預留口袋（預估 vs. 實際）</div>
    <div id="actualList" class="space-y-2 mb-4"></div>
    <div id="savedBox" class="p-3 rounded-lg border text-[12px] font-mono mb-4" style="border-color:var(--line); background:rgba(0,0,0,0.02)"></div>
    <div class="text-[11px] font-mono tracking-widest mb-2" style="color:var(--gold)">剩餘現金加碼至計畫口袋</div>
    <div id="bonusList" class="space-y-2 mb-4"></div>
    <div class="flex justify-end gap-2 pt-2 border-t" style="border-color:var(--line)">
      <button type="button" id="stCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button type="button" id="stSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${color};color:${contrastText(color)}">完成結算與加碼</button>
    </div>
  </div>`);

  const actualEl = wrap.querySelector('#actualList');
  const savedBox = wrap.querySelector('#savedBox');
  const bonusEl = wrap.querySelector('#bonusList');

  const getTotals = () => {
    let estSum = 0;
    let actSum = 0;
    expList.forEach(p => {
      estSum += Number(p.estAmount) || 0;
      actSum += Number(actualMap[p.id]) || 0;
    });
    const saved = estSum - actSum;
    const bonusSum = plans.reduce((s, p) => s + (Number(bonusMap[p.id]) || 0), 0);
    return { estSum, actSum, saved, bonusSum };
  };

  const updateSavedUI = () => {
    const { estSum, actSum, saved, bonusSum } = getTotals();
    const unallocated = saved - bonusSum;
    savedBox.innerHTML = `
      <div class="flex justify-between"><span>支出預估合計</span><span>NT$ ${estSum.toLocaleString()}</span></div>
      <div class="flex justify-between"><span>實際支出合計</span><span>NT$ ${actSum.toLocaleString()}</span></div>
      <div class="flex justify-between"><span>結算差額（預估 − 實際）</span><span class="font-bold" style="color:${saved >= 0 ? 'var(--good)' : 'var(--danger)'}">${saved >= 0 ? '+' : ''}NT$ ${saved.toLocaleString()}</span></div>
      <div class="flex justify-between pt-1 border-t" style="border-color:var(--line)"><span>尚可加碼分配</span><span class="font-bold" style="color:${unallocated >= 0 ? 'var(--sage)' : 'var(--danger)'}">NT$ ${unallocated.toLocaleString()}</span></div>
    `;
  };

  expList.forEach(p => {
    const est = Number(p.estAmount) || 0;
    const diff = est - (Number(actualMap[p.id]) || 0);
    const row = el(`<div class="flex items-center justify-between gap-2 text-[12px] py-1 border-b" style="border-color:var(--line)">
      <div class="min-w-0 flex-1">
        <div class="font-medium truncate">${p.name}</div>
        <div class="text-[11px] font-mono" style="color:var(--ink-soft)">預估 NT$ ${est.toLocaleString()}</div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <input type="number" value="${actualMap[p.id]}" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
        <span class="w-20 text-right font-mono text-[11px] diff-tag" style="color:${diff >= 0 ? 'var(--good)' : 'var(--danger)'}">${diff >= 0 ? '+' : ''}${diff.toLocaleString()}</span>
      </div>
    </div>`);
    const inp = row.querySelector('input');
    const tag = row.querySelector('.diff-tag');
    inp.addEventListener('input', () => {
      actualMap[p.id] = parseFloat(inp.value) || 0;
      const d = est - actualMap[p.id];
      tag.textContent = `${d >= 0 ? '+' : ''}${d.toLocaleString()}`;
      tag.style.color = d >= 0 ? 'var(--good)' : 'var(--danger)';
      updateSavedUI();
    });
    actualEl.appendChild(row);
  });

  plans.forEach(p => {
    const row = el(`<div class="flex items-center justify-between gap-2 text-[12px]">
      <span class="truncate flex-1">加碼至「${p.name}」（現存 NT$ ${(Number(p.balance) || 0).toLocaleString()}）</span>
      <input type="number" min="0" value="0" class="w-24 border rounded px-2 py-1 text-[13px] text-right font-mono" style="border-color:var(--line)"/>
    </div>`);
    const inp = row.querySelector('input');
    inp.addEventListener('input', () => {
      bonusMap[p.id] = Math.max(0, parseFloat(inp.value) || 0);
      updateSavedUI();
    });
    bonusEl.appendChild(row);
  });

  updateSavedUI();

  wrap.querySelector('#stCancel').addEventListener('click', closeModal);
  wrap.querySelector('#stSubmit').addEventListener('click', () => {
    const settleDate = getDateSafe(wrap.querySelector('#settleDate').value);
    const { saved, bonusSum } = getTotals();
    period.secondDate = settleDate;
    period.settledSaved = saved;

    expList.forEach(p => {
      p.actualAmount = Number(actualMap[p.id]) || 0;
    });

    plans.forEach(p => {
      const addAmt = Number(bonusMap[p.id]) || 0;
      if (addAmt > 0) {
        p.balance = (Number(p.balance) || 0) + addAmt;
        p.logs.unshift({ date: settleDate, type: 'deposit', amount: addAmt, note: '18號結算剩餘加碼' });
      }
    });

    if (typeof sendLineNotification === 'function' && bonusSum > 0) {
      sendLineNotification(`【月中結算完成】本期省下 NT$ ${saved.toLocaleString()}，已加碼 NT$ ${bonusSum.toLocaleString()} 至計畫口袋。`);
    }

    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

// --- 彈窗 3：新增口袋 ---
function openAddPocketModal(defaultKind, onCommit) {
  ensureFinanceModel();
  const color = state.theme.finance;
  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">新增小口袋</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">可建立「支出／預留口袋」或「計畫存錢筒」（如緊急備用金、旅遊基金、學費分期）。</p>
    <label class="text-[12px] block mb-3">口袋名稱
      <input type="text" id="pkName" placeholder="例如：國泰卡費 / 學費分期預留" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/>
    </label>
    <label class="text-[12px] block mb-3">口袋類型
      <select id="pkKind" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)">
        <option value="expense" ${defaultKind === 'expense' ? 'selected' : ''}>支出／預留口袋</option>
        <option value="plan" ${defaultKind === 'plan' ? 'selected' : ''}>計畫存錢筒（累積餘額＋可扣款）</option>
      </select>
    </label>
    <div id="pkInitFields" class="space-y-3 mb-4"></div>
    <div class="flex justify-end gap-2 pt-2 border-t" style="border-color:var(--line)">
      <button type="button" id="pkCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button type="button" id="pkSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${color};color:${contrastText(color)}">建立口袋</button>
    </div>
  </div>`);

  const kindSel = wrap.querySelector('#pkKind');
  const initFields = wrap.querySelector('#pkInitFields');

  const renderFields = () => {
    if (kindSel.value === 'plan') {
      initFields.innerHTML = `<label class="text-[12px] block">目前已有存額（NT$）
        <input type="number" id="pkBal" value="0" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px] font-mono" style="border-color:var(--line)"/>
      </label>`;
    } else {
      initFields.innerHTML = `<label class="text-[12px] block">本月預估／保留金額（NT$）
        <input type="number" id="pkEst" value="0" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px] font-mono" style="border-color:var(--line)"/>
      </label>`;
    }
  };

  kindSel.addEventListener('change', renderFields);
  renderFields();

  wrap.querySelector('#pkCancel').addEventListener('click', closeModal);
  wrap.querySelector('#pkSubmit').addEventListener('click', () => {
    const name = wrap.querySelector('#pkName').value.trim();
    if (!name) return;
    const kind = kindSel.value;
    const bal = kind === 'plan' ? (parseFloat(wrap.querySelector('#pkBal')?.value) || 0) : 0;
    const est = kind === 'expense' ? (parseFloat(wrap.querySelector('#pkEst')?.value) || 0) : 0;

    state.finance.pockets.push({
      id: 'pk' + uid(),
      name,
      kind,
      estAmount: est,
      actualAmount: null,
      balance: bal,
      logs: bal > 0 ? [{ date: getDateSafe(''), type: 'deposit', amount: bal, note: '初始存額' }] : []
    });
    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

// --- 彈窗 4：計畫口袋支出扣除／存入 ---
function openPlanAdjustModal(pocket, mode, onCommit) {
  ensureFinanceModel();
  const color = state.theme.finance;
  const isWithdraw = mode === 'withdraw';
  const curBal = Number(pocket.balance) || 0;

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-1" style="color:${color}">${isWithdraw ? '扣除計畫支出' : '存入計畫資金'} — ${pocket.name}</div>
    <p class="text-[12px] mb-3" style="color:var(--ink-soft)">目前計畫餘額：<span class="font-mono font-bold">NT$ ${curBal.toLocaleString()}</span></p>
    <label class="text-[12px] block mb-3">${isWithdraw ? '本次扣除金額（NT$）' : '本次存入金額（NT$）'}
      <input type="number" id="adjAmt" min="0" step="1" placeholder="例如：4500" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px] font-mono" style="border-color:var(--line)"/>
    </label>
    <label class="text-[12px] block mb-4">說明／備註
      <input type="text" id="adjNote" placeholder="${isWithdraw ? '例如：學費第一期支出' : '例如：額外補入'}" class="w-full mt-1 border rounded-lg px-3 py-2 text-[13px]" style="border-color:var(--line)"/>
    </label>
    <div class="flex justify-end gap-2 pt-2 border-t" style="border-color:var(--line)">
      <button type="button" id="adjCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button type="button" id="adjSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${isWithdraw ? 'var(--danger)' : color};color:#fff">${isWithdraw ? '確認扣除' : '確認存入'}</button>
    </div>
  </div>`);

  wrap.querySelector('#adjCancel').addEventListener('click', closeModal);
  wrap.querySelector('#adjSubmit').addEventListener('click', () => {
    const amt = Math.max(0, parseFloat(wrap.querySelector('#adjAmt').value) || 0);
    if (amt <= 0) return;
    const note = wrap.querySelector('#adjNote').value.trim() || (isWithdraw ? '計畫支出扣除' : '計畫資金存入');
    if (isWithdraw) {
      pocket.balance = curBal - amt;
      pocket.logs.unshift({ date: getDateSafe(''), type: 'withdraw', amount: amt, note });
    } else {
      pocket.balance = curBal + amt;
      pocket.logs.unshift({ date: getDateSafe(''), type: 'deposit', amount: amt, note });
    }
    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

// --- 主畫面渲染 ---
export function renderReserve(onCommit) {
  ensureFinanceModel();
  const color = state.theme.finance;
  const wrap = el(`<div></div>`);
  wrap.appendChild(agentPageHeader('finance', 'CASHFLOW & POCKETS', '資產與口袋規劃'));

  const F = state.finance;
  const latest = latestPeriod();

  if (!latest) {
    const initCard = el(`<div class="card rounded-xl p-8 mb-6 text-center flex flex-col items-center">
      <div class="flex items-center gap-2 text-[16px] font-bold mb-2">${SVG.wallet}<span>開始建立你的月初收入與口袋分配</span></div>
      <div class="text-[13px] mb-5 max-w-[460px]" style="color:var(--ink-soft)">先登記本月薪資、獎金、零錢或配息/利息，再把各銀行提款、卡費預留、轉帳朋友與美股定期定額（約 3,100）及計畫存錢筒分配好。</div>
      <button id="btnInitSetup" class="rounded-lg px-5 py-2.5 text-[13px] font-medium flex items-center gap-1.5" style="background:${color};color:${contrastText(color)};">${SVG.plus}<span>開始月初分配</span></button>
    </div>`);
    initCard.querySelector('#btnInitSetup').addEventListener('click', () => openFirstReviewModal(null, onCommit));
    wrap.appendChild(initCard);
    return wrap;
  }

  // 儀表板數據計算
  const monthlyIncome = periodIncomeSum(latest);
  const expList = expensePockets();
  const planList = planPockets();

  const expEffectiveSum = expList.reduce((s, p) => s + (p.actualAmount != null ? Number(p.actualAmount) : Number(p.estAmount) || 0), 0);
  const planEstSum = planList.reduce((s, p) => s + (Number(p.estAmount) || 0), 0);
  const netCashflow = monthlyIncome - expEffectiveSum - planEstSum;
  const totalPlanBalance = planList.reduce((s, p) => s + (Number(p.balance) || 0), 0);
  const nextDate = nextBiweeklyDate ? nextBiweeklyDate(getDateSafe('')) : null;
  const countdownDays = nextDate ? diffDays(getDateSafe(''), nextDate) : 0;

  // 1. 頂部儀表板
  wrap.appendChild(el(`<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
    <div class="card rounded-xl p-4">
      <div class="flex items-center justify-between text-[11px] font-mono mb-1" style="color:var(--ink-soft)"><span>本月累計收入</span><span style="color:var(--sage)">${SVG.trendUp}</span></div>
      <div class="text-[20px] font-display font-bold" style="color:var(--sage)">NT$ ${monthlyIncome.toLocaleString()}</div>
      <div class="text-[11px] mt-1" style="color:var(--ink-soft)">期別 ${latest.month || '當期'}</div>
    </div>
    <div class="card rounded-xl p-4">
      <div class="flex items-center justify-between text-[11px] font-mono mb-1" style="color:var(--ink-soft)"><span>支出/預留總額</span><span style="color:${color}">${SVG.wallet}</span></div>
      <div class="text-[20px] font-display font-bold" style="color:${color}">NT$ ${expEffectiveSum.toLocaleString()}</div>
      <div class="text-[11px] mt-1" style="color:var(--ink-soft)">已結算採實際，未結算採預估</div>
    </div>
    <div class="card rounded-xl p-4">
      <div class="flex items-center justify-between text-[11px] font-mono mb-1" style="color:var(--ink-soft)"><span>收支淨值（正負）</span><span style="color:${netCashflow >= 0 ? 'var(--good)' : 'var(--danger)'}">${SVG.scale}</span></div>
      <div class="text-[20px] font-display font-bold" style="color:${netCashflow >= 0 ? 'var(--good)' : 'var(--danger)'}">${netCashflow >= 0 ? '+' : ''}NT$ ${netCashflow.toLocaleString()}</div>
      <div class="text-[11px] mt-1" style="color:var(--ink-soft)">收入 − 支出 − 計畫分配</div>
    </div>
    <div class="card rounded-xl p-4">
      <div class="flex items-center justify-between text-[11px] font-mono mb-1" style="color:var(--ink-soft)"><span>計畫口袋總存量</span><span style="color:var(--gold)">${SVG.piggy}</span></div>
      <div class="text-[20px] font-display font-bold" style="color:var(--gold)">NT$ ${totalPlanBalance.toLocaleString()}</div>
      <div class="text-[11px] mt-1" style="color:var(--ink-soft)">共 ${planList.length} 個計畫口袋</div>
    </div>
    <div class="card rounded-xl p-4">
      <div class="flex items-center justify-between text-[11px] font-mono mb-1" style="color:var(--ink-soft)"><span>下一次盤點倒數</span><span style="color:${color}">${SVG.calendar}</span></div>
      <div class="text-[20px] font-display font-bold" style="color:${color}">${nextDate ? (countdownDays === 0 ? '今天盤點！' : countdownDays + ' 天') : '—'}</div>
      <div class="text-[11px] mt-1" style="color:var(--ink-soft)">每月 18 號留意卡費結算</div>
    </div>
  </div>`));

  // 2. 月初分配 & 月中結算操作卡
  const openPeriod = findOpenPeriod ? findOpenPeriod() : latest;
  const actionRow = el(`<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
    <button type="button" id="btnFirstAssign" class="card rounded-xl p-5 text-left hover:shadow-md flex items-center justify-between border-l-4" style="border-left-color:var(--sage)">
      <div>
        <div class="flex items-center gap-1.5 text-[11px] font-mono mb-1" style="color:var(--sage)">${SVG.wallet}<span>① 月初（1–7 號）收入與分配</span></div>
        <div class="text-[15px] font-bold">新增期別或修改本月收入與口袋分配</div>
      </div>
      <span class="text-[18px]">➔</span>
    </button>
    <button type="button" id="btnMidSettle" class="card rounded-xl p-5 text-left hover:shadow-md flex items-center justify-between border-l-4" style="border-left-color:${color}">
      <div>
        <div class="flex items-center gap-1.5 text-[11px] font-mono mb-1" style="color:${color}">${SVG.checkCircle}<span>② 月中（約 18 號）實際支出結算</span></div>
        <div class="text-[15px] font-bold">填入實際繳費金額、看差額並加碼計畫</div>
      </div>
      <span class="text-[18px]">➔</span>
    </button>
  </div>`);

  actionRow.querySelector('#btnFirstAssign').addEventListener('click', () => openFirstReviewModal(null, onCommit));
  actionRow.querySelector('#btnMidSettle').addEventListener('click', () => openMidSettlementModal(openPeriod || latest, onCommit));
  wrap.appendChild(actionRow);

  // 3. 本月收入明細卡
  const incCard = el(`<div class="card rounded-xl p-5 mb-6">
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2 font-bold text-[14px]">${SVG.trendUp}<span>本月收入明細（${latest.month || '當期'}）</span></div>
      <button type="button" id="btnEditIncome" class="text-[12px] px-3 py-1 rounded-lg border flex items-center gap-1" style="border-color:var(--line)">${SVG.edit}<span>編輯收入／重新分配</span></button>
    </div>
    <div id="incListWrap" class="space-y-1.5 text-[12px]"></div>
  </div>`);
  incCard.querySelector('#btnEditIncome').addEventListener('click', () => openFirstReviewModal(latest, onCommit));
  const incListEl = incCard.querySelector('#incListWrap');
  if (!latest.incomes || latest.incomes.length === 0) {
    incListEl.innerHTML = `<div style="color:var(--ink-soft)">尚未登記本月收入明細，點擊右上角「編輯收入／重新分配」新增。</div>`;
  } else {
    latest.incomes.forEach(r => {
      incListEl.appendChild(el(`<div class="flex items-center justify-between py-1 border-b" style="border-color:var(--line)">
        <span><span class="font-mono text-[11px] px-1.5 py-0.5 rounded mr-2" style="background:rgba(0,0,0,0.05)">${INCOME_SOURCES[r.source] || '收入'}</span>${r.label || ''}</span>
        <span class="font-mono font-bold">NT$ ${(Number(r.amount) || 0).toLocaleString()}</span>
      </div>`));
    });
  }
  wrap.appendChild(incCard);

  // 4. 小口袋管理（支援即時改名、上下排序、新增口袋、二盤差額與計畫扣款）
  const pocketCard = el(`<div class="card rounded-xl p-5 mb-6">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
      <div class="flex items-center gap-2 font-bold text-[14px]">${SVG.pocket}<span>小口袋與計畫存錢筒（支援即時改名與調整順序）</span></div>
      <button type="button" id="btnAddPocket" class="text-[12px] px-3 py-1.5 rounded-lg font-medium flex items-center gap-1" style="background:${color};color:${contrastText(color)}">${SVG.plus}<span>新增小口袋</span></button>
    </div>
    <div id="pocketRows" class="space-y-2.5"></div>
  </div>`);
  pocketCard.querySelector('#btnAddPocket').addEventListener('click', () => openAddPocketModal('expense', onCommit));

  const pocketRowsEl = pocketCard.querySelector('#pocketRows');
  F.pockets.forEach((p, idx) => {
    const isPlan = p.kind === 'plan';
    const est = Number(p.estAmount) || 0;
    const act = p.actualAmount;
    const diff = (!isPlan && act != null) ? (est - Number(act)) : null;

    const row = el(`<div class="p-3 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-3" style="border-color:var(--line)">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <div class="flex flex-col shrink-0">
          <button type="button" class="move-up p-0.5 opacity-70 hover:opacity-100" ${idx === 0 ? 'disabled' : ''} title="上移">${SVG.up}</button>
          <button type="button" class="move-down p-0.5 opacity-70 hover:opacity-100" ${idx === F.pockets.length - 1 ? 'disabled' : ''} title="下移">${SVG.down}</button>
        </div>
        <span class="text-[10px] font-mono px-2 py-0.5 rounded shrink-0" style="background:${isPlan ? 'rgba(217,164,65,0.15)' : 'rgba(0,0,0,0.06)'};color:${isPlan ? 'var(--gold)' : 'var(--ink-soft)'}">${isPlan ? '計畫存錢筒' : '支出/預留'}</span>
        <input type="text" value="${p.name}" class="pocket-name-inp font-medium text-[13px] bg-transparent border-b border-transparent focus:border-current outline-none flex-1 min-w-0 px-1 py-0.5" title="直接輸入即可即時更改口袋名稱"/>
      </div>

      <div class="flex flex-wrap items-center gap-3 text-[12px] font-mono shrink-0">
        ${isPlan
          ? `<div class="text-right">
               <div class="text-[10px]" style="color:var(--ink-soft)">目前存額</div>
               <div class="text-[15px] font-bold" style="color:var(--gold)">NT$ ${(Number(p.balance) || 0).toLocaleString()}</div>
             </div>
             <button type="button" class="plan-dep px-2.5 py-1 rounded border text-[11px] flex items-center gap-1" style="border-color:var(--line)">${SVG.plus}<span>存入</span></button>
             <button type="button" class="plan-wd px-2.5 py-1 rounded border text-[11px] flex items-center gap-1" style="border-color:var(--line);color:var(--danger)">${SVG.minus}<span>扣款</span></button>`
          : `<div class="text-right">
               <div class="text-[10px]" style="color:var(--ink-soft)">月初預估</div>
               <div>NT$ ${est.toLocaleString()}</div>
             </div>
             <div class="text-right">
               <div class="text-[10px]" style="color:var(--ink-soft)">實際支出</div>
               <div>${act == null ? '待結算' : 'NT$ ' + Number(act).toLocaleString()}</div>
             </div>
             <div class="text-right w-20">
               <div class="text-[10px]" style="color:var(--ink-soft)">預估差額</div>
               <div class="font-bold" style="color:${diff == null ? 'var(--ink-soft)' : (diff >= 0 ? 'var(--good)' : 'var(--danger)')}">${diff == null ? '—' : (diff >= 0 ? '+' : '') + diff.toLocaleString()}</div>
             </div>`
        }
      </div>
    </div>`);

    // 即時改名（失焦或按 Enter 觸發儲存）
    const nameInp = row.querySelector('.pocket-name-inp');
    const commitName = () => {
      const nextName = nameInp.value.trim();
      if (nextName && nextName !== p.name) {
        p.name = nextName;
        if (onCommit) onCommit();
      } else {
        nameInp.value = p.name;
      }
    };
    nameInp.addEventListener('blur', commitName);
    nameInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameInp.blur(); } });

    // 上下排序
    row.querySelector('.move-up')?.addEventListener('click', () => { movePocket(p.id, -1); if (onCommit) onCommit(); });
    row.querySelector('.move-down')?.addEventListener('click', () => { movePocket(p.id, 1); if (onCommit) onCommit(); });

    // 計畫存入／扣除
    row.querySelector('.plan-dep')?.addEventListener('click', () => openPlanAdjustModal(p, 'deposit', onCommit));
    row.querySelector('.plan-wd')?.addEventListener('click', () => openPlanAdjustModal(p, 'withdraw', onCommit));

    pocketRowsEl.appendChild(row);
  });

  wrap.appendChild(pocketCard);
  return wrap;
}
