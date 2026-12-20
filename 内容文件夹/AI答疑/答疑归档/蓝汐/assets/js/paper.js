/* 2026-12-20 · 米白阅读背景开关（全部笔记站共用同一段逻辑）
   给当前页面的 .topbar-actions / .toolbar 注入「米白」按钮，记忆偏好。
   背景配色由各站 notes.css / mysql-notes.css 里的 html[data-paper="1"] 规则提供。 */
(() => {
  "use strict";
  if (window.__dshPaperToggleLoaded) return;
  window.__dshPaperToggleLoaded = true;

  const KEY = "dsh-notes-paper";
  const root = document.documentElement;
  let on = false;
  try { on = localStorage.getItem(KEY) === "1"; } catch (e) { /* file:// 下可能禁用存储 */ }

  const paint = () => {
    if (on) root.dataset.paper = "1";
    else delete root.dataset.paper;
    const btn = document.getElementById("paper-toggle");
    if (btn) btn.setAttribute("aria-pressed", String(on && root.dataset.theme !== "dark"));
  };
  const persist = () => {
    try {
      if (on) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch (e) { /* 忽略 */ }
  };
  const setOn = (value) => { on = !!value; persist(); paint(); };
  paint();

  const init = () => {
    let btn = document.getElementById("paper-toggle");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "paper-toggle";
      btn.className = "icon-btn paper-toggle";
      btn.textContent = "米白";
      btn.title = "切换米白阅读背景";
      btn.setAttribute("aria-label", btn.title);
      btn.setAttribute("aria-pressed", "false");
      const host = document.querySelector(".topbar-actions") || document.querySelector(".toolbar") || document.body;
      host.appendChild(btn);
    }

    btn.addEventListener("click", () => {
      if (!on) {
        /* 米白是浅色底：若当前是深色，先借用原站的浅/深切换按钮回浅色。 */
        if (root.dataset.theme === "dark") {
          const themeBtn = document.getElementById("theme") || document.querySelector("[data-theme-toggle]");
          if (themeBtn) themeBtn.click();
        }
        setOn(true);
      } else {
        setOn(false);
      }
    });

    /* 用户点原站的深色按钮时，米白退出，避免深色状态下按钮仍显示已按下。 */
    document.querySelectorAll("#theme, [data-theme-toggle]").forEach((themeBtn) => {
      themeBtn.addEventListener("click", () => {
        setTimeout(() => {
          if (on && root.dataset.theme === "dark") setOn(false);
          else paint();
        }, 0);
      });
    });

    if (on && root.dataset.theme === "dark") setOn(false);
    new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    paint();
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
