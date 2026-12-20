import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PORT = Number(process.argv[2] || 9333);
const LABEL = process.argv[3] || "chrome";
const NODE_ROOT = "D:\\GitHub\\my_web\\内容文件夹\\node.js";
const HTML_ROOT = path.join(NODE_ROOT, "html");
const EVIDENCE = "D:\\GitHub\\my_web\\内容文件夹\\自建网站中用到的外部引用\\Typora学习笔记主题\\任务二验收";
const SHOTS = path.join(EVIDENCE, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const data = JSON.parse(fs.readFileSync(path.join(HTML_ROOT, "data.json"), "utf8"));
const bili = data.docs.find((d) => d.slug === "哔哩哔哩学习-node.js/Buffer/Buffer");
const biliJS = data.docs.find((d) => d.slug === "哔哩哔哩学习-node.js/Buffer/-Buffer-介绍与创建");
const oldDoc = data.docs.find((d) => d.slug === "课堂/第二节课/第二节课-总结");
if (!bili || !biliJS || !oldDoc) throw new Error("required docs missing from data.json");

const IS_FILE = LABEL.includes("file");
const toUrl = (rel) => IS_FILE
  ? pathToFileURL(path.join(HTML_ROOT, rel)).href
  : "http://127.0.0.1:8000/html/" + rel.split(path.sep).join("/");

const viewUrl = (slug) => toUrl("view.html") + "#doc=" + encodeURIComponent(slug);
const indexUrl = toUrl("index.html");
const oldDocUrl = toUrl(oldDoc.htmlFile);
const biliDocUrl = toUrl(bili.htmlFile);

async function pageTarget() {
  for (let i = 0; i < 50; i += 1) {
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
  const r = await cdp.send("Runtime.evaluate", {
    expression, returnByValue: true, awaitPromise: true, userGesture: true,
  });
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
  await sleep(250);
  await waitFor("document ready " + url, async () => {
    const now = await ev("location.href");
    const state = await ev("document.readyState");
    return decodeURI(now) === decodeURI(url) && state === "complete";
  }, 15000);
}
async function shot(name) {
  const r = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const p = path.join(SHOTS, `${LABEL}-${name}.png`);
  fs.writeFileSync(p, Buffer.from(r.data, "base64"));
  return p;
}
async function setViewport(width, height) {
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(250);
}

const STATE = `(() => {
  const de = document.documentElement;
  const doc = document.getElementById('doc') || document.querySelector('article.doc');
  const img = doc && doc.querySelector('img');
  const h2 = doc && doc.querySelector('h2');
  const hs = h2 ? getComputedStyle(h2) : null;
  const ds = doc ? getComputedStyle(doc) : null;
  return {
    title: (document.getElementById('doc-title') || document.querySelector('.doc-head h1') || {}).textContent || '',
    theme: de.dataset.docTheme || null,
    dataTheme: de.dataset.theme || null,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    docFont: ds ? ds.fontSize : null,
    docLine: ds ? ds.lineHeight : null,
    h1Color: doc && doc.querySelector('h1') ? getComputedStyle(doc.querySelector('h1')).color : null,
    h2Color: hs ? hs.color : null,
    h2Size: hs ? hs.fontSize : null,
    h3Color: doc && doc.querySelector('h3') ? getComputedStyle(doc.querySelector('h3')).color : null,
    img: img ? { complete: img.complete, nw: img.naturalWidth, nh: img.naturalHeight, attr: img.getAttribute('src'), resolved: img.src } : null,
    styles: [...document.querySelectorAll('link[rel=stylesheet]')].map(x => x.getAttribute('href')).filter(x => x && x.includes('notes-bili-study')),
    cssRules: [...document.styleSheets].filter(s => s.href && s.href.includes('notes-bili-study')).reduce((n,s) => { try { return n + s.cssRules.length; } catch { return n; } }, 0),
    startTheme: window.__docThemeAtStart === undefined ? undefined : window.__docThemeAtStart,
  };
})()`;

async function waitBiliDoc() {
  return waitFor("bili view loaded", async () => {
    const s = await ev(STATE);
    return s.theme === "bili-study" && s.img && s.img.complete && s.img.nw > 0 ? s : null;
  });
}
async function waitOldDoc() {
  return waitFor("old view loaded", async () => {
    const s = await ev(STATE);
    return s.title === oldDoc.title && s.theme === null ? s : null;
  });
}

const results = { browser: LABEL, port: PORT, checks: [], values: {} };
function check(name, ok, detail = null) {
  results.checks.push({ name, ok: !!ok, detail });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " :: " + JSON.stringify(detail) : ""));
  if (!ok) process.exitCode = 2;
}

