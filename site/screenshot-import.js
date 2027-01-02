import { normalizeScreenshotText } from "./notices.js";

const { translate } = window.parcelLocale;
const dialog = document.getElementById("import-dialog");
const form = document.getElementById("import-form");
const notice = form.elements.namedItem("notice");
const submit = form.querySelector('button[type="submit"]');
const picker = document.getElementById("screenshot-file");
const pick = document.getElementById("pick-screenshot");
const cancel = document.getElementById("cancel-screenshot");
const status = document.getElementById("screenshot-status");
const assets = new URL("./ocr-assets/", import.meta.url);
const imageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxBytes = 12 * 1024 * 1024;
let active;

class ScreenshotError extends Error {}

function showStatus(message) {
  const text = translate(message);
  if (status.textContent !== text) status.textContent = text;
  status.hidden = !message;
}

async function screenshotCanvas(file) {
  if (
    !imageTypes.has(file.type) &&
    !(!file.type && /\.(png|jpe?g|webp)$/i.test(file.name))
  )
    throw new ScreenshotError("請選取 PNG、JPEG 或 WebP 截圖。");
  if (file.size > maxBytes)
    throw new ScreenshotError("截圖須在 12 MB 以內，可以先裁切通知區域。");
  if (typeof createImageBitmap !== "function" || typeof Worker !== "function")
    throw new ScreenshotError("此瀏覽器無法辨識截圖。你可以貼上通知文字。");

  const image = await createImageBitmap(file).catch(() => {
    throw new ScreenshotError("無法開啟這張截圖，請重新選取圖片。");
  });
  try {
    const { width, height } = image;
    const scale = Math.min(
      1,
      4000 / Math.max(width, height),
      Math.sqrt(6_000_000 / (width * height)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context)
      throw new ScreenshotError("無法處理圖片。你可以貼上通知文字。");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    image.close();
  }
}

async function recognize(file, attempt) {
  const { signal } = attempt;
  const canvas = await screenshotCanvas(file);
  signal.throwIfAborted();
  const { default: engine } = await import("./ocr-assets/tesseract.esm.min.js");
  signal.throwIfAborted();
  let worker;
  let finished = false;
  let rejectWork;
  const interrupted = new Promise((_, reject) => {
    rejectWork = reject;
  });
  const onAbort = () => rejectWork(signal.reason);
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    const ready = engine
      .createWorker(["chi_tra", "eng"], engine.OEM.LSTM_ONLY, {
        workerPath: new URL("worker.min.js", assets).href,
        corePath: assets.href,
        langPath: assets.href,
        workerBlobURL: false,
        errorHandler: () =>
          rejectWork(new Error("Screenshot recognition failed.")),
        logger: ({ status: phase }) => {
          if (
            active === attempt &&
            !signal.aborted &&
            phase === "recognizing text"
          )
            showStatus("正在辨識截圖。");
        },
      })
      .then(async (instance) => {
        if (finished) await instance.terminate();
        else worker = instance;
      });
    await Promise.race([ready, interrupted]);
    const recognized = worker
      .setParameters({ tessedit_pageseg_mode: engine.PSM.SINGLE_BLOCK })
      .then(() => worker.recognize(canvas));
    const { data } = await Promise.race([recognized, interrupted]);
    return normalizeScreenshotText(data.text);
  } finally {
    finished = true;
    signal.removeEventListener("abort", onAbort);
    await worker?.terminate();
  }
}

async function importScreenshot(file) {
  if (submit.disabled && !active) return;
  active?.abort();
  const attempt = new AbortController();
  active = attempt;
  const timeout = setTimeout(() => {
    if (active === attempt)
      stopRecognition("辨識時間過長，請裁切通知內容後再試。");
  }, 90_000);
  pick.disabled = true;
  submit.disabled = true;
  cancel.hidden = false;
  document.getElementById("import-error").hidden = true;
  showStatus("正在準備辨識，第一次需要載入語言資料。");

  try {
    const text = await recognize(file, attempt);
    if (active !== attempt || attempt.signal.aborted) return;
    if (!text)
      throw new ScreenshotError("沒有辨識到文字，請試著裁切到通知內容。");
    const combined = [notice.value.trimEnd(), text]
      .filter(Boolean)
      .join("\n\n");
    if (combined.length > notice.maxLength)
      throw new ScreenshotError("文字超過輸入上限，請裁切截圖或縮短現有文字。");
    notice.value = combined;
    notice.focus();
    showStatus("辨識文字已加入，請檢查商家、單號和進度，再核對內容。");
  } catch (error) {
    if (active === attempt)
      showStatus(
        error instanceof ScreenshotError
          ? error.message
          : "截圖辨識暫時無法完成。你可以重試或貼上通知文字。",
      );
  } finally {
    clearTimeout(timeout);
    if (active === attempt) resetRecognition();
  }
}

function resetRecognition() {
  active = undefined;
  pick.disabled = false;
  submit.disabled = false;
  cancel.hidden = true;
}

function stopRecognition(message) {
  if (active) {
    active.abort();
    resetRecognition();
  }
  showStatus(message);
}

pick.addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  const file = picker.files[0];
  picker.value = "";
  if (file) void importScreenshot(file);
});
cancel.addEventListener("click", () => {
  stopRecognition("已停止辨識。");
  pick.focus();
});
dialog.addEventListener("close", () => {
  if (!dialog.open) stopRecognition("");
});
dialog.addEventListener("paste", (event) => {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const file =
    Array.from(clipboard.files).find(({ type }) => type.startsWith("image/")) ||
    Array.from(clipboard.items)
      .find(({ kind, type }) => kind === "file" && type.startsWith("image/"))
      ?.getAsFile();
  if (!file) return;
  event.preventDefault();
  void importScreenshot(file);
});
