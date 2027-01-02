const { language, parcelCount, translate: t } = window.parcelLocale;
const stateLabels = {
  preparing: "處理中",
  transit: "配送中",
  pickup: "待取件",
  done: "已完成",
};
const statuses = Object.fromEntries(
  Object.entries(stateLabels).map(([state, label]) => [state, t(label)]),
);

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
].map((parcel) => ({
  ...parcel,
  name: t(parcel.name),
  merchant: t(parcel.merchant),
  carrier: t(parcel.carrier),
  sample: true,
  source: "示範資料",
}));

const dateFormat = new Intl.DateTimeFormat(
  language === "en" ? "en-GB" : "zh-TW",
  {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Taipei",
  },
);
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
const noticeTools = import("./notices.js");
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
let editingParcel;
let noticeReview;
let activeFilter = "all";
let selectedId;
let editingId;
let source = "手動新增";

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(saved)) localParcels = personalParcels = saved;
  sampleToggle.checked = localStorage.getItem(sampleSettingKey) === "true";
} catch {
  byId("feedback").textContent = t("無法讀取此瀏覽器的包裹紀錄。");
}

function setStatus(element, state) {
  element.dataset.state = state;
  element.textContent = statuses[state];
}

function renderDetails(parcel) {
  byId("detail-heading").textContent = parcel?.name || t("選取包裹");
  byId("detail-meta").textContent = parcel
    ? parcel.merchant + " · " + t(parcel.source)
    : "";
  byId("detail-content").hidden = !parcel;
  byId("detail-empty").hidden = Boolean(parcel);
  if (!parcel) return;

  setStatus(byId("detail-status"), parcel.state);
  byId("edit-parcel").hidden = Boolean(parcel.sample);
  byId("detail-carrier").textContent = parcel.carrier || t("未填寫");
  byId("detail-reference").textContent =
    [parcel.orderNumber, parcel.trackingNumber].filter(Boolean).join(" / ") ||
    t("未填寫");
  byId("detail-payment").textContent = t(parcel.payment);
  timeline.replaceChildren();
  for (const [label, evidence, date] of parcel.events) {
    const entry = eventTemplate.content.cloneNode(true);
    entry.querySelector("strong").textContent = t(label);
    entry.querySelector("span").textContent = t(evidence);
    const time = document.createElement("time");
    time.dateTime = date;
    time.textContent = dateFormat.format(new Date(date));
    entry.querySelector("li").append(time);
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
  byId("result-count").textContent = parcelCount(visible.length);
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
      parcel.sample ? t("示範") : "",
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

function openEditor(values, review) {
  parcelForm.reset();
  noticeReview = review;
  editingId = values.id;
  editingParcel = editingId ? values : undefined;
  editingRevision = values.updatedAt;
  editorId = editingId || crypto.randomUUID();
  source = values.source || review?.source || "手動新增";
  byId("notice-preview").hidden = !review;
  byId("parcel-fields").open = !review || !values.name || !values.merchant;
  byId("parcel-fields-label").hidden = !review;
  byId("back-to-notice").hidden = review?.source !== "文字匯入";
  byId("remove-parcel").hidden = !editingId || Boolean(review);
  byId("parcel-dialog-title").textContent = t(review ? "核對通知" : "編輯包裹");
  byId("save-parcel").textContent = t("儲存包裹");
  byId("save-parcel").disabled = false;
  formError.hidden = true;
  for (const name of formFields) {
    if (values[name]) parcelForm.elements.namedItem(name).value = values[name];
  }
  if (!parcelDialog.open) parcelDialog.showModal();
}

function readParcelFields() {
  const data = new FormData(parcelForm);
  return Object.fromEntries(
    formFields.map((name) => [name, data.get(name).trim()]),
  );
}

function showNoticeSummary() {
  const values = readParcelFields();
  const summary = byId("notice-summary");
  summary.replaceChildren();
  for (const [label, value] of [
    ["商家與商品", [values.merchant, values.name].filter(Boolean).join(" · ")],
    ["訂單編號", values.orderNumber],
    ["物流單號", values.trackingNumber],
    ["包裹進度", statuses[values.state]],
    ["物流或取件地點", values.carrier],
    ["付款方式", t(values.payment)],
  ]) {
    if (!value) continue;
    const pair = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = t(label);
    description.textContent = value;
    pair.append(term, description);
    summary.append(pair);
  }
}

async function findNoticeMatches(values) {
  if (cloudActive) {
    const { merchant, orderNumber, trackingNumber, carrier } = values;
    return cloudRequest("/api/parcels/match", "POST", {
      merchant,
      orderNumber,
      trackingNumber,
      carrier,
    });
  }
  const { matchNotice } = await noticeTools;
  return matchNotice(personalParcels, values);
}

async function showNoticeReview(review, target) {
  const { noticeValues } = await noticeTools;
  openEditor(noticeValues(review.values, target), review);
  const needsChoice = review.matches.length > 1;
  byId("notice-target-label").hidden = !needsChoice;
  if (needsChoice) {
    const picker = byId("notice-target");
    picker.replaceChildren(new Option(t("請選擇包裹"), ""));
    for (const item of review.matches) {
      const description = [
        item.name,
        item.trackingNumber,
        statuses[item.state],
      ].filter(Boolean);
      picker.add(new Option(description.join(" · "), item.id));
    }
    picker.value = target?.id || "";
  }
  byId("notice-action").textContent = t(
    target
      ? "將更新現有包裹。"
      : needsChoice
        ? "這則通知可能對應多件包裹，請先選擇。"
        : review.values.orderNumber || review.values.trackingNumber
          ? "核對後將加入包裹清單。"
          : "這則通知沒有可比對的編號。核對後會新增包裹。",
  );
  const save = byId("save-parcel");
  save.textContent = t(target ? "儲存更新" : "加入清單");
  save.disabled = needsChoice && !target;
  showNoticeSummary();
}

async function reviewNotice(values, source, messageId) {
  const session = cloudSession;
  const matches = await findNoticeMatches(values);
  if (session !== cloudSession) return false;
  await showNoticeReview(
    { values, source, messageId, matches },
    matches.length === 1 ? matches[0] : undefined,
  );
  return true;
}

function saveParcels(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    formError.textContent = t("無法儲存資料。請檢查瀏覽器是否允許網站儲存。");
    formError.hidden = false;
    return false;
  }
  localParcels = personalParcels = next;
  return true;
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
    byId("feedback").textContent = t("示範資料設定只會保留到關閉本頁為止。");
  }
  render();
});
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

