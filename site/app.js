const statuses = {
  preparing: "處理中",
  transit: "配送中",
  pickup: "待取件",
  done: "已完成",
};

const samples = [
  {
    id: "demo-1",
    name: "無線機械鍵盤",
    merchant: "momo",
    carrier: "7-ELEVEN｜文湖門市",
    orderNumber: "DEMO-MO-2418",
    trackingNumber: "DEMO-PK-1807",
    payment: "已付款",
    state: "pickup",
    events: [
      ["包裹送達取件門市", "物流通知", "2026-12-30T17:20:00+08:00"],
      ["商家已出貨", "出貨通知", "2026-12-29T13:10:00+08:00"],
      ["訂單已成立", "訂單通知", "2026-12-28T09:12:00+08:00"],
    ],
  },
  {
    id: "demo-2",
    name: "輕量保溫杯",
    merchant: "蝦皮購物",
    carrier: "全家店到店｜晴川門市",
    orderNumber: "DEMO-SH-7125",
    payment: "貨到付款",
    state: "pickup",
    events: [
      ["包裹送達取件門市", "物流通知", "2026-12-30T13:25:00+08:00"],
      ["商家已出貨", "出貨通知", "2026-12-28T15:30:00+08:00"],
    ],
  },
  {
    id: "demo-3",
    name: "台灣街屋建築圖鑑",
    merchant: "博客來",
    carrier: "黑貓宅急便",
    orderNumber: "DEMO-BK-0986",
    payment: "已付款",
    state: "transit",
    events: [["商家已交寄", "出貨通知", "2026-12-30T16:42:00+08:00"]],
  },
  {
    id: "demo-4",
    name: "編織 USB-C 充電線",
    merchant: "PChome",
    carrier: "宅配",
    orderNumber: "DEMO-PC-1410",
    payment: "已付款",
    state: "transit",
    events: [["包裹配送中", "物流通知", "2026-12-30T08:40:00+08:00"]],
  },
  {
    id: "demo-5",
    name: "珪藻土杯墊",
    merchant: "木日生活",
    carrier: "7-ELEVEN 交貨便",
    orderNumber: "DEMO-WD-6921",
    payment: "已付款",
    state: "done",
    events: [["包裹已取件", "取件完成通知", "2026-12-28T18:32:00+08:00"]],
  },
  {
    id: "demo-6",
    name: "桌面收納盤",
    merchant: "momo",
    carrier: "黑貓宅急便",
    orderNumber: "DEMO-MO-8867",
    payment: "已付款",
    state: "done",
    events: [["包裹已送達", "物流通知", "2026-12-27T12:32:00+08:00"]],
  },
].map((parcel) => ({ ...parcel, sample: true, source: "示範資料" }));

const dateFormat = new Intl.DateTimeFormat("zh-TW", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Taipei",
});
const storageKey = "parcel-os:parcels:v1";
const sampleSettingKey = "parcel-os:show-samples";
const byId = (id) => document.getElementById(id);
const filters = Array.from(document.querySelectorAll("[data-filter]"));
const counts = document.querySelectorAll("[data-count]");
const parcelList = byId("parcel-list");
const rowTemplate = byId("parcel-row");
const timeline = byId("timeline");
const eventTemplate = byId("timeline-event");
const searchBox = byId("search");
const sampleToggle = byId("show-samples");
const parcelDialog = byId("parcel-dialog");
const parcelForm = byId("parcel-form");
const importDialog = byId("import-dialog");
const importForm = byId("import-form");
const removeDialog = byId("remove-dialog");
const formError = byId("form-error");
const formFields = [
  "name",
  "merchant",
  "orderNumber",
  "trackingNumber",
  "carrier",
  "payment",
  "state",
];

let personalParcels = [];
let localParcels = [];
let editorId;
let editingRevision;
let reviewMessageId;
let activeFilter = "all";
let selectedId;
let editingId;
let source = "手動新增";

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(saved)) localParcels = personalParcels = saved;
  sampleToggle.checked = localStorage.getItem(sampleSettingKey) === "true";
} catch {
  byId("feedback").textContent = "無法讀取此瀏覽器的包裹紀錄。";
}

function setStatus(element, state) {
  element.dataset.state = state;
  element.textContent = statuses[state];
}

