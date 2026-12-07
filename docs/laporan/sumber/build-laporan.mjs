// Builds docs/laporan/Laporan-TA-BacaIQRA.docx from the text files in isi/.
// Afterwards run update-word.ps1: Word fills the fields (lists, numbers, cross-references) and exports the PDF.
//
// Markup of isi/*.txt, one block per line:
//   # TITLE            front or back page title (in the table of contents)
//   #BAB I|TITLE       chapter (Heading 1), each in its own section
//   ## / ###           Heading 2 / Heading 3
//   1. text            numbered list item (consecutive items form one list)
//   | a | b |          table row, right after an @tab line (first row is the header)
//   @fig key | diagram:name or shot:name | caption | width in cm
//   @tab key | caption | column widths in cm
//   @code ... @end     code listing
//   @def term|text     term with its description
//   @sign a|b||c       signature lines (empty item = blank line)
//   @abstract text, @keywords text, @ref text
//   inline: **bold**, *italic*, {fig:key} and {tab:key} cross-references
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  HeightRule,
  ImageRun,
  LevelFormat,
  NumberFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";

const here = path.dirname(fileURLToPath(import.meta.url));
const laporanDir = path.dirname(here);
// Options: --isi <folder in sumber/> (default isi), --out <file name in docs/laporan/> (default Laporan-TA-BacaIQRA.docx),
// --sampul-ringkas (cover without the logo box, participant number and batch lines),
// --daftar-polos (lists of figures and tables laid out like the table of contents: no hanging indent;
// run update-word.ps1 with -DaftarPolos too, which removes the bold caption labels from those lists).
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const ISI_DIR = path.join(here, arg("--isi") ?? "isi");
const OUT = path.join(laporanDir, arg("--out") ?? "Laporan-TA-BacaIQRA.docx");
const COMPACT_COVER = process.argv.includes("--sampul-ringkas");
const PLAIN_LISTS = process.argv.includes("--daftar-polos");
// Screenshots (and logo.png for the cover) are looked up in these folders, first match wins.
const SHOT_DIRS = [path.join(laporanDir, "screenshot"), path.resolve(laporanDir, "../../../laporan-ta/screenshot")];
const FIG_DIR = path.join(here, "gambar");

const FONT = "Times New Roman";
const FONTS = { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT };
const TEXT_W = 7937; // A4 width 11906 minus left 2268 (4 cm) and right 1701 (3 cm)
const cm = (v) => Math.round(v * 566.929);
const cmToPx = (v) => (v / 2.54) * 96;
const MAX_FIG_CM = 14;
const MAX_FIG_H_CM = 19;
const PLACEHOLDER = /(\[(?:DATA|SCREENSHOT) BELUM TERSEDIA[^\]]*\])/;
const ARABIC = /([\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:\s+[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]+)*)/;
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5 };

// ---------- Parsing ----------

