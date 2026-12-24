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
  const toolbarEl = document.querySelector(".toolbar");
  const typeEl = document.getElementById("typeFilter");
  const groupEl = document.getElementById("groupJump");
  const sortEl = document.getElementById("sort");
  let resetEl = document.getElementById("resetFilters");
  const resultEl = document.getElementById("resultInfo");
  const todayBtn = document.getElementById("todayBanner");
  /* 日期控件：新模板里写死在 HTML 里；旧页面（答疑归档）没有，就由脚本自己造 */
  let dateModeEl = document.getElementById("filter-date-mode");
  let yearEl = document.getElementById("filter-year");
  let monthEl = document.getElementById("filter-month");
  let dayBtn = document.getElementById("filter-day");
  let dayPopover = document.getElementById("filter-day-popover");
  let dayGrid = document.getElementById("filter-day-grid");
  let yearListEl = document.getElementById("filter-year-options");
  let latestEl = document.getElementById("latestLink");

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

  const docCategory = (doc) => doc.categoryLabel || doc.category || "未分类";
  /* 有 area 的（专升本笔记）用顶层分类；没有的（答疑归档）退化成按 category 分组，
     仍保持「顶层分类 → 卡片」两层结构，只是不再多嵌一层小标题。 */
  const docArea = (doc) => doc.area || doc.category || "未分类";
  const docShort = (doc) => doc.short || docCategory(doc).split("——")[0];
  const docTag = (doc) => docArea(doc) + (doc.kind === "SQL" ? " · SQL" : "");
  const dateOf = (doc) => String(doc.updated || "").slice(0, 10);
  const createdOf = (doc) => String(doc.created || doc.updated || "").slice(0, 10);
  const hasArea = DATA.docs.some((doc) => Boolean(doc.area));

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
      [String(DATA.tree && Array.isArray(DATA.tree.folders) ? DATA.tree.folders.length : areaNames.length), DATA.areaPages ? "个文件夹" : "个分类"],
      [chars >= 10000 ? (chars / 10000).toFixed(1) + " 万" : String(chars), "总字数"],
      [DATA.generatedAt || "—", "最近构建"],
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
  let activeType = "all";      // all / 笔记 / SQL
  const dateFilter = { mode: "updated", year: "", month: "", day: "" };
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

  const matchesDate = (card) => dateMatches(dateFilter.mode === "created" ? card.dataset.created : card.dataset.updated);

  const matchesCard = (card) => {
    if (activeArea !== "全部" && card.dataset.area !== activeArea) return false;
    if (activeGroup && card.dataset.category !== activeGroup) return false;
    if (activeType !== "all" && card.dataset.kind !== activeType) return false;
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
    const created = createdOf(doc);
    const updated = dateOf(doc);

    card.dataset.area = area;
    card.dataset.category = category;
    card.dataset.kind = kind;
    card.dataset.created = created;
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
    // doc.asker：答疑归档里可选的“提问者”行
    const askerLine = doc.asker
      ? `<span class="card-asker">提问：${esc(doc.asker)}</span>`
      : "";
    // doc.append：可选的“追加记录”行（答疑归档跨天追问时由构建脚本写入）
    const appendLine = doc.append
      ? `<span class="card-append">↳ ${esc(doc.append)}</span>`
      : "";
    card.innerHTML = `
      <span class="card-tag">${esc(docTag(doc))}</span>
      ${askerLine}
      <h3>${esc(doc.title)}</h3>
      <p>${esc(doc.summary || "（暂无摘要）")}</p>
      ${appendLine}
      <span class="card-meta">
        <span>${words}</span>
        <span>创建 ${esc(created)}</span>
        <span>更新时间 ${esc(updated)}</span>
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
      resultEl.textContent = filtering ? `找到 ${visible} 篇` : `共 ${DATA.docs.length} 篇`;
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

  /* ---------- 年月日控件：模板自带就用模板的，没有就建一套 ----------
     答疑归档的 index.html 是另一套构建脚本生成的，里面没有日期控件；
     这里按同一套 class 追加，保证共享脚本一套代码服务两种页面。 */
  const ensureDateControls = () => {
    if (yearEl) return;
    if (!toolbarEl || !DATA.docs.length) return;

    const wrap = document.createElement("div");
    wrap.className = "date-filter";
    wrap.id = "dateFilter";
    wrap.innerHTML = [
      "<span>日期</span>",
      '<select id="filter-date-mode" aria-label="日期类型"><option value="updated">修改日期</option><option value="created">初始日期</option></select>',
      '<input id="filter-year" type="number" min="2000" max="2100" placeholder="年" aria-label="筛选年份" list="filter-year-options">',
      '<datalist id="filter-year-options"></datalist>',
      '<select id="filter-month" aria-label="筛选月份"><option value="">全部月</option>',
      Array.from({ length: 12 }, (_, i) => {
        const value = String(i + 1).padStart(2, "0");
        return `<option value="${value}">${i + 1} 月</option>`;
      }).join(""),
      "</select>",
      '<div class="day-picker">',
      '<button class="day-toggle" id="filter-day" type="button" aria-label="筛选日期" aria-expanded="false">全部日</button>',
      '<div class="day-popover" id="filter-day-popover" hidden><p class="day-popover-title">选日期</p><div class="day-grid" id="filter-day-grid"></div></div>',
      "</div>",
    ].join("");

    toolbarEl.insertBefore(wrap, chipsEl || null);
    dateModeEl = document.getElementById("filter-date-mode");
    yearEl = document.getElementById("filter-year");
    monthEl = document.getElementById("filter-month");
    dayBtn = document.getElementById("filter-day");
    dayPopover = document.getElementById("filter-day-popover");
    dayGrid = document.getElementById("filter-day-grid");
    yearListEl = document.getElementById("filter-year-options");
  };

  ensureDateControls();

  if (dateModeEl) {
    dateModeEl.addEventListener("change", () => {
      dateFilter.mode = dateModeEl.value === "created" ? "created" : "updated";
      dateFilter.year = "";
      dateFilter.month = "";
      dateFilter.day = "";
      if (yearEl) yearEl.value = "";
      if (monthEl) monthEl.value = "";
      updateDateDays();
      applyFilter();
    });
  }

  /* 类型筛选只有真的存在多种类型（如笔记 + SQL）时才有意义 */
  if (typeEl) {
    const box = typeEl.closest(".select-box") || typeEl;
    const kinds = new Set(DATA.docs.map((doc) => doc.kind || "").filter(Boolean));
    if (kinds.size < 2) box.style.display = "none";
  }

  /* 没有顶层分类（答疑归档）时，「跳到分组」和顶层筛选重复，藏掉 */
  if (groupEl && !hasArea) {
    const box = groupEl.closest(".select-box") || groupEl;
    box.style.display = "none";
  }

  /* ---------- 年 / 月 / 日筛选 ---------- */
  const yearOptions = [...new Set(
    DATA.docs.flatMap((doc) => [createdOf(doc).slice(0, 4), dateOf(doc).slice(0, 4)]).filter(Boolean)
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
        .map((doc) => dateFilter.mode === "created" ? createdOf(doc) : dateOf(doc))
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
  } else if (!latestEl && toolbarEl && latestDoc) {
    /* 旧模板（答疑归档）没有「最新归档」按钮，补一个，位置与新版一致 */
    latestEl = document.createElement("a");
    latestEl.className = "latest-link";
    latestEl.href = "view.html" +
      (DATA.buildId ? "?v=" + encodeURIComponent(DATA.buildId) : "") +
      "#doc=" + encodeURIComponent(latestDoc.slug);
    latestEl.textContent = "最新归档";
    latestEl.title = "打开最新一条：" + (latestDoc.title || latestDoc.updated || "");
    toolbarEl.appendChild(latestEl);
  }

  if (sortEl) {
    sortEl.addEventListener("change", () => {
      activeSort = sortEl.value;
      renderAreas();
    });
  }

  /* ---------- 重置筛选 ----------
     一次点击清空所有「筛选」，但不动阅读偏好（主题、字号、排序）。
     顺序不能变：清输入框 → 清状态 → 清控件 → 收日期面板 → 重建日期按钮 → 清 URL → 重渲染。 */
  const clearFilterParams = () => {
    try {
      const url = new URL(window.location.href);
      ["q", "area", "cat", "category", "folder", "group", "type", "kind", "date", "year", "month", "day"]
        .forEach((key) => url.searchParams.delete(key));
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (error) {
      /* file:// 下个别浏览器限制 replaceState，忽略即可 */
    }
  };

  const resetFilters = () => {
    /* 1. 清输入框 */
    if (searchEl) searchEl.value = "";

    /* 2. 清内存状态；activeSort 属于展示偏好，和主题/字号一样保留 */
    activeArea = "全部";
    activeGroup = "";
    activeType = "all";
    dateFilter.year = "";
    dateFilter.month = "";
    dateFilter.day = "";
    queryTerms = [];

    /* 3. 清控件显示 */
    if (typeEl) typeEl.value = "all";
    if (groupEl) groupEl.value = "";
    if (yearEl) yearEl.value = "";
    if (monthEl) monthEl.value = "";

    /* 4. 收日期面板 + 重建日期按钮（日按钮恢复「全部日」） */
    closeDayPopover();
    updateDateDays();

    /* 5. 清地址栏筛选参数：深链进入后重置，刷新不会把筛选带回来 */
    clearFilterParams();

    /* 6. chip 选中态 + 重新渲染（篇数与空状态在 applyFilter 里复原） */
    updateChips();
    renderAreas();
  };

  /* 旧模板（答疑归档）没有「重置筛选」按钮：补一个，和「最新归档」同一排 */
  if (!resetEl && toolbarEl && DATA.docs.length) {
    resetEl = document.createElement("button");
    resetEl.type = "button";
    resetEl.id = "resetFilters";
    resetEl.className = "reset-filters";
    resetEl.textContent = "重置筛选";
    toolbarEl.appendChild(resetEl);
  }

  if (resetEl) resetEl.addEventListener("click", resetFilters);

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
