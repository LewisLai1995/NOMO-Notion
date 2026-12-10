import { todayISO, addDays, STAGES, STAGE_OFFSETS } from './utils.js';

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: "ec_card", name: "卡費", color: "#B5654A" },
  { id: "ec_debt", name: "債務", color: "#9E5A47" },
  { id: "ec_life", name: "生活", color: "#7A8B6F" },
  { id: "ec_invest", name: "投資", color: "#3B4A5A" },
  { id: "ec_save", name: "儲蓄", color: "#A97F2E" }
];

export const DEFAULT_PLAN_CATEGORIES = [
  { id: "pc_save", name: "儲蓄", color: "#A97F2E" },
  { id: "pc_travel", name: "旅遊", color: "#5A738E" },
  { id: "pc_study", name: "進修", color: "#70637A" },
  { id: "pc_emergency", name: "備用", color: "#596B51" },
  { id: "pc_invest", name: "投資", color: "#C28D38" }
];

export const DEFAULT_STATE = {
  route: "today", detailProjectId: null, detailTab: "main", todayISO: todayISO(),
  projectNavOpen: true,
  theme: { project:"#B5654A", life:"#7A8B6F", finance:"#A97F2E", vendor:"#3B4A5A" },
  roles: { project:"architect", life:"sprout", finance:"stacked", vendor:"scholar" },
  nicknames: { project:"坦坦", life:"露米", finance:"諾米", vendor:"包包" },
  agentsEnabled: { project:true, life:true, finance:true, vendor:true },
  projects: [
    { id: "p1", name: "森之光 — 台北當代館特展", client: "台北當代藝術館", budget: 1200000, dealAmount: 1080000, contactName: "游先生", contactPhone: "0912-345-678",
      constructionDate: addDays(todayISO(), 10), viewStageIndex: null, color: "#B5654A", settled: false, settlement: null,
      contractors: [ { id: "c1", name: "陳師傅", trade: "木作", phone: "0933-111-222", arrival: addDays(todayISO(), 8) }, { id: "c2", name: "高師傅", trade: "燈光", phone: "0955-222-333", arrival: addDays(todayISO(), 9) } ],
      stages: STAGE_OFFSETS.map((off, i) => ({ name: STAGES[i], date: addDays(addDays(todayISO(), 10), off), done: i < 9, note: "", checklist: i === 8 ? [{ label: "木作廠商", done: true }, { label: "大圖輸出", done: true }, { label: "燈光工程", done: false }, { label: "電視租賃", done: false }] : [] })) },
    { id: "p2", name: "時間膠囊 — 新竹科學園區常設展", client: "新竹科學園區管理局", budget: 2600000, dealAmount: 2450000, contactName: "林小姐", contactPhone: "0922-888-999",
      constructionDate: addDays(todayISO(), 42), viewStageIndex: null, color: "#3B4A5A", settled: false, settlement: null,
      contractors: [ { id: "c3", name: "周師傅", trade: "結構", phone: "0966-555-666", arrival: addDays(todayISO(), 40) } ],
      stages: STAGE_OFFSETS.map((off, i) => ({ name: STAGES[i], date: addDays(addDays(todayISO(), 42), off), done: i < 4, note: "", checklist: [] })) },
    { id: "p3", name: "海岸線記事 — 高雄港區裝置", client: "高雄港務局", budget: 860000, dealAmount: 820000, contactName: "黃先生", contactPhone: "0977-123-456",
      constructionDate: addDays(todayISO(), -20), viewStageIndex: null, color: "#C28D38", settled: true, settlement: { additionalAmount: 20000, actualCost: 690000 }, settledAt: addDays(todayISO(), 3),
      contractors: [ { id: "c4", name: "陳師傅", trade: "木作", phone: "0933-111-222", arrival: addDays(todayISO(), -22) } ],
      stages: STAGE_OFFSETS.map((off, i) => ({ name: STAGES[i], date: addDays(addDays(todayISO(), -20), off), done: true, note: "", checklist: [] })) },
  ],
  todos: [
    { id: 1, text: "確認燈光廠商報價", done: false, date: todayISO(), agent: "project" },
    { id: 2, text: "核對第一銀行本週扣款明細", done: false, date: todayISO(), agent: "finance" },
    { id: 3, text: "確認木作廠商合約用印", done: false, date: addDays(todayISO(), 1), agent: "project" },
    { id: 4, text: "檢視信用卡費預抓金額是否足夠", done: false, date: addDays(todayISO(), 1), agent: "finance" },
    { id: 5, text: "回傳上一版結構圖修改", done: false, date: addDays(todayISO(), -1), agent: "project" },
  ],
  personaEvents: [
    { id: 101, text: "回覆策展人平面圖修改意見", done: false, date: todayISO(), kind: "todo" },
    { id: 102, text: "陳語安生日：準備小禮物", done: false, date: addDays(todayISO(), 6), kind: "todo" },
    { id: 103, text: "寄送生日卡片給林知遠", done: false, date: addDays(todayISO(), 1), kind: "todo" },
    { id: 104, text: "回覆家人聚餐時間", done: false, date: addDays(todayISO(), -1), kind: "todo" },
    { id: 105, text: "晚上 7 點：策展人視訊會議", done: false, date: todayISO(), kind: "schedule" },
  ],
  personaCalMonth: todayISO().slice(0, 7), personaSelectedDate: todayISO(),
  projectCalMonth: todayISO().slice(0, 7), projectCalSelected: null, projectListTab: "active",
  weekOffset: 0, weekSelectedDate: null, financeSettingsOpen: false,
  financeReviewWindows: [[4, 7], [18, 20]],
  finance: {
    expenseCategories: JSON.parse(JSON.stringify(DEFAULT_EXPENSE_CATEGORIES)),
    planCategories: JSON.parse(JSON.stringify(DEFAULT_PLAN_CATEGORIES)),
    periods: [
      { id: "pr1", month: addDays(todayISO(), -42).slice(0, 7), firstDate: addDays(todayISO(), -42), secondDate: addDays(todayISO(), -28) },
      { id: "pr2", month: todayISO().slice(0, 7), firstDate: addDays(todayISO(), -2), secondDate: null },
    ],
    bank: [
      { id: "b1", label: "將來主戶", first: { pr1: 186000, pr2: 179000 }, second: { pr1: 172000 } },
      { id: "b2", label: "卡費口袋", first: { pr1: 42000, pr2: 40000 }, second: { pr1: 31200 } },
      { id: "b3", label: "第一銀行", first: { pr1: 96000, pr2: 102000 }, second: { pr1: 101000 } },
    ],
    expense: [
      { id: "e1", label: "工作午餐", categoryId: "ec_life", first: { pr1: 4200, pr2: 4100 }, second: { pr1: 3900 } },
      { id: "e2", label: "雜支", categoryId: "ec_life", first: { pr1: 2100, pr2: 1900 }, second: { pr1: 1800 } },
      { id: "e3", label: "卡費預抓 A", categoryId: "ec_card", first: { pr1: 18000, pr2: 18000 }, second: { pr1: 17200 } },
      { id: "e4", label: "卡費預抓 B", categoryId: "ec_card", first: { pr1: 6500, pr2: 6500 }, second: { pr1: 6500 } },
      { id: "e5", label: "電話費", categoryId: "ec_life", first: { pr1: 899, pr2: 899 }, second: { pr1: 899 } },
    ],
    plan: [
      { id: "c1", label: "備用金", categoryId: "pc_emergency", first: { pr1: 30000, pr2: 32000 }, second: { pr1: 32000 } },
      { id: "c2", label: "旅遊基金", categoryId: "pc_travel", first: { pr1: 15000, pr2: 19000 }, second: { pr1: 17000 } },
      { id: "c3", label: "股市投資", categoryId: "pc_invest", first: { pr1: 50000, pr2: 58000 }, second: { pr1: 54000 } },
    ],
  },
  integrations: [
    { id: "gcal", name: "Google Calendar", desc: "雙向同步展覽節點與個人行程", connected: true },
    { id: "line", name: "LINE 通知", desc: "透過 Messaging API 自動推播行程、專案與資產盤點提醒", connected: false, token: '', userId: '', notifySettings: {} },
    { id: "bank", name: "銀行帳戶匯入", desc: "自動帶入帳戶餘額（唯讀）", connected: false },
    { id: "drive", name: "雲端硬碟", desc: "同步展覽圖檔與發包文件", connected: true },
  ],
  vendors: [
    { id: "v1", name: "陳師傅木作工程", trade: "木作", contact: "陳大明", phone: "0933-111-222", tag: "star", note: "工細、配合度高，擅長異材質銜接與特展展牆" },
    { id: "v2", name: "高科技光電", trade: "燈光", contact: "高經理", phone: "0955-222-333", tag: "normal", note: "專營舞台燈光與 LED 條燈，報價透明" },
    { id: "v3", name: "宏達大圖輸出", trade: "大圖輸出", contact: "林小姐", phone: "0911-888-999", tag: "warning", note: "交貨迅速，但施工前需再三核對色彩校樣" }
  ],
  vendorCategories: ["🎁 贈品製作", "👕 衣服/服飾", "🖨️ 大圖/印刷", "📦 展示/道具", "🔧 其他採購"],
  vendorInquiries: []
};

