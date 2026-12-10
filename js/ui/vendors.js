import { state } from '../state.js';
import { el, contrastText, fmt, uid } from '../utils.js';
import { openModal, closeModal, confirmModal, alertModal, agentPageHeader } from './components.js';
import { parseQuoteWithGemini } from '../integrations.js';

export function openVendorModal(vToEdit = null, onCommit) {
  const color = state.theme.vendor || "#3B4A5A";
  const isEdit = !!vToEdit;
  const v = vToEdit || { name: "", location: "", trade: state.vendorCategories[0] || "🎁 贈品製作", contact: "", phone: "", tag: "normal", note: "" };
  const currentTag = isEdit ? v.tag : "normal";

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-3" style="color:${color}">${isEdit ? '編輯廠商資料' : '新增合作廠商'}</div>
    <div class="flex flex-col gap-3">
      <div class="grid grid-cols-3 gap-2">
        <label class="text-[12px] col-span-2" style="color:var(--ink-soft)">廠商/公司名稱 <span style="color:#B23A3A">*</span>
          <input id="vName" type="text" value="${v.name}" placeholder="例如：陳師傅木作工程" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/>
        </label>
        <label class="text-[12px] col-span-1" style="color:var(--ink-soft)">地區
          <input id="vLocation" type="text" value="${v.location || ''}" placeholder="例如：台北 / 全台" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px]" style="border-color:var(--line)"/>
        </label>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <div class="flex items-center justify-between mb-1">
            <span class="text-[12px]" style="color:var(--ink-soft)">主要品項類別 <span style="color:#B23A3A">*</span></span>
            <button type="button" id="btnManageVendorCat" class="text-[10px] font-bold text-amber-800 hover:underline">⚙️ 管理類別</button>
          </div>
          <select id="vTrade" class="w-full border rounded-lg px-2.5 py-1.5 text-[13px] bg-white outline-none" style="border-color:var(--line)"></select>
        </div>

        <label class="text-[12px]" style="color:var(--ink-soft)">合作評價標籤
          <select id="vTag" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px] bg-white outline-none" style="border-color:var(--line)">
            <option value="gold" ${currentTag === 'gold' ? 'selected' : ''}>🥇 金牌廠商</option>
            <option value="silver" ${currentTag === 'silver' ? 'selected' : ''}>🥈 優質夥伴</option>
            <option value="normal" ${currentTag === 'normal' ? 'selected' : ''}>🥉 合作關係</option>
            <option value="black" ${currentTag === 'black' || currentTag === 'warning' ? 'selected' : ''}>📔 死亡筆記</option>
          </select>
        </label>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <label class="text-[12px]" style="color:var(--ink-soft)">聯絡窗口
          <input id="vContact" type="text" value="${v.contact}" placeholder="例如：陳師傅" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/>
        </label>
        <label class="text-[12px]" style="color:var(--ink-soft)">聯絡電話
          <input id="vPhone" type="text" value="${v.phone}" placeholder="09xx-xxx-xxx" class="w-full mt-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/>
        </label>
      </div>

      <label class="text-[12px]" style="color:var(--ink-soft)">廠商特性與評價備註
        <textarea id="vNote" placeholder="例如：工細、配合度高、擅長異材質銜接..." class="w-full mt-1 border rounded-lg p-2.5 text-[12px] h-20 resize-none" style="border-color:var(--line)">${v.note || ''}</textarea>
      </label>
    </div>

    <div class="flex justify-end gap-2 mt-5">
      <button id="vCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="vSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${color};color:${contrastText(color)}">${isEdit ? '儲存修改' : '建立廠商'}</button>
    </div>
  </div>`);

  const sel = wrap.querySelector('#vTrade');
  sel.innerHTML = state.vendorCategories.map(c => `<option value="${c}" ${c === v.trade ? 'selected' : ''}>${c}</option>`).join('');

  wrap.querySelector('#btnManageVendorCat').addEventListener('click', () => {
    closeModal();
    openCategoryManageModal(onCommit, null);
  });

  wrap.querySelector('#vCancel').addEventListener('click', closeModal);
  wrap.querySelector('#vSubmit').addEventListener('click', () => {
    const name = wrap.querySelector('#vName').value.trim();
    if (!name) { alertModal("請輸入廠商名稱。"); return; }

    const payload = {
      name,
      location: wrap.querySelector('#vLocation').value.trim(),
      trade: wrap.querySelector('#vTrade').value,
      tag: wrap.querySelector('#vTag').value,
      contact: wrap.querySelector('#vContact').value.trim(),
      phone: wrap.querySelector('#vPhone').value.trim(),
      note: wrap.querySelector('#vNote').value.trim()
    };

    if (isEdit) Object.assign(vToEdit, payload);
    else {
      if (!state.vendors) state.vendors = [];
      state.vendors.push({ id: "v" + uid(), ...payload });
    }
    closeModal();
    if (onCommit) onCommit();
  });

  openModal(wrap, null, true);
}

export function openInquiryModal(inquiryToEdit = null, onCommit) {
  const color = state.theme.vendor || "#3B4A5A";
  const isEdit = !!(inquiryToEdit && inquiryToEdit.id);
  const itemData = inquiryToEdit || {
    vendorName: "", contact: "", phone: "", location: "",
    category: state.vendorCategories[0] || "🎁 贈品製作",
    date: state.todayISO,
    items: [{ itemName: "", specDetail: "", qty: 1, unit: "個", unitPrice: "", taxType: "未稅", note: "" }],
    vendorNote: ""
  };

  const wrap = el(`<div>
    <div class="font-display font-bold text-[19px] mb-3" style="color:${color}">${isEdit ? '編輯廠商詢價紀錄' : '建立廠商詢價與規格紀錄'}</div>

    <!-- 🔒 AI 自動辨識上傳區（金鑰由後端安全託管，前端無需設定） -->
    <div class="mb-4 p-3 rounded-xl border bg-amber-50/60 border-amber-200 text-[12px]">
      <div class="flex items-center justify-between mb-2">
        <span class="font-bold text-amber-900 flex items-center gap-1.5">
          <span>✨ AI 報價單自動辨識與帶入</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">🔒 雲端安全代理已啟用</span>
        </span>
        <span class="text-[10px] font-mono text-amber-800">支援 PDF / 圖片 / Excel</span>
      </div>

      <div class="flex items-center gap-2">
        <input type="file" id="aiQuoteFileInput" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.csv" class="hidden"/>
        <button type="button" id="btnUploadQuote" class="px-3 py-1.5 rounded-lg bg-amber-800 text-white font-medium text-[11px] hover:bg-amber-900 transition-colors flex items-center gap-1">
          <span>📄 上傳報價單檔案並自動填表</span>
        </button>
        <span id="aiStatusMsg" class="text-[11px] text-amber-800 font-medium hidden"></span>
      </div>
    </div>

    <div class="flex flex-col gap-3 max-h-[65vh] overflow-y-auto pr-1 scrollbar-thin">
      <div class="p-3.5 rounded-xl border bg-gray-50/50 space-y-2.5" style="border-color:var(--line)">
        <div class="text-[11px] font-mono font-bold" style="color:var(--ink-soft)">基本資訊 · VENDOR INFO</div>
        <div class="grid grid-cols-4 gap-2">
          <label class="text-[12px] col-span-1" style="color:var(--ink-soft)">廠商名稱 <span style="color:#B23A3A">*</span>
            <input id="iqVendorName" type="text" value="${itemData.vendorName || ''}" placeholder="如：捷克彩印" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px] bg-white" style="border-color:var(--line)"/>
          </label>
          <label class="text-[12px] col-span-1" style="color:var(--ink-soft)">窗口名稱
            <input id="iqContact" type="text" value="${itemData.contact || ''}" placeholder="如：林先生" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px] bg-white" style="border-color:var(--line)"/>
          </label>
          <label class="text-[12px] col-span-1" style="color:var(--ink-soft)">聯絡電話
            <input id="iqPhone" type="text" value="${itemData.phone || ''}" placeholder="09xx-xxx-xxx" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px] bg-white font-mono" style="border-color:var(--line)"/>
          </label>
          <label class="text-[12px] col-span-1" style="color:var(--ink-soft)">地區
            <input id="iqLocation" type="text" value="${itemData.location || ''}" placeholder="如：台北 / 全台" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px] bg-white" style="border-color:var(--line)"/>
          </label>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px]" style="color:var(--ink-soft)">品項類別</span>
              <button type="button" id="btnManageCat" class="text-[10px] font-bold text-amber-800 hover:underline">⚙️ 管理類別</button>
            </div>
            <select id="iqCategory" class="w-full border rounded-lg px-2.5 py-1.5 text-[13px] bg-white outline-none" style="border-color:var(--line)"></select>
          </div>
          <label class="text-[12px]" style="color:var(--ink-soft)">詢價更新日期
            <input id="iqDate" type="date" value="${itemData.date || state.todayISO}" class="w-full mt-1 border rounded-lg px-2.5 py-1.5 text-[13px] bg-white" style="border-color:var(--line)"/>
          </label>
        </div>
      </div>

      <div class="border-t pt-3 mt-1" style="border-color:var(--line)">
        <div class="flex items-center justify-between mb-2">
          <div class="text-[12px] font-bold" style="color:var(--ink)">詢價品項與規格明細：</div>
          <button type="button" id="btnAddItemRow" class="text-[11px] font-bold px-2.5 py-1 rounded border hover:bg-gray-50 transition-colors" style="border-color:${color};color:${color}">＋ 新增規格品項</button>
        </div>
        <div id="itemsContainer" class="space-y-3"></div>
      </div>

      <div class="border-t pt-3 mt-1" style="border-color:var(--line)">
        <label class="text-[12px]" style="color:var(--ink-soft)">廠商筆記 (品質、備註說明、樣品心得)
          <textarea id="iqVendorNote" placeholder="例如：打樣品質不錯、交期約 7 個工作天..." class="w-full mt-1 border rounded-lg p-2.5 text-[12px] h-20 resize-none" style="border-color:var(--line)">${itemData.vendorNote || ''}</textarea>
        </label>
      </div>
    </div>

    <div class="flex justify-end gap-2 mt-5 pt-2 border-t" style="border-color:var(--line)">
      <button id="iqCancel" class="text-[13px] px-4 py-2 rounded-lg border" style="border-color:var(--line)">取消</button>
      <button id="iqSubmit" class="text-[13px] px-4 py-2 rounded-lg font-medium" style="background:${color};color:${contrastText(color)}">${isEdit ? '儲存修改' : '建立詢價紀錄'}</button>
    </div>
  </div>`);

  const sel = wrap.querySelector('#iqCategory');
  sel.innerHTML = state.vendorCategories.map(c => `<option value="${c}" ${c === itemData.category ? 'selected' : ''}>${c}</option>`).join('');

  const itemsContainer = wrap.querySelector('#itemsContainer');
  const collectDraftData = () => {
    const compiledItems = [];
    itemsContainer.querySelectorAll('.item-spec-row').forEach(r => {
      compiledItems.push({
        itemName: r.querySelector('.it-name').value.trim(),
        specDetail: r.querySelector('.it-spec').value.trim(),
        qty: parseFloat(r.querySelector('.it-qty').value) || 0,
        unit: r.querySelector('.it-unit').value.trim() || '個',
        unitPrice: parseFloat(r.querySelector('.it-price').value) || 0,
        taxType: r.querySelector('.it-tax').value,
        note: r.querySelector('.it-note').value.trim()
      });
    });
    return {
      ...itemData,
      vendorName: wrap.querySelector('#iqVendorName').value.trim(),
      contact: wrap.querySelector('#iqContact').value.trim(),
      phone: wrap.querySelector('#iqPhone').value.trim(),
      location: wrap.querySelector('#iqLocation').value.trim(),
      category: wrap.querySelector('#iqCategory').value,
      date: wrap.querySelector('#iqDate').value,
      vendorNote: wrap.querySelector('#iqVendorNote').value.trim(),
      items: compiledItems
    };
  };

  wrap.querySelector('#btnManageCat').addEventListener('click', () => {
    const draft = collectDraftData();
    closeModal();
    openCategoryManageModal(onCommit, draft);
  });

  const createItemRow = (itData = {}) => {
    const rowIdx = itemsContainer.children.length;
    const card = el(`<div class="item-spec-row p-3 rounded-xl border bg-white space-y-2 relative" style="border-color:var(--line)">
      <div class="flex items-center justify-between border-b pb-1" style="border-color:var(--line)">
        <span class="text-[11px] font-mono font-bold text-gray-500">規格品項 #${rowIdx + 1}</span>
        ${rowIdx > 0 ? `<button type="button" class="btn-remove-row text-[11px] text-red-600 hover:underline">刪除品項</button>` : ''}
      </div>
      <div class="grid grid-cols-2 gap-2">
        <label class="text-[11px] text-gray-500">品項名稱<input type="text" value="${itData.itemName || ''}" placeholder="如：陶瓷馬克杯 350ml" class="it-name w-full mt-0.5 border rounded px-2 py-1 text-[12px]" style="border-color:var(--line)"/></label>
        <label class="text-[11px] text-gray-500">規格/工法細節<input type="text" value="${itData.specDetail || ''}" placeholder="如：單色烘印 / 亮光釉" class="it-spec w-full mt-0.5 border rounded px-2 py-1 text-[12px]" style="border-color:var(--line)"/></label>
      </div>
      <div class="grid grid-cols-5 gap-2 items-center">
        <label class="text-[11px] text-gray-500">數量<input type="number" value="${itData.qty || 1}" min="1" class="it-qty w-full mt-0.5 border rounded px-2 py-1 text-[12px] font-mono text-right" style="border-color:var(--line)"/></label>
        <label class="text-[11px] text-gray-500">單位<input type="text" value="${itData.unit || '個'}" class="it-unit w-full mt-0.5 border rounded px-2 py-1 text-[12px] text-center" style="border-color:var(--line)"/></label>
        <label class="text-[11px] text-gray-500">單價 (NT$)<input type="number" value="${itData.unitPrice !== undefined && itData.unitPrice !== null ? itData.unitPrice : ''}" min="0" placeholder="0" class="it-price w-full mt-0.5 border rounded px-2 py-1 text-[12px] font-mono text-right" style="border-color:var(--line)"/></label>
        <label class="text-[11px] text-gray-500">稅別<select class="it-tax w-full mt-0.5 border rounded px-1.5 py-1 text-[12px] bg-white" style="border-color:var(--line)"><option value="未稅" ${itData.taxType === '未稅' || !itData.taxType ? 'selected' : ''}>未稅</option><option value="含稅" ${itData.taxType === '含稅' ? 'selected' : ''}>含稅</option></select></label>
        <div><div class="text-[11px] text-gray-500">試算總價</div><div class="it-total-display font-mono font-bold text-[13px] pt-1 text-right" style="color:${color}">NT$ 0</div></div>
      </div>
      <input type="text" value="${itData.note || ''}" placeholder="其他說明" class="it-note w-full border rounded px-2 py-1 text-[11px] text-gray-600 bg-gray-50/50" style="border-color:var(--line)"/>
    </div>`);

    const qtyInp = card.querySelector('.it-qty');
    const priceInp = card.querySelector('.it-price');
    const totalDisp = card.querySelector('.it-total-display');
    const calcTotal = () => { totalDisp.textContent = `NT$ ${((parseFloat(qtyInp.value) || 0) * (parseFloat(priceInp.value) || 0)).toLocaleString()}`; };
    qtyInp.addEventListener('input', calcTotal);
    priceInp.addEventListener('input', calcTotal);
    calcTotal();

    const removeBtn = card.querySelector('.btn-remove-row');
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        card.remove();
        itemsContainer.querySelectorAll('.item-spec-row').forEach((c, i) => { c.querySelector('.font-mono').textContent = `規格品項 #${i + 1}`; });
      });
    }
    itemsContainer.appendChild(card);
  };

  const initialItems = itemData.items && itemData.items.length ? itemData.items : [{ itemName: "", specDetail: "", qty: 1, unit: "個", unitPrice: "", taxType: "未稅", note: "" }];
  initialItems.forEach(it => createItemRow(it));

  wrap.querySelector('#btnAddItemRow').addEventListener('click', () => createItemRow({ qty: 1, unit: "個", unitPrice: "", taxType: "未稅" }));
  wrap.querySelector('#iqCancel').addEventListener('click', closeModal);
  wrap.querySelector('#iqSubmit').addEventListener('click', () => {
    const vendorName = wrap.querySelector('#iqVendorName').value.trim();
    if (!vendorName) { alertModal("請輸入廠商名稱。"); return; }
    const draft = collectDraftData();
    if (isEdit) Object.assign(inquiryToEdit, draft);
    else {
      if (!state.vendorInquiries) state.vendorInquiries = [];
      state.vendorInquiries.push({ id: "iq" + uid(), ...draft });
    }
    closeModal();
    if (onCommit) onCommit();
  });

  // 🔒 AI 報價單上傳與解析事件（透過後端安全代理執行）
  const fileInput = wrap.querySelector('#aiQuoteFileInput');
  const btnUpload = wrap.querySelector('#btnUploadQuote');
  const statusMsg = wrap.querySelector('#aiStatusMsg');

  btnUpload.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    statusMsg.textContent = "⏳ AI 正在透過雲端安全代理解析報價單...";
    statusMsg.className = "text-[11px] text-amber-800 font-medium";
    statusMsg.classList.remove('hidden');
    btnUpload.disabled = true;

    try {
      let contents = [];
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.name.endsWith('.csv')) {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        let excelText = "";
        workbook.SheetNames.forEach(sheetName => {
          const sheet = workbook.Sheets[sheetName];
          const sheetJson = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
          const jsonStr = JSON.stringify(sheetJson.filter(row => row.some(cell => String(cell).trim() !== "")));
          excelText += `=== Sheet: ${sheetName} ===\n${jsonStr}\n\n`;
        });
        contents = [{ text: `你是一個專業採購助理。請分析這份 Excel 報價單的二維矩陣資料，精準提煉出廠商與各項商品報價細節（找不到請填空字串）：\n\n${excelText}` }];
      } else {
        const base64Data = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.readAsDataURL(file);
        });
        const mimeType = file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
        contents = [
          { text: "你是一個專業採購助理。請分析此報價單檔案/圖片，辨識並擷取廠商與品項規格資訊（找不到請填空字串）。" },
          { inline_data: { mime_type: mimeType, data: base64Data } }
        ];
      }

      const jsonSchema = {
        type: "OBJECT",
        properties: {
          vendorName: { type: "STRING" },
          contact: { type: "STRING" },
          phone: { type: "STRING" },
          location: { type: "STRING" },
          date: { type: "STRING" },
          vendorNote: { type: "STRING" },
          items: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                itemName: { type: "STRING" },
                specDetail: { type: "STRING" },
                qty: { type: "NUMBER" },
                unit: { type: "STRING" },
                unitPrice: { type: "NUMBER" },
                taxType: { type: "STRING" },
                note: { type: "STRING" }
              },
              required: ["itemName", "qty", "unitPrice"]
            }
          }
        }
      };

      const aiParsed = await parseQuoteWithGemini(contents, jsonSchema, (msg) => { statusMsg.textContent = msg; });

      if (aiParsed.vendorName) wrap.querySelector('#iqVendorName').value = aiParsed.vendorName;
      if (aiParsed.contact) wrap.querySelector('#iqContact').value = aiParsed.contact;
      if (aiParsed.phone) wrap.querySelector('#iqPhone').value = aiParsed.phone;
      if (aiParsed.location) wrap.querySelector('#iqLocation').value = aiParsed.location;
      if (aiParsed.date) wrap.querySelector('#iqDate').value = aiParsed.date;
      if (aiParsed.vendorNote) wrap.querySelector('#iqVendorNote').value = aiParsed.vendorNote;

      if (aiParsed.items && Array.isArray(aiParsed.items) && aiParsed.items.length > 0) {
        itemsContainer.innerHTML = '';
        aiParsed.items.forEach(it => {
          createItemRow({
            itemName: it.itemName || '',
            specDetail: it.specDetail || '',
            qty: Number(it.qty) || 1,
            unit: it.unit || '個',
            unitPrice: Number(it.unitPrice) || 0,
            taxType: it.taxType || '未稅',
            note: it.note || ''
          });
        });
      }

      statusMsg.textContent = "✨ 報價單解析成功！已自動帶入欄位。";
      statusMsg.className = "text-[11px] text-emerald-700 font-bold";
    } catch (err) {
      console.error("Gemini 解析錯誤:", err);
      statusMsg.textContent = `❌ ${err.message || '解析失敗，請確認檔案格式是否正確'}`;
      statusMsg.className = "text-[11px] text-rose-700 font-bold";
    } finally {
      btnUpload.disabled = false;
      fileInput.value = '';
    }
  });

  openModal(wrap, null, true);
}

