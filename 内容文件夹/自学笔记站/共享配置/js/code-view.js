/* 2026-12-24 · 静态代码阅读页小交互：主题、复制源码。无网络依赖，file:// 也能用。 */
(() => {
  "use strict";
  const root = document.documentElement;
  const btn = document.getElementById("theme");
  const apply = (theme) => {
    root.dataset.theme = theme;
    if (btn) {
      btn.textContent = theme === "dark" ? "☀" : "☾";
      btn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
      btn.setAttribute("aria-pressed", String(theme === "dark"));
    }
  };
  if (root.dataset.theme !== "dark") apply(root.dataset.theme === "light" ? "light" : "light");
  if (btn) btn.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    apply(next);
    try { localStorage.setItem("dsh-notes-theme", next); } catch { /* ignore */ }
  });
  const copy = document.getElementById("copy");
  if (copy) copy.addEventListener("click", async () => {
    const pre = document.querySelector("#doc pre code") || document.querySelector("#doc pre");
    if (!pre) return;
    const text = pre.textContent || "";
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = "已复制";
      setTimeout(() => { copy.textContent = "复制"; }, 1500);
    } catch {
      copy.textContent = "复制失败";
      setTimeout(() => { copy.textContent = "复制"; }, 1500);
    }
  });
})();