export const state = JSON.parse(JSON.stringify(DEFAULT_STATE));
state.projects = [];
state.todos = [];
state.personaEvents = [];
state.finance.periods = [];
state.finance.bank = [];
state.finance.expense = [];
state.finance.plan = [];

export function isBiweeklyReviewDate(iso) {
  const day = new Date(iso + "T00:00:00").getDate();
  const windows = state.financeReviewWindows || [[4, 7], [18, 20]];
  return windows.some(([a, b]) => day >= a && day <= b);
}

export function nextBiweeklyDate(iso) {
  let d = iso;
  for (let i = 0; i < 62; i++) {
    if (isBiweeklyReviewDate(d)) return d;
    d = addDays(d, 1);
  }
  return iso;
}

export function normalizeFinanceShape() {
  const f = state.finance;
  if (!Array.isArray(f.periods)) f.periods = [];
  ['bank', 'expense', 'plan'].forEach(key => {
    if (!Array.isArray(f[key])) f[key] = [];
  });
  // 自動為舊雲端資料補上預設分類標籤
  if (!Array.isArray(f.expenseCategories) || !f.expenseCategories.length) {
    f.expenseCategories = JSON.parse(JSON.stringify(DEFAULT_EXPENSE_CATEGORIES));
  }
  if (!Array.isArray(f.planCategories) || !f.planCategories.length) {
    f.planCategories = JSON.parse(JSON.stringify(DEFAULT_PLAN_CATEGORIES));
  }
}

export function latestPeriod() {
  const ps = state.finance.periods;
  if (!ps.length) return null;
  return [...ps].sort((a, b) => new Date(a.firstDate) - new Date(b.firstDate))[ps.length - 1];
}

export function findOpenPeriod() {
  return [...state.finance.periods].reverse().find(p => p.firstDate && !p.secondDate) || null;
}

export function lastReviewDateLabel() {
  const p = latestPeriod();
  if (!p) return null;
  return p.secondDate || p.firstDate;
}

export function effectiveValue(item, periodId) {
  if (item.second && item.second[periodId] != null) return item.second[periodId];
  if (item.first && item.first[periodId] != null) return item.first[periodId];
  return null;
}

export function sumEffective(group, periodId) {
  return state.finance[group].reduce((s, item) => s + (effectiveValue(item, periodId) || 0), 0);
}

export function sumPhase(group, periodId, phase) {
  return state.finance[group].reduce((s, item) => s + ((item[phase] && item[phase][periodId] != null) ? item[phase][periodId] : 0), 0);
}

export function itemsInPeriod(group, periodId) {
  return state.finance[group].filter(item => (item.first && item.first[periodId] != null) || (item.second && item.second[periodId] != null));
}