function parse() {
  const files = fs.readdirSync(ISI_DIR).filter((f) => f.endsWith(".txt")).sort();
  const blocks = [];
  for (const file of files) {
    const lines = fs.readFileSync(path.join(ISI_DIR, file), "utf8").replace(/\r/g, "").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const where = `${file}:${i + 1}`;
      if (!line.trim()) continue;
      if (line.startsWith("@code")) {
        const code = [];
        while (++i < lines.length && lines[i] !== "@end") code.push(lines[i]);
        blocks.push({ t: "code", lines: code });
      } else if (line.startsWith("#BAB ")) {
        const [num, title] = line.slice(5).split("|");
        blocks.push({ t: "bab", num, title });
      } else if (line.startsWith("### ")) blocks.push({ t: "h3", text: line.slice(4), where });
      else if (line.startsWith("## ")) blocks.push({ t: "h2", text: line.slice(3), where });
      else if (line.startsWith("# ")) blocks.push({ t: "title", text: line.slice(2) });
      else if (/^\d+\. /.test(line)) {
        const prev = blocks[blocks.length - 1];
        const text = line.replace(/^\d+\. /, "");
        if (prev && prev.t === "list") prev.items.push({ text, where });
        else blocks.push({ t: "list", items: [{ text, where }] });
      } else if (line.startsWith("|")) {
        const prev = blocks[blocks.length - 1];
        if (!prev || prev.t !== "tab") throw new Error(`${where}: table row without @tab`);
        prev.rows.push(line.replace(/^\|\s*|\s*\|$/g, "").split(/\s*\|\s*/));
      } else if (line.startsWith("@fig ")) {
        const [key, src, caption, width] = line.slice(5).split(/\s*\|\s*/);
        blocks.push({ t: "fig", key, src, caption, width: Number(width), where });
      } else if (line.startsWith("@tab ")) {
        const [key, caption, widths] = line.slice(5).split(/\s*\|\s*/);
        blocks.push({ t: "tab", key, caption, widths: widths.split(",").map(Number), rows: [], where });
      } else if (line.startsWith("@def ")) {
        const [term, text] = line.slice(5).split("|");
        blocks.push({ t: "def", term, text, where });
      } else if (line.startsWith("@sign ")) blocks.push({ t: "sign", lines: line.slice(6).split("|") });
      else if (line.startsWith("@abstract ")) blocks.push({ t: "abstract", text: line.slice(10), where });
      else if (line.startsWith("@keywords ")) blocks.push({ t: "keywords", text: line.slice(10), where });
      else if (line.startsWith("@ref ")) blocks.push({ t: "ref", text: line.slice(5), where });
      else if (line.startsWith("@")) throw new Error(`${where}: unknown directive ${line.split(" ")[0]}`);
      else blocks.push({ t: "p", text: line, where });
    }
  }
  return blocks;
}

// Numbers figures and tables per chapter so cross-references can carry their text before Word updates them.
function number(blocks) {
  const labels = {};
  let chapter = 0;
  let fig = 0;
  let tab = 0;
  let appendix = false;
  for (const b of blocks) {
    if (b.t === "bab") {
      chapter = ROMAN[b.num];
      fig = 0;
      tab = 0;
    } else if (b.t === "title") {
      chapter = 0;
      appendix = b.text === "LAMPIRAN";
    } else if ((b.t === "fig" || b.t === "tab") && chapter && !appendix) {
      b.chapter = chapter;
      b.n = b.t === "fig" ? ++fig : ++tab;
      const label = `${b.t === "fig" ? "Gambar" : "Tabel"} ${chapter}.${b.n}`;
      const id = `${b.t}:${b.key}`;
      if (labels[id]) throw new Error(`${b.where}: duplicate ${id}`);
      labels[id] = label;
    }
  }
  return labels;
}

// ---------- Fields ----------
// docx-js writes each field as a placeholder run; finish() turns it into a complex field
// (begin, instruction, separate, cached result, end) that keeps the run's formatting.

const fields = [];
function field(instr, cached, props = {}) {
  fields.push({ instr, cached });
  return new TextRun({ ...props, text: `\u27E6F${fields.length - 1}\u27E7` });
}

const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function finish(buffer) {
  const zip = unzipSync(new Uint8Array(buffer));
  let xml = strFromU8(zip["word/document.xml"]);
  let replaced = 0;
  xml = xml.replace(
    /<w:r>(<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr>)?<w:t(?: [^>]*)?>\u27E6F(\d+)\u27E7<\/w:t><\/w:r>/g,
    (_, rPr = "", idx) => {
      const f = fields[Number(idx)];
      replaced++;
      const run = (inner) => `<w:r>${rPr}${inner}</w:r>`;
      return (
        run('<w:fldChar w:fldCharType="begin"/>') +
        run(`<w:instrText xml:space="preserve"> ${xmlEscape(f.instr)} </w:instrText>`) +
        run('<w:fldChar w:fldCharType="separate"/>') +
        run(`<w:t xml:space="preserve">${xmlEscape(f.cached)}</w:t>`) +
        run('<w:fldChar w:fldCharType="end"/>')
      );
    },
  );
  if (replaced !== fields.length || xml.includes("\u27E6")) {
    throw new Error(`fields: ${replaced} of ${fields.length} replaced`);
  }
  zip["word/document.xml"] = strToU8(xml);
  return Buffer.from(zipSync(zip));
}

// ---------- Inline text ----------

let labels = {};

