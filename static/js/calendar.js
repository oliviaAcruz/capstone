const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SLOT_COUNT = 48;       // half-hour slots per day
const SLOT_HEIGHT = 30;      // px per slot

let currentWeekStart = null; // ISO "YYYY-MM-DD" for the Monday
let modalDate    = null;
let modalSlot    = null;
let modalEventId = null;     // null = new event, integer = editing existing
const eventStore = new Map(); // id → event object

// ── Date helpers ──────────────────────────────────────────────

function todayMonday() {
  const d = new Date();
  const dow = d.getDay();                    // 0=Sun
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return isoDate(d);
}

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(isoStr, n) {
  const d = new Date(isoStr + "T00:00:00");
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

function formatMonthDay(isoStr) {
  const d = new Date(isoStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatFullDate(isoStr) {
  const d = new Date(isoStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function slotToDisplayTime(slot) {
  const hour = Math.floor(slot / 2);
  const mins = slot % 2 === 0 ? "00" : "30";
  const period = hour < 12 ? "AM" : "PM";
  const h12 = hour % 12 || 12;
  return `${h12}:${mins} ${period}`;
}

function slotToTime(slot) {
  const h = Math.floor(slot / 2);
  const m = slot % 2 === 0 ? "00" : "30";
  return `${String(h).padStart(2, "0")}:${m}`;
}

function timeToSlot(timeStr) {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 2 + (m >= 30 ? 1 : 0);
}

// ── Grid builders ─────────────────────────────────────────────

function buildTimeGutter() {
  const grid = document.getElementById("calendar-grid");
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const row = slot + 2;           // grid rows start at 1; row 1 = headers
    const hour = Math.floor(slot / 2);
    const mins = slot % 2 === 0 ? "00" : "30";
    const label = slot % 2 === 0
      ? `${String(hour).padStart(2, "0")}:${mins}`
      : "";

    const cell = document.createElement("div");
    cell.className = "time-gutter";
    cell.style.gridRow = row;
    if (label) cell.innerHTML = `<span>${label}</span>`;
    grid.appendChild(cell);
  }
}

function buildDayColumns(mondayISO) {
  const grid = document.getElementById("calendar-grid");

  // Remove old day column wrappers if navigating weeks
  grid.querySelectorAll(".day-col-wrapper").forEach(el => el.remove());

  const today = isoDate(new Date());

  for (let col = 0; col < 7; col++) {
    const date = addDays(mondayISO, col);

    // Wrapper spans all 48 slot rows (rows 2..49) in grid column col+2
    const wrapper = document.createElement("div");
    wrapper.className = "day-col-wrapper";
    wrapper.style.gridColumn = col + 2;
    wrapper.style.gridRow = `2 / ${SLOT_COUNT + 2}`;
    wrapper.style.height = `${SLOT_COUNT * SLOT_HEIGHT}px`;
    wrapper.dataset.date = date;

    // Individual clickable half-hour cells
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      const cell = document.createElement("div");
      cell.className = "slot-cell";
      cell.style.top = `${slot * SLOT_HEIGHT}px`;
      cell.dataset.slot = slot;
      cell.addEventListener("click", () => openModal(date, slot));
      wrapper.appendChild(cell);
    }

    grid.appendChild(wrapper);
  }
}

// ── Header rendering ──────────────────────────────────────────

function renderHeaders(mondayISO) {
  const today = isoDate(new Date());
  const headers = document.querySelectorAll(".day-header");

  headers.forEach((el, i) => {
    const date = addDays(mondayISO, i);
    const d = new Date(date + "T00:00:00");
    el.classList.toggle("is-today", date === today);
    el.innerHTML = `
      <span class="day-name">${DAY_NAMES[i]}</span>
      <span class="day-number">${d.getDate()}</span>
    `;
  });

  // Week range label in nav bar
  const endDate = addDays(mondayISO, 6);
  document.getElementById("week-label").textContent =
    `${formatMonthDay(mondayISO)} – ${formatMonthDay(endDate)}`;
}

// ── Event chips ───────────────────────────────────────────────

function renderEventChips() {
  document.querySelectorAll(".event-chip").forEach(el => el.remove());

  for (const evt of eventStore.values()) {
    const wrapper = document.querySelector(`.day-col-wrapper[data-date="${evt.date}"]`);
    if (!wrapper) continue;

    const startSlot = timeToSlot(evt.start_time);
    const endSlot   = timeToSlot(evt.end_time);
    const duration  = Math.max(endSlot - startSlot, 1);

    const chip = document.createElement("div");
    chip.className = `event-chip cat-${evt.category || "meeting"}`;
    chip.style.top    = `${startSlot * SLOT_HEIGHT}px`;
    chip.style.height = `${duration * SLOT_HEIGHT - 2}px`;
    chip.textContent  = evt.title || "(No title)";
    chip.dataset.eventId = evt.id;
    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      openModal(evt.date, timeToSlot(evt.start_time), evt);
    });
    wrapper.appendChild(chip);
  }
}

// ── Open week ─────────────────────────────────────────────────

async function openWeek(mondayISO) {
  currentWeekStart = mondayISO;
  renderHeaders(mondayISO);
  buildDayColumns(mondayISO);

  const res = await fetch(`/api/events?week_start=${mondayISO}`);
  const data = await res.json();
  eventStore.clear();
  data.events.forEach(e => eventStore.set(e.id, e));
  renderEventChips();
}

// ── Modal ─────────────────────────────────────────────────────

function openModal(date, slot, existingEvent = null) {
  modalDate    = date;
  modalSlot    = slot;
  modalEventId = existingEvent ? existingEvent.id : null;

  document.getElementById("modal-day").textContent  = formatFullDate(date);
  document.getElementById("field-title").value       = existingEvent ? (existingEvent.title || "") : "";
  document.getElementById("field-start").value       = existingEvent ? existingEvent.start_time : slotToTime(slot);
  document.getElementById("field-end").value         = existingEvent ? existingEvent.end_time   : slotToTime(Math.min(slot + 2, SLOT_COUNT - 1));
  document.getElementById("field-notes").value       = existingEvent ? (existingEvent.notes || "") : "";
  const cat = existingEvent ? (existingEvent.category || "meeting") : "meeting";
  document.getElementById("field-category").value = cat;
  document.querySelectorAll(".cat-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === cat));
  document.getElementById("field-end").setCustomValidity("");
  document.getElementById("modal-overlay").classList.remove("hidden");
  document.getElementById("field-title").focus();
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
  modalDate    = null;
  modalSlot    = null;
  modalEventId = null;
}

async function handleSave(e) {
  e.preventDefault();
  const title     = document.getElementById("field-title").value.trim();
  const startTime = document.getElementById("field-start").value;
  const endTime   = document.getElementById("field-end").value;
  const notes     = document.getElementById("field-notes").value;
  const category  = document.getElementById("field-category").value || "meeting";
  if (!title || !startTime || !endTime || modalDate === null) return;

  const endField = document.getElementById("field-end");
  if (endTime <= startTime) {
    endField.setCustomValidity("End time must be after start time");
    endField.reportValidity();
    return;
  }
  endField.setCustomValidity("");

  const payload = { title, notes, category, date: modalDate, start_time: startTime, end_time: endTime };
  const url     = modalEventId !== null ? `/api/events/${modalEventId}` : "/api/events";
  const method  = modalEventId !== null ? "PUT" : "POST";

  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (res.ok) {
    const evt = await res.json();
    eventStore.set(evt.id, evt);
    renderEventChips();
    closeModal();
  }
}

document.getElementById("event-form").addEventListener("submit", handleSave);

document.getElementById("modal-close").addEventListener("click", closeModal);

document.getElementById("modal-overlay").addEventListener("click", (e) => {
  if (e.target === document.getElementById("modal-overlay")) closeModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});

// ── Category picker ───────────────────────────────────────────

document.querySelectorAll(".cat-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("field-category").value = btn.dataset.cat;
  });
});

// ── Nav buttons ───────────────────────────────────────────────

document.getElementById("btn-prev").addEventListener("click", () => {
  openWeek(addDays(currentWeekStart, -7));
});

document.getElementById("btn-next").addEventListener("click", () => {
  openWeek(addDays(currentWeekStart, 7));
});

document.getElementById("btn-today").addEventListener("click", () => {
  openWeek(todayMonday());
});

// ── Init ──────────────────────────────────────────────────────

buildTimeGutter();
openWeek(todayMonday());
