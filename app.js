// ============================================================================
// app.js — IELTS Mentor AI frontend
// All frontend logic (Firebase, routing, editor, analyzer, courses, practice,
// dashboard, profile) lives in this single file per project spec.
// ============================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ----------------------------------------------------------------------------
// FIREBASE CONFIGURATION
// ----------------------------------------------------------------------------
// Replace the placeholder values below with your own Firebase web app config.
// Find it in Firebase Console → Project Settings → General → "Your apps" →
// SDK setup and configuration. This config is safe to keep client-side.
// Import the functions you need from the SDKs you need
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBb7O_tvqiAcbZ2mqRF8CvwOJiOcgK1SxU",
  authDomain: "ielts-mentor-ai-by.firebaseapp.com",
  projectId: "ielts-mentor-ai-by",
  storageBucket: "ielts-mentor-ai-by.firebasestorage.app",
  messagingSenderId: "207667424143",
  appId: "1:207667424143:web:0bc9a7241ae66bc827f9fa",
  measurementId: "G-9N7D1ZENYK"
};



let firebaseApp = null;
let auth = null;
let db = null;
let firebaseReady = false;

try {
  firebaseApp = initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
  firebaseReady = true;
} catch (err) {
  console.error("Firebase failed to initialize. Update firebaseConfig in app.js.", err);
}

// ----------------------------------------------------------------------------
// STATE
// ----------------------------------------------------------------------------
const state = {
  user: null,
  profile: null,
  currentRoute: "/",
  taskType: "task1",
  essayType: "opinion",
  timerSeconds: 40 * 60,
  timerRunning: false,
  timerInterval: null,
  lastAnalysis: null,
  practiceQuestion: null,
  practiceCategory: "Education",
  practiceLastAnalysis: null,
};

const REQUIRES_AUTH_ROUTES = ["/dashboard", "/profile"];

// ----------------------------------------------------------------------------
// UTILITIES
// ----------------------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function showToast(message, type = "info") {
  const container = $("#toast-container");
  const toast = document.createElement("div");
  toast.className = `toast toast--${type === "success" ? "success" : type === "error" ? "error" : "info"}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("toast--fade");
    setTimeout(() => toast.remove(), 350);
  }, 3800);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatSeconds(total) {
  const m = Math.floor(total / 60).toString().padStart(2, "0");
  const s = Math.floor(total % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// ----------------------------------------------------------------------------
// LOADING SCREEN
// ----------------------------------------------------------------------------
function hideLoadingScreen() {
  const screen = $("#loading-screen");
  if (!screen) return;
  setTimeout(() => {
    screen.classList.add("fade-out");
    setTimeout(() => {
      screen.style.display = "none";
    }, 350);
  }, 150);
}

// ----------------------------------------------------------------------------
// THEME (Dark / Light mode)
// ----------------------------------------------------------------------------
function initTheme() {
  const saved = localStorage.getItem("im_theme") || "dark";
  applyTheme(saved);
  $("#theme-toggle").addEventListener("click", () => {
    const isLight = document.body.classList.contains("light-mode");
    applyTheme(isLight ? "dark" : "light");
  });
}

function applyTheme(mode) {
  document.body.classList.toggle("light-mode", mode === "light");
  localStorage.setItem("im_theme", mode);
  $("#theme-icon-dark").style.display = mode === "light" ? "block" : "none";
  $("#theme-icon-light").style.display = mode === "light" ? "none" : "block";
}

// ----------------------------------------------------------------------------
// NOTIFICATIONS (lightweight local notification indicator)
// ----------------------------------------------------------------------------
function initNotifications() {
  $("#notif-btn").addEventListener("click", () => {
    $("#notif-dot").classList.add("hidden");
    showToast("You're all caught up! Keep writing to earn more achievements.", "info");
  });
}

// ----------------------------------------------------------------------------
// ROUTER (hash-based SPA navigation)
// ----------------------------------------------------------------------------
const PAGE_IDS = ["home", "analyzer", "task1", "task2", "lesson", "practice", "dashboard", "profile"];

function navigate(route) {
  window.location.hash = `#${route}`;
}

function handleRouteChange() {
  let route = window.location.hash.replace(/^#/, "") || "/";
  if (!route.startsWith("/")) route = "/" + route;

  if (REQUIRES_AUTH_ROUTES.includes(route) && !state.user) {
    showToast("Please log in to access this page.", "error");
    openModal("login-modal");
    route = "/";
    window.location.hash = "#/";
  }

  state.currentRoute = route;
  renderRoute(route);
  closeMobileDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderRoute(route) {
  const map = {
    "/": "home",
    "/analyzer": "analyzer",
    "/task1": "task1",
    "/task2": "task2",
    "/lesson": "lesson",
    "/practice": "practice",
    "/dashboard": "dashboard",
    "/profile": "profile",
  };
  const pageKey = map[route] || "home";

  PAGE_IDS.forEach((id) => {
    const el = $(`#page-${id}`);
    if (el) el.classList.toggle("hidden", id !== pageKey);
  });

  $$(".nav-link, .mobile-link").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === route);
  });

  if (pageKey === "dashboard") renderDashboard();
  if (pageKey === "profile") renderProfile();
}

function initRouter() {
  window.addEventListener("hashchange", handleRouteChange);
  $$("[data-route]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.dataset.route);
    });
  });
  handleRouteChange();
}

// ----------------------------------------------------------------------------
// MOBILE NAV
// ----------------------------------------------------------------------------
function initMobileNav() {
  const btn = $("#hamburger-btn");
  const drawer = $("#mobile-drawer");
  btn.addEventListener("click", () => {
    const isOpen = drawer.classList.toggle("open");
    btn.classList.toggle("open", isOpen);
    btn.setAttribute("aria-expanded", String(isOpen));
  });
}
function closeMobileDrawer() {
  $("#mobile-drawer").classList.remove("open");
  $("#hamburger-btn").classList.remove("open");
}

