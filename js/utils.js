export const STAGES = ["洽談需求","提案","得標","結構設計與調整","結構定稿","平面進稿","平面設計與調整","平面定稿","發包","施工","交場","展期","撤場","結案","結款"];
export const STAGE_OFFSETS = [-60,-52,-45,-38,-30,-24,-18,-12,-7,0,7,21,28,35,42];

export const PALETTE = ["#B5654A","#7A8B6F","#A97F2E","#3B4A5A","#9E5A47","#596B51","#C28D38","#A66B72","#5A738E","#6B705C","#70637A","#42413D"];
export const PALETTE_NAMES = {
  "#B5654A":"磚紅", "#7A8B6F":"鼠尾草綠", "#A97F2E":"暖金", "#3B4A5A":"靛青",
  "#9E5A47":"灰陶", "#596B51":"苔綠", "#C28D38":"赭黃", "#A66B72":"煙燻粉",
  "#5A738E":"石灰藍", "#6B705C":"深橄欖", "#70637A":"紫灰", "#42413D":"墨碳"
};

export const ROLE_META = {
  project: { label:"專案", desc:"專案時程管理", route:"projectlog", agendaTitle:"專案待辦" },
  life:    { label:"生活", desc:"日常時間梳理", route:"persona",    agendaTitle:"日常待辦" },
  finance: { label:"資產", desc:"雙週資產盤點", route:"reserve",    agendaTitle:"財務提醒" },
  vendor:  { label:"廠商", desc:"詢價發包歷程", route:"vendors",    agendaTitle:"詢價提醒" }
};
export const ROLE_IDS = ["project", "life", "finance", "vendor"];

export const FINANCE_DIFF_FORMULA = {
  bank: (f, s) => s - f,
  expense: (f, s) => f - s,
  plan: (f, s) => f + s
};

export function pad2(n) { return String(n).padStart(2, '0'); }
export function toISO(d) { return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`; }
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
};
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return toISO(dt);
};
export const fmt = iso => {
  const d = new Date(iso + "T00:00:00");
  return `${d.getMonth()+1}/${d.getDate()}`;
};
export const diffDays = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
export const el = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstChild;
};

export function hexToRgba(hex, a) {
  const h = (hex || '#999999').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function contrastText(hex) {
  const h = (hex || '#999999').replace('#', '');
  const r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? '#2B2A28' : '#FFFFFF';
}

export function uid() { return Date.now() + Math.floor(Math.random() * 1000); }
export function eventKind(e) { return e.kind || 'todo'; }

export function generateRecurringDates(startDateISO, recurrenceType, untilISO) {
  if (!recurrenceType || recurrenceType === 'none') return [startDateISO];
  const dates = [];
  const [y, m, d] = startDateISO.split('-').map(Number);
  let curDate = new Date(y, m - 1, d);
  const endDate = untilISO ? new Date(untilISO + "T23:59:59") : new Date(y, m - 1 + 3, d);

  while (curDate <= endDate) {
    dates.push(toISO(curDate));
    if (recurrenceType === 'daily') curDate.setDate(curDate.getDate() + 1);
    else if (recurrenceType === 'weekly') curDate.setDate(curDate.getDate() + 7);
    else if (recurrenceType === 'biweekly') curDate.setDate(curDate.getDate() + 14);
    else if (recurrenceType === 'monthly') curDate.setMonth(curDate.getMonth() + 1);
    else break;
  }
  return dates;
}

export function csvDownload(filename, rows) {
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

export function vcfDownload(filename, contractors, projectName) {
  let vcfText = "";
  const newContractors = contractors.filter(c => !c.isCooperated);
  if (newContractors.length === 0) return false;

  newContractors.forEach(c => {
    const fullName = `${c.name}${c.trade ? ` (${c.trade})` : ''}`;
    const cleanPhone = (c.phone || '').replace(/[- \s]/g, '');
    const note = `專案：${projectName}${c.arrival ? `｜預計進場：${c.arrival}` : ''}`;
    vcfText += `BEGIN:VCARD\nVERSION:3.0\nFN:${fullName}\nTEL;TYPE=CELL:${cleanPhone}\nNOTE:${note}\nEND:VCARD\n`;
  });

  const blob = new Blob([vcfText], { type: 'text/vcard;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  return true;
}
