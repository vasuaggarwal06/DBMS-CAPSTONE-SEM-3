// ─── DOM refs ─────────────────────────────────────────────────────────────────
const complaintsRow       = document.getElementById("complaintsRow");
const priorityTabs        = document.getElementById("priorityTabs");
const sectionTitle        = document.querySelector(".section-title");
const statsRow            = document.querySelector(".stats-row");
const sidebar             = document.querySelector(".sidebar");
const filtersBar          = document.getElementById("filtersBar");
const categoryFilter      = document.getElementById("categoryFilter");
const priorityFilter      = document.getElementById("priorityFilter");
const clearFiltersBtn     = document.getElementById("clearFiltersBtn");

const dashboardBtn        = document.querySelector(".dashboardBtn");
const allComplaintsBtn    = document.querySelector(".allComplaintsBtn");
const assignedComplaintsBtn = document.querySelector(".assignedComplaintsBtn");
const resolvedCompBtn     = document.querySelector(".resolvedCompBtn");
const priorityTabBtn      = document.querySelector(".priorityTabBtn");

const ptabs               = document.querySelectorAll(".ptab");
const DEPARTMENTS         = [
  "Dean Academic Affairs",
  "Registrar Office",
  "Anti-Corruption Cell",
  "Examination Controller",
  "Accounts Department",
  "Internal Complaints Committee",
  "Student Welfare Office",
  "Chief Warden",
  "Maintenance Department",
  "Placement Cell",
];

// Current active priority sub-tab
let activePtab = "manual";
let currentView = "dashboard"; // dashboard | all | assigned | resolved | priority

function showFilters(show) {
  if (!filtersBar) return;
  filtersBar.classList.toggle("hidden", !show);
}

function normalizeCategory(c) {
  return (c || "").trim();
}

