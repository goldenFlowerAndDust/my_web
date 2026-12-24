/* 2026-12-24 · 第二阶段 · 自学笔记（四科全量）
   文件夹：按真实目录逐层进入；HTML 同标签直开原文件，代码/文本进静态高亮阅读页。
   全部文档：对齐 node.js / MySql 的“科组 → 内层分组”section，配关键词、科组 chips、类型、日期、分组跳转、排序、重置筛选。
   源地址都来自 data.json；不改原页 / 原资源路径。 */
(() => {
  "use strict";

  const DATA = window.SELF_STUDY_INDEX;
  const body = document.body;
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  if (!DATA || !Array.isArray(DATA.docs) || !DATA.tree) {
    const grid = $("folderGrid");
    if (grid) grid.textContent = "索引没有加载成功：请重新运行 共享配置/tools/build.mjs。";
    return;
  }
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
  const collator = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });

  /* ---------- 主题 ---------- */
  const themeBtn = $("theme");
  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    if (themeBtn) {
      themeBtn.textContent = theme === "dark" ? "☀" : "☾";
      themeBtn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
      themeBtn.setAttribute("aria-pressed", String(theme === "dark"));
    }
  };
  let savedTheme = null;
  try { savedTheme = localStorage.getItem("dsh-notes-theme"); } catch { /* ignore */ }
  if (savedTheme === "light" || savedTheme === "dark") applyTheme(savedTheme);
  else applyTheme(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem("dsh-notes-theme", next); } catch { /* ignore */ }
  });

  const folderGridEl = $("folderGrid"), folderCrumbEl = $("folderBreadcrumb"), folderUpEl = $("folderUp");
  const folderTitleEl = $("folderTitle"), folderInfoEl = $("folderInfo"), folderLiveEl = $("folderLive");
  const tabFoldersEl = $("tabFolders"), tabAllEl = $("tabAll"), allViewEl = $("allView");
  const groupsEl = $("groups"), emptyEl = $("empty"), resultInfoEl = $("resultInfo"), searchEl = $("allSearch");
  const chipsEl = $("chips"), typeEl = $("typeFilter"), typeModeEl = $("typeMode"), dateModeEl = $("filter-date-mode");
  const yearEl = $("filter-year"), yearListEl = $("filter-year-options"), monthEl = $("filter-month");
  const dayBtn = $("filter-day"), dayPopover = $("filter-day-popover"), dayGrid = $("filter-day-grid");
  const groupEl = $("groupJump"), sortEl = $("sort"), resetEl = $("resetFilters"), latestEl = $("latestLink"), todayBtn = $("todayBanner");

  const folderRoot = DATA.tree;
  const folderNodes = new Map();
  const indexTree = (node) => { folderNodes.set(node.path, node); (node.folders || []).forEach(indexTree); };
  indexTree(folderRoot);
  let currentFolderPath = "";
  const folderScroll = new Map();
  const folderDirHref = (p) => "#dir=" + encodeURIComponent(p);
  const areaNames = (DATA.tree.folders || []).map((f) => f.name);
  const docArea = (doc) => doc.subject || String(doc.displayPath || "").split("/")[0] || "未分类";
  const docCategory = (doc) => {
    const parts = String(doc.displayPath || "").split("/");
    return parts.length > 2 ? parts[1] : docArea(doc);
  };
  const groupKey = (doc) => docArea(doc) + "\u001f" + docCategory(doc);
  const docHref = (doc) => doc.kind === "html" ? doc.sourceUrl : (doc.viewUrl || doc.sourceUrl);
  const dateOf = (doc) => String(doc.updated || "").slice(0, 10);
  const createdOf = (doc) => String(doc.created || doc.updated || "").slice(0, 10);

  const readFolderHash = () => {
    const hash = window.location.hash || "";
    if (hash === "#all") return null;
    if (!hash.startsWith("#dir=")) return "";
    try { return decodeURIComponent(hash.slice(5)).replace(/\\/g, "/").replace(/^\/+|\/+$/g, ""); } catch { return ""; }
  };
  const folderStats = (node) => {
    let folders = (node.folders || []).length, docs = (node.docs || []).length;
    for (const child of node.folders || []) { const n = folderStats(child); folders += n.folders; docs += n.docs; }
    return { folders, docs };
  };
  const updateViewTabs = () => {
    const folderMode = body.dataset.view === "folders";
    if (tabFoldersEl) { if (folderMode) tabFoldersEl.setAttribute("aria-current", "page"); else tabFoldersEl.removeAttribute("aria-current"); }
    if (tabAllEl) { if (folderMode) tabAllEl.removeAttribute("aria-current"); else tabAllEl.setAttribute("aria-current", "page"); }
    if (allViewEl) allViewEl.setAttribute("aria-hidden", String(folderMode));
  };
  const scrollInstant = (top) => {
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, top);
    root.style.scrollBehavior = previous;
  };

  /* ---------- 文件卡（同标签打开：HTML 原页面，其余静态高亮页） ---------- */
  const makeNoteCard = (doc) => {
    const card = document.createElement("a");
    card.className = "card note-card";
    card.href = docHref(doc);
    card.dataset.source = doc.source;
    card.dataset.kind = String(doc.kind || "").toLowerCase();
    card.dataset.area = docArea(doc);
    card.dataset.category = docCategory(doc);
    card.dataset.groupKey = groupKey(doc);
    card.dataset.updated = dateOf(doc);
    card.dataset.created = createdOf(doc);
    card.dataset.title = String(doc.title || "").toLocaleLowerCase("zh-CN");
    card.dataset.path = String(doc.source || "").toLocaleLowerCase("zh-CN");
    card.dataset.search = [doc.title, doc.subject, doc.displayPath, doc.source, doc.kind, docCategory(doc), dateOf(doc), doc.viewUrl || ""].join(" ").toLocaleLowerCase("zh-CN");
    card.setAttribute("aria-label", "打开笔记：" + doc.title);
    const kind = String(doc.kind || "FILE").toUpperCase();
    const kb = doc.size >= 1024 ? (doc.size / 1024).toFixed(1) + " KB" : doc.size + " B";
    card.innerHTML = `
      <span class="card-head"><span class="card-tag">${esc(kind)}</span><span class="card-tag">${esc(docArea(doc))}</span></span>
      <h3>${esc(doc.title)}</h3>
      <p class="note-path">${esc(doc.displayPath)}</p>
      <span class="card-meta"><span>${esc(kb)}</span><span>${esc(doc.updated || "")}</span></span>`;
    return card;
  };

  const renderFolder = (path, opts = {}) => {
    if (!folderGridEl) return;
    let node = folderNodes.get(path) || null; let missing = false;
    if (!node) { node = folderRoot; path = ""; missing = true; }
    currentFolderPath = node.path || "";
    const names = currentFolderPath ? currentFolderPath.split("/") : [];
    const crumbs = ['<a href="#dir=">根目录</a>']; let accumulated = "";
    names.forEach((name, i) => {
      accumulated += (i ? "/" : "") + name;
      crumbs.push('<span class="folder-crumb-sep" aria-hidden="true">/</span>');
      if (i === names.length - 1) crumbs.push(`<span class="folder-crumb-current" aria-current="page">${esc(name)}</span>`);
      else crumbs.push(`<a href="${folderDirHref(accumulated)}">${esc(name)}</a>`);
    });
    if (folderCrumbEl) folderCrumbEl.innerHTML = crumbs.join("");
    if (folderTitleEl) folderTitleEl.textContent = names.length ? names[names.length - 1] : "根目录";
    const counts = folderStats(node);
    if (folderInfoEl) folderInfoEl.textContent = missing ? "找不到该文件夹，已回到根目录" : `${(node.folders || []).length} 个文件夹 · ${counts.docs} 篇文档`;
    if (folderLiveEl) folderLiveEl.textContent = missing ? "找不到该文件夹，已回到根目录。" : `已进入${names.length ? "文件夹 " + currentFolderPath : "根目录"}，${(node.folders || []).length} 个文件夹，${counts.docs} 篇文档。`;
    if (folderUpEl) {
      if (names.length) { folderUpEl.hidden = false; folderUpEl.href = folderDirHref(names.slice(0, -1).join("/")); }
      else { folderUpEl.hidden = true; folderUpEl.href = "#dir="; }
    }
    const nodes = [];
    for (const child of node.folders || []) {
      const card = document.createElement("a"); card.className = "folder-card"; card.href = folderDirHref(child.path);
      card.setAttribute("aria-label", "打开文件夹：" + child.name);
      card.innerHTML = `<span class="folder-icon" aria-hidden="true"></span><span class="folder-name">${esc(child.name)}</span>`;
      nodes.push(card);
    }
    for (const index of node.docs || []) { const doc = DATA.docs[index]; if (doc) nodes.push(makeNoteCard(doc)); }
    folderGridEl.replaceChildren(...nodes);
    folderGridEl.classList.remove("folder-enter");
    if (opts.animate !== false && (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches)) { void folderGridEl.offsetWidth; folderGridEl.classList.add("folder-enter"); }
    if (opts.focus && folderTitleEl) { try { folderTitleEl.focus({ preventScroll: true }); } catch { folderTitleEl.focus(); } }
    if (opts.restore) { const top = folderScroll.get(currentFolderPath) || 0; window.requestAnimationFrame(() => scrollInstant(top)); }
    document.title = names.length ? `${names[names.length - 1]} · ${DATA.name}` : `${DATA.name} · 目录`;
  };

  /* ---------- 全部文档：根科组 → 内层文件夹；搜索与筛选对照 node.js / MySql ---------- */
  let activeArea = "全部", activeGroup = "", activeType = "all", typeMode = "strict", activeSort = "default", dateMode = "updated";
  const dateFilter = { year: "", month: "", day: "" };
  let queryTerms = [], areaNodes = [], groupChoices = [];
  const FIELD_KEYS = new Set(["date", "cat", "category", "folder", "path", "source", "type", "kind", "title", "area"]);

  const parseQuery = (raw) => {
    const text = String(raw || "").trim(); if (!text) return [];
    const terms = [], pattern = /(-)?(?:"([^"]*)"|'([^']*)'|(\S+))/g; let matched;
    while ((matched = pattern.exec(text))) {
      const negate = Boolean(matched[1]); let token = matched[2] ?? matched[3] ?? matched[4] ?? "";
      if (!token) continue;
      let field = null; const colon = token.indexOf(":");
      if (colon > 0) { const key = token.slice(0, colon).toLocaleLowerCase("en-US"); if (FIELD_KEYS.has(key)) { field = key; token = token.slice(colon + 1); } }
      if (token) terms.push({ negate, field, value: token.toLocaleLowerCase("zh-CN") });
    }
    return terms;
  };
  const dateFieldOfDoc = (doc) => dateMode === "created" ? createdOf(doc) : dateOf(doc);
  const fieldValue = (doc, field) => {
    let value = "";
    switch (field) {
      case "date": value = dateOf(doc); break;
      case "cat": case "category": case "folder": value = docCategory(doc); break;
      case "area": value = docArea(doc); break;
      case "path": case "source": value = doc.source; break;
      case "type": case "kind": value = String(doc.kind || "").toLowerCase(); break;
      case "title": value = doc.title; break;
      default: value = [doc.title, doc.subject, doc.displayPath, doc.source, doc.kind, docCategory(doc), dateOf(doc), doc.viewUrl || ""].join(" ");
    }
    return String(value || "").toLocaleLowerCase("zh-CN");
  };
  const matchesQuery = (doc) => {
    if (!queryTerms.length) return true;
    return queryTerms.every((term) => {
      const haystack = fieldValue(doc, term.field || "");
      const exactDate = term.field === "date" && /^\d{4}-\d{2}-\d{2}$/.test(term.value);
      const hit = exactDate ? haystack === term.value : haystack.includes(term.value);
      return term.negate ? !hit : hit;
    });
  };
  const dateMatches = (value) => {
    const s = String(value || "");
    if (dateFilter.year && s.slice(0, 4) !== dateFilter.year) return false;
    if (dateFilter.month && s.slice(5, 7) !== dateFilter.month) return false;
    if (dateFilter.day && s.slice(8, 10) !== dateFilter.day) return false;
    return true;
  };
  const matchesDate = (doc) => dateMatches(dateFieldOfDoc(doc));
  const cardSearchText = (card) => card.dataset.search || "";
  const matchesCard = (card) => {
    if (activeArea !== "全部" && card.dataset.area !== activeArea) return false;
    if (activeGroup && card.dataset.groupKey !== activeGroup) return false;
    if (activeType !== "all") {
      if (typeMode === "group") { if (!typeGroupCategories.has(card.dataset.groupKey)) return false; }
      else if (card.dataset.kind !== activeType) return false;
    }
    const d = dateMode === "created" ? card.dataset.created : card.dataset.updated;
    if (!dateMatches(d)) return false;
    if (!queryTerms.length) return true;
    return queryTerms.every((term) => {
      let haystack = cardSearchText(card);
      if (term.field === "date") haystack = dateOf({ updated: card.dataset.updated, created: card.dataset.created });
      else if (term.field === "cat" || term.field === "category" || term.field === "folder") haystack = card.dataset.category.toLowerCase();
      else if (term.field === "area") haystack = card.dataset.area.toLowerCase();
      else if (term.field === "path" || term.field === "source") haystack = card.dataset.path;
      else if (term.field === "type" || term.field === "kind") haystack = card.dataset.kind;
      else if (term.field === "title") haystack = card.dataset.title;
      const exactDate = term.field === "date" && /^\d{4}-\d{2}-\d{2}$/.test(term.value);
      const hit = exactDate ? haystack === term.value : haystack.includes(term.value);
      return term.negate ? !hit : hit;
    });
  };

  /* 文件夹顺序基准：按文件夹树遍历顺序，保证“文件夹顺序”排序稳定。 */
  const folderOrderIndex = new Map();
  (function walk(node) { for (const i of node.docs || []) { const d = DATA.docs[i]; if (d) folderOrderIndex.set(d.source, folderOrderIndex.size); } for (const f of node.folders || []) walk(f); })(DATA.tree);
  const sortDocs = (docs) => {
    if (activeSort === "updated") return [...docs].sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || String(a.title).localeCompare(String(b.title), "zh-CN"));
    if (activeSort === "title") return [...docs].sort((a, b) => String(a.title).localeCompare(String(b.title), "zh-CN"));
    return [...docs].sort((a, b) => (folderOrderIndex.get(a.source) ?? 1e9) - (folderOrderIndex.get(b.source) ?? 1e9));
  };
  const makeGrid = (docs) => {
    const grid = document.createElement("div"); grid.className = "grid";
    docs.forEach((doc) => grid.appendChild(makeNoteCard(doc)));
    return grid;
  };
  let typeGroupCategories = new Set();

  const buildGroupOptions = () => {
    if (!groupEl) return;
    const counts = new Map();
    DATA.docs.forEach((doc) => { if (docCategory(doc) !== docArea(doc)) { const k = groupKey(doc); counts.set(k, (counts.get(k) || 0) + 1); } });
    groupChoices = [];
    for (const area of areaNames) {
      const cats = (folderNodes.get(area)?.folders || []).map((f) => f.name);
      for (const cat of cats) { const key = area + "\u001f" + cat; const n = counts.get(key); if (n) groupChoices.push({ key, label: `${area} / ${cat}（${n} 篇）` }); }
    }
    groupEl.replaceChildren(new Option("全部分组", ""));
    for (const c of groupChoices) groupEl.appendChild(new Option(c.label, c.key));
    groupEl.value = activeGroup || "";
    if (groupEl.selectedIndex < 0) { groupEl.value = ""; activeGroup = ""; }
  };
  const updateChips = () => { if (chipsEl) chipsEl.querySelectorAll(".chip").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.area === activeArea))); };

  const applyFilter = () => {
    queryTerms = parseQuery(searchEl ? searchEl.value : "");
    typeGroupCategories = new Set(); if (activeType !== "all" && typeMode === "group") DATA.docs.forEach((d) => { if (d.kind === activeType) typeGroupCategories.add(groupKey(d)); });
    let visible = 0;
    areaNodes.forEach((areaEl) => {
      let areaVisible = 0;
      areaEl.querySelectorAll(".note-card").forEach((card) => { const match = matchesCard(card); card.classList.toggle("is-hidden", !match); if (match) areaVisible++; });
      areaEl.querySelectorAll(".group").forEach((group) => { group.classList.toggle("is-hidden", group.querySelectorAll(".note-card:not(.is-hidden)").length === 0); });
      areaEl.classList.toggle("is-hidden", areaVisible === 0); visible += areaVisible;
    });
    if (resultInfoEl) {
      const filtering = queryTerms.length > 0 || activeArea !== "全部" || Boolean(activeGroup) || activeType !== "all" || Boolean(dateFilter.year || dateFilter.month || dateFilter.day);
      const typeNote = activeType !== "all" && typeMode === "group" ? `（显示含 ${activeType.toUpperCase()} 的整组）` : "";
      resultInfoEl.textContent = filtering ? `找到 ${visible} 篇${typeNote}` : `共 ${DATA.docs.length} 篇`;
    }
    if (emptyEl) emptyEl.classList.toggle("is-visible", visible === 0);
  };

  const renderAreas = () => {
    if (!groupsEl) return;
    areaNodes = []; groupsEl.replaceChildren();
    const map = new Map();
    DATA.docs.forEach((doc) => {
      const area = docArea(doc), cat = docCategory(doc);
      if (!map.has(area)) map.set(area, new Map());
      const gs = map.get(area); if (!gs.has(cat)) gs.set(cat, []); gs.get(cat).push(doc);
    });
    const orderedAreas = areaNames.filter((a) => map.has(a)).concat([...map.keys()].filter((a) => !areaNames.includes(a)));
    for (const area of orderedAreas) {
      const groups = map.get(area); let total = 0; groups.forEach((ds) => { total += ds.length; });
      const section = document.createElement("section"); section.className = "area"; section.dataset.area = area;
      const head = document.createElement("div"); head.className = "area-head";
      head.innerHTML = `<h2>${esc(area)}</h2><span class="group-count">${total} 篇</span><span class="area-line"></span>`;
      section.appendChild(head);
      const body = document.createElement("div"); body.className = "area-body";
      const preferred = (folderNodes.get(area)?.folders || []).map((f) => f.name);
      const cats = [...groups.keys()].sort((a, b) => {
        const ai = preferred.indexOf(a), bi = preferred.indexOf(b);
        if (ai !== bi) return (ai < 0 ? Infinity : ai) < (bi < 0 ? Infinity : bi) ? -1 : 1;
        if (a === area) return -1; if (b === area) return 1;
        return collator.compare(a, b);
      });
      for (const category of cats) {
        const docs = sortDocs(groups.get(category));
        if (category === area) { body.appendChild(makeGrid(docs)); continue; }
        const group = document.createElement("section"); group.className = "group"; group.dataset.category = category; group.dataset.area = area; group.dataset.groupKey = area + "\u001f" + category;
        const gh = document.createElement("div"); gh.className = "group-head";
        gh.innerHTML = `<h2>${esc(category)}</h2><span class="group-count">${docs.length} 篇</span><span class="group-line"></span>`;
        group.appendChild(gh); group.appendChild(makeGrid(docs)); body.appendChild(group);
      }
      section.appendChild(body); groupsEl.appendChild(section); areaNodes.push(section);
    }
    buildGroupOptions();
    applyFilter();
  };

  /* ---------- chips、类型、日期、分组、排序事件 ---------- */
  if (chipsEl) {
    ["全部", ...areaNames].forEach((name, index) => {
      const chip = document.createElement("button"); chip.type = "button"; chip.className = "chip"; chip.textContent = name; chip.dataset.area = name;
      chip.setAttribute("aria-pressed", String(index === 0));
      chip.addEventListener("click", () => { activeArea = name; activeGroup = ""; if (groupEl) groupEl.value = ""; updateChips(); applyFilter(); });
      chipsEl.appendChild(chip);
    });
  }
  if (typeEl) typeEl.addEventListener("change", () => { activeType = typeEl.value; applyFilter(); });
  if (typeModeEl) typeModeEl.addEventListener("change", () => { typeMode = typeModeEl.value === "group" ? "group" : "strict"; applyFilter(); });
  if (groupEl) groupEl.addEventListener("change", () => {
    activeGroup = groupEl.value || ""; activeArea = activeGroup ? (DATA.docs.find((d) => groupKey(d) === activeGroup) ? docArea(DATA.docs.find((d) => groupKey(d) === activeGroup)) : "全部") : "全部";
    updateChips(); applyFilter();
    if (activeGroup) { const target = areaNodes.flatMap((a) => [...a.querySelectorAll(".group")]).find((g) => g.dataset.groupKey === activeGroup); if (target) target.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  if (sortEl) sortEl.addEventListener("change", () => { activeSort = sortEl.value; renderAreas(); });
  const refreshYearOptions = () => {
    if (!yearListEl) return;
    const years = [...new Set(DATA.docs.map((d) => dateFieldOfDoc(d).slice(0, 4)).filter(Boolean))].sort().reverse();
    yearListEl.innerHTML = years.map((y) => `<option value="${esc(y)}"></option>`).join("");
  };
  const closeDayPopover = () => { if (dayPopover && dayBtn) { dayPopover.hidden = true; dayBtn.setAttribute("aria-expanded", "false"); } };
  const updateDateDays = () => {
    if (!dayGrid || !dayBtn) return;
    const year = String(yearEl?.value || "").trim(), month = String(monthEl?.value || "");
    dateFilter.year = year; dateFilter.month = month;
    const days = [...new Set(DATA.docs.map((d) => dateFieldOfDoc(d)).filter((s) => s && (!year || s.slice(0, 4) === year) && (!month || s.slice(5, 7) === month)).map((s) => s.slice(8, 10)))].sort();
    if (!days.includes(dateFilter.day)) dateFilter.day = "";
    const cells = ['<button type="button" class="day-option day-all" data-day="">全部日</button>'];
    for (let i = 0; i < days.length; i += 2) {
      const left = days[i], right = days[i + 1];
      cells.push(`<button type="button" class="day-option" data-day="${left}">${Number(left)}</button>`);
      cells.push(right ? `<button type="button" class="day-option" data-day="${right}">${Number(right)}</button>` : "<span></span>");
    }
    dayGrid.innerHTML = cells.join("");
    dayBtn.textContent = dateFilter.day ? `${Number(dateFilter.day)} 日` : "全部日";
  };
  const syncDateFilter = () => { if (yearEl) dateFilter.year = String(yearEl.value || "").trim(); if (monthEl) dateFilter.month = String(monthEl.value || ""); applyFilter(); };
  if (yearEl) yearEl.addEventListener("change", () => { updateDateDays(); syncDateFilter(); });
  if (monthEl) monthEl.addEventListener("change", () => { updateDateDays(); syncDateFilter(); });
  if (dateModeEl) dateModeEl.addEventListener("change", () => { dateMode = dateModeEl.value === "created" ? "created" : "updated"; dateFilter.day = ""; refreshYearOptions(); updateDateDays(); applyFilter(); });
  if (dayBtn && dayPopover) dayBtn.addEventListener("click", (event) => { event.stopPropagation(); if (dayPopover.hidden) updateDateDays(); dayPopover.hidden = !dayPopover.hidden; dayBtn.setAttribute("aria-expanded", String(!dayPopover.hidden)); });
  if (dayPopover) dayPopover.addEventListener("click", (event) => {
    const option = event.target.closest("button[data-day]"); if (!option) return;
    dateFilter.day = option.dataset.day || ""; if (dayBtn) dayBtn.textContent = dateFilter.day ? `${Number(dateFilter.day)} 日` : "全部日"; closeDayPopover(); applyFilter();
  });
  document.addEventListener("click", (event) => { if (dayPopover && dayBtn && !dayPopover.contains(event.target) && !dayBtn.contains(event.target)) closeDayPopover(); });
  if (searchEl) {
    searchEl.addEventListener("input", applyFilter);
    searchEl.addEventListener("keydown", (event) => { if (event.key === "Escape") { searchEl.value = ""; applyFilter(); searchEl.blur(); } });
  }
  if (resetEl) resetEl.addEventListener("click", () => {
    if (searchEl) searchEl.value = ""; activeArea = "全部"; activeGroup = ""; activeType = "all"; dateMode = "updated"; activeSort = "default";
    dateFilter.year = ""; dateFilter.month = ""; dateFilter.day = "";
    if (typeEl) typeEl.value = "all"; if (typeModeEl) typeModeEl.value = "strict"; typeMode = "strict"; if (yearEl) yearEl.value = ""; if (monthEl) monthEl.value = ""; if (sortEl) sortEl.value = "default"; if (groupEl) groupEl.value = ""; if (dateModeEl) dateModeEl.value = "updated";
    closeDayPopover(); refreshYearOptions(); updateDateDays(); updateChips(); renderAreas();
  });
  if (latestEl) {
    const latestDoc = DATA.docs.slice().sort((a, b) => dateOf(b).localeCompare(dateOf(a)))[0];
    if (latestDoc) { latestEl.hidden = false; latestEl.href = docHref(latestDoc); latestEl.title = "打开最新一条：" + (latestDoc.title || dateOf(latestDoc)); }
  }

  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const todayDocs = DATA.docs.filter((doc) => dateOf(doc) === todayKey());
  if (todayBtn && todayDocs.length) {
    const names = todayDocs.map((doc) => doc.title);
    todayBtn.hidden = false; todayBtn.textContent = `今天更新：${names.slice(0, 2).join("、")}${names.length > 2 ? ` 等 ${names.length} 篇` : ""}`;
    todayBtn.addEventListener("click", () => { const today = todayKey(); dateFilter.year = today.slice(0, 4); dateFilter.month = today.slice(5, 7); dateFilter.day = today.slice(8, 10); if (yearEl) yearEl.value = dateFilter.year; if (monthEl) monthEl.value = dateFilter.month; updateDateDays(); if (searchEl) searchEl.value = ""; activeArea = "全部"; activeGroup = ""; activeType = "all"; if (typeEl) typeEl.value = "all"; if (groupEl) groupEl.value = ""; updateChips(); applyFilter(); });
  }
  refreshYearOptions(); updateDateDays(); updateChips();

  const enterAllView = (opts = {}) => {
    body.dataset.view = "all"; updateViewTabs();
    if (folderGridEl) folderGridEl.replaceChildren();
    if (folderLiveEl) folderLiveEl.textContent = "";
    renderAreas();
    document.title = `${DATA.name} · 全部文档`;
    if (opts.scroll !== false) scrollInstant(0);
  };
  const enterFolderView = (opts = {}) => {
    body.dataset.view = "folders"; updateViewTabs();
    const path = readFolderHash();
    renderFolder(path === null ? "" : path, { animate: opts.animate !== false, focus: Boolean(opts.focus), restore: opts.restore !== false });
  };

  window.addEventListener("hashchange", () => {
    if (body.dataset.view === "folders") folderScroll.set(currentFolderPath, window.scrollY);
    if (window.location.hash === "#all") enterAllView();
    else enterFolderView({ focus: true, restore: true });
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target && target.isContentEditable);
    if (event.key === "/" && !typing && body.dataset.view === "all" && !event.ctrlKey && !event.metaKey) { event.preventDefault(); searchEl?.focus(); searchEl?.select(); return; }
    if (event.key === "Escape" && body.dataset.view === "folders" && !typing) {
      const parts = currentFolderPath ? currentFolderPath.split("/") : []; if (!parts.length) return;
      event.preventDefault(); window.location.hash = folderDirHref(parts.slice(0, -1).join("/"));
    }
  });

  const backTop = document.querySelector(".back-top");
  if (backTop) {
    const onScroll = () => backTop.classList.toggle("show", window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" })); onScroll();
  }

  /* 启动：裸 index 默认文件夹根层；#all 才看全部 */
  if (window.location.hash === "#all") enterAllView({ scroll: false });
  else { body.dataset.view = "folders"; updateViewTabs(); renderFolder(readFolderHash() ?? "", { animate: false, restore: false }); }
})();