// ----------------------------------------------------------------------------
// MODALS
// ----------------------------------------------------------------------------
function openModal(id) {
  $$(".modal-overlay").forEach((m) => m.classList.remove("open"));
  $(`#${id}`).classList.add("open");
}
function closeModal(id) {
  $(`#${id}`).classList.remove("open");
}
function initModals() {
  $$("[data-open-modal]").forEach((el) => {
    el.addEventListener("click", () => openModal(el.dataset.openModal));
  });
  $$("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", () => el.closest(".modal-overlay").classList.remove("open"));
  });
  $$(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.classList.remove("open");
    });
  });
  $$("[data-switch-modal]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      $$(".modal-overlay").forEach((m) => m.classList.remove("open"));
      openModal(el.dataset.switchModal);
    });
  });
  $("#forgot-password-link").addEventListener("click", (e) => {
    e.preventDefault();
    closeModal("login-modal");
    openModal("forgot-modal");
  });
}

// ----------------------------------------------------------------------------
// AUTHENTICATION
// ----------------------------------------------------------------------------
function requireFirebase() {
  if (!firebaseReady) {
    showToast("Firebase is not configured yet. Add your config in app.js.", "error");
    return false;
  }
  return true;
}

function initAuth() {
  if (!firebaseReady) return;

  onAuthStateChanged(auth, async (user) => {
    state.user = user;
    updateAuthUI(user);

    if (user) {
      if (!user.emailVerified && user.providerData.some((p) => p.providerId === "password")) {
        openModal("verify-modal");
      }
      await loadOrCreateProfile(user);
    } else {
      state.profile = null;
    }
  });

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!requireFirebase()) return;
    const email = $("#login-email").value.trim();
    const password = $("#login-password").value;
    const remember = $("#remember-me").checked;
    try {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email, password);
      closeModal("login-modal");
      showToast("Welcome back!", "success");
      e.target.reset();
    } catch (err) {
      showToast(friendlyAuthError(err), "error");
    }
  });

  $("#signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!requireFirebase()) return;
    const name = $("#signup-name").value.trim();
    const email = $("#signup-email").value.trim();
    const password = $("#signup-password").value;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);
      await createDefaultProfile(cred.user, name);
      closeModal("signup-modal");
      openModal("verify-modal");
      showToast("Account created! Check your email to verify.", "success");
      e.target.reset();
    } catch (err) {
      showToast(friendlyAuthError(err), "error");
    }
  });

  $("#forgot-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!requireFirebase()) return;
    const email = $("#forgot-email").value.trim();
    try {
      await sendPasswordResetEmail(auth, email);
      showToast("Password reset email sent.", "success");
      closeModal("forgot-modal");
      e.target.reset();
    } catch (err) {
      showToast(friendlyAuthError(err), "error");
    }
  });

  $("#resend-verification-btn").addEventListener("click", async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      showToast("Verification email resent.", "success");
    } catch (err) {
      showToast(friendlyAuthError(err), "error");
    }
  });

  const googleLogin = async () => {
    if (!requireFirebase()) return;
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      closeModal("login-modal");
      closeModal("signup-modal");
      showToast("Signed in with Google.", "success");
    } catch (err) {
      showToast(friendlyAuthError(err), "error");
    }
  };
  $("#google-login-btn").addEventListener("click", googleLogin);
  $("#google-signup-btn").addEventListener("click", googleLogin);

  $("#logout-btn").addEventListener("click", async () => {
    await signOut(auth);
    showToast("Logged out.", "info");
    navigate("/");
  });
}

function friendlyAuthError(err) {
  const code = err && err.code ? err.code : "";
  const map = {
    "auth/invalid-email": "That email address looks invalid.",
    "auth/user-not-found": "No account found with that email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/email-already-in-use": "An account already exists with that email.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
  };
  return map[code] || "Something went wrong. Please try again.";
}

function updateAuthUI(user) {
  const authActions = $("#auth-actions");
  const userActions = $("#user-actions");
  const mobileAuth = $("#mobile-auth-actions");

  if (user) {
    authActions.classList.add("hidden");
    userActions.classList.remove("hidden");
    mobileAuth.classList.add("hidden");
$("#user-name-small").textContent = user.displayName || "";
    $("#user-avatar-small").src = user.photoURL || defaultAvatarDataUri(user.displayName || user.email || "U");
  } else {
    authActions.classList.remove("hidden");
    userActions.classList.add("hidden");
    mobileAuth.classList.remove("hidden");
  }
}

function defaultAvatarDataUri(seed) {
  const letter = (seed || "U").trim().charAt(0).toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' rx='48' fill='#3B82F6'/><text x='48' y='62' font-size='40' font-family='Sora,sans-serif' fill='white' text-anchor='middle'>${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// ----------------------------------------------------------------------------
// FIRESTORE — PROFILE
// ----------------------------------------------------------------------------
function defaultProfileData(name) {
  return {
    name: name || "IELTS Learner",
    country: "",
    targetBand: "7.0",
    currentBand: "5.5",
    avatar: "",
    essaysCompleted: 0,
    lessonsCompleted: 0,
    streak: 0,
    lastActiveDate: "",
    weeklyProgress: [0, 0, 0, 0, 0, 0, 0],
    monthlyProgress: [0, 0, 0, 0],
    achievements: [],
    completedLessonIds: [],
    createdAt: new Date().toISOString(),
  };
}

async function createDefaultProfile(user, name) {
  if (!db) return;
  const ref = doc(db, "users", user.uid);
  await setDoc(ref, defaultProfileData(name), { merge: true });
}

async function loadOrCreateProfile(user) {
  if (!db) return;
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await createDefaultProfile(user, user.displayName);
    state.profile = defaultProfileData(user.displayName);
  } else {
    state.profile = snap.data();
  }
  await bumpStreak(user);
  renderProfile();
  renderDashboard();
}

async function bumpStreak(user) {
  if (!db || !state.profile) return;
  const today = todayKey();
  if (state.profile.lastActiveDate === today) return;

  const yesterday = todayKey(new Date(Date.now() - 86400000));
  const newStreak = state.profile.lastActiveDate === yesterday ? (state.profile.streak || 0) + 1 : 1;

  state.profile.streak = newStreak;
  state.profile.lastActiveDate = today;

  await updateDoc(doc(db, "users", user.uid), {
    streak: newStreak,
    lastActiveDate: today,
  }).catch(() => {});
}

