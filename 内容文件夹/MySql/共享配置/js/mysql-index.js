/* MySQL 笔记目录页：顶层分类 → 内层文件夹 → 卡片 */
(() => {
  "use strict";

  const DATA = window.MYSQL_INDEX;
  if (!DATA || !Array.isArray(DATA.docs)) {
    const empty = document.getElementById("empty");
    if (empty) {
      empty.classList.add("is-visible");
      empty.textContent = "索引没加载成功：请重新运行构建脚本。";
    }
    return;
  }

  const groupsEl = document.getElementById("groups");
  const chipsEl = document.getElementById("chips");
  const searchEl = document.getElementById("q");
  const emptyEl = document.getElementById("empty");
  const resultEl = document.getElementById("resultInfo");
  const yearEl = document.getElementById("filter-year");
  const monthEl = document.getElementById("filter-month");
  const dayBtn = document.getElementById("filter-day");
  const dayPopover = document.getElementById("filter-day-popover");
  const dayGrid = document.getElementById("filter-day-grid");
  const yearListEl = document.getElementById("filter-year-options");
  const latestEl = document.getElementById("latestLink");
  const resetEl = document.getElementById("resetFilters");
  const modeEl = document.getElementById("date-mode");

  let activeArea = "全部";
  let dateMode = "created";
  const dateFilter = { year: "", month: "", day: "" };

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));

  /* 双时间：初始日期用 createdAt，修改日期用 updatedAt；两者都有时按模式取 */
  const dateOf = (doc) => String(
    dateMode === "updated"
      ? (doc.updated || doc.created || "")
      : (doc.created || doc.updated || "")
  ).slice(0, 10);
  const version = DATA.buildId ? "?v=" + encodeURIComponent(DATA.buildId) : "";
  const viewHref = (slug) => "view.html" + version + "#doc=" + encodeURIComponent(slug);

  const dateMatches = (value) => {
    const s = String(value || "");
    if (dateFilter.year && s.slice(0, 4) !== dateFilter.year) return false;
    if (dateFilter.month && s.slice(5, 7) !== dateFilter.month) return false;
    if (dateFilter.day && s.slice(8, 10) !== dateFilter.day) return false;
    return true;
  };

  const areas = ["全部", ...new Set(DATA.docs.map((doc) => doc.area).filter(Boolean))];

  if (chipsEl) {
    areas.forEach((name, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = name;
      chip.dataset.area = name;
      chip.setAttribute("aria-pressed", String(index === 0));
      chip.addEventListener("click", () => {
        activeArea = name;
        render();
      });
      chipsEl.appendChild(chip);
    });
  }

  /* ---------- 年 / 月 / 日 ---------- */
  const yearOptions = [...new Set(
    DATA.docs.map((doc) => dateOf(doc).slice(0, 4)).filter(Boolean)
  )].sort().reverse();

  if (yearListEl) {
    yearListEl.innerHTML = yearOptions
      .map((year) => `<option value="${esc(year)}"></option>`)
      .join("");
  }

  const closeDayPopover = () => {
    if (!dayPopover || !dayBtn) return;
    dayPopover.hidden = true;
    dayBtn.setAttribute("aria-expanded", "false");
  };

  const updateDateDays = () => {
    if (!dayGrid || !dayBtn) return;

    const year = String(yearEl?.value || "").trim();
    const month = String(monthEl?.value || "");
    dateFilter.year = year;
    dateFilter.month = month;

    const days = [...new Set(
      DATA.docs
        .map((doc) => dateOf(doc))
        .filter((date) => date && (!year || date.slice(0, 4) === year) && (!month || date.slice(5, 7) === month))
        .map((date) => date.slice(8, 10))
    )].sort();

    if (!days.includes(dateFilter.day)) dateFilter.day = "";

    const cells = ['<button type="button" class="day-option day-all" data-day="">全部日</button>'];
    for (let i = 0; i < days.length; i += 2) {
      const left = days[i];
      const right = days[i + 1];
      cells.push(`<button type="button" class="day-option" data-day="${left}">${Number(left)}</button>`);
      cells.push(right
        ? `<button type="button" class="day-option" data-day="${right}">${Number(right)}</button>`
        : "<span></span>");
    }
    dayGrid.innerHTML = cells.join("");
    dayBtn.textContent = dateFilter.day ? `${Number(dateFilter.day)} 日` : "全部日";
  };

  const syncDateFilter = () => {
    dateFilter.year = String(yearEl?.value || "").trim();
    dateFilter.month = String(monthEl?.value || "");
    render();
  };

  if (yearEl) {
    yearEl.addEventListener("change", () => {
      updateDateDays();
      syncDateFilter();
    });
  }

  if (monthEl) {
    monthEl.addEventListener("change", () => {
      updateDateDays();
      syncDateFilter();
    });
  }

  if (modeEl) {
    modeEl.addEventListener("change", () => {
      dateMode = modeEl.value === "updated" ? "updated" : "created";
      updateDateDays();
      render();
    });
  }

  if (dayBtn && dayPopover) {
    dayBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (dayPopover.hidden) updateDateDays();
      dayPopover.hidden = !dayPopover.hidden;
      dayBtn.setAttribute("aria-expanded", String(!dayPopover.hidden));
    });
  }

  if (dayPopover) {
    dayPopover.addEventListener("click", (event) => {
      const option = event.target.closest("button[data-day]");
      if (!option) return;
      dateFilter.day = option.dataset.day || "";
      dayBtn.textContent = dateFilter.day ? `${Number(dateFilter.day)} 日` : "全部日";
      closeDayPopover();
      render();
    });
  }

  document.addEventListener("click", (event) => {
    if (!dayPopover || !dayBtn) return;
    if (!dayPopover.contains(event.target) && !dayBtn.contains(event.target)) closeDayPopover();
  });

  updateDateDays();

  /* ---------- 最新归档 ---------- */
  const latestDoc = DATA.docs.slice().sort((a, b) => dateOf(b).localeCompare(dateOf(a)))[0];
  if (latestEl && latestDoc) {
    latestEl.hidden = false;
    latestEl.href = viewHref(latestDoc.slug);
    latestEl.title = "打开最新一条：" + (latestDoc.title || latestDoc.updated || "");
  }

  /* ---------- 三层渲染 ---------- */
  const makeCard = (doc, href) => {
    const card = document.createElement("a");
    card.className = "card";
    card.href = href || viewHref(doc.slug);
    const createdAt = String(doc.created || "").slice(0, 10);
    const updatedAt = String(doc.updated || "").slice(0, 10);
    const changed = createdAt && updatedAt && createdAt !== updatedAt;
    card.innerHTML =
      '<span class="card-tag">' + esc(doc.area) + '</span>' +
      '<h3>' + esc(doc.title) + '</h3>' +
      '<p>' + esc(doc.summary) + '</p>' +
      '<span class="card-meta"><span>' + esc(doc.source) + '</span><span>' + doc.lines + ' 行</span></span>' +
      '<span class="card-meta card-dates"><span>创建 ' + esc(createdAt || "—") + '</span>' +
      (changed ? '<span class="is-updated">更新 ' + esc(updatedAt) + '</span>' : '') + '</span>';
    return card;
  };
  const makeGrid = (list, hrefFor) => {
    const grid = document.createElement("div");
    grid.className = "grid";
    list.forEach((doc) => grid.appendChild(makeCard(doc, hrefFor ? hrefFor(doc) : undefined)));
    return grid;
  };

  const render = () => {
    if (chipsEl) {
      chipsEl.querySelectorAll(".chip").forEach((chip) => {
        chip.setAttribute("aria-pressed", String(chip.dataset.area === activeArea));
      });
    }

    const query = String(searchEl?.value || "").trim().toLowerCase();
    const visible = DATA.docs.filter((doc) => {
      if (activeArea !== "全部" && doc.area !== activeArea) return false;
      if (!dateMatches(dateOf(doc))) return false;
      if (!query) return true;
      return [doc.title, doc.source, doc.area, doc.category, doc.summary]
        .join(" ").toLowerCase().includes(query);
    });

    if (groupsEl) groupsEl.innerHTML = "";
    const areaMap = new Map();
    visible.forEach((doc) => {
      const area = doc.area || "其他";
      const category = doc.category || area;
      if (!areaMap.has(area)) areaMap.set(area, new Map());
      const categories = areaMap.get(area);
      if (!categories.has(category)) categories.set(category, []);
      categories.get(category).push(doc);
    });

    areaMap.forEach((categories, area) => {
      if (!groupsEl) return;

      const section = document.createElement("section");
      section.className = "area";
      const areaTotal = DATA.docs.filter((doc) => doc.area === area).length;
      section.innerHTML =
        '<div class="area-head"><h2>' + esc(area) + '</h2>' +
        '<span class="area-count">' + areaTotal + ' 篇</span></div>';

      const body = document.createElement("div");
      body.className = "area-body";

      categories.forEach((list, category) => {
        if (area === category) {
          body.appendChild(makeGrid(list));
          return;
        }

        const group = document.createElement("section");
        group.className = "group";
        const categoryTotal = DATA.docs.filter((doc) => doc.area === area && doc.category === category).length;
        group.innerHTML =
          '<div class="group-head"><h2>' + esc(category) + '</h2>' +
          '<span class="group-count">' + categoryTotal + ' 篇</span>' +
          '<span class="group-line"></span></div>';

        group.append(makeGrid(list));
        body.appendChild(group);
      });

      section.appendChild(body);
      groupsEl.appendChild(section);
    });

    if (emptyEl) emptyEl.classList.toggle("is-visible", visible.length === 0);

    if (resultEl) {
      const filtering = query || activeArea !== "全部" || Boolean(dateFilter.year || dateFilter.month || dateFilter.day);
      resultEl.textContent = filtering ? `找到 ${visible.length} 篇` : `共 ${DATA.docs.length} 篇`;
    }
  };

  if (searchEl) searchEl.addEventListener("input", render);

  if (resetEl) {
    resetEl.addEventListener("click", () => {
      if (searchEl) searchEl.value = "";
      activeArea = "全部";
      dateFilter.year = "";
      dateFilter.month = "";
      dateFilter.day = "";
      if (yearEl) yearEl.value = "";
      if (monthEl) monthEl.value = "";
      closeDayPopover();
      updateDateDays();
      try {
        /* 裸 index 现在是文件夹视图；重置筛选后仍留在旧的「全部文档」视图 */
        history.replaceState(null, "", location.pathname + "#all");
      } catch (e) { /* file:// 下浏览器可能限制，不影响筛选重置 */ }
      render();
    });
  }

  document.addEventListener("keydown", (event) => {
    if (document.body.dataset.view === "folders") return;
    if (event.key === "/" && document.activeElement !== searchEl) {
      event.preventDefault();
      searchEl?.focus();
    }
  });

  /* ---------- 网址参数 ---------- */
  const params = new URLSearchParams(location.search);
  if (searchEl && params.get("q")) searchEl.value = params.get("q");

  const paramArea = params.get("area");
  if (paramArea && (paramArea === "全部" || areas.includes(paramArea))) activeArea = paramArea;

  const paramDate = params.get("date");
  let dateValue = "";
  let requestedDay = "";
  if (paramDate === "today") {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    dateValue = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(paramDate || "")) {
    dateValue = paramDate;
  }

  if (dateValue) {
    dateFilter.year = dateValue.slice(0, 4);
    dateFilter.month = dateValue.slice(5, 7);
    dateFilter.day = dateValue.slice(8, 10);
    requestedDay = dateFilter.day;
    if (yearEl) yearEl.value = dateFilter.year;
    if (monthEl) monthEl.value = dateFilter.month;
  }

  const paramYear = String(params.get("year") || "").trim();
  if (/^\d{4}$/.test(paramYear)) {
    dateFilter.year = paramYear;
    if (yearEl) yearEl.value = paramYear;
  }

  const paramMonth = Number(params.get("month") || 0);
  if (Number.isInteger(paramMonth) && paramMonth >= 1 && paramMonth <= 12) {
    dateFilter.month = String(paramMonth).padStart(2, "0");
    if (monthEl) monthEl.value = dateFilter.month;
  }

  const paramDay = Number(params.get("day") || 0);
  if (Number.isInteger(paramDay) && paramDay >= 1 && paramDay <= 31) {
    dateFilter.day = String(paramDay).padStart(2, "0");
    requestedDay = dateFilter.day;
  }

  updateDateDays();
  if (requestedDay) {
    dateFilter.day = requestedDay;
    if (dayBtn) dayBtn.textContent = `${Number(requestedDay)} 日`;
  }

  /* ---------- 文件夹视图：按 DATA.tree 逐层进入（#dir= 路由） ---------- */
  const folderGridEl = document.getElementById("folderGrid");
  const folderCrumbEl = document.getElementById("folderBreadcrumb");
  const folderUpEl = document.getElementById("folderUp");
  const folderTitleEl = document.getElementById("folderTitle");
  const folderInfoEl = document.getElementById("folderInfo");
  const folderLiveEl = document.getElementById("folderLive");
  const tabFoldersEl = document.getElementById("tabFolders");
  const tabAllEl = document.getElementById("tabAll");
  /* 旧筛选参数（v 只是缓存参数，单独出现不触发旧视图）；旧「全部文档」排序不动 */
  const LEGACY_QUERY_KEYS = ["q", "area", "date", "year", "month", "day"];
  const hasLegacyQuery = LEGACY_QUERY_KEYS.some((key) => params.has(key));
  const folderRoot = DATA.tree && typeof DATA.tree === "object"
    ? DATA.tree
    : { name: "", path: "", folders: [], docs: DATA.docs.map((_, index) => index) };
  const folderNodes = new Map();
  const indexFolderTree = (node) => {
    folderNodes.set(node.path, node);
    (node.folders || []).forEach(indexFolderTree);
  };
  indexFolderTree(folderRoot);
  let currentFolderPath = "";
  const folderScroll = new Map();

  const folderDirHref = (p) => "#dir=" + encodeURIComponent(p);
  const readFolderHash = () => {
    const hash = window.location.hash || "";
    if (hash === "#all" || hasLegacyQuery) return null;
    if (!hash.startsWith("#dir=")) return "";
    try {
      return decodeURIComponent(hash.slice(5)).replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    } catch (error) {
      return "";
    }
  };
  const folderStats = (node) => {
    let folders = (node.folders || []).length;
    let docs = (node.docs || []).length;
    (node.folders || []).forEach((child) => {
      const count = folderStats(child);
      folders += count.folders;
      docs += count.docs;
    });
    return { folders, docs };
  };
  const updateViewTabs = () => {
    const folderMode = document.body.dataset.view === "folders";
    if (tabFoldersEl) {
      if (folderMode) tabFoldersEl.setAttribute("aria-current", "page");
      else tabFoldersEl.removeAttribute("aria-current");
    }
    if (tabAllEl) {
      if (folderMode) tabAllEl.removeAttribute("aria-current");
      else tabAllEl.setAttribute("aria-current", "page");
    }
  };
  /* 从文件夹进阅读页：带 from=<当前层完整路径>；根层直接文件时 from 为空字符串也必须可识别 */
  const folderViewHref = (doc, folderPath) => {
    const target = new URLSearchParams();
    if (DATA.buildId) target.set("v", DATA.buildId);
    target.set("from", folderPath);
    return "view.html?" + target.toString() + "#doc=" + encodeURIComponent(doc.slug);
  };
  const renderFolder = (path, opts = {}) => {
    if (!folderGridEl) return;
    let node = folderNodes.get(path) || null;
    let missing = false;
    if (!node) { node = folderRoot; path = ""; missing = true; }
    currentFolderPath = node.path || "";
    const names = currentFolderPath ? currentFolderPath.split("/") : [];
    const crumbs = ['<a href="#dir=">根目录</a>'];
    let accumulated = "";
    names.forEach((name, index) => {
      accumulated += (index ? "/" : "") + name;
      crumbs.push('<span class="folder-crumb-sep" aria-hidden="true">/</span>');
      if (index === names.length - 1) {
        crumbs.push(`<span class="folder-crumb-current" aria-current="page">${esc(name)}</span>`);
      } else {
        crumbs.push(`<a href="${folderDirHref(accumulated)}">${esc(name)}</a>`);
      }
    });
    if (folderCrumbEl) folderCrumbEl.innerHTML = crumbs.join("");
    if (folderTitleEl) folderTitleEl.textContent = names.length ? names[names.length - 1] : "根目录";
    const counts = folderStats(node);
    if (folderInfoEl) {
      folderInfoEl.textContent = missing
        ? "找不到该文件夹，已回到根目录"
        : `${(node.folders || []).length} 个文件夹 · ${counts.docs} 篇文档`;
    }
    if (folderLiveEl) {
      folderLiveEl.textContent = missing
        ? "找不到该文件夹，已回到根目录。"
        : `已进入${names.length ? "文件夹 " + currentFolderPath : "根目录"}，${(node.folders || []).length} 个文件夹，${counts.docs} 篇文档。`;
    }
    if (folderUpEl) {
      if (names.length) {
        folderUpEl.hidden = false;
        folderUpEl.href = folderDirHref(names.slice(0, -1).join("/"));
      } else {
        folderUpEl.hidden = true;
        folderUpEl.setAttribute("href", "#dir=");
      }
    }
    const nodes = [];
    (node.folders || []).forEach((child) => {
      const card = document.createElement("a");
      card.className = "folder-card";
      card.href = folderDirHref(child.path);
      card.setAttribute("aria-label", "打开文件夹：" + child.name);
      card.innerHTML = `<span class="folder-icon" aria-hidden="true"></span><span class="folder-name">${esc(child.name)}</span>`;
      nodes.push(card);
    });
    (node.docs || []).forEach((index) => {
      const doc = DATA.docs[index];
      if (!doc) return;
      nodes.push(makeCard(doc, folderViewHref(doc, currentFolderPath)));
    });
    folderGridEl.replaceChildren(...nodes);
    folderGridEl.classList.remove("folder-enter");
    if (opts.animate !== false &&
        (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      void folderGridEl.offsetWidth;
      folderGridEl.classList.add("folder-enter");
    }
    if (opts.focus && folderTitleEl) {
      try { folderTitleEl.focus({ preventScroll: true }); } catch (error) { folderTitleEl.focus(); }
    }
    if (opts.restore) {
      const top = folderScroll.get(currentFolderPath) || 0;
      window.requestAnimationFrame(() => {
        const previous = document.documentElement.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = "auto";
        window.scrollTo(0, top);
        document.documentElement.style.scrollBehavior = previous;
      });
    }
  };
  const enterAllView = (opts = {}) => {
    document.body.dataset.view = "all";
    updateViewTabs();
    if (folderGridEl) folderGridEl.replaceChildren();
    render();
    if (opts.scroll !== false) {
      const previous = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, 0);
      document.documentElement.style.scrollBehavior = previous;
    }
  };
  const enterFolderView = (opts = {}) => {
    const path = readFolderHash();
    document.body.dataset.view = "folders";
    updateViewTabs();
    if (groupsEl) groupsEl.innerHTML = "";
    renderFolder(path === null ? "" : path, {
      animate: opts.animate !== false,
      focus: Boolean(opts.focus),
      restore: opts.restore !== false,
    });
  };
  window.addEventListener("hashchange", () => {
    if (hasLegacyQuery) return;
    if (document.body.dataset.view === "folders") folderScroll.set(currentFolderPath, window.scrollY);
    if (window.location.hash === "#all") {
      enterAllView();
    } else {
      enterFolderView({ focus: true, restore: true });
    }
  });
  document.addEventListener("keydown", (event) => {
    if (document.body.dataset.view !== "folders" || event.key !== "Escape") return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
        (target && target.isContentEditable)) return;
    const parts = currentFolderPath ? currentFolderPath.split("/") : [];
    if (!parts.length) return;
    event.preventDefault();
    window.location.hash = folderDirHref(parts.slice(0, -1).join("/"));
  });

  /* ---------- 启动 ---------- */
  if (hasLegacyQuery || window.location.hash === "#all") {
    document.body.dataset.view = "all";
    enterAllView({ scroll: false });
  } else {
    document.body.dataset.view = "folders";
    enterFolderView({ animate: false, restore: false });
  }
})();