function openCategoryManageModal(onCommit, previousInquiryData = null) {
  const color = state.theme.vendor || "#3B4A5A";
  const reopen = () => openCategoryManageModal(onCommit, previousInquiryData);

  const wrap = el(`<div>
    <div class="font-display font-bold text-[18px] mb-2" style="color:${color}">管理品項類別</div>
    <p class="text-[12px] mb-4" style="color:var(--ink-soft)">新增自訂類別或刪除不再使用的項目。</p>
    <div class="flex gap-2 mb-4">
      <input id="newCatInput" type="text" placeholder="輸入新類別名稱..." class="flex-1 border rounded-lg px-3 py-1.5 text-[13px]" style="border-color:var(--line)"/>
      <button type="button" id="btnAddCat" class="px-3.5 py-1.5 rounded-lg text-[12px] font-medium shrink-0" style="background:${color};color:${contrastText(color)}">＋ 新增</button>
    </div>
    <div id="catList" class="space-y-1.5 max-h-[40vh] overflow-y-auto pr-1 scrollbar-thin"></div>
    <div class="flex justify-end mt-5 pt-2 border-t" style="border-color:var(--line)">
      <button type="button" id="closeCatModal" class="text-[13px] px-4 py-2 rounded-lg border hover:bg-gray-50 font-medium" style="border-color:var(--line); color:var(--ink)">完成</button>
    </div>
  </div>`);

  const renderList = () => {
    const listEl = wrap.querySelector('#catList');
    listEl.innerHTML = '';
    state.vendorCategories.forEach((cat, idx) => {
      const row = el(`<div class="flex items-center justify-between p-2 rounded-lg border bg-gray-50/60" style="border-color:var(--line)">
        <span class="text-[13px] font-medium" style="color:var(--ink)">${cat}</span>
        <button type="button" class="btn-del-cat text-[13px] font-bold px-1.5 text-gray-400 hover:text-red-600 transition-colors">×</button>
      </div>`);
      row.querySelector('.btn-del-cat').addEventListener('click', () => {
        if (state.vendorCategories.length <= 1) { alertModal("至少需保留一個類別。"); return; }
        confirmModal(`確定要刪除類別「${cat}」嗎？`, () => {
          state.vendorCategories.splice(idx, 1);
          if (onCommit) onCommit();
          reopen();
        }, { okLabel: "確定刪除", color: "var(--danger)", onCancel: reopen });
      });
      listEl.appendChild(row);
    });
  };

  const newInp = wrap.querySelector('#newCatInput');
  const addCat = () => {
    const val = newInp.value.trim();
    if (!val) return;
    if (state.vendorCategories.includes(val)) { alertModal("已有相同的類別名稱。"); return; }
    state.vendorCategories.push(val);
    newInp.value = "";
    if (onCommit) onCommit();
    renderList();
  };
  wrap.querySelector('#btnAddCat').addEventListener('click', addCat);
  newInp.addEventListener('keydown', e => { if (e.key === 'Enter') addCat(); });
  wrap.querySelector('#closeCatModal').addEventListener('click', () => {
    closeModal();
    if (previousInquiryData) openInquiryModal(previousInquiryData, onCommit);
  });

  openModal(wrap, null, true);
  renderList();
}

