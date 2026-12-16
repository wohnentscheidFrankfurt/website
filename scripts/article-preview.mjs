// Makes the link preview pictures of a blog article: npm run article:preview -- <id>
// It reads src/content/blog/<id>.md itself, not through Astro: there the article fails while preview.jpg is missing.
// It never edits the Markdown file. How to add an article: docs/add-article.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { parse } from "yaml";
import { cropBox, FOCUS, localizedArticle, ownEnglishPreview, PREVIEW_SIZE } from "../src/lib/blog.ts";

const { width: WIDTH, height: HEIGHT } = PREVIEW_SIZE;
const MAX_BYTES = 300 * 1024;
/** White space around a chart. */
const MARGIN = 40;
/** Apps show the picture about 500 px wide. There the credit is still 12 px. */
const CREDIT_SIZE = 28;
const PAD = { x: 14, y: 10 };
/** White on this ground keeps 4.5:1 even over a white photo. A chart stands on white, so its credit is plain ink. */
const CREDIT_STYLE = {
  photo: { color: "#ffffff", background: { r: 0, g: 0, b: 0, alpha: 0.72 } },
  chart: { color: "#111111", background: "#ffffff" },
};

/** The credit as a PNG. A long one wraps, at most as wide as the preview. */
export async function creditLabel(credit, kind) {
  const { color, background } = CREDIT_STYLE[kind];
  const escaped = credit.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const text = await sharp({
    text: {
      text: `<span foreground="${color}">${escaped}</span>`,
      font: `sans bold ${CREDIT_SIZE}px`, dpi: 72, rgba: true, width: WIDTH - 2 * PAD.x, wrap: "word-char",
    },
  }).png().toBuffer({ resolveWithObject: true });
  const { width, height } = text.info;
  return sharp({ create: { width: width + 2 * PAD.x, height: height + 2 * PAD.y, channels: 4, background } })
    .composite([{ input: text.data, left: PAD.x, top: PAD.y }]).png().toBuffer();
}

/** The preview picture as a JPEG. A photo is cropped around `focus`, a chart stands whole on white. */
export async function previewPicture({ file, kind, focus = "50% 50%", credit }) {
  const label = credit && (await creditLabel(credit, kind));
  const labelHeight = label ? (await sharp(label).metadata()).height : 0;
  if (labelHeight > HEIGHT / 3) throw new Error("the credit is too long for the picture");

  let picture = sharp(file).autoOrient();
  if (kind === "photo") {
    const { width, height } = (await picture.metadata()).autoOrient;
    picture = picture.extract(cropBox(width, height, focus, WIDTH / HEIGHT)).resize(WIDTH, HEIGHT, { fit: "fill" });
  } else {
    // The credit has its own strip below the chart.
    const bottom = Math.max(MARGIN, labelHeight + PAD.y);
    picture = picture
      .resize(WIDTH - 2 * MARGIN, HEIGHT - MARGIN - bottom, { fit: "contain", background: "#fff" })
      .extend({ top: MARGIN, bottom, left: MARGIN, right: MARGIN, background: "#fff" });
  }
  // A second pipeline: sharp puts overlays on before it extends. PNG keeps the pixels and drops the metadata.
  const base = await picture.flatten({ background: "#fff" }).png().toBuffer();
  const layers = label ? [{ input: label, gravity: "southeast" }] : [];
  for (let quality = 85; quality >= 25; quality -= 10) {
    const jpeg = await sharp(base).composite(layers)
      .jpeg({ quality, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
    if (jpeg.length < MAX_BYTES) return jpeg;
  }
  throw new Error("the preview does not fit into 300 KB");
}

/**
 * Writes preview.jpg, and preview-en.jpg when the English page has its own cover or credit.
 * Returns the files, and the front matter lines that do not point to them yet.
 */
export async function writePreviews(id, root) {
  const fail = (message) => {
    throw new Error(`Article "${id}": ${message}`);
  };
  const entry = `src/content/blog/${id}.md`;
  if (!existsSync(path.join(root, entry))) fail(`missing ${entry}`);
  const data = parse(readFileSync(path.join(root, entry), "utf8").split(/^---$/m)[1]);
  if (!data.cover) fail(`${entry} has no cover`);
  if (!Object.hasOwn(CREDIT_STYLE, data.coverKind)) fail("coverKind must be photo or chart");
  if (data.focus && !FOCUS.test(data.focus)) fail('focus must look like "50% 30%"');

  const folder = `src/assets/blog/${id}`;
  const en = data.en ?? {};
  const german = localizedArticle({ ...data, en }, "de");
  const english = localizedArticle({ ...data, en }, "en");
  const jobs = [{ name: "preview.jpg", fields: german, field: "preview", set: data.preview, indent: "" }];
  if (ownEnglishPreview({ ...data, en })) {
    jobs.push({ name: "preview-en.jpg", fields: english, field: "en.preview", set: en.preview, indent: "  " });
  }

  const written = [];
  const missing = [];
  for (const { name, fields, field, set, indent } of jobs) {
    const cover = path.join("src/content/blog", fields.cover);
    if (!existsSync(path.join(root, cover))) fail(`missing ${cover}`);
    const jpeg = await previewPicture({
      file: path.join(root, cover), kind: data.coverKind, focus: data.focus, credit: fields.credit,
    }).catch((error) => fail(`${cover}: ${error.message}`));
    mkdirSync(path.join(root, folder), { recursive: true });
    writeFileSync(path.join(root, folder, name), jpeg);
    written.push(`${folder}/${name}`);
    const value = `../../assets/blog/${id}/${name}`;
    if (set !== value) missing.push({ field, line: `${indent}preview: ${value}` });
  }
  return { written, missing };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const id = process.argv[2];
    if (!id) throw new Error("Usage: npm run article:preview -- <id>");
    const { written, missing } = await writePreviews(id, fileURLToPath(new URL("..", import.meta.url)));
    for (const file of written) console.log(`Wrote ${file}`);
    for (const { field, line } of missing) console.log(`Set ${field} in src/content/blog/${id}.md:\n${line}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