byId("edit-parcel").addEventListener("click", () => {
  const parcel = personalParcels.find((entry) => entry.id === selectedId);
  if (parcel) openEditor(parcel);
});
byId("open-import").addEventListener("click", () => {
  importForm.reset();
  byId("import-error").hidden = true;
  importDialog.showModal();
});
byId("back-to-notice").addEventListener("click", () => {
  parcelDialog.close();
  importDialog.showModal();
});
byId("notice-target").addEventListener("change", (event) => {
  const target = noticeReview.matches.find(
    ({ id }) => id === event.target.value,
  );
  void showNoticeReview(noticeReview, target);
});
parcelForm.addEventListener("input", () => {
  if (noticeReview) showNoticeSummary();
});
importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = importForm.elements.namedItem("notice").value.trim();
  const error = byId("import-error");
  if (!text) {
    error.textContent = t("請貼上通知文字。");
    error.hidden = false;
    return;
  }
  const button =
    event.submitter || importForm.querySelector('button[type="submit"]');
  button.disabled = true;
  error.hidden = true;
  try {
    const { parseNotice } = await noticeTools;
    if (await reviewNotice(parseNotice(text), "文字匯入")) importDialog.close();
  } catch (failure) {
    error.textContent = t(failure.message);
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
});

parcelForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  let values = readParcelFields();
  if (!values.name || !values.merchant) {
    byId("parcel-fields").open = true;
    formError.textContent = t("請輸入商品名稱和商家。");
    formError.hidden = false;
    return;
  }
  if (!parcelForm.checkValidity()) {
    byId("parcel-fields").open = true;
    parcelForm.reportValidity();
    return;
  }
  const review = noticeReview;
  const button = byId("save-parcel");
  button.disabled = true;
  try {
    if (review) {
      const session = cloudSession;
      const matches = await findNoticeMatches(values);
      if (session !== cloudSession || !parcelDialog.open) return;
      const target = matches.find(({ id }) => id === editingId);
      const sameMatch = editingId
        ? target && target.updatedAt === editingRevision
        : matches.length === 0;
      if (!sameMatch) {
        await showNoticeReview(
          { ...review, values, matches },
          target || (matches.length === 1 ? matches[0] : undefined),
        );
        return;
      }
      const { noticeValues } = await noticeTools;
      const proposal = noticeValues(values, target);
      values = Object.fromEntries(
        formFields.map((name) => [name, proposal[name]]),
      );
    }
    await saveEditor(values, review);
  } catch (error) {
    formError.textContent = t(error.message);
    formError.hidden = false;
  } finally {
    button.disabled = Boolean(noticeReview?.matches.length > 1 && !editingId);
  }
});

async function saveEditor(values, review) {
  const oldParcel =
    personalParcels.find((parcel) => parcel.id === editingId) || editingParcel;
  const events = oldParcel ? oldParcel.events.slice() : [];
  if (!oldParcel || oldParcel.state !== values.state) {
    events.unshift([
      stateLabels[values.state],
      review?.source || (oldParcel ? "手動更新" : source),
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
    if (
      !(await writeCloudParcel("PUT", {
        ...parcel,
        source: review?.source || source,
        updatedAt: editingRevision,
        reviewMessageId: review?.messageId,
        noticeImport: Boolean(review),
      }))
    )
      return;
  } else if (!saveParcels(next)) return;

  selectedId = parcel.id;
  searchBox.value = "";
  chooseFilter("all");
  parcelDialog.close();
  render();
  byId("feedback").textContent = t(oldParcel ? "已更新包裹。" : "已加入包裹。");
}

byId("remove-parcel").addEventListener("click", () => {
  const parcel = personalParcels.find((entry) => entry.id === editingId);
  if (!parcel) return;
  byId("remove-description").textContent = t(
    cloudActive
      ? "將從你的雲端帳號移除「{name}」及其時間軸。"
      : "將從此瀏覽器移除「{name}」及其時間軸。",
    { name: parcel.name },
  );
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
      formError.textContent = t(error.message);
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
  byId("feedback").textContent = t("已移除包裹。");
});

render();
