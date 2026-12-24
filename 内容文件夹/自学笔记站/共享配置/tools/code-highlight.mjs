/* 2026-12-24 · 本地零依赖代码高亮（build 生成静态阅读页用）
   输出只含转义后的文本与已约定的 span 类名（node.js 用过的 sql-*），不执行源文件、不引入网络依赖。
   JS 规则沿用 node.js build 的 JS tokenizer；Python/CSS 补充同类规则。MD/TXT 用只读 pre。 */
const ESC = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const JS_KEYWORDS = new Set("const let var function return if else for while do switch case break continue class extends new this super try catch finally throw typeof instanceof in of delete void yield async await import export from default static get set null undefined true false".split(/\s+/));
const JS_BUILTINS = new Set("console require module exports process JSON Math Promise Array Object String Number Boolean Date RegExp Map Set WeakMap WeakSet Symbol fetch setTimeout setInterval clearTimeout clearInterval Buffer global __dirname __filename".split(/\s+/));

const lineCLike = (line, state, keywords, builtins, hashComments = false) => {
  let out = "", i = 0;
  while (i < line.length) {
    if (state.block) {
      const end = line.indexOf("*/", i);
      if (end < 0) return out + `<span class="sql-comment">${ESC(line.slice(i))}</span>`;
      out += `<span class="sql-comment">${ESC(line.slice(i, end + 2))}</span>`; i = end + 2; state.block = false; continue;
    }
    if (line.startsWith("/*", i)) { state.block = true; i += 2; continue; }
    if ((!hashComments && line.startsWith("//", i)) || (hashComments && line[i] === "#")) return out + `<span class="sql-comment">${ESC(line.slice(i))}</span>`;
    const ch = line[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < line.length) { if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; } if (line[j] === ch) { j += 1; break; } j += 1; }
      out += `<span class="sql-string">${ESC(line.slice(i, j))}</span>`; i = j; continue;
    }
    if (/[0-9]/.test(ch)) {
      const m = line.slice(i).match(/^0[xX][0-9a-fA-F]+|^\d+(?:\.\d+)?/);
      out += `<span class="sql-number">${ESC(m[0])}</span>`; i += m[0].length; continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = line.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/); const word = m[0]; const lower = word.toLowerCase();
      if (keywords.has(lower)) out += `<span class="sql-keyword">${ESC(word)}</span>`;
      else if (builtins.has(lower)) out += `<span class="sql-function">${ESC(word)}</span>`;
      else out += `<span class="sql-ident">${ESC(word)}</span>`;
      i += word.length; continue;
    }
    if (/[=<>!+\-*/%|&^~?:@]/.test(ch)) { out += `<span class="sql-operator">${ESC(ch)}</span>`; i += 1; continue; }
    out += ESC(ch); i += 1;
  }
  return out;
};

const highlightJS = (code) => {
  const state = { block: false };
  return `<pre class="node-sql"><code>${code.replace(/\r\n?/g, "\n").split("\n").map((line) => lineCLike(line, state, JS_KEYWORDS, JS_BUILTINS)).join("\n")}</code></pre>`;
};

const CSS_KEYWORDS = new Set("important media supports keyframes font-face import charset namespace layer container property value color background border margin padding display position flex grid animation transition transform".split(/\s+/));
const CSS_BUILTINS = new Set("calc var url rgb rgba hsl hsla linear-gradient radial-gradient min max clamp".split(/\s+/));
const highlightCSS = (code) => {
  const state = { block: false };
  return `<pre class="node-sql"><code>${code.replace(/\r\n?/g, "\n").split("\n").map((line) => lineCLike(line, state, CSS_KEYWORDS, CSS_BUILTINS)).join("\n")}</code></pre>`;
};

const PY_KEYWORDS = new Set("and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield True False None".split(/\s+/));
const PY_BUILTINS = new Set("print len range int str float bool list tuple dict set frozenset abs all any enumerate filter map zip sum min max open type isinstance issubclass input format sorted reversed super property staticmethod classmethod id repr hasattr getattr setattr delattr next iter".split(/\s+/));
const highlightPY = (code) => {
  const lines = code.replace(/\r\n?/g, "\n").split("\n");
  const state = { triple: null };
  const out = lines.map((line) => {
    let result = "", i = 0;
    while (i < line.length) {
      if (state.triple) {
        const end = line.indexOf(state.triple, i);
        if (end < 0) return result + `<span class="sql-string">${ESC(line.slice(i))}</span>`;
        result += `<span class="sql-string">${ESC(line.slice(i, end + 3))}</span>`; i = end + 3; state.triple = null; continue;
      }
      if (line.startsWith('"""', i) || line.startsWith("'''", i)) { state.triple = line.slice(i, i + 3); const end = line.indexOf(state.triple, i + 3); if (end < 0) return result + `<span class="sql-string">${ESC(line.slice(i))}</span>`; result += `<span class="sql-string">${ESC(line.slice(i, end + 3))}</span>`; i = end + 3; state.triple = null; continue; }
      const ch = line[i];
      if (ch === "#") return result + `<span class="sql-comment">${ESC(line.slice(i))}</span>`;
      if (ch === "'" || ch === '"') { let j = i + 1; while (j < line.length) { if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; } if (line[j] === ch) { j += 1; break; } j += 1; } result += `<span class="sql-string">${ESC(line.slice(i, j))}</span>`; i = j; continue; }
      if (/[0-9]/.test(ch)) { const m = line.slice(i).match(/^\d+(?:\.\d+)?/); result += `<span class="sql-number">${ESC(m[0])}</span>`; i += m[0].length; continue; }
      if (/[A-Za-z_]/.test(ch)) { const m = line.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/); const w = m[0]; if (PY_KEYWORDS.has(w)) result += `<span class="sql-keyword">${ESC(w)}</span>`; else if (PY_BUILTINS.has(w)) result += `<span class="sql-function">${ESC(w)}</span>`; else result += `<span class="sql-ident">${ESC(w)}</span>`; i += w.length; continue; }
      if (/[=<>!+\-*/%|&^~:]/.test(ch)) { result += `<span class="sql-operator">${ESC(ch)}</span>`; i += 1; continue; }
      result += ESC(ch); i += 1;
    }
    return result;
  });
  return `<pre class="node-sql"><code>${out.join("\n")}</code></pre>`;
};

export function highlightCode(code, kind) {
  if (kind === "js" || kind === "mjs" || kind === "cjs") return highlightJS(code);
  if (kind === "css") return highlightCSS(code);
  if (kind === "py") return highlightPY(code);
  return `<pre class="plain-code"><code>${ESC(String(code).replace(/\r\n?/g, "\n"))}</code></pre>`;
}
export { ESC };