const target = await pageTarget();
cdp = new CDP(target.webSocketDebuggerUrl);
await cdp.ready;
await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
  source: "window.__docThemeAtStart = document.documentElement ? document.documentElement.getAttribute('data-doc-theme') : null;"
});
await setViewport(1440, 1000);

// 1) direct view.html#doc=bili
await goto(viewUrl(bili.slug));
var biliState = await waitBiliDoc();
check("view: data-doc-theme=bili-study", biliState.theme === "bili-study", biliState.theme);
check("view: initial view.html had no static doc theme", biliState.startTheme === null, biliState.startTheme);
check("view: Buffer img naturalWidth>0", biliState.img && biliState.img.nw > 0, biliState.img);
check("view: new CSS referenced once and computed styles prove it loaded", biliState.styles.length === 1 && (IS_FILE || biliState.cssRules > 10), { rules: biliState.cssRules, styles: biliState.styles });
check("view: body warm paper / 17.5px / h2 32px blue", biliState.bodyBg === "rgb(250, 247, 240)" && biliState.docFont === "17.5px" && biliState.h2Size === "32px", { bodyBg: biliState.bodyBg, docFont: biliState.docFont, h2Size: biliState.h2Size, h2Color: biliState.h2Color });
results.values.viewBili = biliState;
await shot("view-bili-light-1440");

// 2) narrow
await setViewport(760, 1000);
var narrowState = await ev(STATE);
check("view narrow: h2 shrinks to 27px and image still loads", narrowState.h2Size === "27px" && narrowState.img?.nw > 0, { h2Size: narrowState.h2Size, img: narrowState.img });
await shot("view-bili-light-760");
await setViewport(1440, 1000);

// 3) dark toggle: data-theme changes, doc theme persists
await ev("document.getElementById('theme').click()");
await waitFor("dark theme", async () => (await ev("document.documentElement.dataset.theme")) === "dark");
var darkState = await ev(STATE);
check("view dark: data-theme=dark and doc theme stays bili-study", darkState.dataTheme === "dark" && darkState.theme === "bili-study" && darkState.bodyBg === "rgb(19, 28, 38)", { dataTheme: darkState.dataTheme, theme: darkState.theme, bodyBg: darkState.bodyBg });
check("view dark: h2 readable color changed", darkState.h2Color === "rgb(150, 196, 239)", darkState.h2Color);
await shot("view-bili-dark-1440");
await ev("document.getElementById('theme').click()");
await waitFor("light theme back", async () => (await ev("document.documentElement.dataset.theme")) === "light");

// 4) switch to old doc: theme must clear, old style must return
await ev("location.hash = " + JSON.stringify("#doc=" + encodeURIComponent(oldDoc.slug)));
var oldState = await waitOldDoc();
check("view switch old: doc theme cleared", oldState.theme === null, oldState.theme);
check("view switch old: old style font/heading not bili", oldState.docFont === "17px" && oldState.h2Size !== "32px" && oldState.bodyBg !== "rgb(250, 247, 240)", { font: oldState.docFont, h2Size: oldState.h2Size, bg: oldState.bodyBg, h2: oldState.h2Color });
results.values.viewOld = oldState;
await shot("view-old-light-1440");