// Lets long paths and identifiers wrap after "/" or "_" instead of overflowing narrow columns.
function softBreaks(text) {
  return text.replace(/\S{12,}/g, (w) => (w.startsWith("http") ? w : w.replace(/([/_])(?=\S)/g, "$1\u200B")));
}

function styledRuns(text, props) {
  const out = [];
  for (const part of text.split(PLACEHOLDER)) {
    if (!part) continue;
    if (PLACEHOLDER.test(part)) {
      out.push(new TextRun({ ...props, text: part, highlight: "yellow" }));
      continue;
    }
    for (const seg of part.split(ARABIC)) {
      if (!seg) continue;
      if (ARABIC.test(seg)) out.push(new TextRun({ ...props, text: seg, rightToLeft: true, size: 28, sizeComplexScript: 28 }));
      else out.push(new TextRun({ ...props, text: softBreaks(seg) }));
    }
  }
  return out;
}

function runs(text, base = {}, where = "") {
  const out = [];
  for (const piece of text.split(/(\{(?:fig|tab):\w+\})/)) {
    const ref = piece.match(/^\{(fig|tab):(\w+)\}$/);
    if (ref) {
      const label = labels[`${ref[1]}:${ref[2]}`];
      if (!label) throw new Error(`${where}: unknown reference ${piece}`);
      out.push(field(`REF _Ref_${ref[1]}_${ref[2]} \\h \\* CHARFORMAT`, label, base));
      continue;
    }
    let bold = false;
    let italics = false;
    let buf = "";
    const flush = () => {
      if (buf) out.push(...styledRuns(buf, { ...base, ...(bold && { bold }), ...(italics && { italics }) }));
      buf = "";
    };
    for (let i = 0; i < piece.length; i++) {
      if (piece[i] === "*" && piece[i + 1] === "*") {
        flush();
        bold = !bold;
        i++;
      } else if (piece[i] === "*") {
        flush();
        italics = !italics;
      } else buf += piece[i];
    }
    flush();
    if (bold || italics) throw new Error(`${where}: unclosed * in "${piece}"`);
  }
  return out;
}

// ---------- Blocks ----------

const noIndent = { firstLine: 0 };

function imageInfo(file) {
  const data = fs.readFileSync(file);
  if (data.readUInt32BE(0) === 0x89504e47) return { data, type: "png", w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  if (data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i < data.length) {
      if (data[i] !== 0xff) {
        i++;
        continue;
      }
      const m = data[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { data, type: "jpg", h: data.readUInt16BE(i + 5), w: data.readUInt16BE(i + 7) };
      }
      i += 2 + data.readUInt16BE(i + 2);
    }
  }
  throw new Error(`unsupported image ${file}`);
}

function findImage(src) {
  const [kind, name] = src.split(":");
  if (kind === "diagram") {
    const file = path.join(FIG_DIR, `${name}.png`);
    if (!fs.existsSync(file)) throw new Error(`missing diagram ${file}`);
    return { file, name: `${name}.png` };
  }
  for (const dir of SHOT_DIRS) {
    for (const ext of [".png", ".jpg", ".jpeg"]) {
      const file = path.join(dir, name + ext);
      if (fs.existsSync(file)) return { file, name: name + ext };
    }
  }
  return { file: null, name: `${name}.png` };
}

function imageParagraph(file, widthCm, props = {}) {
  const img = imageInfo(file);
  let w = Math.min(widthCm, MAX_FIG_CM);
  if ((w * img.h) / img.w > MAX_FIG_H_CM) w = (MAX_FIG_H_CM * img.w) / img.h;
  const width = Math.round(cmToPx(w));
  const height = Math.round((width * img.h) / img.w);
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    indent: noIndent,
    spacing: { before: 240, after: 0, line: 240 },
    keepNext: true,
    ...props,
    children: [new ImageRun({ type: img.type, data: img.data, transformation: { width, height } })],
  });
}

const dashed = { style: BorderStyle.DASHED, size: 8, color: "808080" };

