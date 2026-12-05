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
  const makeGrid = (list) => {
    const grid = document.createElement("div");
    grid.className = "grid";
    list.forEach((doc) => {
      const card = document.createElement("a");
      card.className = "card";
      card.href = viewHref(doc.slug);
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
      grid.appendChild(card);
    });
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
        history.replaceState(null, "", location.pathname);
      } catch (e) { /* file:// 下浏览器可能限制，不影响筛选重置 */ }
      render();
    });
  }

  document.addEventListener("keydown", (event) => {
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

  render();
})();
