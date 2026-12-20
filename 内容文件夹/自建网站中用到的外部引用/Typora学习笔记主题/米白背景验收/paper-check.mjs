import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PORT = Number(process.argv[2] || 9333);
const LABEL = process.argv[3] || "http-chrome";
const IS_FILE = LABEL.includes("file");
const BASE = "D:\\GitHub\\my_web\\内容文件夹";
const EV = "D:\\GitHub\\my_web\\内容文件夹\\自建网站中用到的外部引用\\Typora学习笔记主题\\米白背景验收";
const SHOTS = path.join(EV, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function urlOf(rel, hash) {
  if (IS_FILE) {
    const u = pathToFileURL(path.join(BASE, ...rel.split("/"))).href;
    return u + (hash || "");
  }
  const href = rel.split("/").map((s) => encodeURIComponent(s)).join("/");
  return "http://127.0.0.1:8000/" + href + (hash || "");
}
const docHash = (slug) => "#doc=" + encodeURIComponent(slug);

const nodeData = JSON.parse(fs.readFileSync(path.join(BASE, "node.js", "html", "data.json"), "utf8"));
const dshData = JSON.parse(fs.readFileSync(path.join(BASE, "专升本备考", "DSH-woker", "html", "data.json"), "utf8"));
const mysqlData = JSON.parse(fs.readFileSync(path.join(BASE, "MySql", "html", "data.json"), "utf8"));
const bili = nodeData.docs.find((d) => d.slug === "哔哩哔哩学习-node.js/Buffer/Buffer");
const dshDoc = dshData.docs.find((d) => d.slug !== "总目录");
const mysqlDoc = mysqlData.docs[0];

async function pageTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((x) => x.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {}
    await sleep(200);
  }
  throw new Error("no CDP page target");
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (!msg.id) return;
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

let cdp;
async function ev(expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw new Error("evaluate failed: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}
async function waitFor(desc, fn, timeout = 20000) {
  const t0 = Date.now();
  let lastError = null;
  while (Date.now() - t0 < timeout) {
    try { const v = await fn(); if (v) return v; } catch (e) { lastError = e; }
    await sleep(100);
  }
  throw new Error("timeout: " + desc + (lastError ? " / " + lastError.message : ""));
}
async function goto(url) {
  const r = await cdp.send("Page.navigate", { url });
  if (r.errorText) throw new Error("navigate: " + r.errorText);
  await sleep(200);
  await waitFor("ready " + url, async () => {
    const now = await ev("location.href");
    const state = await ev("document.readyState");
    const have = new URL(now), want = new URL(url);
    return state === "complete"
      && decodeURI(have.pathname) === decodeURI(want.pathname)
      && (!want.hash || decodeURI(have.hash) === decodeURI(want.hash));
  });
}
async function reload() {
  const before = await ev("performance.timeOrigin");
  await cdp.send("Page.reload", { ignoreCache: true });
  await sleep(250);
  await waitFor("reload", async () => (await ev("performance.timeOrigin")) !== before && (await ev("document.readyState")) === "complete");
}
async function shot(name) {
  const r = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  fs.writeFileSync(path.join(SHOTS, `${LABEL}-${name}.png`), Buffer.from(r.data, "base64"));
}

const STATE = `(() => {
  const de = document.documentElement;
  const btn = document.getElementById("paper-toggle");
  const cs = getComputedStyle(de);
  return {
    paper: de.dataset.paper || null,
    theme: de.dataset.theme || null,
    docTheme: de.dataset.docTheme || null,
    hasButton: !!btn,
    count: document.querySelectorAll("#paper-toggle").length,
    buttonText: btn ? btn.textContent : null,
    pressed: btn ? btn.getAttribute("aria-pressed") : null,
    bgVar: cs.getPropertyValue("--bg").trim(),
    biliVar: cs.getPropertyValue("--bili-paper").trim(),
    stored: (() => { try { return localStorage.getItem("dsh-notes-paper"); } catch { return "ERR"; } })(),
    title: document.title,
  };
})()`;
async function state() { return await ev(STATE); }
async function clickPaper() { await ev("document.getElementById('paper-toggle').click()"); await sleep(50); }
async function clickTheme() { await ev("(document.getElementById('theme') || document.querySelector('[data-theme-toggle]')).click()"); await sleep(50); }
async function resetStorage() {
  await ev("localStorage.clear()");
  await reload();
}

const results = { browser: LABEL, port: PORT, checks: [], values: {} };
function check(name, ok, detail = null) {
  results.checks.push({ name, ok: !!ok, detail });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail !== null ? " :: " + JSON.stringify(detail) : ""));
  if (!ok) process.exitCode = 2;
}

const target = await pageTarget();
cdp = new CDP(target.webSocketDebuggerUrl);
await cdp.ready;
await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

// A. Node.js index: button, default -> cream -> persist -> off
await goto(urlOf("node.js/html/index.html"));
await resetStorage();
let n0 = await state();
results.values.nodeIndexDefault = n0;
check("Node index: 米白 button injected once", n0.hasButton && n0.count === 1 && n0.buttonText === "米白", n0);
check("Node index: starts off, original background variable", n0.paper === null && n0.pressed === "false" && n0.bgVar === "#f3f6fc", { paper: n0.paper, bg: n0.bgVar });
await clickPaper();
let n1 = await state();
check("Node index: click turns cream #f8f1e1 and persists", n1.paper === "1" && n1.pressed === "true" && n1.bgVar === "#f8f1e1" && n1.stored === "1", n1);
await shot("node-index-paper");
await reload();
let nr = await state();
check("Node index: reload keeps cream", nr.paper === "1" && nr.pressed === "true" && nr.bgVar === "#f8f1e1", { paper: nr.paper, bg: nr.bgVar });
await clickPaper();
let no = await state();
check("Node index: second click restores original background", no.paper === null && no.pressed === "false" && no.bgVar === "#f3f6fc" && no.stored === null, { paper: no.paper, bg: no.bgVar });
// dark interaction: paper-on then theme -> dark must clear paper; paper while dark -> returns to light
await clickPaper();
await clickTheme();
await sleep(100);
let nd = await state();
check("Node index: choosing dark clears cream, data-theme stays independent", nd.theme === "dark" && nd.paper === null && nd.pressed === "false", { theme: nd.theme, paper: nd.paper });
await clickPaper();
await sleep(100);
let nback = await state();
check("Node index: tapping cream while dark switches to light and re-enables cream", nback.theme === "light" && nback.paper === "1" && nback.bgVar === "#f8f1e1", { theme: nback.theme, paper: nback.paper, bg: nback.bgVar });
await resetStorage();

// B. Node bili view and static doc
await goto(urlOf("node.js/html/view.html", docHash(bili.slug)));
await waitFor("bili view theme", async () => (await state()).docTheme === "bili-study" && (await ev("!!document.querySelector('.doc h2')")));
let bv0 = await state();
check("Node bili view: button present, cream off, bili skin base", bv0.hasButton && bv0.paper === null && bv0.biliVar === "#faf7f0", { has: bv0.hasButton, paper: bv0.paper, bili: bv0.biliVar });
await clickPaper();
let bv1 = await state();
check("Node bili view: paper toggle changes bili paper variable to #f8f1e1", bv1.paper === "1" && bv1.biliVar === "#f8f1e1" && bv1.pressed === "true", { paper: bv1.paper, bili: bv1.biliVar });
await shot("node-view-paper");
await goto(urlOf("node.js/html/" + bili.htmlFile));
let ns = await state();
check("Node static doc: button/state still work without reader.js", ns.hasButton && ns.paper === "1" && ns.docTheme === "bili-study" && ns.biliVar === "#f8f1e1", { has: ns.hasButton, paper: ns.paper, docTheme: ns.docTheme, bili: ns.biliVar });
await ev("localStorage.clear()");

// C. DSH-woker index/view/static doc
await goto(urlOf("专升本备考/DSH-woker/html/index.html"));
await resetStorage();
let d0 = await state();
check("DSH index: 米白 button injected once, starts off", d0.hasButton && d0.count === 1 && d0.paper === null && d0.bgVar === "#f3f6fc", { has: d0.hasButton, paper: d0.paper, bg: d0.bgVar });
await clickPaper();
let d1 = await state();
check("DSH index: cream turns on and persists", d1.paper === "1" && d1.bgVar === "#f8f1e1" && d1.stored === "1" && d1.pressed === "true", { paper: d1.paper, bg: d1.bgVar });
await shot("dsh-index-paper");
await goto(urlOf("专升本备考/DSH-woker/html/view.html", docHash(dshDoc.slug)));
await waitFor("dsh view loaded", async () => (await ev("document.getElementById('doc').children.length")) > 0);
let dv = await state();
check("DSH view: inherits cream, button present", dv.hasButton && dv.paper === "1" && dv.bgVar === "#f8f1e1", { has: dv.hasButton, paper: dv.paper, bg: dv.bgVar });
await goto(urlOf("专升本备考/DSH-woker/html/" + dshDoc.htmlFile));
let ds = await state();
check("DSH static doc: button present and cream applied", ds.hasButton && ds.paper === "1" && ds.bgVar === "#f8f1e1", { has: ds.hasButton, paper: ds.paper, bg: ds.bgVar });
await ev("localStorage.clear()");

// D. MySQL: default dark theme, cream must first return to light via its own toggle
await goto(urlOf("MySql/html/index.html"));
await resetStorage();
let m0 = await state();
check("MySQL index: button present; default theme dark stays dark", m0.hasButton && m0.paper === null && m0.theme === "dark", { has: m0.hasButton, paper: m0.paper, theme: m0.theme });
await clickPaper();
await sleep(100);
let m1 = await state();
check("MySQL index: cream click switches to light and applies #f8f1e1", m1.theme === "light" && m1.paper === "1" && m1.bgVar === "#f8f1e1" && m1.pressed === "true", { theme: m1.theme, paper: m1.paper, bg: m1.bgVar });
await shot("mysql-index-paper");
await reload();
let mr = await state();
check("MySQL index: reload keeps light+cream", mr.theme === "light" && mr.paper === "1" && mr.bgVar === "#f8f1e1", { theme: mr.theme, paper: mr.paper, bg: mr.bgVar });
await goto(urlOf("MySql/html/view.html", docHash(mysqlDoc.slug)));
let mv = await state();
check("MySQL view: button present and shared cream state persists", mv.hasButton && mv.paper === "1" && mv.bgVar === "#f8f1e1", { has: mv.hasButton, paper: mv.paper, bg: mv.bgVar });
await goto(urlOf("MySql/html/" + mysqlDoc.file));
let md = await state();
check("MySQL static doc: button present and cream state persists", md.hasButton && md.paper === "1" && md.bgVar === "#f8f1e1", { has: md.hasButton, paper: md.paper, bg: md.bgVar });
await shot("mysql-doc-paper");
await ev("localStorage.clear()");

// E. Archives: all built index/view pages (skip the explicitly old legacy 妹妹-DSH folder)
const archiveRoot = path.join(BASE, "AI答疑", "答疑归档");
const archiveNames = fs.readdirSync(archiveRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const archivePages = [];
for (const name of archiveNames) {
  for (const f of ["index.html", "view.html"]) {
    const p = path.join(archiveRoot, name, f);
    if (fs.existsSync(p)) archivePages.push({ name, f, rel: ["AI答疑", "答疑归档", name, f].join("/") });
  }
}
let archiveOk = 0;
let archiveFail = [];
for (const item of archivePages) {
  const u = urlOf(item.rel);
  await goto(u);
  const s = await state();
  if (s.hasButton && s.count === 1) archiveOk += 1;
  else archiveFail.push({ item, s });
  if (item.name === "英语" && item.f === "index.html") {
    await clickPaper();
    const sa = await state();
    check("AI答疑 archive index: inherited shared button toggles cream", sa.paper === "1" && sa.bgVar === "#f8f1e1", { paper: sa.paper, bg: sa.bgVar });
    await shot("archive-index-paper");
    await ev("localStorage.clear()");
  }
}
check("Archives: every built index/view page has one 米白 button", archiveFail.length === 0 && archiveOk >= 16, { loaded: archivePages.length, ok: archiveOk, fail: archiveFail });
results.values.archivePages = archivePages.length;

// local assets for copied archives (task/blue/flow) must contain paper.js and css block
const assetChecks = [];
for (const name of archiveNames) {
  const js = path.join(archiveRoot, name, "assets", "js", "paper.js");
  if (fs.existsSync(js)) assetChecks.push({ name, paper: true, css: fs.readFileSync(path.join(archiveRoot, name, "assets", "css", "notes.css"), "utf8").includes('html[data-paper="1"]') });
}
check("Copied-archive assets: paper.js copied and cream CSS present", assetChecks.length >= 3 && assetChecks.every((x) => x.paper && x.css), assetChecks);
results.values.archiveAssetCopies = assetChecks;

fs.writeFileSync(path.join(EV, `paper-${LABEL}.json`), JSON.stringify(results, null, 2) + "\n", "utf8");
console.log("RESULT " + LABEL + " " + JSON.stringify({ checks: results.checks.length, failed: results.checks.filter((c) => !c.ok).length }));
cdp.close();
