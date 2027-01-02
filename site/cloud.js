let cloudUser;
let cloudActive = false;
let cloudSession = 0;

async function cloudRequest(path, method = "GET", data, user = cloudUser) {
  if (!user) throw new Error("請先使用 Google 登入。");
  const response = await fetch(path, {
    method,
    headers: {
      authorization: "Bearer " + (await user.getIdToken()),
      ...(data && { "content-type": "application/json" }),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "雲端服務暫時無法使用。");
  }
  return response.json();
}

function showCloudStatus(message) {
  byId("cloud-status").textContent = t(message);
}

async function refreshCloud(user = cloudUser) {
  const list = await cloudRequest("/api/parcels", "GET", undefined, user);
  if (user !== cloudUser || !cloudActive) return false;
  personalParcels = list;
  const cloudIds = new Set(list.map((parcel) => parcel.id));
  byId("copy-local").hidden = !localParcels.some(
    (local) => !cloudIds.has(local.id),
  );
  render();
  return true;
}

async function writeCloudParcel(method, parcel) {
  const user = cloudUser;
  await cloudRequest("/api/parcels", method, parcel, user);
  if (!(await refreshCloud(user))) return false;
  if (parcel.reviewMessageId)
    await refreshGmail(user).catch((error) => showCloudStatus(error.message));
  return user === cloudUser;
}

function reviewButton(text, click) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button small secondary";
  button.textContent = t(text);
  button.addEventListener("click", () => click(button));
  return button;
}

function showGmailReview(result) {
  const connected = result.status === "connected";
  byId("gmail-connect").hidden = connected;
  byId("gmail-sync").hidden = !connected;
  byId("gmail-disconnect").hidden = result.status === "disconnected";
  byId("gmail-review-panel").hidden = result.review.length === 0;
  const syncStatus = byId("gmail-last-sync");
  syncStatus.hidden = !result.lastSyncedAt;
  syncStatus.textContent = result.lastSyncedAt
    ? t("上次同步 {date}。", {
        date: dateFormat.format(new Date(result.lastSyncedAt)),
      })
    : "";
  showCloudStatus(
    connected
      ? "Gmail 已連線，會定期擷取購物通知。"
      : result.status === "reauthorize"
        ? "Gmail 授權已失效，請重新授權。"
        : "已登入。授權 Gmail 後即可開始同步。",
  );

  const list = byId("gmail-review");
  list.replaceChildren();
  for (const item of result.review) {
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = [
      item.merchant,
      item.name,
      item.order_number || item.tracking_number,
      t("建議 {status}", { status: statuses[item.suggested_state] }),
    ]
      .filter(Boolean)
      .join(" · ");
    const review = reviewButton("核對通知", (button) =>
      runCloudAction(button, () =>
        reviewNotice(
          {
            name: item.name,
            merchant: item.merchant,
            orderNumber: item.order_number,
            trackingNumber: item.tracking_number,
            carrier: item.carrier,
            state: item.suggested_state,
          },
          "Gmail 通知",
          item.message_id,
        ),
      ),
    );
    const discard = reviewButton("略過", (button) =>
      runCloudAction(button, async (user) => {
        await cloudRequest(
          "/api/gmail/review",
          "PATCH",
          { messageId: item.message_id },
          user,
        );
        await refreshGmail(user);
      }),
    );
    row.append(label, review, discard);
    list.append(row);
  }
}

async function refreshGmail(user = cloudUser) {
  const result = await cloudRequest("/api/gmail", "GET", undefined, user);
  if (user === cloudUser && cloudActive) showGmailReview(result);
}

async function runCloudAction(button, action) {
  const user = cloudUser;
  button.disabled = true;
  try {
    await action(user);
  } catch (error) {
    if (user === cloudUser) showCloudStatus(error.message);
  } finally {
    button.disabled = false;
  }
}

