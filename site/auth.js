import { firebaseConfig } from "./firebase-config.js";

const { appUrl, language, translate } = window.parcelLocale;
const signInButton = document.getElementById("google-sign-in");
const signOutButton = document.getElementById("google-sign-out");
const status = document.getElementById("auth-status");

function showStatus(message) {
  status.textContent = translate(message);
  status.hidden = !message;
}

async function initializeAuthentication() {
  const [{ initializeApp }, authSdk] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js"),
  ]);
  const auth = authSdk.getAuth(initializeApp(firebaseConfig));
  auth.languageCode = language;
  const provider = new authSdk.GoogleAuthProvider();
  authSdk.onAuthStateChanged(auth, (user) => {
    if (user && !signOutButton) {
      location.replace(appUrl("/parcels/"));
      return;
    }
    signInButton.hidden = Boolean(user);
    showStatus("");
    if (signOutButton) {
      signOutButton.hidden = !user;
      window.dispatchEvent(new CustomEvent("parcel-auth", { detail: user }));
    }
  });

  signInButton.addEventListener("click", async () => {
    signInButton.disabled = true;
    try {
      await authSdk.signInWithPopup(auth, provider);
    } catch (error) {
      const messages = {
        "auth/popup-blocked": "瀏覽器阻擋登入視窗。請允許彈出視窗後重試。",
        "auth/unauthorized-domain": "此網站網址尚未列入 Firebase 授權網域。",
        "auth/operation-not-allowed": "Firebase 專案尚未啟用 Google 登入。",
        "auth/popup-closed-by-user": "登入視窗已關閉。",
      };
      showStatus(
        messages[error.code] || "Google 登入暫時無法完成，請稍後重試。",
      );
    } finally {
      signInButton.disabled = false;
    }
  });
  signOutButton?.addEventListener("click", async () => {
    try {
      await authSdk.signOut(auth);
    } catch {
      showStatus("無法登出，請稍後重試。");
    }
  });
}

const showIntroduction =
  new URLSearchParams(location.search).get("view") === "about";
if (firebaseConfig && (signOutButton || !showIntroduction)) {
  initializeAuthentication().catch(() =>
    showStatus("Google 登入暫時無法載入。"),
  );
}
