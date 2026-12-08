// エクセル（.xlsx）を 読んで 表に する（tools/xlsx/view.html で 使う。ゲーム本体では 使わない）
//
//   ・zip の 展開は ブラウザの DecompressionStream で する（外の ライブラリは 使わない）
//   ・色・太字・罫線・列の 幅・行の 高さ・セルの 結合・ウィンドウ枠の 固定・条件付き書式（式）に 対応
//   ・式は 計算した 値が 入って いれば それを、無ければ（openpyxl で 作った ファイル）ここで 計算する
//     使える 関数は FUNCS に ある もの だけ（無い 関数は #NAME?）
//   ・読む だけ。書きこみは しない

// ---------------------------------------------------------------- zip

async function inflate(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("エクセルの ファイルでは ありません（zip が 読めない）");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const utf8 = new TextDecoder();
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = utf8.decode(u8.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const raw = u8.subarray(start, start + size);
    files.set(name, method === 0 ? raw : method === 8 ? inflate(raw) : null);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// ---------------------------------------------------------------- XML の 道具

const kids = (el, name) => el ? [...el.children].filter(e => e.localName === name) : [];
const kid = (el, name) => kids(el, name)[0] || null;
const all = (el, name) => el ? [...el.getElementsByTagNameNS("*", name)] : [];
const num = (v, d = 0) => (v == null || v === "" ? d : Number(v));
const textOf = el => all(el, "t").map(t => t.textContent).join("");

export function colName(c) {          // 1 → A, 27 → AA
  let s = "";
  for (; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s;
  return s;
}
function colNum(s) {
  let c = 0;
  for (const ch of s.toUpperCase()) c = c * 26 + ch.charCodeAt(0) - 64;
  return c;
}
function parseRef(ref) {              // "B3" → { r: 3, c: 2 }
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref);
  return m ? { r: Number(m[2]), c: colNum(m[1]) } : null;
}
function parseRange(ref) {            // "B3:AH35" → { r1, c1, r2, c2 }
  const [a, b = a] = ref.split(":").map(parseRef);
  return { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
}

// ---------------------------------------------------------------- 色

function shade(hex, tint) {
  if (!tint) return hex;
  const ch = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
    .map(v => Math.round(tint < 0 ? v * (1 + tint) : v + (255 - v) * tint));
  return "#" + ch.map(v => v.toString(16).padStart(2, "0")).join("");
}

function readTheme(doc) {
  const scheme = all(doc, "clrScheme")[0];
  if (!scheme) return [];
  const list = [...scheme.children].map(e => {
    const s = kid(e, "srgbClr"), sys = kid(e, "sysClr");
    return "#" + (s ? s.getAttribute("val") : sys?.getAttribute("lastClr") || "000000");
  });
  // エクセルの theme 番号は 0=lt1 1=dk1 2=lt2 3=dk2（ファイルの 順と 入れかわる）
  [list[0], list[1], list[2], list[3]] = [list[1], list[0], list[3], list[2]];
  return list;
}

function colorOf(el, theme) {
  if (!el || el.getAttribute("auto") === "1") return null;
  const tint = num(el.getAttribute("tint"));
  const rgb = el.getAttribute("rgb");
  if (rgb) return shade("#" + rgb.slice(-6), tint);
  const t = el.getAttribute("theme");
  if (t != null && theme[t]) return shade(theme[t], tint);
  return null;
}

// ---------------------------------------------------------------- 書式

const BUILTIN_FMT = { 0: "General", 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 49: "@" };

function readFont(f, theme) {
  if (!f) return {};
  const on = name => { const e = kid(f, name); return !!e && e.getAttribute("val") !== "0" && e.getAttribute("val") !== "false"; };
  return { b: on("b"), i: on("i"), u: !!kid(f, "u"), sz: num(kid(f, "sz")?.getAttribute("val"), 0) || null, color: colorOf(kid(f, "color"), theme) };
}

function readFill(f, theme, dxf = false) {
  const pf = kid(f, "patternFill");
  if (!pf) return null;
  const type = pf.getAttribute("patternType");
  if (!dxf && type !== "solid") return null;
  if (dxf && type && type !== "solid") return null;
  // 条件付き書式（dxf）は bgColor に 色が 入る
  return dxf ? colorOf(kid(pf, "bgColor"), theme) || colorOf(kid(pf, "fgColor"), theme)
             : colorOf(kid(pf, "fgColor"), theme);
}

function readBorder(b, theme) {
  const out = {};
  for (const side of ["left", "right", "top", "bottom"]) {
    const e = kid(b, side), style = e?.getAttribute("style");
    if (style) out[side] = { style, color: colorOf(kid(e, "color"), theme) || "#000" };
  }
  return out;
}

function readStyles(doc, theme) {
  const st = { fonts: [], fills: [], borders: [], fmts: { ...BUILTIN_FMT }, xfs: [], dxfs: [] };
  if (!doc) return st;
  for (const f of all(doc, "numFmt")) st.fmts[f.getAttribute("numFmtId")] = f.getAttribute("formatCode");
  st.fonts = kids(kid(doc.documentElement, "fonts"), "font").map(f => readFont(f, theme));
  st.fills = kids(kid(doc.documentElement, "fills"), "fill").map(f => readFill(f, theme));
  st.borders = kids(kid(doc.documentElement, "borders"), "border").map(b => readBorder(b, theme));
  st.xfs = kids(kid(doc.documentElement, "cellXfs"), "xf").map(x => {
    const al = kid(x, "alignment");
    return {
      font: st.fonts[num(x.getAttribute("fontId"))] || {},
      fill: st.fills[num(x.getAttribute("fillId"))] || null,
      border: st.borders[num(x.getAttribute("borderId"))] || {},
      fmt: st.fmts[num(x.getAttribute("numFmtId"))] ?? "General",
      h: al?.getAttribute("horizontal") || null,
      v: al?.getAttribute("vertical") || null,
      wrap: al?.getAttribute("wrapText") === "1" || al?.getAttribute("wrapText") === "true",
    };
  });
  st.dxfs = kids(kid(doc.documentElement, "dxfs"), "dxf").map(d => ({
    font: readFont(kid(d, "font"), theme),
    fill: readFill(kid(d, "fill"), theme, true),
  }));
  return st;
}

// 数を 書式どおりの 文字に する（よく 使う 形 だけ：0 0.0 #,##0 0% と 前後の "文字"）
export function formatValue(v, fmt) {
  if (v == null) return "";
  if (typeof v === "object") return v.err;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "string") return v;
  if (!fmt || fmt === "General" || fmt === "@") {
    if (Number.isInteger(v)) return String(v);
    return String(Number(v.toPrecision(10)));
  }
  const sec = fmt.split(";")[0];
  let lit = "", body = "", pre = "", post = "";
  for (let i = 0; i < sec.length; i++) {
    const ch = sec[i];
    if (ch === '"') { const j = sec.indexOf('"', i + 1); lit += sec.slice(i + 1, j < 0 ? undefined : j); i = j < 0 ? sec.length : j; }
    else if (ch === "\\") { lit += sec[++i] ?? ""; }
    else if ("0#?.,%".includes(ch)) { if (!body) { pre = lit; lit = ""; } body += ch; }
    else if (ch === "_" || ch === "*") { i++; }
    else if (ch === "[") { i = sec.indexOf("]", i); if (i < 0) break; }
    else lit += ch;
  }
  post = lit;
  if (!body) return pre + post || String(v);
  if (body.includes("%")) v *= 100;
  const dec = (body.split(".")[1] || "").replace(/[^0#?]/g, "").length;
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: body.includes(",") });
  return (v < 0 && Number(s.replace(/,/g, "")) !== 0 ? "-" : "") + pre + s + (body.includes("%") ? "%" : "") + post;
}

// ---------------------------------------------------------------- 式

function tokenize(src) {
  const out = [];
  const re = /\s+|("(?:[^"]|"")*")|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Za-z]{1,3}\$?\d+)(?![\w(])|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_][\w.]*)|(<=|>=|<>|[-+*/^&=<>(),:%])|(#[A-Z0-9/]+[!?]?)/y;
  let m;
  while (re.lastIndex < src.length) {
    const at = re.lastIndex;
    if (!(m = re.exec(src))) throw new Error("式が 読めない：" + src.slice(at));
    if (m[1]) out.push({ k: "str", v: m[1].slice(1, -1).replace(/""/g, '"') });
    else if (m[3]) out.push({ k: "ref", sheet: m[2] ? m[2].slice(0, -1).replace(/^'|'$/g, "").replace(/''/g, "'") : null, v: m[3] });
    else if (m[4]) out.push({ k: "num", v: Number(m[4]) });
    else if (m[5]) out.push({ k: "name", v: m[5] });
    else if (m[6]) out.push({ k: "op", v: m[6] });
    else if (m[7]) out.push({ k: "err", v: m[7] });
  }
  return out;
}

function parseFormula(src) {
  const t = tokenize(src.replace(/^=/, ""));
  let i = 0;
  const peek = () => t[i], isOp = (...v) => t[i]?.k === "op" && v.includes(t[i].v);
  const next = () => t[i++];
  const expect = v => { if (!isOp(v)) throw new Error(`式に ${v} が ない`); i++; };
  const bin = (sub, ops) => () => {
    let a = sub();
    while (isOp(...ops)) { const op = next().v; a = { k: "bin", op, a, b: sub() }; }
    return a;
  };
  const refNode = (tok) => {
    const m = /^(\$?)([A-Za-z]+)(\$?)(\d+)$/.exec(tok.v);
    return { k: "ref", sheet: tok.sheet, c: colNum(m[2]), r: Number(m[4]), ac: !!m[1], ar: !!m[3] };
  };
  function primary() {
    const tok = next();
    if (!tok) throw new Error("式が 途中で 終わって いる");
    if (tok.k === "num") return { k: "val", v: tok.v };
    if (tok.k === "str") return { k: "val", v: tok.v };
    if (tok.k === "err") return { k: "val", v: { err: tok.v } };
    if (tok.k === "ref") {
      const a = refNode(tok);
      if (isOp(":")) { i++; const b = refNode(next()); return { k: "range", a, b }; }
      return a;
    }
    if (tok.k === "name") {
      const up = tok.v.toUpperCase();
      if (isOp("(")) {
        i++;
        const args = [];
        if (!isOp(")")) { do { args.push(isOp(",", ")") ? { k: "val", v: null } : expr()); } while (isOp(",") && ++i); }
        expect(")");
        return { k: "fn", name: up.replace(/^_XLFN\./, ""), args };
      }
      if (up === "TRUE" || up === "FALSE") return { k: "val", v: up === "TRUE" };
      return { k: "val", v: { err: "#NAME?" } };
    }
    if (tok.k === "op" && tok.v === "(") { const e = expr(); expect(")"); return e; }
    if (tok.k === "op" && (tok.v === "-" || tok.v === "+")) return { k: "neg", sign: tok.v, a: unary() };
    throw new Error("式が 読めない：" + tok.v);
  }
  function postfix() { let a = primary(); while (isOp("%")) { i++; a = { k: "pct", a }; } return a; }
  function unary() {
    if (isOp("-", "+")) { const s = next().v; return { k: "neg", sign: s, a: unary() }; }
    return postfix();
  }
  const power = bin(unary, ["^"]);
  const mult = bin(power, ["*", "/"]);
  const add = bin(mult, ["+", "-"]);
  const concat = bin(add, ["&"]);
  const expr = bin(concat, ["=", "<>", "<", ">", "<=", ">="]);
  const tree = expr();
  if (i < t.length) throw new Error("式の 終わりが おかしい");
  return tree;
}

const isErr = v => v != null && typeof v === "object" && "err" in v;
const ERR = e => ({ err: e });

function toNum(v) {
  if (isErr(v)) return v;
  if (v == null || v === "") return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  const n = Number(v);
  return Number.isFinite(n) && String(v).trim() !== "" ? n : ERR("#VALUE!");
}
function toStr(v) {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return formatValue(v, "General");
  return String(v);
}
function toBool(v) {
  if (isErr(v)) return v;
  if (typeof v === "boolean") return v;
  if (v == null) return false;
  if (typeof v === "number") return v !== 0;
  const u = String(v).toUpperCase();
  if (u === "TRUE") return true;
  if (u === "FALSE") return false;
  return ERR("#VALUE!");
}
function compare(a, b) {          // エクセルの 比べかた：数 < 文字 < TRUE/FALSE、文字は 大文字・小文字を 区別しない
  const rank = v => typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2;
  if (a == null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b == null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === "string") { a = a.toLowerCase(); b = b.toLowerCase(); }
  return a < b ? -1 : a > b ? 1 : 0;
}

// 範囲は { list: [値...] } で わたす
const flat = args => args.flatMap(a => a && typeof a === "object" && "list" in a ? a.list.map(v => ({ v, inRange: true })) : [{ v: a, inRange: false }]);
function numbers(args) {
  const out = [];
  for (const { v, inRange } of flat(args)) {
    if (isErr(v)) return v;
    if (inRange) { if (typeof v === "number") out.push(v); }
    else { const n = toNum(v); if (isErr(n)) return n; out.push(n); }
  }
  return out;
}
function roundTo(x, n, mode) {
  const p = 10 ** n, a = Number((Math.abs(x) * p).toPrecision(15));
  const r = mode === "up" ? Math.ceil(a) : mode === "down" ? Math.floor(a) : Math.round(a);
  return Math.sign(x) * r / p;
}
function criteria(c) {
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/s.exec(toStr(c));
  const op = m[1] || "=", rhs = m[2];
  const n = rhs.trim() !== "" && Number.isFinite(Number(rhs)) ? Number(rhs) : null;
  const wild = n == null && /[*?]/.test(rhs)
    ? new RegExp("^" + rhs.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i") : null;
  return v => {
    if (n != null && typeof v === "number") {
      return { "=": v === n, "<>": v !== n, "<": v < n, ">": v > n, "<=": v <= n, ">=": v >= n }[op];
    }
    if (n != null || typeof v === "number") return op === "<>";
    const s = toStr(v);
    if (wild) return op === "<>" ? !wild.test(s) : wild.test(s);
    const d = compare(s, rhs);
    return { "=": d === 0, "<>": d !== 0, "<": d < 0, ">": d > 0, "<=": d <= 0, ">=": d >= 0 }[op];
  };
}

const FUNCS = {
  SUM: a => { const n = numbers(a); return isErr(n) ? n : n.reduce((x, y) => x + y, 0); },
  AVERAGE: a => { const n = numbers(a); return isErr(n) ? n : n.length ? n.reduce((x, y) => x + y, 0) / n.length : ERR("#DIV/0!"); },
  MIN: a => { const n = numbers(a); return isErr(n) ? n : n.length ? Math.min(...n) : 0; },
  MAX: a => { const n = numbers(a); return isErr(n) ? n : n.length ? Math.max(...n) : 0; },
  COUNT: a => flat(a).filter(x => typeof x.v === "number").length,
  COUNTA: a => flat(a).filter(x => x.v != null && x.v !== "").length,
  COUNTIF: ([r, c]) => { const ok = criteria(c); return flat([r]).filter(x => ok(x.v)).length; },
  SUMIF: ([r, c, s]) => {
    const ok = criteria(c), rs = flat([r]), ss = flat([s ?? r]);
    return rs.reduce((t, x, i) => t + (ok(x.v) && typeof ss[i]?.v === "number" ? ss[i].v : 0), 0);
  },
  AND: a => { let r = true; for (const { v } of flat(a)) { const b = toBool(v); if (isErr(b)) return b; r = r && b; } return r; },
  OR: a => { let r = false; for (const { v } of flat(a)) { const b = toBool(v); if (isErr(b)) return b; r = r || b; } return r; },
  NOT: ([v]) => { const b = toBool(v); return isErr(b) ? b : !b; },
  ROUND: ([x, n]) => num2(x, n, (x, n) => roundTo(x, n)),
  ROUNDUP: ([x, n]) => num2(x, n, (x, n) => roundTo(x, n, "up")),
  ROUNDDOWN: ([x, n]) => num2(x, n, (x, n) => roundTo(x, n, "down")),
  INT: ([x]) => num1(x, Math.floor),
  ABS: ([x]) => num1(x, Math.abs),
  MOD: ([x, d]) => num2(x, d, (x, d) => d === 0 ? ERR("#DIV/0!") : x - d * Math.floor(x / d)),
  ISEVEN: ([x]) => num1(x, x => Math.trunc(x) % 2 === 0),
  ISODD: ([x]) => num1(x, x => Math.abs(Math.trunc(x)) % 2 === 1),
  ISBLANK: ([x]) => x == null,
  ISNUMBER: ([x]) => typeof x === "number",
  EXACT: ([a, b]) => toStr(a) === toStr(b),
  LEN: ([s]) => isErr(s) ? s : toStr(s).length,
  CODE: ([s]) => isErr(s) ? s : toStr(s) === "" ? ERR("#VALUE!") : toStr(s).codePointAt(0),
  CHAR: ([n]) => num1(n, n => String.fromCharCode(n)),
  LEFT: ([s, n = 1]) => toStr(s).slice(0, toNum(n)),
  RIGHT: ([s, n = 1]) => { const t = toStr(s); return t.slice(Math.max(0, t.length - toNum(n))); },
  MID: ([s, a, n]) => toStr(s).substr(toNum(a) - 1, toNum(n)),
  UPPER: ([s]) => toStr(s).toUpperCase(),
  LOWER: ([s]) => toStr(s).toLowerCase(),
  CONCATENATE: a => { for (const v of a) if (isErr(v)) return v; return a.map(toStr).join(""); },
};
function num1(x, f) { const a = toNum(x); return isErr(a) ? a : f(a); }
function num2(x, y, f) { const a = toNum(x), b = toNum(y); return isErr(a) ? a : isErr(b) ? b : f(a, b); }

// ctx = { book, sheet, row, col, dr, dc }：row・col は 今の セル（ROW() 用）、dr・dc は 相対参照の ずれ
function evaluate(node, ctx) {
  switch (node.k) {
    case "val": return node.v;
    case "ref": {
      const { sheet, r, c } = resolve(node, ctx);
      return sheet ? sheet.value(r, c) : ERR("#REF!");
    }
    case "range": {
      const a = resolve(node.a, ctx), b = resolve(node.b, ctx);
      if (!a.sheet) return ERR("#REF!");
      const list = [];
      for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++)
        for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) list.push(a.sheet.value(r, c));
      return { list };
    }
    case "neg": { const v = toNum(evaluate(node.a, ctx)); return isErr(v) ? v : node.sign === "-" ? -v : v; }
    case "pct": { const v = toNum(evaluate(node.a, ctx)); return isErr(v) ? v : v / 100; }
    case "bin": {
      let a = evaluate(node.a, ctx), b = evaluate(node.b, ctx);
      if (a && a.list) a = a.list[0];
      if (b && b.list) b = b.list[0];
      if (isErr(a)) return a;
      if (isErr(b)) return b;
      if (node.op === "&") return toStr(a) + toStr(b);
      if (["=", "<>", "<", ">", "<=", ">="].includes(node.op)) {
        const d = compare(a, b);
        return { "=": d === 0, "<>": d !== 0, "<": d < 0, ">": d > 0, "<=": d <= 0, ">=": d >= 0 }[node.op];
      }
      const x = toNum(a), y = toNum(b);
      if (isErr(x)) return x;
      if (isErr(y)) return y;
      switch (node.op) {
        case "+": return x + y;
        case "-": return x - y;
        case "*": return x * y;
        case "/": return y === 0 ? ERR("#DIV/0!") : x / y;
        case "^": return x ** y;
      }
      return ERR("#VALUE!");
    }
    case "fn": {
      const name = node.name;
      if (name === "IF") {
        const c = toBool(scalar(evaluate(node.args[0], ctx)));
        if (isErr(c)) return c;
        const pick = c ? node.args[1] : node.args[2];
        return pick ? scalar(evaluate(pick, ctx)) ?? 0 : c ? 0 : false;
      }
      if (name === "IFERROR") {
        const v = scalar(evaluate(node.args[0], ctx));
        return isErr(v) ? scalar(evaluate(node.args[1], ctx)) : v;
      }
      if (name === "ROW" || name === "COLUMN") {
        const arg = node.args[0];
        if (!arg) return name === "ROW" ? ctx.row : ctx.col;
        const p = resolve(arg.k === "range" ? arg.a : arg, ctx);
        return name === "ROW" ? p.r : p.c;
      }
      const f = FUNCS[name];
      if (!f) return ERR("#NAME?");
      const args = node.args.map(a => evaluate(a, ctx));
      const aggregate = ["SUM", "AVERAGE", "MIN", "MAX", "COUNT", "COUNTA", "COUNTIF", "SUMIF", "AND", "OR"].includes(name);
      return f(aggregate ? args : args.map(scalar));
    }
  }
  return ERR("#VALUE!");
}
const scalar = v => (v && typeof v === "object" && "list" in v ? v.list[0] : v);
function resolve(ref, ctx) {
  const sheet = ref.sheet ? ctx.book.sheet(ref.sheet) : ctx.sheet;
  return { sheet, r: ref.ar ? ref.r : ref.r + ctx.dr, c: ref.ac ? ref.c : ref.c + ctx.dc };
}