window.addEventListener("parcel-auth", async ({ detail: user }) => {
  if (!user && !cloudUser) return;
  const generation = ++cloudSession;
  cloudUser = user;
  cloudActive = false;
  personalParcels = user ? [] : localParcels;
  sampleToggle.disabled = Boolean(user);
  byId("sample-controls").hidden = Boolean(user);
  for (const dialog of [removeDialog, parcelDialog, importDialog])
    if (dialog.open) dialog.close();
  byId("storage-summary").textContent = t(
    "查看出貨、取件與付款進度。目前使用此瀏覽器的包裹紀錄。",
  );
  for (const id of [
    "copy-local",
    "gmail-connect",
    "gmail-sync",
    "gmail-disconnect",
    "gmail-last-sync",
    "gmail-review-panel",
  ])
    byId(id).hidden = true;
  byId("gmail-review").replaceChildren();
  render();
  if (!user) {
    showCloudStatus("先使用 Google 登入，再授權 Gmail。");
    return;
  }
  showCloudStatus("正在檢查雲端連線。");
  try {
    const response = await fetch("/api/status");
    if (!response.ok) throw new Error("雲端服務目前未連線。");
    const status = await response.json();
    if (generation !== cloudSession) return;
    if (!status.cloud) {
      personalParcels = localParcels;
      render();
      showCloudStatus("雲端儲存尚未啟用，目前仍使用本機資料。");
      return;
    }
    cloudActive = true;
    for (const dialog of [removeDialog, parcelDialog, importDialog])
      if (dialog.open) dialog.close();
    await refreshCloud(user);
    if (generation !== cloudSession) return;
    byId("storage-summary").textContent = t(
      "包裹已連到你的雲端帳號。其他裝置登入相同帳號即可查看。",
    );
    if (status.gmail) await refreshGmail(user);
    else showCloudStatus("Gmail 同步尚未啟用。");
    const url = new URL(location.href);
    if (generation === cloudSession && url.searchParams.has("gmail")) {
      const outcome = url.searchParams.get("gmail");
      if (outcome !== "connected")
        showCloudStatus(
          outcome === "cancelled"
            ? "已取消 Gmail 授權。"
            : "Gmail 授權未完成，請再試一次。",
        );
      url.searchParams.delete("gmail");
      history.replaceState(null, "", url);
    }
  } catch (error) {
    if (generation === cloudSession) showCloudStatus(error.message);
  }
});

byId("copy-local").addEventListener("click", (event) =>
  runCloudAction(event.currentTarget, async (user) => {
    if (!confirm(t("要將此瀏覽器的包裹基本資料複製到目前的雲端帳號嗎？")))
      return;
    const existing = new Set(personalParcels.map((parcel) => parcel.id));
    try {
      for (const parcel of localParcels) {
        if (user !== cloudUser || !cloudActive) return;
        if (!existing.has(parcel.id))
          await cloudRequest("/api/parcels", "PUT", parcel, user);
      }
    } finally {
      if (user === cloudUser) await refreshCloud(user);
    }
    if (user === cloudUser) showCloudStatus("本機包裹基本資料已複製到雲端。");
  }),
);

byId("gmail-connect").addEventListener("click", (event) =>
  runCloudAction(event.currentTarget, async (user) => {
    const { url } = await cloudRequest(
      "/api/gmail/connect",
      "POST",
      undefined,
      user,
    );
    if (user === cloudUser) location.assign(url);
  }),
);
byId("gmail-sync").addEventListener("click", (event) =>
  runCloudAction(event.currentTarget, async (user) => {
    const result = await cloudRequest(
      "/api/gmail/sync",
      "POST",
      undefined,
      user,
    );
    if (user === cloudUser) showGmailReview(result);
  }),
);
byId("gmail-disconnect").addEventListener("click", (event) =>
  runCloudAction(event.currentTarget, async (user) => {
    if (!confirm(t("要撤銷 Gmail 授權並清除待確認通知嗎？"))) return;
    await cloudRequest("/api/gmail", "DELETE", undefined, user);
    await refreshGmail(user);
  }),
);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && cloudActive)
    refreshCloud().catch((error) => showCloudStatus(error.message));
});
