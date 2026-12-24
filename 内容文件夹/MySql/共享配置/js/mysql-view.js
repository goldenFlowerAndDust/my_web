/* MySQL 阅读页：左侧目录 + iframe 正文 */
(() => {
  "use strict";

  const DATA = window.MYSQL_INDEX;
  if (!DATA || !Array.isArray(DATA.docs)) {
    const frame = document.getElementById("doc-frame");
    if (frame) frame.srcdoc = '<div class="reader-empty">索引没加载成功：请重新运行构建脚本。</div>';
    return;
  }

  const list = document.getElementById("doc-list");
  const searchEl = document.getElementById("q");
  const frame = document.getElementById("doc-frame");
  const bar = document.getElementById("bar-title");
  const count = document.getElementById("side-count");

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));

  const version = DATA.buildId ? "&v=" + encodeURIComponent(DATA.buildId) : "";
  const bySlug = new Map(DATA.docs.map((doc) => [doc.slug, doc]));

  /* ---------- 返回目录：带 from 回原文件夹层；无 from 的旧 view 仍回旧「全部文档」 ---------- */
  const incomingParams = new URLSearchParams(window.location.search);
  const hasFolderFrom = incomingParams.has("from");
  const folderFrom = hasFolderFrom ? (incomingParams.get("from") || "") : "";
  const buildQuery = DATA.buildId ? "?v=" + encodeURIComponent(DATA.buildId) : "";
  const directoryHref = "index.html" + buildQuery +
    (hasFolderFrom ? "#dir=" + encodeURIComponent(folderFrom) : "#all");
  const directoryLink = document.getElementById("back-to-directory");
  if (directoryLink) directoryLink.href = directoryHref;
  const goDirectory = () => { window.location.href = directoryHref; };

  const groupKey = (doc) => {
    const area = doc.area || "其他";
    const category = doc.category || area;
    return area === category ? area : area + " · " + category;
  };

  const slugFromHash = () => {
    const hash = location.hash;
    if (!hash.startsWith("#doc=")) return "";
    try { return decodeURIComponent(hash.slice(5)); }
    catch (e) { return ""; }
  };

  const showError = (message) => {
    if (bar) bar.textContent = "找不到这篇笔记";
    if (frame) frame.srcdoc = '<div class="reader-empty">' + esc(message) + "</div>";
    document.title = "找不到这篇笔记 · MySQL 笔记";
  };

  const choose = (slug) => {
    if (slug && !bySlug.has(slug)) {
      showError("找不到这篇 SQL 笔记：" + slug);
      return;
    }
    const doc = slug ? bySlug.get(slug) : DATA.docs[0];
    if (!doc) {
      showError("当前还没有 SQL 笔记。");
      return;
    }

    if (frame) frame.src = doc.file + "?embed=1" + version;
    if (bar) bar.textContent = doc.title;
    document.title = doc.title + " · MySQL 笔记";
    document.querySelectorAll(".doc-link").forEach((link) => {
      link.classList.toggle("is-active", link.dataset.slug === doc.slug);
    });

    const nextHash = "#doc=" + encodeURIComponent(doc.slug);
    if (location.hash !== nextHash) {
      history.replaceState(null, "", location.pathname + location.search + nextHash);
    }
  };

  const render = () => {
    if (list) list.innerHTML = "";
    const query = String(searchEl?.value || "").trim().toLowerCase();
    const visible = DATA.docs.filter((doc) => !query ||
      [doc.title, doc.source, doc.area, doc.category, doc.summary].join(" ").toLowerCase().includes(query));

    if (count) count.textContent = visible.length + " 篇";

    let last = "";
    visible.forEach((doc) => {
      const key = groupKey(doc);
      if (key !== last && list) {
        const heading = document.createElement("div");
        heading.className = "doc-group";
        heading.textContent = key;
        list.appendChild(heading);
        last = key;
      }
      if (!list) return;
      const link = document.createElement("a");
      link.className = "doc-link";
      link.href = "#doc=" + encodeURIComponent(doc.slug);
      link.dataset.slug = doc.slug;
      link.textContent = doc.title;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        choose(doc.slug);
      });
      list.appendChild(link);
    });

    choose(slugFromHash());
  };

  if (searchEl) searchEl.addEventListener("input", render);
  window.addEventListener("hashchange", () => choose(slugFromHash()));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
        (target && target.isContentEditable)) return;
    goDirectory();
  });
  /* iframe 内的静态文档页在 embed 模式下把 Esc 转发给外层（焦点在正文时也能返回目录） */
  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow) return;
    if (event.data && event.data.type === "mysql-doc-escape") goDirectory();
  });
  render();
})();
