const list = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const search = document.getElementById("search");
const clearSearchButton = document.getElementById("clear-search");
const filterChips = document.getElementById("filter-chips");
const jobsCount = document.getElementById("jobs-count");
const savedCount = document.getElementById("saved-count");
const headerSummary = document.getElementById("header-summary");
const removeAllButton = document.getElementById("remove-all");
const jobsStatus = document.getElementById("jobs-status");
const savedStatus = document.getElementById("saved-status");
const errorBanner = document.getElementById("error-banner");
const errorMessage = document.getElementById("error-message");
const dismissErrorButton = document.getElementById("dismiss-error");

let allLocations = [];
let totalJobCount = null;
let hasLoadedJobs = false;
let currentJobs = [];
let savedJobs = [];
let savedIds = new Set();
const pendingSaves = new Set();
const pendingRemoves = new Set();
let isRemovingAll = false;
let activeSearchController = null;

function createSvgIcon(paths, size = 15, fill = "none") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", fill);
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  for (const spec of paths) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", spec.tag);
    for (const [k, v] of Object.entries(spec.attrs)) {
      el.setAttribute(k, v);
    }
    svg.append(el);
  }
  return svg;
}

const ICONS = {
  bookmark: () =>
    createSvgIcon([{ tag: "path", attrs: { d: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" } }], 14),
  bookmarkFilled: () =>
    createSvgIcon(
      [{ tag: "path", attrs: { d: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" } }],
      14,
      "currentColor"
    ),
  bookmarkEmpty: () =>
    createSvgIcon([{ tag: "path", attrs: { d: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" } }], 24),
  trash: () =>
    createSvgIcon(
      [
        { tag: "polyline", attrs: { points: "3 6 5 6 21 6" } },
        { tag: "path", attrs: { d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" } },
        { tag: "path", attrs: { d: "M10 11v6" } },
        { tag: "path", attrs: { d: "M14 11v6" } },
      ],
      14
    ),
  pin: () =>
    createSvgIcon(
      [
        { tag: "path", attrs: { d: "M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" } },
        { tag: "circle", attrs: { cx: "12", cy: "10", r: "3" } },
      ],
      12
    ),
  searchEmpty: () =>
    createSvgIcon(
      [
        { tag: "circle", attrs: { cx: "11", cy: "11", r: "8" } },
        { tag: "line", attrs: { x1: "21", y1: "21", x2: "16.65", y2: "16.65" } },
      ],
      24
    ),
};

function showError(message) {
  errorMessage.textContent = message;
  errorBanner.hidden = false;
}

function clearError() {
  errorBanner.hidden = true;
  errorMessage.textContent = "";
}

function updateHeaderSummary() {
  if (totalJobCount === null) {
    headerSummary.textContent = "Loading roles...";
    return;
  }
  const roleWord = totalJobCount === 1 ? "role" : "roles";
  headerSummary.textContent = `${totalJobCount} open ${roleWord} · ${savedJobs.length} saved`;
}

function renderEmptyBox(container, { icon, title, hint, actionLabel, onAction } = {}) {
  container.replaceChildren();
  if (!title) {
    container.hidden = true;
    return;
  }

  if (icon) {
    const iconWrap = document.createElement("div");
    iconWrap.className = "empty-icon";
    iconWrap.append(icon);
    container.append(iconWrap);
  }

  const heading = document.createElement("p");
  heading.className = "empty-title";
  heading.textContent = title;
  container.append(heading);

  if (hint) {
    const sub = document.createElement("p");
    sub.className = "empty-hint";
    sub.textContent = hint;
    container.append(sub);
  }

  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-reset";
    btn.textContent = actionLabel;
    btn.addEventListener("click", onAction);
    container.append(btn);
  }

  container.hidden = false;
}

function createJobCardContent(job) {
  const main = document.createElement("div");
  main.className = "job-main";

  const companyName = String(job.company ?? "");
  const jobTitle = String(job.title ?? "");
  const jobLocation = String(job.location ?? "");
  const stipendAmount = Number(job.stipend);

  const avatar = document.createElement("div");
  avatar.className = "company-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = (companyName.trim().charAt(0) || "?").toUpperCase();

  const info = document.createElement("div");
  info.className = "job-info";

  const title = document.createElement("p");
  title.className = "job-title";
  title.textContent = jobTitle;

  const company = document.createElement("p");
  company.className = "job-company";
  company.textContent = companyName;

  const tags = document.createElement("div");
  tags.className = "job-tags";

  const locationTag = document.createElement("span");
  const isRemote = jobLocation.trim().toLowerCase() === "remote";
  locationTag.className = isRemote ? "tag tag-remote" : "tag";
  locationTag.append(ICONS.pin(), document.createTextNode(jobLocation));

  const stipendTag = document.createElement("span");
  stipendTag.className = "tag tag-stipend";
  stipendTag.textContent = Number.isFinite(stipendAmount)
    ? `Rs ${stipendAmount.toLocaleString("en-IN")} / month`
    : "Stipend N/A";

  tags.append(locationTag, stipendTag);
  info.append(title, company, tags);
  main.append(avatar, info);
  return main;
}

function renderFilterChips() {
  if (allLocations.length === 0) {
    filterChips.hidden = true;
    return;
  }

  const currentQuery = search.value.trim().toLowerCase();
  filterChips.replaceChildren();

  const options = ["All", ...allLocations];
  for (const label of options) {
    const chip = document.createElement("button");
    chip.type = "button";
    const isAll = label === "All";
    const isActive = isAll ? currentQuery === "" : currentQuery === label.toLowerCase();
    chip.className = isActive ? "chip active" : "chip";
    chip.textContent = label;
    chip.addEventListener("click", () => {
      search.value = isAll ? "" : label;
      syncSearchControls();
      loadJobs(search.value);
    });
    filterChips.append(chip);
  }

  filterChips.hidden = false;
}

function syncSearchControls() {
  clearSearchButton.hidden = search.value.length === 0;
  renderFilterChips();
}

function renderJobs() {
  list.replaceChildren();
  jobsCount.textContent = String(currentJobs.length);

  if (currentJobs.length === 0) {
    const hasQuery = Boolean(search.value.trim());
    renderEmptyBox(jobsStatus, {
      icon: ICONS.searchEmpty(),
      title: hasQuery ? "No jobs match your search." : "No jobs available.",
      hint: hasQuery ? "Try a different role, company, or location." : undefined,
      actionLabel: hasQuery ? "Clear search" : undefined,
      onAction: hasQuery
        ? () => {
            search.value = "";
            syncSearchControls();
            loadJobs("");
            search.focus();
          }
        : undefined,
    });
    return;
  }

  renderEmptyBox(jobsStatus);
  for (const job of currentJobs) {
    const li = document.createElement("li");
    li.className = "job-card";

    const button = document.createElement("button");
    button.type = "button";
    const isSaved = savedIds.has(job.id);
    const isSaving = pendingSaves.has(job.id);

    if (isSaving) {
      button.className = "action-btn btn-save";
      button.textContent = "Saving...";
      button.disabled = true;
    } else if (isSaved) {
      button.className = "action-btn btn-saved";
      button.append(ICONS.bookmarkFilled(), document.createTextNode("Saved"));
      button.disabled = true;
      button.setAttribute("aria-pressed", "true");
    } else {
      button.className = "action-btn btn-save";
      button.append(ICONS.bookmark(), document.createTextNode("Save"));
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => handleSave(job));
    }

    li.append(createJobCardContent(job), button);
    list.append(li);
  }
}

function renderSavedJobs() {
  savedList.replaceChildren();
  savedCount.textContent = String(savedJobs.length);
  removeAllButton.hidden = savedJobs.length === 0;
  removeAllButton.disabled = isRemovingAll;
  removeAllButton.textContent = isRemovingAll ? "Removing..." : "Remove all";
  updateHeaderSummary();

  if (savedJobs.length === 0) {
    renderEmptyBox(savedStatus, {
      icon: ICONS.bookmarkEmpty(),
      title: "You haven't saved any jobs yet.",
      hint: "Click Save on any role to keep track of it here.",
    });
    return;
  }

  renderEmptyBox(savedStatus);
  for (const job of savedJobs) {
    const li = document.createElement("li");
    li.className = "job-card";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "action-btn btn-remove";
    const isRemoving = isRemovingAll || pendingRemoves.has(job.id);

    if (isRemoving) {
      button.textContent = "Removing...";
      button.disabled = true;
    } else {
      button.append(ICONS.trash(), document.createTextNode("Remove"));
      button.setAttribute("aria-label", `Remove ${job.title}`);
      button.addEventListener("click", () => handleRemove(job.id));
    }

    li.append(createJobCardContent(job), button);
    savedList.append(li);
  }
}

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function loadJobs(query = "") {
  if (activeSearchController) {
    activeSearchController.abort();
  }
  const controller = new AbortController();
  activeSearchController = controller;

  renderEmptyBox(jobsStatus, { title: "Loading jobs..." });
  try {
    const jobs = await fetchJson(`/api/jobs?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;

    if (!query.trim()) {
      totalJobCount = jobs.length;
      if (allLocations.length === 0) {
        allLocations = [...new Set(jobs.map((j) => j.location).filter(Boolean))];
        renderFilterChips();
      }
      updateHeaderSummary();
    }

    hasLoadedJobs = true;
    currentJobs = jobs;
    renderJobs();
  } catch (err) {
    if (err.name === "AbortError") return;
    renderEmptyBox(jobsStatus, { title: "Unable to load jobs." });
    showError(err.message || "Failed to load jobs.");
  }
}

async function loadSaved() {
  renderEmptyBox(savedStatus, { title: "Loading saved jobs..." });
  try {
    const jobs = await fetchJson("/api/saved");
    savedJobs = jobs;
    savedIds = new Set(jobs.map((j) => j.id));
    renderSavedJobs();
    if (hasLoadedJobs) {
      renderJobs();
    }
  } catch (err) {
    renderEmptyBox(savedStatus, { title: "Unable to load saved jobs." });
    showError(err.message || "Failed to load saved jobs.");
  }
}

async function handleSave(job) {
  if (savedIds.has(job.id) || pendingSaves.has(job.id)) return;
  clearError();
  pendingSaves.add(job.id);
  renderJobs();

  try {
    const data = await fetchJson("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: job.id }),
    });
    const savedJob = data.job ?? job;
    if (!savedIds.has(savedJob.id)) {
      savedIds.add(savedJob.id);
      savedJobs = [...savedJobs, savedJob];
    }
  } catch (err) {
    showError(err.message || "Could not save job.");
  } finally {
    pendingSaves.delete(job.id);
    renderSavedJobs();
    if (hasLoadedJobs) {
      renderJobs();
    }
  }
}

async function handleRemove(jobId) {
  if (isRemovingAll || pendingRemoves.has(jobId)) return;
  clearError();
  pendingRemoves.add(jobId);
  renderSavedJobs();

  try {
    await fetchJson(`/api/saved/${encodeURIComponent(jobId)}`, {
      method: "DELETE",
    });
    savedIds.delete(jobId);
    savedJobs = savedJobs.filter((j) => j.id !== jobId);
  } catch (err) {
    showError(err.message || "Could not remove saved job.");
  } finally {
    pendingRemoves.delete(jobId);
    renderSavedJobs();
    if (hasLoadedJobs) {
      renderJobs();
    }
  }
}

async function handleRemoveAll() {
  if (isRemovingAll || savedJobs.length === 0) return;
  clearError();
  isRemovingAll = true;
  renderSavedJobs();

  try {
    await fetchJson("/api/saved", {
      method: "DELETE",
    });
    savedIds.clear();
    savedJobs = [];
    pendingRemoves.clear();
  } catch (err) {
    showError(err.message || "Could not remove all saved jobs.");
  } finally {
    isRemovingAll = false;
    renderSavedJobs();
    if (hasLoadedJobs) {
      renderJobs();
    }
  }
}

clearSearchButton.addEventListener("click", () => {
  search.value = "";
  syncSearchControls();
  loadJobs("");
  search.focus();
});

removeAllButton.addEventListener("click", handleRemoveAll);
dismissErrorButton.addEventListener("click", clearError);
search.addEventListener("input", () => {
  syncSearchControls();
  loadJobs(search.value);
});

await Promise.all([loadJobs(), loadSaved()]);
