import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { state, DEFAULT_STATE, normalizeFinanceShape } from './state.js';
import { todayISO } from './utils.js';

const firebaseConfig = {
  apiKey: "AIzaSyBYnDlI-vtArtYpbWhtzvrqX3q2GWh7_n8",
  authDomain: "nomo-notion.firebaseapp.com",
  projectId: "nomo-notion",
  storageBucket: "nomo-notion.firebasestorage.app",
  messagingSenderId: "266342683533",
  appId: "1:266342683533:web:b3af7f2a38795d175ca3c4",
  measurementId: "G-QMB0C7FB3E"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/calendar.events');

export let currentUser = null;
export let googleAccessToken = sessionStorage.getItem("g_access_token") || null;

export async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential) {
      googleAccessToken = credential.accessToken;
      sessionStorage.setItem("g_access_token", credential.accessToken);
    }
  } catch (e) {
    console.error("登入失敗:", e);
  }
}

export async function logout() {
  sessionStorage.removeItem("g_access_token");
  await signOut(auth);
  location.reload();
}

export async function saveState() {
  if (!db || !currentUser) return;
  try {
    const rawDataString = JSON.stringify(state);
    await setDoc(doc(db, "appData", currentUser.uid), {
      jsonPayload: rawDataString,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("☁️ 已成功同步至個人雲端！");
  } catch (e) {
    console.error("❌ Firebase 儲存失敗:", e);
  }
}

export async function loadState(onLoadedRender) {
  if (!db || !currentUser) {
    state.projects = [];
    state.todos = [];
    state.personaEvents = [];
    state.finance.periods = [];
    state.finance.bank = [];
    state.finance.expense = [];
    state.finance.plan = [];
    if (onLoadedRender) onLoadedRender();
    return;
  }

  try {
    const docRef = doc(db, "appData", currentUser.uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data.jsonPayload) Object.assign(state, JSON.parse(data.jsonPayload));
      else Object.assign(state, data);

      if (!state.theme) state.theme = {};
      if (!state.theme.vendor) state.theme.vendor = "#3B4A5A";
      if (!state.roles) state.roles = {};
      if (!state.roles.vendor) state.roles.vendor = "scholar";
      if (!state.nicknames) state.nicknames = {};
      if (!state.nicknames.vendor) state.nicknames.vendor = "包包";
      if (!state.agentsEnabled) state.agentsEnabled = {};
      if (state.agentsEnabled.vendor === undefined) state.agentsEnabled.vendor = true;
      if (!state.vendorCategories || !state.vendorCategories.length) {
        state.vendorCategories = ["🎁 贈品製作", "👕 衣服/服飾", "🖨️ 大圖/印刷", "📦 展示/道具", "🔧 其他採購"];
      }

      state.route = "today";
      state.todayISO = todayISO();
      state.weekOffset = 0;
      state.weekSelectedDate = state.todayISO;
      state.personaCalMonth = state.todayISO.slice(0, 7);
      state.personaSelectedDate = state.todayISO;
      state.projectNavOpen = true;
    } else {
      Object.assign(state, JSON.parse(JSON.stringify(DEFAULT_STATE)));
      await saveState();
    }
  } catch (e) {
    console.error("❌ Firebase 讀取失敗:", e);
  }

  normalizeFinanceShape();
  if (onLoadedRender) onLoadedRender();
}

export function initAuthObserver(onLoadedRender, onDailyCheck) {
  onAuthStateChanged(auth, async (user) => {
    googleAccessToken = sessionStorage.getItem("g_access_token");
    const loginBtn = document.getElementById("login-btn");
    const userInfo = document.getElementById("user-info");
    const userName = document.getElementById("user-name");
    const mainContainer = document.querySelector("main");
    const loadingOverlay = document.getElementById("auth-loading-overlay");

    if (user) {
      currentUser = user;
      if (loginBtn) loginBtn.style.display = "none";
      if (userInfo) userInfo.style.display = "flex";
      if (userName) userName.textContent = `${user.displayName}`;
      if (mainContainer) {
        mainContainer.classList.remove("app-locked");
        mainContainer.onclick = null;
      }
      await loadState(onLoadedRender);
      if (onDailyCheck) await onDailyCheck();
    } else {
      currentUser = null;
      if (loginBtn) loginBtn.style.display = "inline-block";
      if (userInfo) userInfo.style.display = "none";
      if (mainContainer) {
        mainContainer.classList.add("app-locked");
        mainContainer.onclick = () => loginWithGoogle();
      }
      await loadState(onLoadedRender);
    }

    if (loadingOverlay) {
      loadingOverlay.style.opacity = "0";
      setTimeout(() => loadingOverlay.remove(), 250);
    }
  });
}
