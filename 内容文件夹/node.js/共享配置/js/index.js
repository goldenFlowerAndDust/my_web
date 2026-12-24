/* ==========================================================================
   DSH-woker · 目录页脚本
   读取 window.DSH_DOCS，渲染「顶层分类 → 内层文件夹 → 卡片」
   支持：区块筛选、分组跳转、类型/日期筛选、排序、字段查询
   ========================================================================== */
(() => {
  "use strict";

  const DATA = window.DSH_INDEX || window.DSH_DOCS;
  if (!DATA || !Array.isArray(DATA.docs)) {
    const empty = document.getElementById("empty");
    if (empty) {
      empty.classList.add("is-visible");
      empty.querySelector("strong").textContent = "清单还没生成";
      empty.querySelector("span").textContent =
        "在 DSH-woker/共享配置/tools 下双击「构建笔记.bat」，或运行 node build.mjs。";
    }
    return;
  }

  const root = document.documentElement;
  const groupsEl = document.getElementById("groups");
  const chipsEl = document.getElementById("chips");
  const searchEl = document.getElementById("q");
  const emptyEl = document.getElementById("empty");
  const themeBtn = document.getElementById("theme");
  const backTop = document.querySelector(".back-top");
  const typeEl = document.getElementById("typeFilter");
  const yearEl = document.getElementById("filter-year");
  const monthEl = document.getElementById("filter-month");
  const dayBtn = document.getElementById("filter-day");
  const dayPopover = document.getElementById("filter-day-popover");
  const dayGrid = document.getElementById("filter-day-grid");
  const yearListEl = document.getElementById("filter-year-options");
  const groupEl = document.getElementById("groupJump");
  const sortEl = document.getElementById("sort");
  const resetEl = document.getElementById("resetFilters");
  const latestEl = document.getElementById("latestLink");
  const resultEl = document.getElementById("resultInfo");
  const todayBtn = document.getElementById("todayBanner");

  /* ---------- 主题 ---------- */
  const store = {
    get(key) {
      try { return localStorage.getItem(key); } catch (e) { return null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); } catch (e) { /* file:// 下可能被禁用 */ }
    },
  };

  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    if (themeBtn) {
      themeBtn.textContent = theme === "dark" ? "☀" : "☾";
      themeBtn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
      themeBtn.setAttribute("aria-pressed", String(theme === "dark"));
    }
  };

  const savedTheme = store.get("dsh-notes-theme");
  if (savedTheme === "light" || savedTheme === "dark") {
    applyTheme(savedTheme);
  } else {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      store.set("dsh-notes-theme", next);
    });
  }

  /* ---------- 小工具 ---------- */
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));

  const docCategory = (doc) => doc.category || "未分类";
  const docArea = (doc) => doc.area || "未分类";
  const docShort = (doc) => doc.short || docCategory(doc).split("——")[0];
  const docTag = (doc) => docArea(doc);   // 文件类型改由 card-kind 徽标显示
  const dateOf = (doc) => String(doc.updated || "").slice(0, 10);

  const todayKey = () => {
    const date = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  };

  /* ---------- 统计 ---------- */
  const chars = DATA.docs.reduce((sum, doc) => sum + (doc.chars || 0), 0);
  const areaNames = [];
  DATA.docs.forEach((doc) => {
    const area = docArea(doc);
    if (!areaNames.includes(area)) areaNames.push(area);
  });

  const statsEl = document.getElementById("hero-stats");
  if (statsEl) {
    const items = [
      [String(DATA.docs.length), "篇笔记"],
      [String(areaNames.length), "个文件夹"],
      [chars >= 10000 ? (chars / 10000).toFixed(1) + " 万" : String(chars), "总字数"],
      [DATA.buildId || "—", "内容版本"],
    ];
    statsEl.innerHTML = items
      .map(([value, label]) => `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`)
      .join("");
  }

  const heroTitle = document.getElementById("hero-title");
  if (heroTitle && DATA.subjectName) heroTitle.textContent = DATA.subjectName;
  const heroDesc = document.getElementById("hero-desc");
  if (heroDesc && DATA.description) heroDesc.textContent = DATA.description;

  /* ---------- 状态 ---------- */
  let activeArea = "全部";     // 顶层分类
  let activeGroup = "";        // 内层文件夹（空 = 全部分组）
  let activeType = "all";
  let typeMode = "strict";            // strict=只显示该类型；group=显示含该类型的整组
  const typeModeEl = document.getElementById("typeMode");
  let typeGroupCategories = new Set();      // all / 笔记 / SQL
  const dateFilter = { year: "", month: "", day: "" };
  let activeSort = "default";  // default / updated / title
  let queryTerms = [];
  let areaNodes = [];

  /* ---------- 查询语法 ---------- */
  const FIELD_KEYS = new Set([
    "date", "cat", "category", "folder", "path", "source",
    "type", "kind", "title", "area",
  ]);

  const parseQuery = (raw) => {
    const text = String(raw || "").trim();
    if (!text) return [];

    const terms = [];
    const pattern = /(-)?(?:"([^"]*)"|'([^']*)'|(\S+))/g;
    let matched;
    while ((matched = pattern.exec(text))) {
      const negate = Boolean(matched[1]);
      let token = matched[2] ?? matched[3] ?? matched[4] ?? "";
      if (!token) continue;

      let field = null;
      const colon = token.indexOf(":");
      if (colon > 0) {
        const key = token.slice(0, colon).toLocaleLowerCase("en-US");
        if (FIELD_KEYS.has(key)) {
          field = key;
          token = token.slice(colon + 1);
        }
      }
      if (!token) continue;

      terms.push({
        negate,
        field,
        value: token.toLocaleLowerCase("zh-CN"),
      });
    }
    return terms;
  };

  const fieldValue = (card, field) => {
    let value = "";
    switch (field) {
      case "date": value = card.dataset.updated; break;
      case "cat":
      case "category":
      case "folder": value = card.dataset.category; break;
      case "area": value = card.dataset.area; break;
      case "path":
      case "source": value = card.dataset.path; break;
      case "type":
      case "kind": value = card.dataset.kind; break;
      case "title": value = card.dataset.title; break;
      default: value = card.dataset.search; break;
    }
    return String(value || "").toLocaleLowerCase("zh-CN");
  };

  const matchesQuery = (card) => {
    if (!queryTerms.length) return true;
    return queryTerms.every((term) => {
      const haystack = term.field ? fieldValue(card, term.field) : card.dataset.search;
      /* date: 后面写完整日期时按“等于”匹配，避免 2026-11-2 命中 2026-11-28 */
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

  const matchesDate = (card) => dateMatches(card.dataset.updated);

  const matchesCard = (card) => {
    if (activeArea !== "全部" && card.dataset.area !== activeArea) return false;
    if (activeGroup && card.dataset.category !== activeGroup) return false;
    if (activeType !== "all") {
      if (typeMode === "group") {
        if (!typeGroupCategories.has(card.dataset.category)) return false;
      } else if (card.dataset.kind !== activeType) return false;
    }
    if (!matchesDate(card)) return false;
    return matchesQuery(card);
  };

  /* ---------- 卡片 ---------- */
  const makeCard = (doc) => {
    const card = document.createElement("a");
    card.className = "card";
    const version = DATA.buildId ? "?v=" + encodeURIComponent(DATA.buildId) : "";
    card.href = "view.html" + version + "#doc=" + encodeURIComponent(doc.slug);

    const area = docArea(doc);
    const category = docCategory(doc);
    const kind = doc.kind || "";
    const updated = dateOf(doc);

    card.dataset.area = area;
    card.dataset.category = category;
    card.dataset.kind = kind;
    card.dataset.updated = updated;
    card.dataset.title = String(doc.title || "").toLocaleLowerCase("zh-CN");
    card.dataset.path = String(doc.source || "").toLocaleLowerCase("zh-CN");
    card.dataset.search = [
      doc.title,
      area,
      category,
      docShort(doc),
      kind,
      doc.summary,
      doc.slug,
      updated,
      doc.source,
      doc.headings,
    ]
      .join(" ")
      .toLocaleLowerCase("zh-CN");

    const words = doc.chars ? doc.chars + " 字" : "";
    // doc.append：可选的“追加记录”行（答疑归档跨天追问时由构建脚本写入）
    const appendLine = doc.append
      ? `<span class="card-append">↳ ${doc.append}</span>`
      : "";
    const kindClass = { "笔记": "note", "SQL": "sql", "JS": "js", "MJS": "mjs", "CJS": "cjs" }[kind] || "note";
    const kindBadge = kind
      ? `<span class="card-kind kind-${kindClass}">${esc(kind)}</span>`
      : "";
    card.innerHTML = `
      <span class="card-head">
        <span class="card-tag">${esc(docTag(doc))}</span>
        ${kindBadge}
      </span>
      <h3>${esc(doc.title)}</h3>
      <p>${esc(doc.summary || "（暂无摘要）")}</p>
      ${appendLine}
      <span class="card-meta">
        <span>${words}</span>
        <span>${esc(updated)}</span>
      </span>`;
    return card;
  };

  const sortDocs = (docs) => {
    if (activeSort === "updated") {
      return [...docs].sort((a, b) =>
        dateOf(b).localeCompare(dateOf(a)) || a.title.localeCompare(b.title, "zh-CN")
      );
    }
    if (activeSort === "title") {
      return [...docs].sort((a, b) => a.title.localeCompare(b.title, "zh-CN"));
    }
    return docs;
  };

  const makeGrid = (docs) => {
    const grid = document.createElement("div");
    grid.className = "grid";
    docs.forEach((doc) => grid.appendChild(makeCard(doc)));
    return grid;
  };

  /* ---------- 筛选 ---------- */
  const applyFilter = () => {
    queryTerms = parseQuery(searchEl ? searchEl.value : "");
    /* 包含组模式：先找出含该类型文件的分类，再显示这些分类的全部文件 */
    typeGroupCategories = new Set();
    if (activeType !== "all" && typeMode === "group") {
      areaNodes.forEach((areaEl) => {
        areaEl.querySelectorAll(".card").forEach((card) => {
          if (card.dataset.kind === activeType) typeGroupCategories.add(card.dataset.category);
        });
      });
    }
    let visible = 0;

    areaNodes.forEach((areaEl) => {
      let areaVisible = 0;

      areaEl.querySelectorAll(".card").forEach((card) => {
        const match = matchesCard(card);
        card.classList.toggle("is-hidden", !match);
        if (match) areaVisible += 1;
      });

      /* 内层文件夹里一张卡都不剩，就把这个小标题也藏掉 */
      areaEl.querySelectorAll(".group").forEach((group) => {
        const left = group.querySelectorAll(".card:not(.is-hidden)").length;
        group.classList.toggle("is-hidden", left === 0);
      });

      areaEl.classList.toggle("is-hidden", areaVisible === 0);
      visible += areaVisible;
    });

    if (resultEl) {
      const filtering =
        queryTerms.length > 0 ||
        activeArea !== "全部" ||
        Boolean(activeGroup) ||
        activeType !== "all" ||
        Boolean(dateFilter.year || dateFilter.month || dateFilter.day);
      const typeNote = activeType !== "all" && typeMode === "group" ? `（显示含 ${activeType} 的整组）` : "";
      resultEl.textContent = filtering ? `找到 ${visible} 篇${typeNote}` : `共 ${DATA.docs.length} 篇`;
    }

    if (emptyEl) emptyEl.classList.toggle("is-visible", visible === 0);
  };

  /* ---------- 渲染「顶层分类 → 内层文件夹」 ---------- */
  const buildGroupOptions = () => {
    if (!groupEl) return;
    const names = [];
    DATA.docs.forEach((doc) => {
      const name = docCategory(doc);
      if (!names.includes(name)) names.push(name);
    });

    groupEl.innerHTML = '<option value="">全部分组</option>' + names
      .map((name) => {
        const docs = DATA.docs.filter((doc) => docCategory(doc) === name);
        const label = docs.length ? docShort(docs[0]) : name;
        return `<option value="${esc(name)}">${esc(label)}（${docs.length} 篇）</option>`;
      })
      .join("");
    groupEl.value = activeGroup;
  };

  const updateChips = () => {
    if (!chipsEl) return;
    chipsEl.querySelectorAll(".chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", String(chip.dataset.area === activeArea));
    });
  };

  const renderAreas = () => {
    if (!groupsEl) return;
    areaNodes = [];
    groupsEl.innerHTML = "";

    const areaMap = new Map();
    DATA.docs.forEach((doc) => {
      const area = docArea(doc);
      const category = docCategory(doc);
      if (!areaMap.has(area)) areaMap.set(area, new Map());
      const groups = areaMap.get(area);
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(doc);
    });

    areaMap.forEach((groups, area) => {
      let total = 0;
      groups.forEach((docs) => { total += docs.length; });

      const section = document.createElement("section");
      section.className = "area";
      section.dataset.area = area;

      const head = document.createElement("div");
      head.className = "area-head";
      head.innerHTML = `<h2>${esc(area)}</h2><span class="group-count">${total} 篇</span><span class="area-line"></span>`;
      section.appendChild(head);

      const body = document.createElement("div");
      body.className = "area-body";

      /* 顶层文件夹里直接放文件（如 模块总览）：不重复加一层小标题 */
      groups.forEach((docs, category) => {
        const ordered = sortDocs(docs);

        if (category === area) {
          body.appendChild(makeGrid(ordered));
          return;
        }

        const group = document.createElement("section");
        group.className = "group";
        group.dataset.category = category;

        const groupHead = document.createElement("div");
        groupHead.className = "group-head";
        groupHead.innerHTML = `<h2>${esc(category)}</h2><span class="group-count">${docs.length} 篇</span><span class="group-line"></span>`;

        group.appendChild(groupHead);
        group.appendChild(makeGrid(ordered));
        body.appendChild(group);
      });

      section.appendChild(body);
      groupsEl.appendChild(section);
      areaNodes.push(section);
    });

    buildGroupOptions();
    applyFilter();
  };

  /* ---------- 顶部区块 chips ---------- */
  if (chipsEl) {
    ["全部", ...areaNames].forEach((name, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = name;
      chip.dataset.area = name;
      chip.setAttribute("aria-pressed", String(index === 0));
      chip.addEventListener("click", () => {
        activeArea = name;
        activeGroup = "";
        if (groupEl) groupEl.value = "";
        updateChips();
        applyFilter();
      });
      chipsEl.appendChild(chip);
    });
  }

  /* ---------- 内层分组跳转 ---------- */
  if (groupEl) {
    groupEl.addEventListener("change", () => {
      activeGroup = groupEl.value;
      if (activeGroup) {
        const found = DATA.docs.find((doc) => docCategory(doc) === activeGroup);
        if (found) activeArea = docArea(found);
      } else {
        activeArea = "全部";
      }
      updateChips();
      applyFilter();

      if (activeGroup) {
        const target = areaNodes
          .flatMap((areaEl) => Array.from(areaEl.querySelectorAll(".group")))
          .find((group) => group.dataset.category === activeGroup);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  /* ---------- 类型 / 日期 / 排序 ---------- */
  if (typeEl) {
    typeEl.addEventListener("change", () => {
      activeType = typeEl.value;
      applyFilter();
    });
  }
  if (typeModeEl) {
    typeModeEl.addEventListener("change", () => {
      typeMode = typeModeEl.value === "group" ? "group" : "strict";
      applyFilter();
    });
  }

  /* ---------- 年 / 月 / 日筛选 ---------- */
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
    applyFilter();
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
      applyFilter();
    });
  }

  document.addEventListener("click", (event) => {
    if (dayPopover && dayBtn && !dayPickerContains(event.target)) closeDayPopover();
  });

  function dayPickerContains(target) {
    if (!dayPopover || !dayBtn) return false;
    return dayPopover.contains(target) || dayBtn.contains(target);
  }

  updateDateDays();

  /* ---------- 最新归档 ---------- */
  const latestDoc = DATA.docs
    .slice()
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)))[0];

  if (latestEl && latestDoc) {
    latestEl.hidden = false;
    latestEl.href = "view.html" +
      (DATA.buildId ? "?v=" + encodeURIComponent(DATA.buildId) : "") +
      "#doc=" + encodeURIComponent(latestDoc.slug);
    latestEl.title = "打开最新一条：" + (latestDoc.title || latestDoc.updated || "");
  }

  if (sortEl) {
    sortEl.addEventListener("change", () => {
      activeSort = sortEl.value;
      renderAreas();
    });
  }

  if (resetEl) {
    resetEl.addEventListener("click", () => {
      if (searchEl) searchEl.value = "";
      activeArea = "全部";
      activeGroup = "";
      activeType = "all";
      dateFilter.year = "";
      dateFilter.month = "";
      dateFilter.day = "";
      activeSort = "default";
      if (typeEl) typeEl.value = "all";
      if (yearEl) yearEl.value = "";
      if (monthEl) monthEl.value = "";
      if (sortEl) sortEl.value = "default";
      if (groupEl) groupEl.value = "";
      closeDayPopover();
      updateDateDays();
      updateChips();
      renderAreas();
    });
  }

  /* ---------- 搜索 ---------- */
  if (searchEl) {
    searchEl.addEventListener("input", applyFilter);
    searchEl.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        searchEl.value = "";
        applyFilter();
        searchEl.blur();
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target && target.isContentEditable);
    if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey &&
        document.body.dataset.view !== "folders") {
      event.preventDefault();
      if (searchEl) {
        searchEl.focus();
        searchEl.select();
      }
    }
  });

  /* ---------- 今天更新快捷入口 ---------- */
  const todayDocs = DATA.docs.filter((doc) => dateOf(doc) === todayKey());
  if (todayBtn && todayDocs.length) {
    const names = todayDocs.map((doc) => doc.title);
    const label = names.slice(0, 2).join("、") + (names.length > 2 ? ` 等 ${names.length} 篇` : "");
    todayBtn.hidden = false;
    todayBtn.textContent = `今天更新：${label}`;
    todayBtn.addEventListener("click", () => {
      const today = todayKey();
      dateFilter.year = today.slice(0, 4);
      dateFilter.month = today.slice(5, 7);
      dateFilter.day = today.slice(8, 10);
      if (yearEl) yearEl.value = dateFilter.year;
      if (monthEl) monthEl.value = dateFilter.month;
      updateDateDays();
      activeType = "all";
      if (typeEl) typeEl.value = "all";
      if (searchEl) searchEl.value = "";
      activeArea = "全部";
      activeGroup = "";
      if (groupEl) groupEl.value = "";
      updateChips();
      applyFilter();
      if (groupsEl) groupsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /* ---------- 从网址读取查询参数（可收藏的查询） ----------
     例如：index.html?q=2026-11-28
           index.html?group=第十二节课——完整项目
           index.html?type=sql&date=today
           index.html?year=2026&month=11&day=28  */
  const params = new URLSearchParams(window.location.search);
  if (searchEl && params.get("q")) searchEl.value = params.get("q");

  const paramType = (params.get("type") || "").toLocaleLowerCase("en-US");
  const canonicalType = paramType === "sql" ? "SQL" : paramType === "笔记" ? "笔记" : "all";
  if (typeEl && canonicalType !== "all") {
    activeType = canonicalType;
    typeEl.value = canonicalType;
  }

  const paramDate = params.get("date");
  let dateValue = "";
  let requestedDay = "";
  if (paramDate === "today") dateValue = todayKey();
  else if (/^\d{4}-\d{2}-\d{2}$/.test(paramDate || "")) dateValue = paramDate;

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

  /* 网址里明确指定的日期，即使当天没有归档也保留，让结果明确显示 0 篇 */
  if (requestedDay) {
    dateFilter.day = requestedDay;
    if (dayBtn) dayBtn.textContent = `${Number(requestedDay)} 日`;
  }

  const paramSort = params.get("sort");
  if (sortEl && ["default", "updated", "title"].includes(paramSort)) {
    activeSort = paramSort;
    sortEl.value = paramSort;
  }

  const paramArea = params.get("area");
  if (paramArea && (paramArea === "全部" || areaNames.includes(paramArea))) {
    activeArea = paramArea;
  }

  const paramGroup = params.get("group");
  if (paramGroup) {
    const found = DATA.docs.find((doc) =>
      docCategory(doc) === paramGroup || docShort(doc) === paramGroup
    );
    if (found) {
      activeGroup = docCategory(found);
      activeArea = docArea(found);
    }
  }
  updateChips();

  /* ---------- 文件夹视图：从 DATA.tree 逐层进入 ---------- */
  const folderViewEl = document.getElementById("folderView");
  const folderGridEl = document.getElementById("folderGrid");
  const folderCrumbEl = document.getElementById("folderBreadcrumb");
  const folderUpEl = document.getElementById("folderUp");
  const folderTitleEl = document.getElementById("folderTitle");
  const folderInfoEl = document.getElementById("folderInfo");
  const tabFoldersEl = document.getElementById("tabFolders");
  const tabAllEl = document.getElementById("tabAll");
  const LEGACY_QUERY_KEYS = ["q", "group", "area", "type", "date", "year", "month", "day", "sort"];
  const hasLegacyQuery = LEGACY_QUERY_KEYS.some((key) => params.has(key));
  const folderRoot = DATA.tree && typeof DATA.tree === "object"
    ? DATA.tree
    : { name: "", path: "", folders: [], docs: DATA.docs.map((_, i) => i) };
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
    if (folderUpEl) {
      if (names.length) {
        folderUpEl.hidden = false;
        folderUpEl.href = folderDirHref(names.slice(0, -1).join("/"));
      } else {
        folderUpEl.hidden = true;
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
      const card = makeCard(doc);
      const target = new URLSearchParams();
      if (DATA.buildId) target.set("v", DATA.buildId);
      target.set("from", currentFolderPath);
      card.href = "view.html?" + target.toString() + "#doc=" + encodeURIComponent(doc.slug);
      nodes.push(card);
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
    renderAreas();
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
    areaNodes = [];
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
      enterAllView({ scroll: false });
      const previous = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, 0);
      document.documentElement.style.scrollBehavior = previous;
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

  /* ---------- 回到顶部 ---------- */
  if (backTop) {
    const onScroll = () => backTop.classList.toggle("show", window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    onScroll();
  }
})();