function vendorCard(v, onCommit) {
  const defaultThemeColor = state.theme.vendor || "#3B4A5A";
  let borderTopColor = defaultThemeColor, borderColor = "var(--line)", tagClass = "bg-gray-100 text-gray-700 border-gray-300", tagText = "🥉 合作關係";

  if (v.tag === 'gold') { borderTopColor = "#D97706"; borderColor = "#FCD34D"; tagClass = "bg-amber-500 text-white border-amber-600 font-bold shadow-sm"; tagText = "🥇 金牌廠商"; }
  else if (v.tag === 'silver' || v.tag === 'star') { borderTopColor = "#0284C7"; borderColor = "#7DD3FC"; tagClass = "bg-sky-600 text-white border-sky-700 font-bold shadow-sm"; tagText = "🥈 優質夥伴"; }
  else if (v.tag === 'black' || v.tag === 'warning') { borderTopColor = "#374151"; borderColor = "#6B7280"; tagClass = "bg-rose-600 text-white border-rose-700 font-bold shadow-sm"; tagText = "📔 死亡筆記"; }

  const card = el(`<div class="card rounded-xl p-4 text-left relative flex flex-col justify-between hover:shadow-md transition-all" style="border-top: 4px solid ${borderTopColor}; border-color: ${borderColor}; background: var(--paper, #ffffff);">
    <div>
      <div class="flex items-center justify-between mb-3">
        <span class="tag font-mono font-medium" style="border-color:${borderTopColor}; color:${borderTopColor}">${v.trade || '未指定類別'}</span>
        <div class="flex items-center gap-1">
          <button type="button" class="btn-edit-vendor text-[13px] px-1.5 py-0.5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">⚙️</button>
          <button type="button" class="btn-del-vendor text-[14px] font-bold px-1 text-gray-400 hover:text-red-600 transition-colors">×</button>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2 mb-2">
        <div class="font-display font-bold text-[16px] flex items-center gap-1.5 truncate leading-tight" style="color:var(--ink)">
          ${v.location ? `<span class="text-[10px] font-mono font-normal px-2 py-0.5 rounded bg-gray-100 border text-gray-600 border-gray-200 shrink-0">📍 ${v.location}</span>` : ''}
          <span class="truncate">${v.name}</span>
        </div>
        <span class="text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${tagClass}">${tagText}</span>
      </div>
      <div class="text-[12px] flex items-center gap-2 mb-3" style="color:var(--ink-soft)">
        <span>👤 ${v.contact || '未留聯絡人'}</span><span>•</span><span class="font-mono">${v.phone || '無電話'}</span>
      </div>
      ${v.note ? `<div class="text-[11px] p-2.5 rounded-lg leading-relaxed" style="background:var(--paper-deep);color:var(--ink-soft)">${v.note}</div>` : ''}
    </div>
  </div>`);

  card.querySelector('.btn-edit-vendor').addEventListener('click', e => { e.stopPropagation(); openVendorModal(v, onCommit); });
  card.querySelector('.btn-del-vendor').addEventListener('click', e => {
    e.stopPropagation();
    confirmModal(`確定要刪除廠商「${v.name}」嗎？`, () => { state.vendors = state.vendors.filter(x => x.id !== v.id); if (onCommit) onCommit(); }, { okLabel: "確定刪除", color: "var(--danger)" });
  });
  return card;
}