function placeholderBox(text, widthCm, heightCm) {
  const w = cm(widthCm);
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: w, type: WidthType.DXA },
    columnWidths: [w],
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        height: { value: cm(heightCm), rule: HeightRule.EXACT },
        children: [
          new TableCell({
            width: { size: w, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
            borders: { top: dashed, bottom: dashed, left: dashed, right: dashed },
            margins: { left: 113, right: 113 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                indent: noIndent,
                spacing: { line: 240 },
                keepNext: true,
                children: [new TextRun({ text, highlight: "yellow" })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

// Small spacer so a placeholder box does not touch the text above it.
const spacer = () => new Paragraph({ indent: noIndent, spacing: { line: 240 }, keepNext: true, children: [] });

function captionLabel(kind, b) {
  const label = kind === "fig" ? "Gambar" : "Tabel";
  return new Bookmark({
    id: `_Ref_${kind}_${b.key}`,
    children: [
      new TextRun({ text: `${label} ${b.chapter}.`, bold: true }),
      field(`SEQ ${label} \\* ARABIC \\s 1`, String(b.n), { bold: true }),
    ],
  });
}

function figure(b) {
  const out = [];
  const img = findImage(b.src);
  if (img.file) out.push(imageParagraph(img.file, b.width));
  else {
    const phone = b.width <= 8;
    out.push(spacer(), placeholderBox(`[SCREENSHOT BELUM TERSEDIA: ${img.name}]`, phone ? b.width : MAX_FIG_CM, phone ? 8 : 4.5));
  }
  const caption = b.n
    ? [captionLabel("fig", b), new TextRun(" "), ...runs(b.caption, {}, b.where)]
    : runs(`**${b.caption}**`, {}, b.where);
  out.push(new Paragraph({ style: "Caption", children: caption }));
  return out;
}

function dataTable(b) {
  const total = b.widths.reduce((a, c) => a + c, 0);
  const widths = b.widths.map((w) => Math.round((w / total) * TEXT_W));
  widths[widths.length - 1] += TEXT_W - widths.reduce((a, c) => a + c, 0);
  const cols = widths.length;
  // Short tables stay on one page. Long ones may break, but never leave fewer than three rows
  // under the header on the first page, nor a single row alone on the last.
  const n = b.rows.length;
  const keepTogether = n <= 16;
  const rows = b.rows.map((cells, r) => {
    if (cells.length !== cols) throw new Error(`${b.where}: row ${r + 1} has ${cells.length} cells, expected ${cols}`);
    const header = r === 0;
    const keep = keepTogether ? r < n - 1 : r <= 3 || r === n - 2;
    return new TableRow({
      tableHeader: header,
      cantSplit: true,
      children: cells.map(
        (text, c) =>
          new TableCell({
            width: { size: widths[c], type: WidthType.DXA },
            verticalAlign: header ? VerticalAlign.CENTER : VerticalAlign.TOP,
            shading: header ? { type: ShadingType.CLEAR, fill: "D9D9D9", color: "auto" } : undefined,
            children: [
              new Paragraph({
                style: "IsiTabel",
                alignment: header || /^(\*\*)?[\d.,]+(\*\*)?$/.test(text) ? AlignmentType.CENTER : AlignmentType.LEFT,
                keepNext: keep,
                children: runs(text, header ? { bold: true } : {}, b.where),
              }),
            ],
          }),
      ),
    });
  });
  const caption = b.n
    ? [captionLabel("tab", b), new TextRun(" "), ...runs(b.caption, {}, b.where)]
    : runs(`**${b.caption}**`, {}, b.where);
  return [
    new Paragraph({ style: "Caption", keepNext: true, spacing: { before: 240, after: 120 }, children: caption }),
    new Table({
      width: { size: TEXT_W, type: WidthType.DXA },
      columnWidths: widths,
      layout: TableLayoutType.FIXED,
      // Wide tables get narrower cell padding so words such as "Menyelesaikan" are not split.
      margins: cols >= 6 ? { left: 57, right: 57, top: 28, bottom: 28 } : { left: 85, right: 85, top: 28, bottom: 28 },
      rows,
    }),
  ];
}

function codeBlock(b) {
  return b.lines.map(
    (line, i) =>
      new Paragraph({
        style: "Kode",
        keepNext: i < b.lines.length - 1,
        spacing: { before: i === 0 ? 120 : 0, after: i === b.lines.length - 1 ? 240 : 0 },
        children: line ? [new TextRun(line)] : [],
      }),
  );
}

let listCount = 0;

function list(b) {
  const reference = `daftar-${listCount++}`;
  return b.items.map((item) => new Paragraph({ numbering: { reference, level: 0 }, children: runs(item.text, {}, item.where) }));
}

// ---------- Cover and lists of contents ----------

function cover() {
  const line = (text, o = {}) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      indent: noIndent,
      spacing: { line: 276, before: o.before || 0, after: 0 },
      children: o.children || [new TextRun({ text, bold: o.bold, size: o.size || 24 })],
    });
  const ph = (text) => new TextRun({ text, highlight: "yellow" });
  const logoFile = SHOT_DIRS.flatMap((d) => ["logo.png", "logo.jpg"].map((f) => path.join(d, f))).find((f) => fs.existsSync(f));
  return [
    line("LAPORAN TUGAS AKHIR", { bold: true, size: 28 }),
    line("BacaIQRA: APLIKASI WEB LATIHAN PELAFALAN HURUF HIJAIYAH BERBASIS NEXT.JS DAN SUPABASE", { bold: true, size: 28, before: 720 }),
    line("Diajukan sebagai salah satu syarat kelulusan Pelatihan Berbasis Kompetensi Kejuruan Fullstack Developer", { before: 480 }),
    logoFile ? imageParagraph(logoFile, 4.5, { spacing: { before: 960, after: 960 }, keepNext: false }) : line("", { before: 1000 }),
    ...(logoFile || COMPACT_COVER ? [] : [placeholderBox("[DATA BELUM TERSEDIA: logo lembaga]", 4.5, 4.5)]),
    line("Disusun oleh:", { before: logoFile ? 0 : COMPACT_COVER ? 3000 : 1200 }),
    line("Yoga Pratama Fajri", { bold: true, before: 120 }),
    ...(COMPACT_COVER ? [] : [line("", { children: [new TextRun("Nomor Peserta: "), ph("[DATA BELUM TERSEDIA]")] })]),
    line("KEMENTERIAN KETENAGAKERJAAN REPUBLIK INDONESIA", { bold: true, before: COMPACT_COVER ? 3000 : 2100 }),
    line("BALAI PELATIHAN VOKASI DAN PRODUKTIVITAS (BPVP) PADANG", { bold: true }),
    line("KEJURUAN TEKNOLOGI INFORMASI DAN KOMUNIKASI \u2013 FULLSTACK DEVELOPER", { bold: true }),
    ...(COMPACT_COVER ? [] : [line("", { children: [new TextRun({ text: "ANGKATAN ", bold: true }), ph("[DATA BELUM TERSEDIA]")] })]),
    line("2026", { bold: true }),
  ];
}

const pageTitle = (text, first = false) =>
  new Paragraph({ style: "JudulHalaman", outlineLevel: 0, pageBreakBefore: !first, children: runs(text) });

function listOf(title, instr, hint) {
  return [
    pageTitle(title),
    new Paragraph({ indent: noIndent, children: [field(instr, hint)] }),
  ];
}

// ---------- Document ----------

function build() {
  const blocks = parse();
  labels = number(blocks);

  const sections = [];
  let current = null;
  let prev = null;
  let abstractWords = 0;
  const open = (kind, opts = {}) => {
    current = { kind, children: [], ...opts };
    sections.push(current);
  };
  const add = (...items) => current.children.push(...items);

  open("front");
  add(...cover());

  blocks.forEach((b, idx) => {
    const afterTable = prev === "tab";
    const next = blocks[idx + 1];
    switch (b.t) {
      case "title":
        if (b.text === "DAFTAR PUSTAKA") open("back");
        add(pageTitle(b.text, current.children.length === 0));
        break;
      case "bab":
        if (current.kind === "front") {
          add(...listOf("DAFTAR ISI", 'TOC \\o "1-3" \\h \\z \\u', "Perbarui field untuk menampilkan daftar isi."));
          add(...listOf("DAFTAR GAMBAR", 'TOC \\h \\z \\c "Gambar"', "Perbarui field untuk menampilkan daftar gambar."));
          add(...listOf("DAFTAR TABEL", 'TOC \\h \\z \\c "Tabel"', "Perbarui field untuk menampilkan daftar tabel."));
        }
        open("bab", { first: b.num === "I" });
        add(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun(`BAB ${b.num}`), new TextRun({ text: b.title, break: 1 })],
          }),
        );
        break;
      case "h2": {
        const appendix = b.text.match(/^Lampiran (\d+)\./);
        add(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            pageBreakBefore: Boolean(appendix && Number(appendix[1]) > 1),
            children: runs(b.text, {}, b.where),
          }),
        );
        break;
      }
      case "h3":
        add(new Paragraph({ heading: HeadingLevel.HEADING_3, children: runs(b.text, {}, b.where) }));
        break;
      case "p":
        add(
          new Paragraph({
            spacing: afterTable ? { before: 240 } : undefined,
            // An introduction stays on the page of the code or signature it introduces.
            keepNext: Boolean(next && (next.t === "code" || next.t === "sign")),
            keepLines: Boolean(next && (next.t === "code" || next.t === "sign")),
            children: runs(b.text, {}, b.where),
          }),
        );
        break;
      case "list":
        add(...list(b));
        break;
      case "fig":
        add(...figure(b));
        break;
      case "tab":
        add(...dataTable(b));
        break;
      case "code":
        add(...codeBlock(b));
        break;
      case "def":
        add(
          new Paragraph({ keepNext: true, indent: noIndent, children: runs(`**${b.term}**`, {}, b.where) }),
          new Paragraph({ children: runs(b.text, {}, b.where) }),
        );
        break;
      case "sign":
        b.lines.forEach((text, i) =>
          add(
            new Paragraph({
              alignment: AlignmentType.LEFT,
              indent: { left: cm(8), firstLine: 0 },
              spacing: { before: i === 0 ? 480 : 0 },
              keepNext: i < b.lines.length - 1,
              children: runs(text),
            }),
          ),
        );
        break;
      case "abstract":
        abstractWords = b.text.split(/\s+/).filter(Boolean).length;
        add(new Paragraph({ children: runs(b.text, {}, b.where) }));
        break;
      case "keywords":
        add(
          new Paragraph({
            indent: noIndent,
            spacing: { before: 240 },
            children: [new TextRun({ text: "Kata kunci: ", bold: true }), ...runs(b.text, {}, b.where)],
          }),
        );
        break;
      case "ref":
        add(new Paragraph({ style: "Pustaka", children: runs(b.text, {}, b.where) }));
        break;
      default:
        throw new Error(`unhandled block ${b.t}`);
    }
    prev = b.t;
  });

  const footerWithNumber = () =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: noIndent,
          spacing: { line: 240 },
          children: [new TextRun({ children: [PageNumber.CURRENT] })],
        }),
      ],
    });
  const emptyFooter = () => new Footer({ children: [new Paragraph({ indent: noIndent, children: [] })] });
  const margin = { top: 1701, right: 1701, bottom: 1701, left: 2268, header: 850, footer: 850, gutter: 0 };
  const size = { width: 11906, height: 16838 };

  const docSections = sections.map((s) => {
    const front = s.kind === "front";
    const pageNumbers = front
      ? { start: 1, formatType: NumberFormat.LOWER_ROMAN }
      : s.first
        ? { start: 1, formatType: NumberFormat.DECIMAL }
        : { formatType: NumberFormat.DECIMAL };
    // Front matter and chapters hide the number on their first page (cover, first page of each BAB) but still count it.
    const titlePage = s.kind !== "back";
    return {
      properties: { page: { size, margin, pageNumbers }, titlePage },
      footers: titlePage ? { default: footerWithNumber(), first: emptyFooter() } : { default: footerWithNumber() },
      children: s.children,
    };
  });

  const toc = (id, name, left, o = {}) => ({
    id,
    name,
    basedOn: "Normal",
    next: "Normal",
    run: o.run || {},
    paragraph: {
      alignment: AlignmentType.LEFT,
      indent: { left, firstLine: 0, ...(o.hanging && { hanging: o.hanging }) },
      spacing: { line: 240, before: 0, after: 120 },
      tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W, leader: "dot" }],
    },
  });

  const doc = new Document({
    creator: "Yoga Pratama Fajri",
    title: "Laporan Tugas Akhir BacaIQRA",
    compatabilityModeVersion: 15,
    styles: {
      default: {
        document: {
          run: { font: FONTS, size: 24 },
          paragraph: { alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, before: 0, after: 0 }, indent: { firstLine: 709 } },
        },
        heading1: {
          run: { font: FONTS, size: 28, bold: true, allCaps: true, color: "000000" },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { line: 360, before: 0, after: 480 }, indent: noIndent, keepNext: true, keepLines: true },
        },
        heading2: {
          run: { font: FONTS, size: 24, bold: true, color: "000000" },
          paragraph: { alignment: AlignmentType.LEFT, spacing: { line: 360, before: 240, after: 0 }, indent: noIndent, keepNext: true, keepLines: true },
        },
        heading3: {
          run: { font: FONTS, size: 24, bold: true, color: "000000" },
          paragraph: { alignment: AlignmentType.LEFT, spacing: { line: 360, before: 120, after: 0 }, indent: noIndent, keepNext: true, keepLines: true },
        },
      },
      paragraphStyles: [
        {
          id: "JudulHalaman",
          name: "Judul Halaman",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { size: 28, bold: true, allCaps: true },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 480 }, indent: noIndent, keepNext: true },
        },
        {
          id: "Caption",
          name: "caption",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { size: 24, italics: false, color: "000000" },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { line: 240, before: 120, after: 240 }, indent: noIndent },
        },
        {
          id: "IsiTabel",
          name: "Isi Tabel",
          basedOn: "Normal",
          next: "IsiTabel",
          quickFormat: true,
          paragraph: { alignment: AlignmentType.LEFT, spacing: { line: 240, before: 0, after: 0 }, indent: noIndent },
        },
        {
          id: "Kode",
          name: "Kode Program",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: "Courier New", size: 20 },
          paragraph: {
            alignment: AlignmentType.LEFT,
            spacing: { line: 240 },
            indent: { left: 113, right: 113, firstLine: 0 },
            shading: { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
            border: {
              top: { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6", space: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6", space: 4 },
              left: { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6", space: 4 },
              right: { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6", space: 4 },
            },
          },
        },
        {
          id: "Pustaka",
          name: "Daftar Pustaka",
          basedOn: "Normal",
          next: "Pustaka",
          quickFormat: true,
          paragraph: { alignment: AlignmentType.LEFT, spacing: { line: 240, before: 0, after: 240 }, indent: { left: 709, hanging: 709 } },
        },
        toc("TOC1", "toc 1", 0, { run: { bold: true } }),
        toc("TOC2", "toc 2", 284),
        toc("TOC3", "toc 3", 567),
        PLAIN_LISTS ? toc("TableofFigures", "table of figures", 0) : toc("TableofFigures", "table of figures", 1276, { hanging: 1276 }),
      ],
    },
    numbering: {
      config: Array.from({ length: listCount }, (_, i) => ({
        reference: `daftar-${i}`,
        levels: [
          {
            level: 0,
            format: LevelFormat.DECIMAL,
            text: "%1.",
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 426, hanging: 426 } } },
          },
        ],
      })),
    },
    sections: docSections,
  });

  return { doc, abstractWords, blocks };
}

const { doc, abstractWords, blocks } = build();
const buffer = finish(await Packer.toBuffer(doc));
fs.writeFileSync(OUT, buffer);

const figs = blocks.filter((b) => b.t === "fig");
const missing = figs.filter((b) => !findImage(b.src).file).map((b) => findImage(b.src).name);
console.log(`ditulis: ${OUT}`);
console.log(`gambar: ${figs.length} (tangkapan layar belum ada: ${missing.length}), tabel: ${blocks.filter((b) => b.t === "tab").length}, field: ${fields.length}`);
console.log(`abstrak: ${abstractWords} kata`);
if (missing.length) console.log(`belum ada: ${missing.join(", ")}`);