async function saveProfileField(fields) {
  if (!db || !state.user) return;
  Object.assign(state.profile, fields);
  await updateDoc(doc(db, "users", state.user.uid), fields).catch(() => {});
}

function renderProfile() {
  if (!state.user || !state.profile) return;
  $("#profile-avatar").src = state.profile.avatar || state.user.photoURL || defaultAvatarDataUri(state.profile.name);
  $("#profile-name").value = state.profile.name || "";
  $("#profile-country").value = state.profile.country || "";
  $("#profile-target-band").value = state.profile.targetBand || "7.0";
  $("#profile-current-band").value = state.profile.currentBand || "5.5";
}

function initProfileForm() {
  const avatars = ["🎓", "📘", "✍️", "🌟", "🚀", "🎯"];
  const select = $("#avatar-select");
  select.innerHTML = avatars.map((a) => `<option value="${a}">${a}</option>`).join("");
  select.addEventListener("change", () => {
    const emoji = select.value;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' rx='48' fill='#7C3AED'/><text x='48' y='64' font-size='42' text-anchor='middle'>${emoji}</text></svg>`;
    const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    $("#profile-avatar").src = uri;
    saveProfileField({ avatar: uri });
  });
  $("label[for='avatar-select']").addEventListener("click", (e) => {
    e.preventDefault();
    select.style.display = "block";
    select.focus();
  });

  $("#profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.user) {
      showToast("Please log in first.", "error");
      return;
    }
    await saveProfileField({
      name: $("#profile-name").value.trim(),
      country: $("#profile-country").value.trim(),
      targetBand: $("#profile-target-band").value,
      currentBand: $("#profile-current-band").value,
    });
    showToast("Profile saved.", "success");
  });
}

// ----------------------------------------------------------------------------
// ESSAY EDITOR (word/char counter, timer, save draft)
// ----------------------------------------------------------------------------
function initTaskToggle() {
  $$("#task-type-toggle .segmented-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("#task-type-toggle .segmented-option").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.taskType = btn.dataset.task;
      $("#essay-type-group").classList.toggle("hidden", state.taskType !== "task2");
    });
  });
  $("#essay-type-select").addEventListener("change", (e) => {
    state.essayType = e.target.value;
  });
}

function initCounters() {
  const editor = $("#essay-editor");
  editor.addEventListener("input", () => updateCounters(editor.value));
  updateCounters("");
}
function updateCounters(text) {
  const words = text.trim().length ? text.trim().split(/\s+/).length : 0;
  $("#word-count").textContent = words;
  $("#char-count").textContent = text.length;
}

function initTimer() {
  $("#timer-toggle").addEventListener("click", () => {
    state.timerRunning = !state.timerRunning;
    $("#timer-toggle").textContent = state.timerRunning ? "Pause Timer" : "Start Timer";
    if (state.timerRunning) {
      state.timerInterval = setInterval(() => {
        state.timerSeconds = Math.max(0, state.timerSeconds - 1);
        $("#timer-display").textContent = formatSeconds(state.timerSeconds);
        if (state.timerSeconds === 0) {
          clearInterval(state.timerInterval);
          state.timerRunning = false;
          $("#timer-toggle").textContent = "Start Timer";
          showToast("Time's up! Wrap up your essay.", "info");
        }
      }, 1000);
    } else {
      clearInterval(state.timerInterval);
    }
  });
  $("#timer-reset").addEventListener("click", () => {
    clearInterval(state.timerInterval);
    state.timerRunning = false;
    state.timerSeconds = 40 * 60;
    $("#timer-display").textContent = formatSeconds(state.timerSeconds);
    $("#timer-toggle").textContent = "Start Timer";
  });
}

function initDraftActions() {
  $("#save-draft-btn").addEventListener("click", () => {
    const draft = {
      text: $("#essay-editor").value,
      taskType: state.taskType,
      essayType: state.essayType,
      prompt: $("#essay-prompt").value,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem("im_draft", JSON.stringify(draft));
    showToast("Draft saved locally.", "success");
  });
  $("#clear-editor-btn").addEventListener("click", () => {
    $("#essay-editor").value = "";
    updateCounters("");
  });

  const saved = localStorage.getItem("im_draft");
  if (saved) {
    try {
      const draft = JSON.parse(saved);
      $("#essay-editor").value = draft.text || "";
      $("#essay-prompt").value = draft.prompt || "";
      updateCounters(draft.text || "");
    } catch (e) {}
  }
}

// ----------------------------------------------------------------------------
// AI ANALYSIS
// ----------------------------------------------------------------------------
async function analyzeEssay({ taskType, essayType, prompt, essay, loadingEl, resultCallback }) {
  loadingEl.classList.remove("hidden");
  try {
    const response = await fetch("/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskType, essayType, prompt, essay }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Analysis failed.");
    }
    resultCallback(data);
  } catch (err) {
    showToast(err.message || "Failed to analyze essay.", "error");
  } finally {
    loadingEl.classList.add("hidden");
  }
}

function initAnalyzeButton() {
  $("#analyze-btn").addEventListener("click", async () => {
    const essay = $("#essay-editor").value.trim();
    if (essay.length < 20) {
      showToast("Please write at least a few sentences before analyzing.", "error");
      return;
    }
    $("#analyze-btn").disabled = true;
    $("#result-panel").classList.add("hidden");
    await analyzeEssay({
      taskType: state.taskType,
      essayType: state.essayType,
      prompt: $("#essay-prompt").value.trim(),
      essay,
      loadingEl: $("#analyzer-loading"),
      resultCallback: (data) => {
        state.lastAnalysis = { ...data, essay, taskType: state.taskType };
        renderResult(data, {
          ringId: "overall-band-ring",
          valueId: "overall-band-value",
          panelId: "result-panel",
          accordionId: "feedback-accordion",
        });
        recordEssayCompletion(data, essay);
      },
    });
    $("#analyze-btn").disabled = false;
  });
}