function renderDetails(parcel) {
  byId("detail-heading").textContent = parcel?.name || "選取包裹";
  byId("detail-meta").textContent = parcel
    ? parcel.merchant + " · " + parcel.source
    : "";
  byId("detail-content").hidden = !parcel;
  byId("detail-empty").hidden = Boolean(parcel);
  if (!parcel) return;

  setStatus(byId("detail-status"), parcel.state);
  byId("edit-parcel").hidden = Boolean(parcel.sample);
  byId("detail-carrier").textContent = parcel.carrier || "未填寫";
  byId("detail-reference").textContent =
    [parcel.orderNumber, parcel.trackingNumber].filter(Boolean).join(" ／ ") ||
    "未填寫";
  byId("detail-payment").textContent = parcel.payment;
  timeline.replaceChildren();
  for (const [label, evidence, date] of parcel.events) {
    const entry = eventTemplate.content.cloneNode(true);
    entry.querySelector("strong").textContent = label;
    entry.querySelector("span").textContent = evidence;
    const time = entry.querySelector("time");
    time.dateTime = date;
    time.textContent = dateFormat.format(new Date(date));
    timeline.append(entry);
  }
}

function render() {
  const all =
    sampleToggle.checked && !sampleToggle.disabled
      ? personalParcels.concat(samples)
      : personalParcels;
  const search = searchBox.value.trim().normalize("NFKC").toLowerCase();
  const visible = all.filter((parcel) => {
    if (activeFilter !== "all" && activeFilter !== parcel.state) return false;
    const text = [
      parcel.name,
      parcel.merchant,
      parcel.orderNumber,
      parcel.trackingNumber,
      parcel.carrier,
    ];
    return text.join(" ").normalize("NFKC").toLowerCase().includes(search);
  });
  const selected =
    visible.find((parcel) => parcel.id === selectedId) || visible[0];
  selectedId = selected?.id;
  for (const metric of counts) {
    metric.textContent = all.filter(
      (parcel) => parcel.state === metric.dataset.count,
    ).length;
  }
  byId("result-count").textContent = visible.length + " 件包裹";
  byId("list-empty").hidden = visible.length !== 0;
  parcelList.replaceChildren();
  for (const parcel of visible) {
    const row = rowTemplate.content.cloneNode(true);
    const button = row.querySelector("button");
    button.setAttribute("aria-pressed", String(parcel.id === selectedId));
    row.querySelector(".merchant-mark").textContent = Array.from(
      parcel.merchant,
    )[0];
    row.querySelector("strong").textContent = parcel.name;
    row.querySelector(".row-copy > span").textContent = [
      parcel.merchant,
      parcel.carrier,
      parcel.sample ? "示範" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    setStatus(row.querySelector(".status"), parcel.state);
    button.addEventListener("click", () => {
      parcelList
        .querySelector('[aria-pressed="true"]')
        ?.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      selectedId = parcel.id;
      renderDetails(parcel);
      if (window.matchMedia("(max-width: 860px)").matches)
        byId("details").scrollIntoView();
    });
    parcelList.append(row);
  }
  renderDetails(selected);
}

function chooseFilter(filter) {
  activeFilter = filter;
  for (const button of filters) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.filter === filter),
    );
  }
}

function openEditor(values = {}, importSource = "手動新增", gmailMessage) {
  parcelForm.reset();
  editingId = values.id;
  editingRevision = values.updatedAt;
  editorId = editingId || crypto.randomUUID();
  reviewMessageId = gmailMessage;
  source = values.source || importSource;
  byId("source-note").hidden = importSource === "手動新增";
  byId("remove-parcel").hidden = !editingId;
  byId("parcel-dialog-title").textContent = editingId ? "編輯包裹" : "新增包裹";
  formError.hidden = true;
  for (const name of formFields) {
    if (values[name]) parcelForm.elements.namedItem(name).value = values[name];
  }
  parcelDialog.showModal();
}

function saveParcels(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    formError.textContent = "無法儲存資料。請檢查瀏覽器是否允許網站儲存。";
    formError.hidden = false;
    return false;
  }
  localParcels = personalParcels = next;
  return true;
}