// 5) back -> bili; forward -> old
await ev("history.back()");
await waitBiliDoc();
check("view history.back: bili theme restored", true);
await ev("history.forward()");
await waitOldDoc();
check("view history.forward: old doc theme cleared", true);
await ev("location.hash = " + JSON.stringify("#doc=" + encodeURIComponent(bili.slug)));
await waitBiliDoc();

// 6) load failure clears theme
await ev("location.hash = " + JSON.stringify("#doc=" + encodeURIComponent("不存在/不存在的笔记")));
await waitFor("missing doc message", async () => (await ev("document.getElementById('doc').innerText")).includes("找不到这篇笔记"));
var missingState = await ev(STATE);
check("view missing doc: theme cleared", missingState.theme === null, missingState.theme);
await ev("location.hash = " + JSON.stringify("#doc=" + encodeURIComponent(bili.slug)));
await waitBiliDoc();

// 7) reload with direct hash
await cdp.send("Page.reload", { ignoreCache: true });
await sleep(300);
var reloadState = await waitBiliDoc();
check("view reload with #doc=bili still themed", reloadState.theme === "bili-study", reloadState.theme);

// 8) static single doc entry (not the shared view)
await goto(biliDocUrl);
var staticState = await ev(STATE);
check("static doc: html has data-doc-theme=bili-study", staticState.theme === "bili-study", staticState.theme);
check("static doc: Buffer img naturalWidth>0", staticState.img && staticState.img.nw > 0, staticState.img);
check("static doc: CSS link/cache prefix correct and computed style loaded", staticState.styles.length === 1 && staticState.docFont === "17.5px" && (IS_FILE || staticState.cssRules > 10), { styles: staticState.styles, rules: staticState.cssRules, docFont: staticState.docFont });
await shot("static-bili-light-1440");

await goto(oldDocUrl);
var staticOld = await ev(STATE);
check("static old doc: no data-doc-theme", staticOld.theme === null, staticOld.theme);
check("static old doc: old font/colors unchanged", staticOld.docFont === "17px" && staticOld.h2Size !== "32px", { font: staticOld.docFont, h2Size: staticOld.h2Size });

// 9) index page: search Buffer / area / cat, screenshots
await goto(indexUrl);
await ev("const q=document.getElementById('q'); if(q){q.value='Buffer'; q.dispatchEvent(new Event('input',{bubbles:true}));}");
await sleep(300);
var search = await ev(`(() => { const cards=[...document.querySelectorAll('.card')].filter(c=>c.offsetParent!==null); return { count: cards.length, texts: cards.map(c=>c.innerText.replace(/\\s+/g,' ').slice(0,100)), result: (document.getElementById('resultInfo')||{}).textContent||'' }; })()`);
check("index search 'Buffer' hits both bili notes (+ other mentions)", search.count >= 2 && search.texts.some(x => x.includes('Buffer （缓冲器）')) && search.texts.some(x => x.includes('介绍与创建')), search);
await shot("index-search-buffer-1440");

async function indexQuery(term) {
  await goto(indexUrl);
  await ev("const q=document.getElementById('q'); if(q){q.value=" + JSON.stringify(term) + "; q.dispatchEvent(new Event('input',{bubbles:true}));}");
  await sleep(300);
  return await ev(`(() => { const cards=[...document.querySelectorAll('.card')].filter(c=>c.offsetParent!==null); return { count: cards.length, texts: cards.map(c=>c.innerText.replace(/\\s+/g,' ').slice(0,100)), result: (document.getElementById('resultInfo')||{}).textContent||'' }; })()`);
}
var areaSearch = await indexQuery("area:哔哩哔哩学习-node.js");
check("index query area:哔哩哔哩学习-node.js hits both (+ fixture when present)", areaSearch.count === (data.docs.some(d => d.slug.includes("_tmp_验收fixture")) ? 3 : 2), areaSearch);
var catSearch = await indexQuery("cat:Buffer");
check("index query cat:Buffer hits both", catSearch.count === 2, catSearch);