function renderResult(data, ids) {
  const panel = $(`#${ids.panelId}`);
  panel.classList.remove("hidden");

  const overall = Number(data.overallBand) || 0;
  const circumference = 2 * Math.PI * 52;
  const ring = $(`#${ids.ringId}`);
  const offset = circumference - (overall / 9) * circumference;
  ring.style.strokeDasharray = String(circumference);
  requestAnimationFrame(() => {
    ring.style.strokeDashoffset = String(offset);
  });
  $(`#${ids.valueId}`).textContent = overall.toFixed(1);

  if (ids.panelId === "result-panel") {
    setBar("bar-task-response", "val-task-response", data.taskResponse);
    setBar("bar-coherence", "val-coherence", data.coherenceCohesion);
    setBar("bar-lexical", "val-lexical", data.lexicalResource);
    setBar("bar-grammar", "val-grammar", data.grammaticalRangeAccuracy);
  }

  renderAccordion(data, ids.accordionId);
}

function setBar(barId, valId, value) {
  const v = Number(value) || 0;
  $(`#${barId}`).style.width = `${(v / 9) * 100}%`;
  $(`#${valId}`).textContent = v.toFixed(1);
}

function renderAccordion(data, containerId) {
  const container = $(`#${containerId}`);
  const sections = [
    {
      title: "Strengths",
      html: listHtml(data.strengths),
    },
    {
      title: "Weaknesses",
      html: listHtml(data.weaknesses),
    },
    {
      title: "Grammar Mistakes & Corrections",
      html:
        pairListHtml(data.grammarMistakes, "original", "issue") +
        pairListHtml(data.grammarCorrections, "original", "corrected"),
    },
    {
      title: "Vocabulary Suggestions",
      html: pairListHtml(data.vocabularySuggestions, "word", "suggestion"),
    },
    {
      title: "Repeated Words & Linking Words",
      html: `<p><strong>Repeated:</strong> ${escapeHtml((data.repeatedWords || []).join(", ") || "None found")}</p><p><strong>Linking words used:</strong> ${escapeHtml((data.linkingWords || []).join(", ") || "None found")}</p>`,
    },
    {
      title: "Sentence Improvements",
      html: pairListHtml(data.sentenceImprovements, "original", "improved"),
    },
    {
      title: "Paragraph Feedback",
      html: (data.paragraphFeedback || [])
        .map((p) => `<p><strong>${escapeHtml(p.paragraph)}:</strong> ${escapeHtml(p.feedback)}</p>`)
        .join("") || "<p>No paragraph feedback.</p>",
    },
    {
      title: "Introduction & Conclusion Feedback",
      html: `<p><strong>Introduction:</strong> ${escapeHtml(data.introductionFeedback)}</p><p><strong>Conclusion:</strong> ${escapeHtml(data.conclusionFeedback)}</p>`,
    },
    {
      title: "Band 9 Introduction & Conclusion",
      html: `<div class="model-answer-box">${escapeHtml(data.band9Introduction)}</div><br/><div class="model-answer-box">${escapeHtml(data.band9Conclusion)}</div>`,
    },
    {
      title: "Advanced Sentences You Could Use",
      html: listHtml(data.advancedSentences),
    },
    {
      title: "Missing Ideas",
      html: listHtml(data.missingIdeas),
    },
    {
      title: "Band Improvement Tips",
      html: listHtml(data.bandImprovementTips),
    },
  ];

  container.innerHTML = sections
    .map(
      (s, i) => `
    <div class="accordion-item${i === 0 ? " open" : ""}">
      <div class="accordion-header" data-idx="${i}">
        <span>${escapeHtml(s.title)}</span>
        <span class="accordion-arrow">▾</span>
      </div>
      <div class="accordion-body">${s.html}</div>
    </div>`,
    )
    .join("");

  container.querySelectorAll(".accordion-header").forEach((header) => {
    header.addEventListener("click", () => {
      header.closest(".accordion-item").classList.toggle("open");
    });
  });
}