function getUniqueCategories() {
  const set = new Set();
  allComplaint.forEach(c => {
    const cat = normalizeCategory(c.category);
    if (cat) set.add(cat);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function populateCategoryOptions() {
  if (!categoryFilter) return;
  const current = categoryFilter.value;
  const categories = getUniqueCategories();
  categoryFilter.innerHTML = `<option value="">All</option>` + categories
    .map(cat => `<option value="${escAttr(cat)}">${cat}</option>`)
    .join("");
  // Restore selection if still valid
  const stillExists = !current || categories.includes(current);
  categoryFilter.value = stillExists ? current : "";
}

function applyFilters(list) {
  const cat = categoryFilter ? categoryFilter.value : "";
  const pri = priorityFilter ? priorityFilter.value : "";

  return list.filter(c => {
    const ccat = normalizeCategory(c.category);
    const cpri = (c.priority || "Medium").trim();
    if (cat && ccat !== cat) return false;
    if (pri && cpri !== pri) return false;
    return true;
  });
}

// ─── Build card HTML ──────────────────────────────────────────────────────────
function buildCard(c) {
  const id          = c._id;
  const status      = c.status      || "Pending";
  const priority    = c.priority    || "Medium";
  const category    = c.category    || "";
  const authority   = c.authority   || "";
  const needsReview = !!c.needs_manual_review;
  const conf        = Math.round((c.overall_confidence || 0) * 100);

  // Workflow action
  let route = "pending", label = "Assign";
  if (status === "Assign")    { route = "assign";   label = "Mark Solved"; }
  if (status === "Resolved")  { route = "Resolved"; label = "Resolved"; }

  // Confidence colour
  const confClass = conf >= 80 ? "conf-high" : conf >= 50 ? "conf-medium" : "conf-low";

  // AI badge
  const aiBadge = needsReview
    ? `<span class="ai-badge ai-badge--manual">⚠ Needs Review</span>`
    : `<span class="ai-badge ai-badge--auto">✦ Auto-Classified</span>`;

  // Category chip
  const catChip = category ? `<span class="category-chip">${category}</span>` : "";

  // Confidence bar
  const confBar = c.overall_confidence ? `
    <div class="confidence-wrap">
      <div class="confidence-label">
        <span>AI Confidence</span>
        <span>${conf}%</span>
      </div>
      <div class="confidence-bar">
        <div class="confidence-fill ${confClass}" style="width:${conf}%"></div>
      </div>
    </div>` : "";

  // Authority
  const authRow = authority ? `
    <p class="authority-text">
      <i class="fa-solid fa-user-tie"></i>${authority}
    </p>` : "";
  const authorityOptions = DEPARTMENTS.map(
    (dept) => `<option value="${dept}" ${authority === dept ? "selected" : ""}>${dept}</option>`
  ).join("");

  // Action button class
  const btnClass = status === "Resolved" ? "allotBtn resolved" : "allotBtn";

  return `
  <div class="complaint-card ${needsReview ? "needs-review" : ""}" data-id="${id}"
       data-complaint="${escAttr(c.complaint)}"
       data-category="${escAttr(category)}"
       data-authority="${escAttr(authority)}">

    <h4>ID: ${id}</h4>
    <p class="comp-text">${c.complaint}</p>

    <div class="card-meta">
      <span class="priority-badge priority-${priority}" data-priority-badge>${priority}</span>
      <span class="ai-badge-wrap">${aiBadge}</span>
      ${catChip}
    </div>

    ${authRow}
    ${confBar}

    <!-- Priority Editor -->
    <div class="priority-editor">
      <label>Priority:</label>
      <select class="priority-select" data-id="${id}">
        <option value="High"   ${priority === "High"   ? "selected" : ""}>High</option>
        <option value="Medium" ${priority === "Medium" ? "selected" : ""}>Medium</option>
        <option value="Low"    ${priority === "Low"    ? "selected" : ""}>Low</option>
      </select>
      <button class="save-priority-btn" data-id="${id}">Save</button>
      <label>Department:</label>
      <select class="authority-select" data-id="${id}">
        ${authorityOptions}
      </select>
      <button class="save-authority-btn" data-id="${id}">Save Dept</button>
      <button class="reclassify-btn" data-id="${id}">↻ Re-classify</button>
      <span class="saved-msg" id="saved-${id}">✓ Saved</span>
    </div>

    <!-- Workflow -->
    <div class="card-footer">
      <form action="/status/${id}/${route}" style="margin:0;">
        <button class="${btnClass}" type="submit">${label}</button>
      </form>
      <span class="tag ${status}">${status}</span>
    </div>
  </div>`;
}

function escAttr(str) {
  return (str || "").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function findComplaintById(id) {
  return allComplaint.find(c => String(c._id) === String(id));
}

// ─── Render list of complaints ────────────────────────────────────────────────
function render(list, asList = false) {
  complaintsRow.innerHTML = "";
  if (asList) {
    complaintsRow.classList.add("complaints-row--list");
    complaintsRow.classList.remove("complaints-row");
    complaintsRow.classList.add("complaints-row");
  } else {
    complaintsRow.classList.remove("complaints-row--list");
  }

  if (!list.length) {
    complaintsRow.innerHTML = `<p style="color:var(--muted);padding:20px 0;grid-column:1/-1;">No complaints found.</p>`;
    return;
  }
  list.forEach(c => complaintsRow.insertAdjacentHTML("beforeend", buildCard(c)));
}

function rerenderCurrentView() {
  if (currentView === "dashboard") {
    showDashboard();
    return;
  }

  if (currentView === "all") {
    sectionTitle.textContent = "All Complaints";
    render(applyFilters(allComplaint), true);
    return;
  }

  if (currentView === "assigned") {
    sectionTitle.textContent = "Assigned Complaints";
    render(applyFilters(allComplaint.filter(c => c.status === "Assign")), true);
    return;
  }

  if (currentView === "resolved") {
    sectionTitle.textContent = "Resolved Complaints";
    render(applyFilters(allComplaint.filter(c => c.status === "Resolved")), true);
    return;
  }

  if (currentView === "priority") {
    sectionTitle.textContent = "Priority Management";
    renderPriorityTab(activePtab);
  }
}

// ─── Nav state ────────────────────────────────────────────────────────────────
const navBtns = [dashboardBtn, allComplaintsBtn, assignedComplaintsBtn, resolvedCompBtn, priorityTabBtn];
function setNav(btn) {
  navBtns.forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

// ─── Dashboard (default) ─────────────────────────────────────────────────────
function showDashboard() {
  currentView = "dashboard";
  setNav(dashboardBtn);
  sidebar.classList.remove("hidden");
  statsRow.classList.remove("hidden");
  priorityTabs.classList.add("hidden");
  showFilters(false);
  complaintsRow.classList.remove("complaints-row--list");
  sectionTitle.textContent = "Recent Complaints";
  render(allComplaint.slice(0, 3), false);
}

// ─── All complaints ───────────────────────────────────────────────────────────
allComplaintsBtn.addEventListener("click", () => {
  currentView = "all";
  setNav(allComplaintsBtn);
  sidebar.classList.add("hidden");
  statsRow.classList.add("hidden");
  priorityTabs.classList.add("hidden");
  showFilters(true);
  sectionTitle.textContent = "All Complaints";
  render(applyFilters(allComplaint), true);
});

// ─── Assigned ────────────────────────────────────────────────────────────────
assignedComplaintsBtn.addEventListener("click", () => {
  currentView = "assigned";
  setNav(assignedComplaintsBtn);
  sidebar.classList.add("hidden");
  statsRow.classList.add("hidden");
  priorityTabs.classList.add("hidden");
  showFilters(true);
  sectionTitle.textContent = "Assigned Complaints";
  render(applyFilters(allComplaint.filter(c => c.status === "Assign")), true);
});

// ─── Resolved ────────────────────────────────────────────────────────────────
resolvedCompBtn.addEventListener("click", () => {
  currentView = "resolved";
  setNav(resolvedCompBtn);
  sidebar.classList.add("hidden");
  statsRow.classList.add("hidden");
  priorityTabs.classList.add("hidden");
  showFilters(true);
  sectionTitle.textContent = "Resolved Complaints";
  render(applyFilters(allComplaint.filter(c => c.status === "Resolved")), true);
});

// ─── Priority tab (two sub-tabs) ──────────────────────────────────────────────
priorityTabBtn.addEventListener("click", () => {
  currentView = "priority";
  setNav(priorityTabBtn);
  sidebar.classList.add("hidden");
  statsRow.classList.add("hidden");
  priorityTabs.classList.remove("hidden");
  showFilters(true);
  sectionTitle.textContent = "Priority Management";
  renderPriorityTab(activePtab);
});

function renderPriorityTab(tab) {
  activePtab = tab;
  ptabs.forEach(b => {
    b.classList.toggle("ptab--active", b.dataset.tab === tab);
  });
  if (tab === "manual") {
    render(applyFilters(allComplaint.filter(c => c.needs_manual_review)), true);
  } else {
    render(applyFilters(allComplaint.filter(c => !c.needs_manual_review)), true);
  }
}

ptabs.forEach(btn => {
  btn.addEventListener("click", () => renderPriorityTab(btn.dataset.tab));
});

dashboardBtn.addEventListener("click", showDashboard);

// ─── Priority save (event delegation) ────────────────────────────────────────
complaintsRow.addEventListener("click", async (e) => {
  // Save priority button
  if (e.target.classList.contains("save-priority-btn")) {
    const id  = e.target.dataset.id;
    const sel = complaintsRow.querySelector(`.priority-select[data-id="${id}"]`);
    if (!sel) return;

    e.target.disabled = true;
    try {
      const res  = await fetch(`/priority/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priority: sel.value }),
      });
      const data = await res.json();
      if (data.success) {
        // Update in local data
        const comp = findComplaintById(id);
        if (comp) {
          comp.priority = sel.value;
          comp.needs_manual_review = false;
        }
        updateCardAfterSave(id, sel.value, false);
        flashSaved(id);
        rerenderCurrentView();
      }
    } catch (err) { console.error(err); }
    e.target.disabled = false;
  }

  // Save department button
  if (e.target.classList.contains("save-authority-btn")) {
    const id  = e.target.dataset.id;
    const sel = complaintsRow.querySelector(`.authority-select[data-id="${id}"]`);
    if (!sel) return;

    e.target.disabled = true;
    try {
      const res  = await fetch(`/authority/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authority: sel.value }),
      });
      const data = await res.json();
      if (data.success) {
        const comp = findComplaintById(id);
        if (comp) {
          comp.authority = data.authority || sel.value;
          comp.category = data.category || comp.category;
          // Only update these fields if the API actually returns them.
          // Otherwise we might accidentally move a Resolved complaint back to Assign
          // (which makes it look like the dept didn't update in Resolved tab).
          if (data.needs_manual_review !== undefined) {
            comp.needs_manual_review = data.needs_manual_review;
          }
          if (data.status !== undefined) {
            comp.status = data.status;
          }
        }
        rerenderCard(id);
        flashSaved(id);
        populateCategoryOptions();
        rerenderCurrentView();
      } else {
        alert(data.error || "Failed to save department.");
      }
    } catch (err) { console.error(err); }
    e.target.disabled = false;
  }

  // Re-classify button
  if (e.target.classList.contains("reclassify-btn")) {
    const id   = e.target.dataset.id;
    const card = complaintsRow.querySelector(`.complaint-card[data-id="${id}"]`);
    if (!card) return;

    e.target.textContent = "↻ Classifying…";
    e.target.disabled    = true;

    // We need to send the complaint text along with a POST
    // We'll call a dedicated /reclassify/:id endpoint
    // The card stores the complaint text in data-complaint
    const complaintText = card.dataset.complaint || "";

    try {
      const res  = await fetch(`/reclassify/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complaintText }),
      });
      const ai = await res.json();
      if (ai.success) {
        // Update local data
        const comp = findComplaintById(id);
        if (comp) {
          comp.category            = ai.category;
          comp.priority            = ai.priority;
          comp.authority           = ai.authority;
          comp.needs_manual_review = ai.needs_manual_review;
          comp.overall_confidence  = ai.overall_confidence;
          comp.category_confidence = ai.category_confidence;
          comp.priority_confidence = ai.priority_confidence;
        }
        // Re-render just this card
        card.outerHTML; // just reference; we'll replace it
        const newHtml = buildCard(findComplaintById(id));
        card.insertAdjacentHTML("afterend", newHtml);
        card.remove();
        flashSaved(id);
        populateCategoryOptions();
        rerenderCurrentView();
      } else {
        alert("AI service unavailable. Try again later.");
      }
    } catch (err) {
      console.error(err);
      alert("Error contacting AI service.");
    }
    // Re-attach button state if card wasn't replaced
    const newBtn = complaintsRow.querySelector(`.reclassify-btn[data-id="${id}"]`);
    if (newBtn) { newBtn.textContent = "↻ Re-classify"; newBtn.disabled = false; }
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
function updateCardAfterSave(id, priority, needsReview) {
  const card = complaintsRow.querySelector(`.complaint-card[data-id="${id}"]`);
  if (!card) return;
  // Priority badge
  const badge = card.querySelector("[data-priority-badge]");
  if (badge) {
    badge.className = `priority-badge priority-${priority}`;
    badge.textContent = priority;
  }
  // AI badge
  const aiBadgeWrap = card.querySelector(".ai-badge-wrap");
  if (aiBadgeWrap && !needsReview) {
    aiBadgeWrap.innerHTML = `<span class="ai-badge ai-badge--auto">✦ Auto-Classified</span>`;
    card.classList.remove("needs-review");
  }
}

function flashSaved(id) {
  const msg = document.getElementById(`saved-${id}`);
  if (!msg) return;
  msg.classList.add("show");
  setTimeout(() => msg.classList.remove("show"), 2200);
}

function updateAuthorityAfterSave(id, authority) {
  const card = complaintsRow.querySelector(`.complaint-card[data-id="${id}"]`);
  if (!card) return;

  card.dataset.authority = authority;

  let authEl = card.querySelector(".authority-text");
  if (!authEl) {
    authEl = document.createElement("p");
    authEl.className = "authority-text";
    const confWrap = card.querySelector(".confidence-wrap");
    if (confWrap) {
      confWrap.insertAdjacentElement("beforebegin", authEl);
    } else {
      const meta = card.querySelector(".card-meta");
      if (meta) {
        meta.insertAdjacentElement("afterend", authEl);
      }
    }
  }
  authEl.innerHTML = `<i class="fa-solid fa-user-tie"></i>${authority}`;

  const aiBadgeWrap = card.querySelector(".ai-badge-wrap");
  if (aiBadgeWrap) {
    aiBadgeWrap.innerHTML = `<span class="ai-badge ai-badge--auto">✦ Auto-Classified</span>`;
    card.classList.remove("needs-review");
  }
}

function rerenderCard(id) {
  const card = complaintsRow.querySelector(`.complaint-card[data-id="${id}"]`);
  const comp = findComplaintById(id);
  if (!card || !comp) return;
  const newHtml = buildCard(comp);
  card.insertAdjacentHTML("afterend", newHtml);
  card.remove();
}

// ─── Init ─────────────────────────────────────────────────────────────────────
populateCategoryOptions();
if (categoryFilter) categoryFilter.addEventListener("change", rerenderCurrentView);
if (priorityFilter) priorityFilter.addEventListener("change", rerenderCurrentView);
if (clearFiltersBtn) clearFiltersBtn.addEventListener("click", () => {
  if (categoryFilter) categoryFilter.value = "";
  if (priorityFilter) priorityFilter.value = "";
  rerenderCurrentView();
});
showDashboard();