// 10) temporary fixture: root-relative encodings, img/video/source/poster, six headings, code block untouched
const fixture = data.docs.find((d) => d.slug.includes("_tmp_验收fixture"));
if (fixture) {
  await goto(viewUrl(fixture.slug));
  await waitFor("fixture view loaded", async () => {
    const ok = await ev("document.documentElement.dataset.docTheme === 'bili-study' && document.querySelectorAll('.doc img').length >= 2");
    if (!ok) return false;
    return await ev("[...document.querySelectorAll('.doc img')].every(i => i.complete)");
  });
  const FIX = `(async () => {
    const imgs = [...document.querySelectorAll('.doc img')].map(i => ({ nw: i.naturalWidth, attr: i.getAttribute('src') }));
    const v = document.querySelector('.doc video');
    let posterNw = null;
    if (v && v.poster) posterNw = await new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = v.poster; });
    const hs = ['h1','h2','h3','h4','h5','h6'].map(t => { const e = document.querySelector('.doc ' + t); return e ? { tag:t, color:getComputedStyle(e).color, size:getComputedStyle(e).fontSize, text:e.textContent.slice(0,20) } : null; });
    const code = document.querySelector('.doc pre code');
    return { imgs, posterNw, poster: v ? v.getAttribute('poster') : null, videoPosterProp: v ? v.poster : null, source: v && v.querySelector('source') ? v.querySelector('source').getAttribute('src') : null, headings: hs, code: code ? code.textContent : null, preImgCount: document.querySelectorAll('.doc pre img').length };
  })()`;
  const fx = await ev(FIX);
  check("fixture: two images (encoded root relative + raw HTML) load in view", fx.imgs.length === 2 && fx.imgs.every(i => i.nw > 0) && fx.imgs.every(i => !i.attr.startsWith('/')), fx.imgs);
  check("fixture: poster loads and source src preserved in view", fx.posterNw > 0 && fx.source && fx.source.includes("clip.mp4") && fx.source.includes("t=1"), { posterNw: fx.posterNw, poster: fx.poster, source: fx.source });
  check("fixture: h1..h6 six distinct colors and sizes", fx.headings.every(Boolean) && new Set(fx.headings.map(h => h.color)).size === 6 && new Set(fx.headings.map(h => h.size)).size === 6, fx.headings);
  check("fixture: code block decoys untouched (no rebase inside pre), not parsed as element", fx.code && fx.code.includes('inside-code-never-touched') && fx.code.includes('C:\\Users\\never\\inside-code.png') && !fx.code.includes('../../../../') && fx.preImgCount === 0, { code: fx.code, preImgCount: fx.preImgCount });
  results.values.fixtureView = fx;

  await goto(toUrl(fixture.htmlFile));
  await waitFor("fixture static loaded", async () => (await ev("document.querySelectorAll('.doc img').length >= 2 && [...document.querySelectorAll('.doc img')].every(i => i.complete)")));
  const fxStatic = await ev(FIX);
  check("fixture static: both images naturalWidth>0 with correct relative src", fxStatic.imgs.length === 2 && fxStatic.imgs.every(i => i.nw > 0) && fxStatic.imgs.every(i => !i.attr.startsWith('/')), fxStatic.imgs);
  check("fixture static: poster/source resolve and code block untouched", fxStatic.posterNw > 0 && fxStatic.source && fxStatic.source.includes('clip.mp4') && fxStatic.preImgCount === 0, { posterNw: fxStatic.posterNw, source: fxStatic.source });
  results.values.fixtureStatic = fxStatic;
}

results.dataDocs = data.docs.length;
results.areas = Object.fromEntries([...new Set(data.docs.map(d => d.area))].map(a => [a, data.docs.filter(d => d.area === a).length]));
results.themed = data.docs.filter(d => d.theme === "bili-study").map(d => d.slug);
fs.writeFileSync(path.join(EVIDENCE, `browser-${LABEL}.json`), JSON.stringify(results, null, 2) + "\n", "utf8");
console.log("RESULT " + LABEL + " " + JSON.stringify({ checks: results.checks.length, failed: results.checks.filter(c => !c.ok).length, docs: data.docs.length, themed: results.themed.length }));
cdp.close();