export function renderVendors(onCommit) {
  const color = state.theme.vendor || "#3B4A5A";
  if (!state.vendorTab) state.vendorTab = "inquiries";

  const wrap = el(`<div></div>`);
  wrap.appendChild(agentPageHeader('vendor', 'PROCUREMENT & VENDORS', '廠商 Vendors'));

  const vendors = state.vendors || [];
  const inquiries = state.vendorInquiries || [];
  const starCount = vendors.filter(v => ['gold', 'silver', 'star'].includes(v.tag)).length;

  wrap.appendChild(el(`<div class="grid grid-cols-3 gap-4 mb-5">
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">收錄合作廠商</div><div class="text-[22px] font-display font-bold">${vendors.length} <span class="text-[12px] font-sans font-normal text-gray-400">家</span></div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">🥇/🥈 優質合作廠商</div><div class="text-[22px] font-display font-bold" style="color:var(--good)">${starCount} <span class="text-[12px] font-sans font-normal text-gray-400">家</span></div></div>
    <div class="card rounded-xl p-4"><div class="text-[10px] font-mono tracking-widest mb-1" style="color:var(--ink-soft)">累積詢價/規格紀錄</div><div class="text-[22px] font-display font-bold" style="color:${color}">${inquiries.length} <span class="text-[12px] font-sans font-normal text-gray-400">筆</span></div></div>
  </div>`));

  const isInquiriesTab = state.vendorTab === 'inquiries';
  const tabRow = el(`<div class="flex items-center justify-between border-b mb-5" style="border-color:var(--line)">
    <div class="flex gap-2 -mb-px">
      <button id="tabVendorInquiries" class="px-4 py-2.5 text-[13px] font-bold border-b-2 transition-colors flex items-center gap-1.5" style="border-color:${isInquiriesTab ? color : 'transparent'}; color:${isInquiriesTab ? color : 'var(--ink-soft)'}">📊 詢價歷史資料庫 (${inquiries.length})</button>
      <button id="tabVendorList" class="px-4 py-2.5 text-[13px] font-bold border-b-2 transition-colors flex items-center gap-1.5" style="border-color:${!isInquiriesTab ? color : 'transparent'}; color:${!isInquiriesTab ? color : 'var(--ink-soft)'}">🏢 合作廠商列表 (${vendors.length})</button>
    </div>
    <div class="pb-2">
      ${isInquiriesTab ? `<button id="btnAddInquiry" class="rounded-lg px-3.5 py-1.5 text-[12px] font-medium border flex items-center gap-1.5 hover:bg-white transition-colors" style="border-color:${color};color:${color}">＋ 新增詢價紀錄</button>` : `<button id="btnAddVendor" class="rounded-lg px-3.5 py-1.5 text-[12px] font-medium border flex items-center gap-1.5 hover:bg-white transition-colors" style="border-color:${color};color:${color}">＋ 新增合作廠商</button>`}
    </div>
  </div>`);

  tabRow.querySelector('#tabVendorInquiries').addEventListener('click', () => { state.vendorTab = 'inquiries'; if (onCommit) onCommit(false); });
  tabRow.querySelector('#tabVendorList').addEventListener('click', () => { state.vendorTab = 'list'; if (onCommit) onCommit(false); });
  if (tabRow.querySelector('#btnAddInquiry')) tabRow.querySelector('#btnAddInquiry').addEventListener('click', () => openInquiryModal(null, onCommit));
  if (tabRow.querySelector('#btnAddVendor')) tabRow.querySelector('#btnAddVendor').addEventListener('click', () => openVendorModal(null, onCommit));
  wrap.appendChild(tabRow);

  if (isInquiriesTab) {
    const filterBar = el(`<div class="card rounded-xl p-3 mb-4 flex items-center justify-between gap-3 flex-wrap bg-white">
      <div class="flex items-center gap-2 flex-1 min-w-[240px]"><span class="text-[12px] text-gray-500 shrink-0">🔍 關鍵字搜尋：</span><input id="iqSearchInput" type="text" value="${state.vendorSearchQuery || ''}" placeholder="搜尋地區、廠商名稱、窗口、品項或規格..." class="w-full border rounded-lg px-3 py-1.5 text-[12px] outline-none focus:border-[color:var(--ink)]" style="border-color:var(--line)"/></div>
      <div class="flex items-center gap-2 shrink-0"><span class="text-[12px] text-gray-500">🏷️ 類別篩選：</span><select id="iqCategoryFilterSelect" class="border rounded-lg px-2.5 py-1.5 text-[12px] bg-white outline-none" style="border-color:var(--line)"><option value="ALL">全部類別 (${inquiries.length})</option>${state.vendorCategories.map(c => `<option value="${c}" ${state.vendorCategoryFilter === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    </div>`);

    const listContainer = el(`<div class="space-y-4"></div>`);
    const renderList = () => {
      listContainer.innerHTML = '';
      const q = (state.vendorSearchQuery || "").toLowerCase();
      const cat = state.vendorCategoryFilter || "ALL";
      const filtered = inquiries.filter(iq => {
        if (cat !== "ALL" && iq.category !== cat) return false;
        if (q) {
          const hit = [iq.location, iq.vendorName, iq.contact, iq.vendorNote].some(v => (v || "").toLowerCase().includes(q)) ||
            (iq.items || []).some(it => [it.itemName, it.specDetail, it.note].some(v => (v || "").toLowerCase().includes(q)));
          if (!hit) return false;
        }
        return true;
      });

      if (!filtered.length) {
        listContainer.appendChild(el(`<div class="card rounded-xl p-8 text-center text-[13px]" style="color:var(--ink-soft)">${inquiries.length ? '找不到符合條件的詢價紀錄。' : '目前尚無詢價紀錄。點擊右上角「＋ 新增詢價紀錄」開始登記！'}</div>`));
        return;
      }

      filtered.forEach(iq => {
        let rowsHtml = "";
        (iq.items || []).forEach(it => {
          const qty = it.qty || 1, uPrice = it.unitPrice || 0, total = it.totalPrice || (qty * uPrice);
          rowsHtml += `<tr class="border-b last:border-b-0 hover:bg-gray-50/50" style="border-color:var(--line)">
            <td class="py-2 px-2.5 text-[12px] font-bold text-gray-800">${it.itemName || '未具名品項'}</td>
            <td class="py-2 px-2.5 text-[12px] text-gray-600">${it.specDetail || '—'}</td>
            <td class="py-2 px-2.5 text-[12px] font-mono text-center">${qty.toLocaleString()}</td>
            <td class="py-2 px-2.5 text-[12px] text-center text-gray-500">${it.unit || '個'}</td>
            <td class="py-2 px-2.5 text-[12px] font-mono text-right">$${uPrice.toLocaleString()}</td>
            <td class="py-2 px-2.5 text-[12px] font-mono text-right font-bold" style="color:${color}">NT$ ${total.toLocaleString()}</td>
            <td class="py-2 px-2.5 text-[12px] text-center"><span class="text-[9px] px-1.5 py-0.5 rounded font-bold font-mono ${it.taxType === '未稅' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}">${it.taxType || '含稅'}</span></td>
            <td class="py-2 px-2.5 text-[11px] text-gray-500">${it.note || '—'}</td>
          </tr>`;
        });

        const card = el(`<div class="card rounded-xl p-4 hover:shadow-md transition-shadow">
          <div class="flex items-start justify-between mb-2">
            <div>
              <div class="flex items-center gap-2 mb-1"><span class="tag font-mono text-[10px]" style="border-color:${color};color:${color}">${iq.category || '採購詢價'}</span><span class="text-[11px] font-mono text-gray-400">更新於 ${fmt(iq.date)}</span></div>
              <div class="font-display font-bold text-[17px] flex items-center gap-2" style="color:var(--ink)">
                ${iq.location ? `<span class="text-[10px] font-mono font-normal px-2 py-0.5 rounded bg-gray-100 border text-gray-600 border-gray-200 shrink-0">📍 ${iq.location}</span>` : ''}
                <span>${iq.vendorName}</span>
                ${iq.contact || iq.phone ? `<span class="text-[12px] font-sans font-normal text-gray-500">(${[iq.contact, iq.phone].filter(Boolean).join(' • ')})</span>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button class="btn-edit-iq text-[11px] px-2.5 py-1 rounded border hover:bg-gray-50" style="border-color:var(--line)">編輯</button>
              <button class="btn-del-iq text-[13px] font-bold px-1 text-gray-400 hover:text-red-600 transition-colors">×</button>
            </div>
          </div>
          <div class="overflow-x-auto scrollbar-thin my-3 border rounded-lg" style="border-color:var(--line)">
            <table class="w-full text-left border-collapse">
              <thead><tr class="bg-gray-50/80 text-[10px] font-mono text-gray-500 border-b" style="border-color:var(--line)"><th class="py-1.5 px-2.5">品名</th><th class="py-1.5 px-2.5">規格/工法</th><th class="py-1.5 px-2.5 text-center">數量</th><th class="py-1.5 px-2.5 text-center">單位</th><th class="py-1.5 px-2.5 text-right">單價</th><th class="py-1.5 px-2.5 text-right">總價</th><th class="py-1.5 px-2.5 text-center">稅別</th><th class="py-1.5 px-2.5">備註</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          ${iq.vendorNote ? `<div class="mt-2 pt-2 border-t text-[11px] flex items-start gap-1.5" style="border-color:var(--line); color:var(--ink-soft)"><span class="shrink-0 font-bold" style="color:${color}">📝 廠商筆記：</span><span class="leading-relaxed">${iq.vendorNote}</span></div>` : ''}
        </div>`);

        card.querySelector('.btn-edit-iq').addEventListener('click', () => openInquiryModal(iq, onCommit));
        card.querySelector('.btn-del-iq').addEventListener('click', () => {
          confirmModal(`確定要刪除對「${iq.vendorName}」的這筆詢價紀錄嗎？`, () => { state.vendorInquiries = state.vendorInquiries.filter(x => x.id !== iq.id); if (onCommit) onCommit(); }, { okLabel: "確定刪除", color: "var(--danger)" });
        });
        listContainer.appendChild(card);
      });
    };

    filterBar.querySelector('#iqSearchInput').addEventListener('input', e => { state.vendorSearchQuery = e.target.value.trim(); renderList(); });
    filterBar.querySelector('#iqCategoryFilterSelect').addEventListener('change', e => { state.vendorCategoryFilter = e.target.value; renderList(); });
    wrap.append(filterBar, listContainer);
    renderList();
  } else {
    const gridContainer = el(`<div class="grid grid-cols-3 gap-4"></div>`);
    if (!vendors.length) gridContainer.appendChild(el(`<div class="col-span-3 card rounded-xl p-8 text-center text-[13px]" style="color:var(--ink-soft)">目前尚未收錄任何廠商。點擊右上角「＋ 新增合作廠商」建立你的第一個廠商檔案庫！</div>`));
    else vendors.forEach(v => gridContainer.appendChild(vendorCard(v, onCommit)));
    wrap.appendChild(gridContainer);
  }

  return wrap;
}
