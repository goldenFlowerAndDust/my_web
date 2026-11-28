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
  const dateEl = document.getElementById("dateFilter");
  const groupEl = document.getElementById("groupJump");
  const sortEl = document.getElementById("sort");
  const resetEl = document.getElementById("resetFilters");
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
  const docTag = (doc) => docArea(doc) + (doc.kind === "SQL" ? " · SQL" : "");
  const dateOf = (doc) => String(doc.updated || "").slice(0, 10);

  const todayKey = () => {
    const date = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  };

  const dayDiff = (value) => {
    const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
    if (!matched) return Infinity;
    const date = new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]));
    if (Number.isNaN(date.getTime())) return Infinity;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((today - date) / 86400000);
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
      [String(areaNames.length), "个分类"],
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
  let activeDate = "all";      // all / today / 7 / 30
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

  const matchesDate = (card) => {
    if (activeDate === "all") return true;
    const diff = dayDiff(card.dataset.updated);
    if (activeDate === "today") return diff === 0;
    if (activeDate === "7") return diff >= 0 && diff < 7;
    if (activeDate === "30") return diff >= 0 && diff < 30;
    return true;
  };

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
    card.innerHTML = `
      <span class="card-tag">${esc(docTag(doc))}</span>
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
        activeDate !== "all";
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

  if (dateEl) {
    dateEl.addEventListener("change", () => {
      activeDate = dateEl.value;
      applyFilter();
    });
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
      activeDate = "all";
      activeSort = "default";
      if (typeEl) typeEl.value = "all";
      if (dateEl) dateEl.value = "all";
      if (sortEl) sortEl.value = "default";
      if (groupEl) groupEl.value = "";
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
    if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey) {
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
      activeDate = "today";
      if (dateEl) dateEl.value = "today";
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
           index.html?type=sql&date=today  */
  const params = new URLSearchParams(window.location.search);
  if (searchEl && params.get("q")) searchEl.value = params.get("q");

  const paramType = (params.get("type") || "").toLocaleLowerCase("en-US");
  const canonicalType = paramType === "sql" ? "SQL" : paramType === "笔记" ? "笔记" : "all";
  if (typeEl && canonicalType !== "all") {
    activeType = canonicalType;
    typeEl.value = canonicalType;
  }

  const paramDate = params.get("date");
  if (dateEl && ["all", "today", "7", "30"].includes(paramDate)) {
    activeDate = paramDate;
    dateEl.value = paramDate;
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

  /* ---------- 启动 ---------- */
  renderAreas();

  /* ---------- 回到顶部 ---------- */
  if (backTop) {
    const onScroll = () => backTop.classList.toggle("show", window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    onScroll();
  }
})();