function listHtml(arr) {
  if (!arr || !arr.length) return "<p>Nothing to show here.</p>";
  return `<ul>${arr.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}
function pairListHtml(arr, aKey, bKey) {
  if (!arr || !arr.length) return "";
  return arr
    .map(
      (item) =>
        `<div class="feedback-pair"><span class="orig">${escapeHtml(item[aKey])}</span> → <span class="fixed">${escapeHtml(item[bKey])}</span></div>`,
    )
    .join("");
}

// ----------------------------------------------------------------------------
// COPY / PDF / BOOKMARK
// ----------------------------------------------------------------------------
function initResultActions() {
  $("#copy-feedback-btn").addEventListener("click", () => copyFeedback(state.lastAnalysis));
  $("#download-pdf-btn").addEventListener("click", () => downloadFeedbackPdf(state.lastAnalysis));
  $("#bookmark-result-btn").addEventListener("click", () => bookmarkResult(state.lastAnalysis));
}

function feedbackToText(data) {
  if (!data) return "";
  return `IELTS Mentor AI — Feedback Report
Overall Band: ${data.overallBand}
Task Response: ${data.taskResponse} | Coherence: ${data.coherenceCohesion} | Lexical Resource: ${data.lexicalResource} | Grammar: ${data.grammaticalRangeAccuracy}

Strengths:
${(data.strengths || []).map((s) => "- " + s).join("\n")}

Weaknesses:
${(data.weaknesses || []).map((s) => "- " + s).join("\n")}

Band Improvement Tips:
${(data.bandImprovementTips || []).map((s) => "- " + s).join("\n")}
`;
}

function copyFeedback(data) {
  if (!data) {
    showToast("No feedback to copy yet.", "error");
    return;
  }
  navigator.clipboard
    .writeText(feedbackToText(data))
    .then(() => showToast("Feedback copied to clipboard.", "success"))
    .catch(() => showToast("Could not copy feedback.", "error"));
}

function downloadFeedbackPdf(data) {
  if (!data) {
    showToast("No feedback to export yet.", "error");
    return;
  }
  if (!window.jspdf) {
    showToast("PDF library did not load. Try again in a moment.", "error");
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const lines = doc.splitTextToSize(feedbackToText(data), 180);
  doc.setFontSize(11);
  doc.text(lines, 15, 20);
  doc.save("ielts-mentor-ai-feedback.pdf");
  showToast("PDF downloaded.", "success");
}

async function bookmarkResult(data) {
  if (!data) {
    showToast("Nothing to bookmark yet.", "error");
    return;
  }
  if (!state.user || !db) {
    showToast("Log in to save bookmarks.", "error");
    return;
  }
  try {
    await addDoc(collection(db, "users", state.user.uid, "bookmarks"), {
      overallBand: data.overallBand,
      essaySnippet: (data.essay || "").slice(0, 140),
      createdAt: serverTimestamp(),
    });
    showToast("Bookmarked!", "success");
  } catch (err) {
    showToast("Could not save bookmark.", "error");
  }
}

// ----------------------------------------------------------------------------
// FIRESTORE — RECORD ESSAY COMPLETION / ACHIEVEMENTS
// ----------------------------------------------------------------------------
const ACHIEVEMENTS = [
  { id: "first-essay", icon: "🥇", name: "First Essay", check: (p) => p.essaysCompleted >= 1 },
  { id: "five-essays", icon: "🔥", name: "5 Essays Written", check: (p) => p.essaysCompleted >= 5 },
  { id: "band7", icon: "🏆", name: "Reached Band 7", check: (p) => Number(p.currentBand) >= 7 },
  { id: "streak3", icon: "⚡", name: "3-Day Streak", check: (p) => p.streak >= 3 },
  { id: "streak7", icon: "🌟", name: "7-Day Streak", check: (p) => p.streak >= 7 },
  { id: "lessons5", icon: "📘", name: "5 Lessons Done", check: (p) => p.lessonsCompleted >= 5 },
];

async function recordEssayCompletion(data, essayText) {
  if (!state.user || !db || !state.profile) return;

  try {
    await addDoc(collection(db, "users", state.user.uid, "essays"), {
      essay: essayText,
      overallBand: data.overallBand,
      taskType: data.taskType || state.taskType,
      feedback: data,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to save essay history", err);
  }

  const dow = new Date().getDay();
  const weekly = state.profile.weeklyProgress || [0, 0, 0, 0, 0, 0, 0];
  weekly[dow] = Number(data.overallBand) || weekly[dow];

  const monthWeek = Math.min(3, Math.floor(new Date().getDate() / 8));
  const monthly = state.profile.monthlyProgress || [0, 0, 0, 0];
  monthly[monthWeek] = Number(data.overallBand) || monthly[monthWeek];

  const updated = {
    essaysCompleted: (state.profile.essaysCompleted || 0) + 1,
    weeklyProgress: weekly,
    monthlyProgress: monthly,
    currentBand: data.overallBand ? String(data.overallBand) : state.profile.currentBand,
  };

  const merged = { ...state.profile, ...updated };
  const unlocked = new Set(state.profile.achievements || []);
  ACHIEVEMENTS.forEach((a) => {
    if (a.check(merged)) unlocked.add(a.id);
  });
  updated.achievements = Array.from(unlocked);

  await saveProfileField(updated);
  renderDashboard();
  showToast("Essay saved to your history.", "success");
}

// ----------------------------------------------------------------------------
// DASHBOARD
// ----------------------------------------------------------------------------
function renderDashboard() {
  if (!state.user || !state.profile) return;
  const p = state.profile;

  $("#dash-current-band").textContent = p.currentBand || "—";
  $("#dash-essays-count").textContent = p.essaysCompleted || 0;
  $("#dash-lessons-count").textContent = p.lessonsCompleted || 0;
  $("#dash-streak").textContent = `${p.streak || 0} 🔥`;

  renderBarChart("weekly-chart", p.weeklyProgress || [0, 0, 0, 0, 0, 0, 0], ["S", "M", "T", "W", "T", "F", "S"]);
  renderBarChart("monthly-chart", p.monthlyProgress || [0, 0, 0, 0], ["Wk1", "Wk2", "Wk3", "Wk4"]);

  const grid = $("#achievements-grid");
  grid.innerHTML = ACHIEVEMENTS.map(
    (a) => `
    <div class="achievement-badge${(p.achievements || []).includes(a.id) ? " unlocked" : ""}">
      <span class="badge-icon">${a.icon}</span>
      <span class="badge-name">${escapeHtml(a.name)}</span>
    </div>`,
  ).join("");

  loadEssayHistory();
  loadBookmarks();
}

function renderBarChart(containerId, values, labels) {
  const el = $(`#${containerId}`);
  const max = 9;
  el.innerHTML = values
    .map(
      (v, i) => `
    <div class="bar-chart-col">
      <div class="bar-chart-bar" style="height:${Math.max(4, (v / max) * 100)}%"></div>
      <span class="bar-chart-label">${labels[i]}</span>
    </div>`,
    )
    .join("");
}

async function loadEssayHistory() {
  const list = $("#essay-history-list");
  if (!state.user || !db) {
    list.innerHTML = `<div class="history-empty">Log in to see your essay history.</div>`;
    return;
  }
  list.innerHTML = `<div class="skeleton" style="height:44px;margin-bottom:10px"></div><div class="skeleton" style="height:44px"></div>`;
  try {
    const q = query(collection(db, "users", state.user.uid, "essays"), orderBy("createdAt", "desc"), limit(20));
    const snap = await getDocs(q);
    const items = [];
    snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
    renderHistoryList(list, items, "essay");

    $("#essay-history-search").oninput = (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = items.filter((it) => (it.essay || "").toLowerCase().includes(term));
      renderHistoryList(list, filtered, "essay");
    };
  } catch (err) {
    list.innerHTML = `<div class="history-empty">Could not load essay history.</div>`;
  }
}

function renderHistoryList(list, items, kind) {
  if (!items.length) {
    list.innerHTML = `<div class="history-empty">No ${kind === "essay" ? "essays" : "bookmarks"} yet.</div>`;
    return;
  }
  list.innerHTML = items
    .map(
      (it) => `
    <div class="history-item">
      <span>${escapeHtml((it.essay || it.essaySnippet || "").slice(0, 60))}${(it.essay || it.essaySnippet || "").length > 60 ? "…" : ""}</span>
      <span class="history-item-band">${it.overallBand ?? ""}</span>
    </div>`,
    )
    .join("");
}