// ---------------------------------------------------------------- ブック・シート

class Sheet {
  constructor(book, name, doc) {
    this.book = book;
    this.name = name;
    this.cells = new Map();      // "r,c" → { v, f, s, shift }
    this.rows = new Map();       // r → { ht, hidden }
    this.cols = [];              // { min, max, width, hidden }
    this.merges = [];
    this.cf = [];                // { ranges, rules: [{ tree, dxf, stop }] }
    this.frozen = { x: 0, y: 0 };
    this.grid = true;
    this.defaultRowHt = 15;
    this.defaultColW = 8.43;
    this.maxR = 0;
    this.maxC = 0;
    if (doc) this.read(doc);
  }

  read(doc) {
    const ws = doc.documentElement;
    const view = all(ws, "sheetView")[0];
    if (view?.getAttribute("showGridLines") === "0") this.grid = false;
    const pane = all(ws, "pane")[0];
    if (pane && (pane.getAttribute("state") || "").startsWith("frozen")) {
      this.frozen = { x: num(pane.getAttribute("xSplit")), y: num(pane.getAttribute("ySplit")) };
    }
    const fmt = kid(ws, "sheetFormatPr");
    if (fmt) {
      this.defaultRowHt = num(fmt.getAttribute("defaultRowHeight"), 15);
      const dw = fmt.getAttribute("defaultColWidth");
      this.defaultColW = dw ? Number(dw) : num(fmt.getAttribute("baseColWidth"), 8) + 5 / 7;
    }
    this.cols = kids(kid(ws, "cols"), "col").map(c => ({
      min: num(c.getAttribute("min")), max: num(c.getAttribute("max")),
      width: c.getAttribute("width") != null ? Number(c.getAttribute("width")) : null,
      hidden: c.getAttribute("hidden") === "1",
    }));
    const shared = new Map();    // 共有の 式（si → { tree, r, c }）
    for (const row of kids(kid(ws, "sheetData"), "row")) {
      const r = num(row.getAttribute("r"));
      if (row.getAttribute("customHeight") === "1" || row.getAttribute("hidden") === "1" || row.getAttribute("ht")) {
        this.rows.set(r, { ht: row.getAttribute("ht") ? Number(row.getAttribute("ht")) : null, hidden: row.getAttribute("hidden") === "1" });
      }
      this.maxR = Math.max(this.maxR, r);
      for (const c of kids(row, "c")) {
        const p = parseRef(c.getAttribute("r"));
        const t = c.getAttribute("t"), vEl = kid(c, "v"), fEl = kid(c, "f");
        const cell = { s: num(c.getAttribute("s")) };
        if (t === "inlineStr") cell.v = textOf(kid(c, "is"));
        else if (vEl && !(fEl && vEl.textContent === "")) {   // openpyxl は 式の セルに 空の <v> を 書く（計算は ここで する）
          const raw = vEl.textContent;
          cell.v = t === "s" ? this.book.strings[num(raw)] ?? ""
                 : t === "b" ? raw === "1"
                 : t === "e" ? ERR(raw)
                 : t === "str" ? raw
                 : Number(raw);
        }
        if (fEl) {
          const ftext = fEl.textContent, si = fEl.getAttribute("si");
          try {
            if (fEl.getAttribute("t") === "shared" && si != null) {
              if (ftext) shared.set(si, { tree: parseFormula(ftext), r: p.r, c: p.c });
              const base = shared.get(si);
              if (base) { cell.tree = base.tree; cell.shift = { dr: p.r - base.r, dc: p.c - base.c }; }
            } else if (ftext) cell.tree = parseFormula(ftext);
          } catch { cell.tree = null; }
          cell.f = ftext || (si != null ? "(共有の 式)" : "");
        }
        if (cell.v !== undefined || cell.f || cell.s) {
          this.cells.set(p.r + "," + p.c, cell);
          this.maxR = Math.max(this.maxR, p.r);
          this.maxC = Math.max(this.maxC, p.c);
        }
      }
    }
    this.merges = all(ws, "mergeCell").map(m => parseRange(m.getAttribute("ref")));
    for (const m of this.merges) { this.maxR = Math.max(this.maxR, m.r2); this.maxC = Math.max(this.maxC, m.c2); }
    for (const cf of kids(ws, "conditionalFormatting")) {
      const ranges = (cf.getAttribute("sqref") || "").split(/\s+/).filter(Boolean).map(parseRange);
      const rules = kids(cf, "cfRule")
        .filter(rule => rule.getAttribute("type") === "expression")
        .map(rule => {
          let tree = null;
          try { tree = parseFormula(kid(rule, "formula")?.textContent || ""); } catch { /* 読めない 式は 使わない */ }
          return { tree, prio: num(rule.getAttribute("priority")), dxf: this.book.styles.dxfs[num(rule.getAttribute("dxfId"))], stop: rule.getAttribute("stopIfTrue") === "1" };
        })
        .filter(r => r.tree && r.dxf)
        .sort((a, b) => a.prio - b.prio);
      if (ranges.length && rules.length) this.cf.push({ ranges, rules });
    }
  }

