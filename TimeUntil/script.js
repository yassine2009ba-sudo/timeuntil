const STORAGE_KEY = "timeuntil_events_v1";
const THEMES = ["navy", "ice", "sunset", "obsidian"];

const DEFAULT_EVENTS = [
  {
    id: "new-year-2027",
    title: "New Year",
    targetDate: "2027-01-01T00:00",
    theme: "sunset"
  }
];

const body = document.body;
const titleEl = document.querySelector(".event-name");
const dateEl = document.querySelector(".date");
const daysLabelEl = document.querySelector(".days-label");
const cards = document.querySelectorAll(".card-container .card");
const dotsContainer = document.querySelector(".dots");
const sectionEl = document.querySelector("section");
const addBtn = document.querySelector(".add-btn");
const deleteBtn = document.querySelector(".delete-btn");

const modal = document.getElementById("addModal");
const addForm = document.getElementById("addForm");
const titleInput = document.getElementById("eventTitleInput");
const dateInput = document.getElementById("eventDateInput");
const cancelModalBtn = document.getElementById("cancelModalBtn");
const themeBtns = document.querySelectorAll(".theme-btn");

let events = loadEvents();
let currentIndex = 0;
let selectedTheme = "navy";
let touchStartX = 0;
let touchStartY = 0;

// Tracks events already celebrated in this session + banners dismissed per event
const celebratedIds = new Set();
const bannerDismissedIds = new Set();

// Create surprise banner element once
const surpriseBanner = document.createElement("div");
surpriseBanner.className = "surprise-banner";
surpriseBanner.style.cssText = [
  "display:none",
  "margin-top:14px",
  "padding:10px 14px",
  "border-radius:14px",
  "background:rgba(255,255,255,0.16)",
  "border:1px solid rgba(255,255,255,0.35)",
  "font-size:0.9rem",
  "font-weight:700",
  "backdrop-filter:blur(10px)"
].join(";");
if (sectionEl) {
  sectionEl.insertBefore(surpriseBanner, document.querySelector(".card-container"));
}

function normalizeEvent(ev, index) {
  const rawDate = ev?.targetDate || ev?.date || ev?.target || DEFAULT_EVENTS[0].targetDate;
  const parsedMs = new Date(rawDate).getTime();
  const safeDate = Number.isNaN(parsedMs) ? DEFAULT_EVENTS[0].targetDate : rawDate;

  return {
    id: ev?.id || `evt-${Date.now()}-${index}`,
    title: ev?.title || ev?.name || "Countdown",
    targetDate: safeDate,
    theme: THEMES.includes(ev?.theme) ? ev.theme : "navy"
  };
}

function loadEvents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_EVENTS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) return [...DEFAULT_EVENTS];
    return parsed.map((ev, i) => normalizeEvent(ev, i));
  } catch {
    return [...DEFAULT_EVENTS];
  }
}

function saveEvents() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
}

function clampIndex() {
  if (events.length === 0) {
    currentIndex = 0;
    return;
  }
  if (currentIndex < 0) currentIndex = 0;
  if (currentIndex >= events.length) currentIndex = events.length - 1;
}

function setTheme(theme) {
  selectedTheme = THEMES.includes(theme) ? theme : "navy";
  body.setAttribute("data-theme", selectedTheme);
  themeBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.theme === selectedTheme);
  });
}

function formatDateLabel(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderDots() {
  if (!dotsContainer) return;
  dotsContainer.innerHTML = "";

  events.forEach((ev, idx) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "dot" + (idx === currentIndex ? " active" : "");
    dot.setAttribute("aria-label", `Show ${ev.title}`);
    dot.addEventListener("click", () => {
      currentIndex = idx;
      renderAll();
    });
    dotsContainer.appendChild(dot);
  });
}

function showSurpriseBanner(event) {
  if (!surpriseBanner) return;
  surpriseBanner.textContent = `It's time — ${event.title} has arrived!`;
  surpriseBanner.style.display = "block";
}

function hideSurpriseBanner() {
  if (!surpriseBanner) return;
  surpriseBanner.style.display = "none";
  surpriseBanner.textContent = "";
}

function setCardValues(values) {
  cards.forEach((card, idx) => {
    const label = card.querySelector("h3");
    const valueNode = [...card.childNodes].find(
      (node) => node.nodeType === Node.ELEMENT_NODE && node !== label
    );
    if (valueNode) {
      valueNode.textContent = values[idx] ?? "00";
    }
  });
}