async function loadBookmarks() {
  const list = $("#bookmarks-list");
  if (!state.user || !db) {
    list.innerHTML = `<div class="history-empty">Log in to see your bookmarks.</div>`;
    return;
  }
  try {
    const q = query(collection(db, "users", state.user.uid, "bookmarks"), orderBy("createdAt", "desc"), limit(20));
    const snap = await getDocs(q);
    const items = [];
    snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
    renderHistoryList(list, items, "bookmark");
  } catch (err) {
    list.innerHTML = `<div class="history-empty">Could not load bookmarks.</div>`;
  }
}

// ----------------------------------------------------------------------------
// TASK 1 & TASK 2 COURSES
// ----------------------------------------------------------------------------
const TASK1_LESSONS = [
  {
    id: "t1-intro",
    title: "Introduction to Task 1",
    tag: "Foundations",
    summary: "Understand what examiners expect from an IELTS Task 1 report.",
    structure: ["Introduction — paraphrase the question", "Overview — 2 main trends/features", "Body Paragraph 1 — key details, group 1", "Body Paragraph 2 — key details, group 2"],
    vocabulary: ["fluctuate", "a steady rise", "plummet", "remain constant", "a slight increase", "a significant drop"],
    linkingWords: ["Meanwhile", "In contrast", "Overall", "Whereas", "Similarly"],
    mistakes: ["Giving a personal opinion (never do this in Task 1)", "Describing every single data point instead of trends", "Missing the overview paragraph"],
    example: "The line graph illustrates the number of tourists visiting three European cities between 2000 and 2020.\n\nOverall, tourist numbers in all three cities increased over the period, with Paris consistently attracting the most visitors.\n\nIn 2000, Paris received around 8 million tourists...",
  },
  {
    id: "t1-overview",
    title: "Writing a Strong Overview",
    tag: "Overview",
    summary: "The overview is the single highest-value paragraph for Task Achievement.",
    structure: ["Identify the 2 biggest overall trends", "No numbers in the overview", "Keep it to 2-3 sentences"],
    vocabulary: ["notably", "the most striking feature", "on the whole", "broadly speaking"],
    linkingWords: ["Overall", "In general", "To summarize the key trends"],
    mistakes: ["Adding specific figures into the overview", "Writing the overview as the conclusion instead of after the introduction"],
    example: "Overall, while all three sectors grew over the period, manufacturing saw by far the largest increase, whereas agriculture remained comparatively flat.",
  },
  {
    id: "t1-graphs",
    title: "Line & Bar Graphs",
    tag: "Graphs",
    summary: "Describe trends, comparisons, and rates of change accurately.",
    structure: ["Group data by similar trend, not by category order", "Use a wide range of trend verbs and adverbs"],
    vocabulary: ["a sharp increase", "a gradual decline", "peaked at", "hit a low of", "surpassed"],
    linkingWords: ["By contrast", "Similarly", "At the same time"],
    mistakes: ["Using 'go up' and 'go down' repeatedly", "Ignoring the units on the axes"],
    example: "Sales of electric cars rose sharply from 2 million units in 2015 to a peak of 10 million in 2020, before dipping slightly the following year.",
  },
  {
    id: "t1-charts",
    title: "Pie Charts",
    tag: "Charts",
    summary: "Compare proportions clearly using percentages and fractions.",
    structure: ["Identify the largest and smallest segments", "Group similar-sized segments together"],
    vocabulary: ["accounted for", "made up a quarter of", "a negligible proportion", "the majority"],
    linkingWords: ["In comparison", "Likewise", "On the other hand"],
    mistakes: ["Listing every percentage in order without comparison", "Forgetting to mention the total if given"],
    example: "Housing accounted for the largest proportion of household spending at 35%, more than double the amount spent on transport.",
  },
  {
    id: "t1-tables",
    title: "Tables",
    tag: "Tables",
    summary: "Select and group the most relevant data instead of describing everything.",
    structure: ["Scan rows and columns for the most notable figures", "Group by category or by time period"],
    vocabulary: ["the highest figure", "the lowest recorded value", "considerably higher than"],
    linkingWords: ["Whereas", "Conversely", "In the same year"],
    mistakes: ["Trying to mention every cell in the table", "No clear grouping strategy"],
    example: "In terms of internet usage, Country A recorded the highest rate at 92%, considerably higher than Country C's 41%.",
  },
  {
    id: "t1-maps",
    title: "Maps",
    tag: "Maps",
    summary: "Describe changes to a place over time using spatial and directional language.",
    structure: ["Describe the earliest map first", "Use compass directions and spatial prepositions"],
    vocabulary: ["to the north of", "was replaced by", "was demolished", "was constructed", "adjacent to"],
    linkingWords: ["Subsequently", "By this time", "As a result"],
    mistakes: ["Forgetting directional language (north, south, adjacent to)", "Not following chronological order"],
    example: "By 2020, the old car park to the south of the school had been replaced by a new sports hall, while a car park was newly constructed to the north.",
  },
  {
    id: "t1-processes",
    title: "Process Diagrams",
    tag: "Processes",
    summary: "Explain a sequence of stages clearly using the passive voice and sequencers.",
    structure: ["Identify the start and end point of the process", "Number of stages determines number of paragraphs"],
    vocabulary: ["is heated to", "is then transported", "the final stage involves", "is extracted from"],
    linkingWords: ["First", "Next", "Following this", "Finally"],
    mistakes: ["Overusing active voice instead of passive", "Missing a clear final stage"],
    example: "First, raw coffee cherries are harvested by hand. They are then sorted and washed before being dried in the sun for approximately two weeks.",
  },
];

