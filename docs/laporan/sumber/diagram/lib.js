/* eslint-disable @typescript-eslint/no-unused-vars -- the helpers are called from the diagram HTML pages */
// Tiny SVG drawing helpers for the report diagrams. Each diagram page calls draw(width, height, fn).
const NS = "http://www.w3.org/2000/svg";
const C = { ink: "#1f2937", line: "#374151", fill: "#ffffff", soft: "#f0fdf4", accent: "#dcfce7", brand: "#15803d", grey: "#f3f4f6", note: "#fef9c3" };
let svg;

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  (parent || svg).appendChild(e);
  return e;
}

function draw(w, h, fn) {
  document.body.style.margin = "0";
  document.body.style.background = "#fff";
  svg = el("svg", { xmlns: NS, width: w, height: h, viewBox: `0 0 ${w} ${h}`, "font-family": "Arial, Helvetica, sans-serif" }, document.body);
  const defs = el("defs", {});
  for (const [id, fill] of [["arrow", C.line], ["open", "none"]]) {
    const m = el("marker", { id, viewBox: "0 0 12 12", refX: 11, refY: 6, markerWidth: 11, markerHeight: 11, orient: "auto-start-reverse" }, defs);
    el("path", { d: id === "arrow" ? "M0,1 L12,6 L0,11 z" : "M0,1 L12,6 L0,11", fill, stroke: C.line, "stroke-width": 1.4 }, m);
  }
  el("rect", { x: 0, y: 0, width: w, height: h, fill: "#fff" });
  fn();
}

function text(x, y, str, o = {}) {
  const lines = String(str).split("\n");
  const size = o.size || 15;
  const lh = size * 1.25;
  const t = el("text", { x, y: y - ((lines.length - 1) * lh) / 2, "font-size": size, "text-anchor": o.anchor || "middle", "dominant-baseline": "middle", fill: o.color || C.ink, "font-weight": o.bold ? "bold" : "normal", "font-style": o.italic ? "italic" : "normal" });
  lines.forEach((ln, i) => {
    const s = el("tspan", { x, dy: i === 0 ? 0 : lh }, t);
    s.textContent = ln;
  });
  return t;
}

function box(x, y, w, h, label, o = {}) {
  el("rect", { x, y, width: w, height: h, rx: o.rx ?? 8, fill: o.fill || C.fill, stroke: o.stroke || C.line, "stroke-width": o.sw || 1.5, "stroke-dasharray": o.dash || "" });
  if (label) text(x + w / 2, y + h / 2, label, o);
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, l: x, r: x + w, t: y, b: y + h };
}

function group(x, y, w, h, title, o = {}) {
  el("rect", { x, y, width: w, height: h, rx: 12, fill: o.fill || C.grey, stroke: o.stroke || "#9ca3af", "stroke-width": 1.5, "stroke-dasharray": o.dash || "6 4" });
  const right = o.titleAnchor === "end";
  text(right ? x + w - 14 : x + 14, y + 20, title, { anchor: right ? "end" : "start", bold: true, size: o.size || 16, color: o.color || C.ink });
}

function ellipse(cx, cy, rx, ry, label, o = {}) {
  el("ellipse", { cx, cy, rx, ry, fill: o.fill || C.fill, stroke: C.line, "stroke-width": 1.5 });
  text(cx, cy, label, o);
  return { cx, cy, rx, ry };
}

function diamond(cx, cy, w, h, label, o = {}) {
  el("polygon", { points: `${cx},${cy - h / 2} ${cx + w / 2},${cy} ${cx},${cy + h / 2} ${cx - w / 2},${cy}`, fill: o.fill || C.fill, stroke: C.line, "stroke-width": 1.5 });
  if (label) text(cx, cy, label, { size: o.size || 13 });
  return { cx, cy, l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 };
}

function path(points, o = {}) {
  const d = points.map((p, i) => (i ? "L" : "M") + p[0] + "," + p[1]).join(" ");
  el("path", { d, fill: "none", stroke: C.line, "stroke-width": o.sw || 1.5, "stroke-dasharray": o.dash || "", "marker-end": o.head === "none" ? "" : `url(#${o.head || "arrow"})`, "marker-start": o.tail ? `url(#${o.tail})` : "" });
  if (o.label) {
    const [a, b] = o.at != null ? [points[o.at], points[o.at + 1]] : [points[0], points[1]];
    const lx = (a[0] + b[0]) / 2 + (o.dx || 0);
    const ly = (a[1] + b[1]) / 2 + (o.dy || 0);
    const t = text(lx, ly, o.label, { size: o.size || 13, italic: o.italic, anchor: o.anchor || "middle" });
    if (o.bg !== false) {
      const bb = t.getBBox();
      const r = el("rect", { x: bb.x - 3, y: bb.y - 1, width: bb.width + 6, height: bb.height + 2, fill: "#fff" });
      svg.insertBefore(r, t);
    }
  }
}

function actor(x, y, label) {
  el("circle", { cx: x, cy: y - 34, r: 11, fill: "#fff", stroke: C.line, "stroke-width": 1.6 });
  el("path", { d: `M${x},${y - 23} L${x},${y + 8} M${x - 20},${y - 12} L${x + 20},${y - 12} M${x},${y + 8} L${x - 15},${y + 32} M${x},${y + 8} L${x + 15},${y + 32}`, stroke: C.line, "stroke-width": 1.6, fill: "none" });
  text(x, y + 50, label, { bold: true });
  return { x, y };
}

function startNode(cx, cy) {
  el("circle", { cx, cy, r: 11, fill: C.ink });
  return { cx, cy, t: cy - 11, b: cy + 11, l: cx - 11, r: cx + 11 };
}

function endNode(cx, cy) {
  el("circle", { cx, cy, r: 13, fill: "#fff", stroke: C.ink, "stroke-width": 2 });
  el("circle", { cx, cy, r: 8, fill: C.ink });
  return { cx, cy, t: cy - 13, b: cy + 13, l: cx - 13, r: cx + 13 };
}

// Activity node: rounded box with given centre.
function act(cx, cy, w, h, label, o = {}) {
  return box(cx - w / 2, cy - h / 2, w, h, label, { rx: 16, size: o.size || 14, fill: o.fill || C.accent, ...o });
}