function renderTick() {
  if (events.length === 0) {
    if (titleEl) titleEl.textContent = "No Countdown";
    if (dateEl) dateEl.textContent = "Tap + to create one";
    if (daysLabelEl) daysLabelEl.textContent = "";
    hideSurpriseBanner();
    setCardValues(["00", "00", "00"]);
    return;
  }

  clampIndex();
  const ev = events[currentIndex];
  setTheme(ev.theme);

  const targetMs = new Date(ev.targetDate).getTime();
  if (Number.isNaN(targetMs)) {
    if (titleEl) titleEl.textContent = ev.title;
    if (dateEl) dateEl.textContent = "";
    if (daysLabelEl) daysLabelEl.textContent = "INVALID DATE";
    hideSurpriseBanner();
    setCardValues(["00", "00", "00"]);
    return;
  }

  const nowMs = Date.now();
  const diffMs = targetMs - nowMs;
  const isPast = diffMs <= 0;
  const absMs = Math.abs(diffMs);

  const totalSeconds = Math.floor(absMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (titleEl) titleEl.textContent = ev.title;
  if (dateEl) dateEl.textContent = formatDateLabel(ev.targetDate);
  if (daysLabelEl) {
    daysLabelEl.textContent = isPast
      ? `${days} ${days === 1 ? "DAY" : "DAYS"} SINCE`
      : `${days} ${days === 1 ? "DAY" : "DAYS"} LEFT`;
  }

  // Trigger one-time surprise banner within 24h after reaching target
  const withinCelebrationWindow = diffMs <= 0 && diffMs > -86400000;
  if (withinCelebrationWindow) {
    if (!celebratedIds.has(ev.id)) {
      celebratedIds.add(ev.id);
    }
    if (!bannerDismissedIds.has(ev.id)) {
      showSurpriseBanner(ev);
    }
  } else {
    hideSurpriseBanner();
  }

  setCardValues([
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0")
  ]);
}

function renderAll() {
  renderDots();
  renderTick();
}

function openModal() {
  if (!modal) return;
  const currentTheme = events[currentIndex]?.theme || "navy";
  setTheme(currentTheme);
  modal.classList.add("open");
  if (titleInput) titleInput.focus();
}

function closeModal() {
  if (!modal) return;
  modal.classList.remove("open");
  if (addForm) addForm.reset();
}

if (addBtn) {
  addBtn.addEventListener("click", (e) => {
    e.preventDefault();
    openModal();
  });
}

if (cancelModalBtn) {
  cancelModalBtn.addEventListener("click", closeModal);
}

if (modal) {
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
}

themeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    setTheme(btn.dataset.theme);
  });
});

if (addForm) {
  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const targetDate = dateInput.value;
    if (!title || !targetDate) return;

    const parsedMs = new Date(targetDate).getTime();
    if (Number.isNaN(parsedMs)) return;

    const newEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      targetDate,
      theme: selectedTheme
    };

    events.push(newEvent);
    currentIndex = events.length - 1;
    saveEvents();
    closeModal();
    renderAll();
  });
}

if (deleteBtn) {
  deleteBtn.addEventListener("click", () => {
    if (events.length === 0) return;
    const removed = events[currentIndex];
    events.splice(currentIndex, 1);
    if (removed) {
      celebratedIds.delete(removed.id);
      bannerDismissedIds.delete(removed.id);
    }
    clampIndex();
    saveEvents();
    renderAll();
  });
}

// Horizontal swipe support for mobile & DevTools touch mode
if (sectionEl) {
  sectionEl.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    },
    { passive: true }
  );

  sectionEl.addEventListener(
    "touchend",
    (e) => {
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;

      if (dx < 0 && currentIndex < events.length - 1) {
        currentIndex += 1;
        renderAll();
      } else if (dx > 0 && currentIndex > 0) {
        currentIndex -= 1;
        renderAll();
      }
    },
    { passive: true }
  );
}

surpriseBanner.addEventListener("click", () => {
  const ev = events[currentIndex];
  if (ev) bannerDismissedIds.add(ev.id);
  hideSurpriseBanner();
});

saveEvents();
renderAll();
setInterval(renderTick, 1000);