const TASK2_LESSONS = [
  {
    id: "t2-opinion",
    title: "Opinion Essay (Agree / Disagree)",
    tag: "Opinion",
    summary: "State and defend a clear position throughout the essay.",
    structure: ["Introduction — paraphrase + clear thesis", "Body 1 — main reason + example", "Body 2 — second reason + example", "Conclusion — restate opinion"],
    vocabulary: ["I firmly believe", "a compelling argument", "outweighs the drawbacks"],
    linkingWords: ["Furthermore", "In addition", "Consequently"],
    mistakes: ["Sitting on the fence instead of choosing a side", "Changing opinion halfway through"],
    example: "While some argue that remote work reduces productivity, I firmly believe that the flexibility it offers far outweighs any drawbacks.",
  },
  {
    id: "t2-discussion",
    title: "Discussion Essay (Both Views)",
    tag: "Discussion",
    summary: "Present both sides fairly before giving your own opinion.",
    structure: ["Introduction — outline both views", "Body 1 — first view + reasons", "Body 2 — second view + reasons", "Conclusion — your opinion"],
    vocabulary: ["proponents argue", "critics contend", "on balance"],
    linkingWords: ["On the one hand", "On the other hand", "Nevertheless"],
    mistakes: ["Only discussing one side", "Not giving a personal opinion in the conclusion when required"],
    example: "On the one hand, proponents argue that social media connects people globally. On the other hand, critics contend that it damages face-to-face relationships.",
  },
  {
    id: "t2-adv-dis",
    title: "Advantages & Disadvantages",
    tag: "Advantages & Disadvantages",
    summary: "Weigh benefits against drawbacks with balanced, specific examples.",
    structure: ["Introduction — paraphrase topic", "Body 1 — advantages", "Body 2 — disadvantages", "Conclusion — overall judgement"],
    vocabulary: ["a major benefit", "a significant drawback", "far outweigh"],
    linkingWords: ["However", "In spite of this", "Despite these benefits"],
    mistakes: ["Listing advantages/disadvantages without explanation", "No overall judgement in the conclusion"],
    example: "A major benefit of studying abroad is exposure to new cultures; however, the significant financial cost remains a considerable drawback for many families.",
  },
  {
    id: "t2-problem-solution",
    title: "Problem Solution",
    tag: "Problem Solution",
    summary: "Clearly identify causes/problems and propose realistic solutions.",
    structure: ["Introduction — outline the problem", "Body 1 — problems/causes", "Body 2 — solutions", "Conclusion — summarize"],
    vocabulary: ["a viable solution", "stems from", "could be addressed by"],
    linkingWords: ["As a result", "To tackle this issue", "One effective measure"],
    mistakes: ["Proposing vague solutions ('people should be more careful')", "Not linking solutions back to the problems raised"],
    example: "Traffic congestion largely stems from an overreliance on private vehicles. One effective measure to tackle this issue would be investing in affordable, efficient public transport.",
  },
  {
    id: "t2-two-part",
    title: "Two-part Question",
    tag: "Two-part Question",
    summary: "Answer both parts of the question with equal depth.",
    structure: ["Introduction — address both questions", "Body 1 — answer question 1", "Body 2 — answer question 2", "Conclusion — summarize both answers"],
    vocabulary: ["primarily due to", "a further consequence", "equally important"],
    linkingWords: ["Firstly", "Secondly", "In terms of"],
    mistakes: ["Spending 90% of the essay on one question and ignoring the second", "Not directly answering both parts"],
    example: "The rise in obesity rates is primarily due to sedentary lifestyles. Equally important, governments can combat this trend through public health campaigns and taxation on sugary drinks.",
  },
];

function renderLessonGrid(containerId, lessons) {
  const container = $(`#${containerId}`);
  container.innerHTML = lessons
    .map(
      (l, i) => `
    <article class="lesson-card glass" data-lesson-id="${l.id}">
      <span class="lesson-card-index">Lesson ${i + 1}</span>
      <h3>${escapeHtml(l.title)}</h3>
      <p>${escapeHtml(l.summary)}</p>
      <div class="lesson-tags"><span class="tag">${escapeHtml(l.tag)}</span></div>
    </article>`,
    )
    .join("");

  container.querySelectorAll(".lesson-card").forEach((card) => {
    card.addEventListener("click", () => openLesson(card.dataset.lessonId));
  });
}

function findLesson(id) {
  return [...TASK1_LESSONS, ...TASK2_LESSONS].find((l) => l.id === id);
}

let lessonReturnRoute = "/task1";

function openLesson(id) {
  const lesson = findLesson(id);
  if (!lesson) return;
  lessonReturnRoute = TASK1_LESSONS.includes(lesson) ? "/task1" : "/task2";

  const content = $("#lesson-detail-content");
  content.innerHTML = `
    <div>
      <span class="tag">${escapeHtml(lesson.tag)}</span>
      <h2>${escapeHtml(lesson.title)}</h2>
      <p>${escapeHtml(lesson.summary)}</p>
    </div>
    <div class="lesson-detail-block">
      <h4>Structure</h4>
      <ul>${lesson.structure.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
    </div>
    <div class="lesson-detail-block">
      <h4>Useful Vocabulary</h4>
      <ul>${lesson.vocabulary.map((v) => `<li>${escapeHtml(v)}</li>`).join("")}</ul>
    </div>
    <div class="lesson-detail-block">
      <h4>Linking Words</h4>
      <ul>${lesson.linkingWords.map((v) => `<li>${escapeHtml(v)}</li>`).join("")}</ul>
    </div>
    <div class="lesson-detail-block">
      <h4>Common Mistakes</h4>
      <ul>${lesson.mistakes.map((v) => `<li>${escapeHtml(v)}</li>`).join("")}</ul>
    </div>
    <div class="lesson-detail-block">
      <h4>Model Example</h4>
      <div class="model-answer-box">
        <button class="btn btn--ghost btn--sm copy-btn" id="copy-example-btn">Copy</button>
        ${escapeHtml(lesson.example)}
      </div>
    </div>
    <div class="lesson-detail-block">
      <h4>Exercise</h4>
      <p>Write a short paragraph applying the structure above to a topic of your choice, then check it in the AI Analyzer.</p>
      <button class="btn btn--primary btn--sm" id="lesson-try-analyzer-btn">Try in Analyzer</button>
      <button class="btn btn--outline btn--sm" id="lesson-mark-complete-btn">Mark Lesson Complete</button>
    </div>
  `;

  $("#copy-example-btn").addEventListener("click", () => {
    navigator.clipboard.writeText(lesson.example).then(() => showToast("Example copied.", "success"));
  });
  $("#lesson-try-analyzer-btn").addEventListener("click", () => navigate("/analyzer"));
  $("#lesson-mark-complete-btn").addEventListener("click", () => markLessonComplete(lesson.id));

  navigate("/lesson");
}

