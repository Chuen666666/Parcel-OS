const merchantNames = [
  [/蝦皮(?:購物)?|\bshopee\b/i, "蝦皮購物"],
  [/\bmomo(?:shop)?\b/i, "momo"],
  [/\bpchome(?:\s*24h)?\b/i, "PChome"],
  [/博客來/, "博客來"],
  [/yahoo\s*購物中心/i, "Yahoo 購物中心"],
  [/酷澎|\bcoupang\b/i, "酷澎"],
  [/台灣樂天市場|樂天市場|\brakuten\b/i, "台灣樂天市場"],
  [/露天(?:市集|拍賣)?/, "露天市集"],
  [/\bpinkoi\b/i, "Pinkoi"],
  [/賣貨便/, "7-ELEVEN 賣貨便"],
];

const progress = ["preparing", "transit", "pickup", "done"];
const key = (value) => (value ?? "").trim().toLowerCase();

function labeledText(text, labels, maxLength) {
  return new RegExp(`^[ \\t]*(?:${labels})[ \\t]*:[ \\t]*([^\\r\\n]+)`, "m")
    .exec(text)?.[1]
    ?.trim()
    .slice(0, maxLength);
}

function identifier(text, labels) {
  const matches = Array.from(
    text.matchAll(
      new RegExp(
        `(?:${labels})[ \\t]*[:#]?[ \\t]*#?([a-z0-9][a-z0-9_-]{3,69})(?![a-z0-9_-])`,
        "gi",
      ),
    ),
    ([, value]) => value,
  );
  return new Set(matches.map(key)).size === 1 ? matches[0] : undefined;
}

function noticeState(text) {
  if (/訂單(?:已)?取消|出貨取消|退貨申請|退款完成|補貨通知|新品到貨/.test(text))
    return undefined;
  if (/已取件|已領取|已簽收|已送達(?:指定地址|收件地址|收件人)/.test(text))
    return "done";
  if (
    /(?:已)?到店|配達門市|送達(?:指定)?(?:取件|超商)?門市|可(?:至.{0,16})?取件|待取件|請(?:至.{0,16})?取貨/.test(
      text,
    )
  )
    return "pickup";
  if (/已出貨|出貨中|已寄出|已交寄|配送中|運送中|配送途中/.test(text))
    return "transit";
  if (
    /尚未出貨|未出貨|待出貨|準備出貨|訂購成功|訂單成立|下單成功|訂單確認/.test(
      text,
    )
  )
    return "preparing";
  if (/出貨通知/.test(text)) return "transit";
  return undefined;
}

export function parseNotice(raw) {
  const text = raw.normalize("NFKC");
  const explicitMerchant = labeledText(text, "商家|平台|店家", 60);
  const recognized = merchantNames.filter(([pattern]) =>
    pattern.test(explicitMerchant || text),
  );
  const merchant =
    explicitMerchant ||
    (recognized.length === 1 ? recognized[0][1] : undefined);
  const orderNumber = identifier(
    text,
    "訂單編號|訂單號碼|訂單號|訂單單號|訂單",
  );
  const trackingNumber = identifier(
    text,
    "物流單號|託運單號|追蹤號碼|追蹤編號|貨運單號|配送單號",
  );
  return {
    merchant,
    orderNumber,
    trackingNumber,
    name: labeledText(text, "商品名稱|商品|品名", 100),
    carrier: labeledText(text, "物流公司|物流|承運商|取件門市", 80),
    payment: /已付款|付款成功|已完成付款/.test(text)
      ? "已付款"
      : /貨到付款|取貨付款/.test(text)
        ? "貨到付款"
        : undefined,
    state: noticeState(text),
  };
}

export function normalizeScreenshotText(text) {
  return text
    .replace(/(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu, "$1")
    .replace(/([a-z\d])[ \t]*([-_])[ \t]*(?=[a-z\d])/gi, "$1$2")
    .trim();
}

export function matchNotice(parcels, notice) {
  const merchant = key(notice.merchant);
  const order = key(notice.orderNumber);
  const carrier = key(notice.carrier);
  const tracking = key(notice.trackingNumber);
  const candidates = parcels.filter((parcel) => {
    const existingMerchant = key(parcel.merchant);
    const existingOrder = key(parcel.orderNumber);
    const existingTracking = key(parcel.trackingNumber);
    const sameOrder =
      merchant &&
      order &&
      merchant === existingMerchant &&
      order === existingOrder;
    const sameTracking =
      carrier &&
      tracking &&
      carrier === key(parcel.carrier) &&
      tracking === existingTracking;
    return (
      (sameOrder &&
        (!tracking || !existingTracking || tracking === existingTracking)) ||
      (sameTracking &&
        (!merchant || merchant === existingMerchant) &&
        (!order || !existingOrder || order === existingOrder))
    );
  });
  const exactTracking = candidates.filter(
    (parcel) => tracking && key(parcel.trackingNumber) === tracking,
  );
  return exactTracking.length ? exactTracking : candidates;
}

export function noticeValues(notice, parcel) {
  const merchant = notice.merchant || parcel?.merchant || "";
  const state = notice.state || "preparing";
  return {
    ...parcel,
    merchant,
    name: notice.name || parcel?.name || (merchant ? merchant + " 訂單" : ""),
    orderNumber: notice.orderNumber || parcel?.orderNumber || "",
    trackingNumber: notice.trackingNumber || parcel?.trackingNumber || "",
    carrier: notice.carrier || parcel?.carrier || "",
    payment:
      parcel?.payment === "已付款"
        ? parcel.payment
        : notice.payment || parcel?.payment || "未確認",
    state:
      progress.indexOf(parcel?.state) > progress.indexOf(state)
        ? parcel.state
        : state,
  };
}
