/* ==========================================================================
   DSH-woker · 目录页脚本
   读取 window.DSH_INDEX，渲染分组卡片、分类筛选、全文搜索。
   支持两种数据：
   - 有 doc.area：顶层分类（area）→ 内层分组（category）→ 卡片
   - 没有 doc.area：保持原来的 category 单层分组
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

  const hasArea = DATA.docs.some((doc) => Boolean(doc.area));
  const areaOf = (doc) => String(doc.area || doc.category || "未分类");
  const groupOf = (doc) => String(doc.category || doc.area || "未分类");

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

  /* ---------- 统计 ---------- */
  const chars = DATA.docs.reduce((sum, doc) => sum + (doc.chars || 0), 0);
  const categories = [];
  DATA.docs.forEach((doc) => {
    const name = hasArea ? areaOf(doc) : groupOf(doc);
    if (!categories.includes(name)) categories.push(name);
  });

  const statsEl = document.getElementById("hero-stats");
  if (statsEl) {
    const items = [
      [String(DATA.docs.length), "篇笔记"],
      [String(categories.length), hasArea ? "个年份" : "个分类"],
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

  /* ---------- 卡片 ---------- */
  const makeCard = (doc) => {
    const card = document.createElement("a");
    card.className = "card";
    card.href = "view.html#doc=" + encodeURIComponent(doc.slug);
    card.dataset.date = doc.updated || "";
    card.dataset.search = [doc.title, doc.area, doc.category, doc.summary, doc.slug]
      .join(" ")
      .toLocaleLowerCase("zh-CN");

    const words = doc.chars ? doc.chars + " 字" : "";
    const askerLine = doc.asker
      ? `<span class="card-asker">提问：${doc.asker}</span>`
      : "";
    const appendLine = doc.append
      ? `<span class="card-append">↳ ${doc.append}</span>`
      : "";
    card.innerHTML = `
      <span class="card-tag">${doc.category || "未分类"}</span>
      ${askerLine}
      <h3>${doc.title}</h3>
      <p>${doc.summary || "（暂无摘要）"}</p>
      ${appendLine}
      <span class="card-meta">
        <span>${words}</span>
        <span>${doc.updated || ""}</span>
      </span>`;
    return card;
  };

  const makeGroup = (name, docs) => {
    const section = document.createElement("section");
    section.className = "group";
    section.dataset.category = name;

    const head = document.createElement("div");
    head.className = "group-head";
    head.innerHTML = `<h2>${name}</h2><span class="group-count">${docs.length} 篇</span><span class="group-line"></span>`;

    const grid = document.createElement("div");
    grid.className = "grid";
    docs.forEach((doc) => grid.appendChild(makeCard(doc)));

    section.append(head, grid);
    return section;
  };

  /* ---------- 分组渲染 ---------- */
  const areaNodes = [];

  if (hasArea) {
    const areaMap = new Map();
    DATA.docs.forEach((doc) => {
      const name = areaOf(doc);
      if (!areaMap.has(name)) areaMap.set(name, []);
      areaMap.get(name).push(doc);
    });

    areaMap.forEach((docs, name) => {
      const section = document.createElement("section");
      section.className = "area";
      section.dataset.area = name;

      const head = document.createElement("div");
      head.className = "area-head";
      head.innerHTML = `<h2>${name}</h2><span class="group-count">${docs.length} 篇</span><span class="group-line"></span>`;

      const body = document.createElement("div");
      body.className = "area-body";

      const groupMap = new Map();
      docs.forEach((doc) => {
        const group = groupOf(doc);
        if (!groupMap.has(group)) groupMap.set(group, []);
        groupMap.get(group).push(doc);
      });
      groupMap.forEach((groupDocs, groupName) => {
        body.appendChild(makeGroup(groupName, groupDocs));
      });

      section.append(head, body);
      groupsEl.appendChild(section);
      areaNodes.push(section);
    });
  } else {
    const groupMap = new Map();
    DATA.docs.forEach((doc) => {
      const name = groupOf(doc);
      if (!groupMap.has(name)) groupMap.set(name, []);
      groupMap.get(name).push(doc);
    });
    groupMap.forEach((docs, name) => {
      groupsEl.appendChild(makeGroup(name, docs));
    });
  }

  /* ---------- 分类筛选 ---------- */
  let activeCategory = "全部";
  const dateFilter = { year: "", month: "", day: "" };

  const dateMatches = (date) => {
    const s = String(date || "");
    if (dateFilter.year && s.slice(0, 4) !== dateFilter.year) return false;
    if (dateFilter.month && s.slice(5, 7) !== dateFilter.month) return false;
    if (dateFilter.day && s.slice(8, 10) !== dateFilter.day) return false;
    return true;
  };

  const applyFilter = () => {
    const query = (searchEl ? searchEl.value : "").trim().toLocaleLowerCase("zh-CN");
    let visible = 0;

    if (hasArea) {
      areaNodes.forEach((area) => {
        const inArea = activeCategory === "全部" || area.dataset.area === activeCategory;
        let areaVisible = 0;

        area.querySelectorAll(".group").forEach((group) => {
          let groupVisible = 0;
          group.querySelectorAll(".card").forEach((card) => {
            const inDate = dateMatches(card.dataset.date);
            const match = inArea && inDate && (!query || card.dataset.search.includes(query));
            card.classList.toggle("is-hidden", !match);
            if (match) groupVisible += 1;
          });
          group.classList.toggle("is-hidden", groupVisible === 0);
          areaVisible += groupVisible;
        });

        area.classList.toggle("is-hidden", areaVisible === 0);
        visible += areaVisible;
      });
    } else {
      groupsEl.querySelectorAll(".group").forEach((group) => {
        const inCategory = activeCategory === "全部" || group.dataset.category === activeCategory;
        let groupVisible = 0;
        group.querySelectorAll(".card").forEach((card) => {
          const inDate = dateMatches(card.dataset.date);
          const match = inCategory && inDate && (!query || card.dataset.search.includes(query));
          card.classList.toggle("is-hidden", !match);
          if (match) groupVisible += 1;
        });
        group.classList.toggle("is-hidden", groupVisible === 0);
        visible += groupVisible;
      });
    }

    if (emptyEl) emptyEl.classList.toggle("is-visible", visible === 0);
  };

  let refreshDateControls = () => {};

  if (chipsEl) {
    const names = ["全部", ...categories];
    names.forEach((name, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = name;
      chip.setAttribute("aria-pressed", String(index === 0));
      chip.addEventListener("click", () => {
        activeCategory = name;
        dateFilter.year = "";
        dateFilter.month = "";
        dateFilter.day = "";
        const yearEl = document.getElementById("filter-year");
        const monthEl = document.getElementById("filter-month");
        if (yearEl) yearEl.value = "";
        if (monthEl) monthEl.value = "";
        refreshDateControls();
        chipsEl.querySelectorAll(".chip").forEach((node) => {
          node.setAttribute("aria-pressed", String(node === chip));
        });
        applyFilter();
      });
      chipsEl.appendChild(chip);
    });
  }

  const toolbarEl = document.querySelector(".toolbar");
  if (toolbarEl && DATA.docs.length) {
    const years = [...new Set(DATA.docs.map((doc) => String(doc.updated || "").slice(0, 4)).filter(Boolean))].sort().reverse();

    const wrap = document.createElement("div");
    wrap.className = "date-filter";
    wrap.innerHTML = "<span>日期</span>";

    const yearInput = document.createElement("input");
    yearInput.type = "number";
    yearInput.id = "filter-year";
    yearInput.min = "2000";
    yearInput.max = "2100";
    yearInput.placeholder = "年";
    yearInput.setAttribute("aria-label", "筛选年份");
    yearInput.setAttribute("list", "filter-year-options");
    const yearList = document.createElement("datalist");
    yearList.id = "filter-year-options";
    years.forEach((y) => {
      const opt = document.createElement("option");
      opt.value = y;
      yearList.appendChild(opt);
    });

    const monthSelect = document.createElement("select");
    monthSelect.id = "filter-month";
    monthSelect.setAttribute("aria-label", "筛选月份");
    monthSelect.innerHTML = '<option value="">全部月</option>' +
      Array.from({ length: 12 }, (_, i) => {
        const v = String(i + 1).padStart(2, "0");
        return `<option value="${v}">${i + 1} 月</option>`;
      }).join("");

    const dayPicker = document.createElement("div");
    dayPicker.className = "day-picker";
    const dayButton = document.createElement("button");
    dayButton.type = "button";
    dayButton.id = "filter-day";
    dayButton.className = "day-toggle";
    dayButton.textContent = "全部日";
    dayButton.setAttribute("aria-label", "筛选日期");
    dayButton.setAttribute("aria-expanded", "false");
    const dayPopover = document.createElement("div");
    dayPopover.className = "day-popover";
    dayPopover.hidden = true;
    dayPicker.append(dayButton, dayPopover);

    wrap.append(yearInput, yearList, monthSelect, dayPicker);
    toolbarEl.insertBefore(wrap, chipsEl);

    const updateDateDays = () => {
      const year = String(yearInput.value || "").trim();
      const month = String(monthSelect.value || "");
      const days = [...new Set(DATA.docs
        .map((doc) => String(doc.updated || ""))
        .filter((d) => d && (!year || d.slice(0, 4) === year) && (!month || d.slice(5, 7) === month))
        .map((d) => d.slice(8, 10)))].sort();
      if (!days.includes(dateFilter.day)) dateFilter.day = "";
      const cells = ['<button type="button" class="day-option day-all" data-day="">全部日</button>'];
      for (let i = 0; i < days.length; i += 2) {
        const left = days[i];
        const right = days[i + 1];
        cells.push(`<button type="button" class="day-option" data-day="${left}">${Number(left)}</button>`);
        cells.push(right ? `<button type="button" class="day-option" data-day="${right}">${Number(right)}</button>` : "<span></span>");
      }
      dayPopover.innerHTML = '<p class="day-popover-title">选日期</p><div class="day-grid">' + cells.join("") + "</div>";
      dayButton.textContent = dateFilter.day ? `${Number(dateFilter.day)} 日` : "全部日";
    };
    updateDateDays();
    refreshDateControls = updateDateDays;

    const closeDayPopover = () => {
      dayPopover.hidden = true;
      dayButton.setAttribute("aria-expanded", "false");
    };

    dayButton.addEventListener("click", (event) => {
      event.stopPropagation();
      dayPopover.hidden = !dayPopover.hidden;
      dayButton.setAttribute("aria-expanded", String(!dayPopover.hidden));
    });
    dayPopover.addEventListener("click", (event) => {
      const option = event.target.closest("button[data-day]");
      if (!option) return;
      dateFilter.day = option.dataset.day || "";
      closeDayPopover();
      syncDateFilter();
    });
    document.addEventListener("click", (event) => {
      if (!dayPicker.contains(event.target)) closeDayPopover();
    });

    const syncDateFilter = () => {
      dateFilter.year = String(yearInput.value || "").trim();
      dateFilter.month = String(monthSelect.value || "");
      activeCategory = "全部";
      if (chipsEl) {
        chipsEl.querySelectorAll(".chip").forEach((node) => {
          node.setAttribute("aria-pressed", String(node.textContent === "全部"));
        });
      }
      applyFilter();
    };

    yearInput.addEventListener("change", () => {
      updateDateDays();
      syncDateFilter();
    });
    monthSelect.addEventListener("change", () => {
      updateDateDays();
      syncDateFilter();
    });

    const latest = DATA.docs.slice().sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")))[0];
    if (latest) {
      const latestLink = document.createElement("a");
      latestLink.className = "icon-btn latest-link";
      latestLink.href = "view.html#doc=" + encodeURIComponent(latest.slug);
      latestLink.textContent = "最新归档";
      latestLink.title = "打开最新一条归档：" + (latest.title || latest.updated || "");
      toolbarEl.appendChild(latestLink);
    }
  }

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

  applyFilter();

  /* ---------- 回到顶部 ---------- */
  if (backTop) {
    const onScroll = () => backTop.classList.toggle("show", window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    onScroll();
  }
})();