  cell(r, c) { return this.cells.get(r + "," + c) || null; }

  // セルの 値（式なら 計算する）
  value(r, c) {
    const cell = this.cell(r, c);
    if (!cell) return null;
    if (cell.v !== undefined) return cell.v;
    if (!cell.f) return null;
    if (cell.busy) return ERR("#循環");
    if (!("calc" in cell)) {
      cell.busy = true;
      try {
        cell.calc = cell.tree
          ? scalar(evaluate(cell.tree, { book: this.book, sheet: this, row: r, col: c, dr: cell.shift?.dr || 0, dc: cell.shift?.dc || 0 }))
          : ERR("#NAME?");
      } catch { cell.calc = ERR("#VALUE!"); }
      cell.busy = false;
    }
    return cell.calc;
  }

  style(r, c) { const cell = this.cell(r, c); return this.book.styles.xfs[cell ? cell.s : 0] || this.book.styles.xfs[0] || {}; }

  // 条件付き書式で つく 書式（dxf）
  conditional(r, c) {
    for (const { ranges, rules } of this.cf) {
      if (!ranges.some(g => r >= g.r1 && r <= g.r2 && c >= g.c1 && c <= g.c2)) continue;
      const ctx = { book: this.book, sheet: this, row: r, col: c, dr: r - ranges[0].r1, dc: c - ranges[0].c1 };
      for (const rule of rules) {
        let ok = false;
        try { ok = toBool(scalar(evaluate(rule.tree, ctx))) === true; } catch { ok = false; }
        if (ok) return rule.dxf;
      }
    }
    return null;
  }