function parseNotice(text) {
  const labels = {
    商家: "merchant",
    平台: "merchant",
    店家: "merchant",
    商品: "name",
    商品名稱: "name",
    訂單編號: "orderNumber",
    訂單號碼: "orderNumber",
    物流單號: "trackingNumber",
    託運單號: "trackingNumber",
    追蹤號碼: "trackingNumber",
    物流: "carrier",
    承運商: "carrier",
    取件門市: "carrier",
  };
  const result = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([^:：]{1,12})\s*[:：]\s*(\S.*?)\s*$/);
    if (!match || !Object.hasOwn(labels, match[1].trim())) continue;
    const field = labels[match[1].trim()];
    result[field] ??= match[2].slice(
      0,
      parcelForm.elements.namedItem(field).maxLength,
    );
  }
  return result;
}

for (const button of filters) {
  button.addEventListener("click", () => {
    chooseFilter(button.dataset.filter);
    render();
  });
}
searchBox.addEventListener("input", render);
sampleToggle.addEventListener("change", () => {
  try {
    localStorage.setItem(sampleSettingKey, String(sampleToggle.checked));
  } catch {
    byId("feedback").textContent = "示範資料設定只會保留到關閉本頁為止。";
  }
  render();
});
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

byId("new-parcel").addEventListener("click", () => openEditor());
byId("edit-parcel").addEventListener("click", () => {
  const parcel = personalParcels.find((entry) => entry.id === selectedId);
  if (parcel) openEditor(parcel);
});
byId("open-import").addEventListener("click", () => {
  importForm.reset();
  importDialog.showModal();
});
importForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = parseNotice(importForm.elements.namedItem("notice").value);
  importForm.reset();
  importDialog.close();
  openEditor(values, "文字匯入");
});

parcelForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(parcelForm);
  const values = Object.fromEntries(
    formFields.map((name) => [name, formData.get(name).trim()]),
  );
  if (!values.name || !values.merchant) {
    formError.textContent = "請輸入商品名稱和商家。";
    formError.hidden = false;
    return;
  }
  const oldParcel = personalParcels.find((parcel) => parcel.id === editingId);
  const events = oldParcel ? oldParcel.events.slice() : [];
  if (!oldParcel || oldParcel.state !== values.state) {
    events.unshift([
      statuses[values.state],
      oldParcel ? "手動更新" : source,
      new Date().toISOString(),
    ]);
  }
  const parcel = {
    ...values,
    id: editorId,
    source,
    events,
  };
  const next = oldParcel
    ? personalParcels.map((entry) => (entry.id === parcel.id ? parcel : entry))
    : [parcel, ...personalParcels];
  if (cloudActive) {
    const button = parcelForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      if (
        !(await writeCloudParcel("PUT", {
          ...parcel,
          updatedAt: editingRevision,
          reviewMessageId,
        }))
      )
        return;
    } catch (error) {
      formError.textContent = error.message;
      formError.hidden = false;
      return;
    } finally {
      button.disabled = false;
    }
  } else if (!saveParcels(next)) return;

  selectedId = parcel.id;
  searchBox.value = "";
  chooseFilter("all");
  parcelDialog.close();
  render();
  byId("feedback").textContent = "已儲存包裹。";
});

byId("remove-parcel").addEventListener("click", () => {
  const parcel = personalParcels.find((entry) => entry.id === editingId);
  if (!parcel) return;
  byId("remove-description").textContent =
    (cloudActive ? "將從你的雲端帳號移除「" : "將從此瀏覽器移除「") +
    parcel.name +
    "」及其時間軸。";
  removeDialog.showModal();
});
byId("remove-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  removeDialog.close();
  if (cloudActive) {
    const parcel = personalParcels.find((entry) => entry.id === editingId);
    if (!parcel) return;
    const button = byId("remove-parcel");
    button.disabled = true;
    try {
      if (
        !(await writeCloudParcel("DELETE", {
          ...parcel,
          updatedAt: editingRevision,
        }))
      )
        return;
    } catch (error) {
      formError.textContent = error.message;
      formError.hidden = false;
      return;
    } finally {
      button.disabled = false;
    }
  } else if (
    !saveParcels(personalParcels.filter((parcel) => parcel.id !== editingId))
  )
    return;
  parcelDialog.close();
  render();
  byId("feedback").textContent = "已移除包裹。";
});

render();