async function markLessonComplete(lessonId) {
  if (!state.user || !state.profile) {
    showToast("Log in to track lesson progress.", "error");
    return;
  }
  const completed = new Set(state.profile.completedLessonIds || []);
  if (completed.has(lessonId)) {
    showToast("Already marked as complete.", "info");
    return;
  }
  completed.add(lessonId);
  const lessonsCompleted = completed.size;
  const unlocked = new Set(state.profile.achievements || []);
  ACHIEVEMENTS.forEach((a) => {
    if (a.check({ ...state.profile, lessonsCompleted })) unlocked.add(a.id);
  });
  await saveProfileField({
    completedLessonIds: Array.from(completed),
    lessonsCompleted,
    achievements: Array.from(unlocked),
  });
  showToast("Lesson marked complete!", "success");
  renderDashboard();
}

function initLessonBack() {
  $("#lesson-back-btn").addEventListener("click", () => navigate(lessonReturnRoute));
}

// ----------------------------------------------------------------------------
// PRACTICE
// ----------------------------------------------------------------------------
const PRACTICE_QUESTIONS = {
  Education: [
    "Some people think university education should be free for all students. Discuss both views and give your opinion.",
    "Many students choose to study abroad. What are the advantages and disadvantages of this?",
  ],
  Technology: [
    "Some believe technology has made life more complex. To what extent do you agree or disagree?",
    "Artificial intelligence will replace many jobs in the future. Discuss the causes and suggest solutions.",
  ],
  Environment: [
    "Governments should focus on renewable energy rather than fossil fuels. Discuss both views and give your opinion.",
    "What are the main causes of climate change and what solutions can be implemented?",
  ],
  Society: [
    "In many countries, the gap between rich and poor is increasing. What problems does this cause and what solutions can you suggest?",
    "Some people think social media has a negative impact on society. To what extent do you agree?",
  ],
  Government: [
    "Some believe governments should provide free healthcare for all citizens. Discuss both views and give your opinion.",
    "What can governments do to encourage citizens to lead healthier lifestyles?",
  ],
  Science: [
    "Space exploration is a waste of money that could be spent on solving problems on Earth. To what extent do you agree?",
    "Genetic engineering will play an important role in the future of medicine. Discuss the advantages and disadvantages.",
  ],
  Crime: [
    "Some believe that prisons are not effective at reducing crime, and other methods should be used. Discuss both views.",
    "What are the main causes of crime among young people, and what solutions can be proposed?",
  ],
  Health: [
    "Some people believe that the best way to improve public health is by increasing the number of sports facilities. Others think there are better ways. Discuss both views.",
    "Obesity is a growing problem worldwide. What are the causes and what measures can be taken to address it?",
  ],
  Culture: [
    "Globalization is leading to the loss of local traditions and cultures. To what extent do you agree or disagree?",
    "Some think that it is important to preserve old buildings, while others believe they should be replaced with modern ones. Discuss both views.",
  ],
  Transport: [
    "Some people think the best way to reduce traffic congestion is to build more roads. Others believe this is not the solution. Discuss both views.",
    "Public transport should be free in all major cities. To what extent do you agree or disagree?",
  ],
};

function initPractice() {
  const categories = Object.keys(PRACTICE_QUESTIONS);
  const container = $("#practice-categories");
  container.innerHTML = categories
    .map((c) => `<button class="pill${c === state.practiceCategory ? " active" : ""}" data-category="${c}">${c}</button>`)
    .join("");
  container.querySelectorAll(".pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      container.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.practiceCategory = pill.dataset.category;
      $("#practice-current-category").textContent = state.practiceCategory;
    });
  });

  $("#practice-new-btn").addEventListener("click", () => {
    const questions = PRACTICE_QUESTIONS[state.practiceCategory];
    const q = questions[Math.floor(Math.random() * questions.length)];
    state.practiceQuestion = q;
    $("#practice-question-text").textContent = q;
    $("#practice-current-category").textContent = state.practiceCategory;
    $("#practice-result").classList.add("hidden");
  });

  $("#practice-editor").addEventListener("input", (e) => {
    const words = e.target.value.trim().length ? e.target.value.trim().split(/\s+/).length : 0;
    $("#practice-word-count").textContent = words;
  });

  $("#practice-analyze-btn").addEventListener("click", async () => {
    const essay = $("#practice-editor").value.trim();
    if (!state.practiceQuestion) {
      showToast("Get a question first.", "error");
      return;
    }
    if (essay.length < 20) {
      showToast("Please write a longer answer before analyzing.", "error");
      return;
    }
    $("#practice-analyze-btn").disabled = true;
    $("#practice-result").classList.add("hidden");
    await analyzeEssay({
      taskType: "task2",
      essayType: "discussion",
      prompt: state.practiceQuestion,
      essay,
      loadingEl: $("#practice-loading"),
      resultCallback: (data) => {
        state.practiceLastAnalysis = data;
        renderResult(data, {
          ringId: "practice-overall-band-ring",
          valueId: "practice-overall-band-value",
          panelId: "practice-result",
          accordionId: "practice-feedback-accordion",
        });
        recordEssayCompletion(data, essay);
      },
    });
    $("#practice-analyze-btn").disabled = false;
  });
}

// ----------------------------------------------------------------------------
// INIT
// ----------------------------------------------------------------------------
function init() {
  hideLoadingScreen();
  initTheme();
  initNotifications();
  initMobileNav();
  initModals();
  initAuth();
  initRouter();
  initTaskToggle();
  initCounters();
  initTimer();
  initDraftActions();
  initAnalyzeButton();
  initResultActions();
  initProfileForm();
  initLessonBack();
  initPractice();

  renderLessonGrid("task1-lesson-grid", TASK1_LESSONS);
  renderLessonGrid("task2-lesson-grid", TASK2_LESSONS);
}

document.addEventListener("DOMContentLoaded", init);