  colWidth(c) {
    const col = this.cols.find(x => c >= x.min && c <= x.max);
    if (col?.hidden) return 0;
    const w = col?.width ?? this.defaultColW;
    return Math.round(w * 7 + 5);
  }
  rowHeight(r) {
    const row = this.rows.get(r);
    if (row?.hidden) return 0;
    return Math.round((row?.ht ?? this.defaultRowHt) * 4 / 3);
  }
}

class Book {
  constructor() { this.sheets = []; this.strings = []; this.styles = null; }
  sheet(name) { return this.sheets.find(s => s.name === name) || null; }
}

export async function readBook(buf) {
  const files = await unzip(buf);
  const parser = new DOMParser(), utf8 = new TextDecoder();
  const xml = async name => {
    const data = files.get(name.replace(/^\//, ""));
    return data ? parser.parseFromString(utf8.decode(await data), "application/xml") : null;
  };
  const book = new Book();
  const theme = readTheme(await xml("xl/theme/theme1.xml"));
  book.styles = readStyles(await xml("xl/styles.xml"), theme);
  const ss = await xml("xl/sharedStrings.xml");
  book.strings = kids(ss?.documentElement, "si").map(textOf);
  const wb = await xml("xl/workbook.xml");
  if (!wb) throw new Error("エクセルの ファイルでは ありません（workbook.xml が ない）");
  const rels = await xml("xl/_rels/workbook.xml.rels");
  const target = new Map(all(rels, "Relationship").map(r => [r.getAttribute("Id"), r.getAttribute("Target")]));
  for (const s of all(wb, "sheet")) {
    let path = target.get(s.getAttribute("r:id")) || "";
    path = path.startsWith("/") ? path.slice(1) : "xl/" + path;
    const sheet = new Sheet(book, s.getAttribute("name"), null);
    sheet.hidden = s.getAttribute("state") === "hidden" || s.getAttribute("state") === "veryHidden";
    sheet.doc = await xml(path);
    book.sheets.push(sheet);
  }
  // 別の シートを 参照する 式が あるので、ぜんぶ 並べてから 読む
  for (const sheet of book.sheets) { if (sheet.doc) sheet.read(sheet.doc); delete sheet.doc; }
  return book;
}
