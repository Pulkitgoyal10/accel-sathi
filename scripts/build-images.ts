/**
 * V2a image pipeline. Produces public/products/<id>/ (WebP + AVIF at 400/800/1200 w),
 * scripts/content/images.json (manifest incl. blur placeholders and credits),
 * docs/ASSET_CREDITS.md, docs/IMAGE_QUERIES.md and docs/v2/screens/V2a/images.png.
 *
 * IMAGE_SOURCE = pixabay | openverse | manual | renders
 *   default: pixabay if PIXABAY_API_KEY exists, else renders.
 *
 * Pixabay rules kept here: <= 1 request/second; JSON cached 24 h in assets/cache/ (git-ignored);
 * images are downloaded, never hotlinked; the API key is never written to cache files, logs,
 * credits or committed JSON (any `key=` is stripped from stored URLs).
 *
 * Run: npx.cmd tsx scripts/build-images.ts [--only P01,P02] [--refresh]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import catalogue from "../src/server/data/catalogue.json";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

type Source = "pixabay" | "openverse" | "manual" | "renders";
const ROOT = process.cwd();
const CACHE = path.join(ROOT, "assets", "cache");
const RAW = path.join(ROOT, "assets", "raw");
const OUT = path.join(ROOT, "public", "products");
const CONTENT = path.join(ROOT, "scripts", "content", "products");
const MANIFEST = path.join(ROOT, "scripts", "content", "images.json");
const CHOICES = path.join(ROOT, "scripts", "content", "image-choices.json");
const PINS = path.join(ROOT, "scripts", "content", "image-pins.json");
const SHEET = path.join(ROOT, "docs", "v2", "screens", "V2a", "images.png");
const WIDTHS = [400, 800, 1200] as const;
const PER_PRODUCT = 3;
const DAY = 24 * 60 * 60 * 1000;

const args = process.argv.slice(2);
const only = args.includes("--only") ? new Set(args[args.indexOf("--only") + 1].split(",")) : null;
const refresh = args.includes("--refresh");
const pixabayKey = process.env.PIXABAY_API_KEY ?? "";

const requested = (process.env.IMAGE_SOURCE ?? "").toLowerCase();
let source: Source = (["pixabay", "openverse", "manual", "renders"] as const).find((s) => s === requested) ?? (pixabayKey ? "pixabay" : "renders");
if (source === "pixabay" && !pixabayKey) {
  console.warn("PIXABAY_API_KEY missing, falling back to renders");
  source = "renders";
}

// ---------- types ----------
interface Credit { source: string; author: string; license: string; pageUrl: string; tags: string }
interface Candidate { id: string; url: string; width: number; height: number; tags: string[]; credit: Credit }
interface Picked { buf: Buffer; credit: Credit; query: string; rank: number }
interface ManifestImage { src: string; alt: string; w: number; h: number; blur: string; credit: Credit; query: string }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let lastCall = 0;
async function throttle(minGapMs: number) {
  const wait = lastCall + minGapMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
}
/** Removes any api key from a URL before it is stored or printed. */
function stripKey(u: string): string {
  try {
    const url = new URL(u);
    url.searchParams.delete("key");
    return url.toString();
  } catch {
    return u.replace(/([?&])key=[^&]*&?/g, "$1").replace(/[?&]$/, "");
  }
}

// ---------- rejection by tags ----------
const REJECT_TAGS = new Set([
  "people", "person", "man", "men", "woman", "women", "girl", "boy", "child", "children", "kid", "kids", "face", "portrait", "selfie",
  "businessman", "businesswoman", "couple", "family", "team", "customer", "student", "worker", "model", "baby",
  "logo", "brand", "trademark", "text", "typography", "sign", "advertising",
  // brand names that show up in tags when the mark is on the device or screen
  "apple", "iphone", "ipad", "imac", "macbook", "facebook", "whatsapp", "netgear", "linksys", "oneplus", "spacex",
  // off-topic subjects
  "cat", "dog", "animal", "pet",
]);
const rejectedByTags = (tags: string[]) => tags.some((t) => REJECT_TAGS.has(t.trim().toLowerCase()));

// ---------- sources ----------
const sha = (s: string) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

async function cachedJson(cacheName: string, fetcher: () => Promise<unknown>): Promise<unknown> {
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, `${cacheName}.json`);
  if (!refresh && fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < DAY) return JSON.parse(fs.readFileSync(file, "utf8"));
  const data = await fetcher();
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}

async function pixabaySearch(query: string): Promise<Candidate[]> {
  const params = new URLSearchParams({ q: query, image_type: "photo", orientation: "horizontal", safesearch: "true", per_page: "30", order: "popular" });
  const data = (await cachedJson(`pixabay-${sha(params.toString())}`, async () => {
    await throttle(1100); // <= 1 request/second
    const res = await fetch(`https://pixabay.com/api/?${params.toString()}&key=${encodeURIComponent(pixabayKey)}`);
    if (res.status === 401 || res.status === 403) throw new Error(`Pixabay returned ${res.status}`);
    if (!res.ok) throw new Error(`Pixabay returned ${res.status}`);
    const json = (await res.json()) as { hits?: Record<string, unknown>[] };
    // keep only the fields we need, so nothing key-bearing is cached
    return (json.hits ?? []).map((h) => ({
      id: h.id, pageURL: stripKey(String(h.pageURL ?? "")), tags: h.tags, user: h.user,
      largeImageURL: stripKey(String(h.largeImageURL ?? "")), webformatURL: stripKey(String(h.webformatURL ?? "")),
      imageWidth: h.imageWidth, imageHeight: h.imageHeight,
    }));
  })) as { id: number; pageURL: string; tags: string; user: string; largeImageURL: string; webformatURL: string; imageWidth: number; imageHeight: number }[];
  return data.map((h) => ({
    id: `pixabay-${h.id}`,
    url: h.largeImageURL || h.webformatURL,
    width: h.imageWidth,
    height: h.imageHeight,
    tags: String(h.tags).split(",").map((t) => t.trim()),
    credit: { source: "Pixabay", author: h.user, license: "Pixabay Content License", pageUrl: h.pageURL, tags: String(h.tags) },
  }));
}

async function openverseSearch(query: string): Promise<Candidate[]> {
  const params = new URLSearchParams({ q: query, license: "cc0,by", page_size: "20", category: "photograph" });
  const data = (await cachedJson(`openverse-${sha(params.toString())}`, async () => {
    await throttle(3100); // <= 1 request / 3 s
    const res = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, { headers: { "user-agent": "accel-sathi-prototype" } });
    if (!res.ok) throw new Error(`Openverse returned ${res.status}`);
    return ((await res.json()) as { results?: unknown[] }).results ?? [];
  })) as { id: string; url: string; width?: number; height?: number; creator?: string; license: string; license_version?: string; foreign_landing_url: string; tags?: { name: string }[] }[];
  return data.map((r) => ({
    id: `openverse-${r.id}`,
    url: r.url,
    width: r.width ?? 0,
    height: r.height ?? 0,
    tags: (r.tags ?? []).map((t) => t.name),
    credit: { source: "Openverse", author: r.creator ?? "unknown", license: `CC ${r.license.toUpperCase()} ${r.license_version ?? ""}`.trim(), pageUrl: r.foreign_landing_url, tags: (r.tags ?? []).map((t) => t.name).join(", ") },
  }));
}

/** Downloaded originals are kept in assets/cache/ (git-ignored) by image id, so an interrupted run resumes. */
async function downloadCached(imageId: string, url: string): Promise<Buffer> {
  const file = path.join(CACHE, `img-${imageId.replace(/[^A-Za-z0-9_-]/g, "")}.bin`);
  if (!refresh && fs.existsSync(file)) return fs.readFileSync(file);
  const buf = await download(url);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, buf);
  return buf;
}

async function download(url: string): Promise<Buffer> {
  // polite: <= 1 request/second, and back off when the CDN answers 429 (honours Retry-After)
  for (let attempt = 1; attempt <= 5; attempt++) {
    await throttle(source === "openverse" ? 3100 : 1500);
    const res = await fetch(url, { headers: { "user-agent": "accel-sathi-prototype (hackathon demo)", accept: "image/*" } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status !== 429 && res.status < 500) throw new Error(`download failed (${res.status}) for ${stripKey(url)}`);
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 8 * attempt) * 1000);
  }
  throw new Error(`download kept failing (rate limited) for ${stripKey(url)}`);
}

// ---------- renders (branded placeholder art) ----------
const GLYPH: Record<string, string> = {
  router: '<rect x="300" y="470" width="600" height="140" rx="26" fill="#0F1A2E"/><circle cx="380" cy="540" r="14" fill="#E4002B"/><circle cx="430" cy="540" r="14" fill="#12805C"/><path d="M420 440q180-150 360 0M470 400q130-100 260 0" stroke="#E4002B" stroke-width="22" fill="none" stroke-linecap="round"/>',
  ont: '<rect x="380" y="330" width="440" height="300" rx="30" fill="#0F1A2E"/><circle cx="470" cy="480" r="16" fill="#12805C"/><circle cx="530" cy="480" r="16" fill="#E4002B"/><path d="M820 480h120" stroke="#E4002B" stroke-width="18" stroke-linecap="round"/>',
  sim: '<path d="M440 280h240l100 100v320a30 30 0 0 1-30 30H440a30 30 0 0 1-30-30V310a30 30 0 0 1 30-30z" fill="#0F1A2E"/><rect x="500" y="450" width="200" height="150" rx="18" fill="#E4002B"/>',
  cctv: '<rect x="340" y="360" width="420" height="170" rx="40" fill="#0F1A2E"/><circle cx="700" cy="445" r="52" fill="#E4002B"/><path d="M520 530v120h160" stroke="#0F1A2E" stroke-width="30" fill="none" stroke-linecap="round"/>',
  sensor: '<circle cx="600" cy="450" r="130" fill="#0F1A2E"/><circle cx="600" cy="450" r="60" fill="#E4002B"/><path d="M420 450a180 180 0 0 1 360 0M360 450a240 240 0 0 1 480 0" stroke="#E4002B" stroke-width="14" fill="none" opacity=".5"/>',
  phone: '<rect x="480" y="260" width="240" height="440" rx="40" fill="#0F1A2E"/><rect x="505" y="300" width="190" height="320" rx="14" fill="#FDECEF"/><circle cx="600" cy="660" r="20" fill="#E4002B"/>',
  ap: '<ellipse cx="600" cy="560" rx="200" ry="50" fill="#0F1A2E"/><path d="M450 460q150-130 300 0M500 410q100-80 200 0" stroke="#E4002B" stroke-width="22" fill="none" stroke-linecap="round"/>',
  cloud: '<path d="M440 590a110 110 0 0 1-10-220 160 160 0 0 1 310-30 120 120 0 0 1 40 250z" fill="#0F1A2E"/><rect x="520" y="480" width="160" height="14" rx="7" fill="#E4002B"/><rect x="520" y="520" width="110" height="14" rx="7" fill="#FDECEF"/>',
  shield: '<path d="M600 270l190 70v140c0 120-80 190-190 230-110-40-190-110-190-230V340z" fill="#0F1A2E"/><path d="M520 480l60 60 110-120" stroke="#E4002B" stroke-width="30" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  van: '<rect x="330" y="400" width="400" height="200" rx="26" fill="#0F1A2E"/><path d="M730 450h110l50 80v70H730z" fill="#E4002B"/><circle cx="450" cy="620" r="42" fill="#5B6475"/><circle cx="800" cy="620" r="42" fill="#5B6475"/>',
};
async function renderPlaceholder(kind: string, variant: number): Promise<Buffer> {
  const bg = ["#FDECEF", "#F4F5F8", "#E3E6EC"][variant % 3];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="${200 + variant * 400}" cy="140" r="${90 + variant * 20}" fill="#E4002B" opacity=".08"/>${GLYPH[kind] ?? GLYPH.cloud}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

// ---------- processing ----------
async function writeVariants(productId: string, n: number, buf: Buffer): Promise<{ blur: string }> {
  const dir = path.join(OUT, productId);
  fs.mkdirSync(dir, { recursive: true });
  const base = sharp(buf).rotate().resize({ width: 1200, height: 800, fit: "cover", position: "attention" });
  const master = await base.png().toBuffer();
  for (const w of WIDTHS) {
    const h = Math.round((w * 2) / 3);
    const img = sharp(master).resize({ width: w, height: h });
    const suffix = w === 800 ? "" : `-${w}`;
    await img.clone().webp({ quality: 70, effort: 5 }).toFile(path.join(dir, `${n}${suffix}.webp`));
    await img.clone().avif({ quality: 42, effort: 4 }).toFile(path.join(dir, `${n}${suffix}.avif`));
  }
  const blurBuf = await sharp(master).resize({ width: 16 }).webp({ quality: 40 }).toBuffer();
  return { blur: `data:image/webp;base64,${blurBuf.toString("base64")}` };
}

// ---------- selection ----------
const used = new Set<string>();
const keyOf = (h: Candidate) => h.credit.pageUrl || h.id;
const choiceLog: Record<string, { query: string; rank: number; imageId: string; note?: string }[]> = {};

async function pickFromSearch(productId: string, queries: string[], search: (q: string) => Promise<Candidate[]>, kinds: { skipped: string[] }): Promise<Picked[]> {
  const picked: Picked[] = [];
  const log: (typeof choiceLog)[string] = (choiceLog[productId] = []);
  // pass 1: one image per query, in order; pass 2: keep taking from the queries until we have enough
  for (let pass = 0; pass < 4 && picked.length < PER_PRODUCT; pass++) {
    for (const q of queries) {
      if (picked.length >= PER_PRODUCT) break;
      let hits: Candidate[];
      try {
        hits = await search(q);
      } catch (e) {
        kinds.skipped.push(`${productId} "${q}": ${(e as Error).message}`);
        continue;
      }
      const ok = hits.filter((h) => !used.has(keyOf(h)) && h.width >= 1000 && !rejectedByTags(h.tags));
      const rejected = hits.filter((h) => !used.has(keyOf(h)) && rejectedByTags(h.tags)).length;
      const hit = ok[0];
      if (!hit) {
        log.push({ query: q, rank: -1, imageId: "", note: `no usable hit (${rejected} rejected by tags)` });
        continue;
      }
      try {
        const buf = await downloadCached(hit.id, hit.url);
        used.add(keyOf(hit));
        picked.push({ buf, credit: hit.credit, query: q, rank: hits.indexOf(hit) + 1 });
        log.push({ query: q, rank: hits.indexOf(hit) + 1, imageId: hit.id, note: rejected ? `${rejected} hit(s) skipped for people/logo/text tags` : undefined });
      } catch (e) {
        used.add(keyOf(hit));
        kinds.skipped.push(`${productId} ${hit.id}: ${(e as Error).message}`);
      }
    }
  }
  return picked;
}

async function pickManual(productId: string): Promise<Picked[]> {
  const dir = path.join(RAW, productId);
  if (!fs.existsSync(dir)) return [];
  const meta: Record<string, string> = {};
  const srcFile = path.join(dir, "source.txt");
  if (fs.existsSync(srcFile)) {
    for (const line of fs.readFileSync(srcFile, "utf8").split(/\r?\n/)) {
      const m = line.match(/^(author|license|url)\s*[:=]\s*(.+)$/i);
      if (m) meta[m[1].toLowerCase()] = stripKey(m[2].trim());
    }
  }
  return fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort().slice(0, PER_PRODUCT).map((f, i) => ({
    buf: fs.readFileSync(path.join(dir, f)),
    credit: { source: "Manual", author: meta.author ?? "unknown", license: meta.license ?? "unknown", pageUrl: meta.url ?? "", tags: "" },
    query: `manual:${f}`,
    rank: i + 1,
  }));
}

/** Hand-checked picks (scripts/content/image-pins.json): resolved through the same search API, so reruns give the same photos. */
interface Pin { query: string; imageId: number }
const pins: Record<string, Pin[]> = fs.existsSync(PINS) ? JSON.parse(fs.readFileSync(PINS, "utf8")) : {};

async function pickPinned(productId: string, search: (q: string) => Promise<Candidate[]>, skipped: string[]): Promise<Picked[]> {
  const picked: Picked[] = [];
  const log: (typeof choiceLog)[string] = (choiceLog[productId] = []);
  for (const pin of pins[productId]) {
    try {
      const hits = await search(pin.query);
      const hit = hits.find((h) => h.id === `pixabay-${pin.imageId}`);
      if (!hit) throw new Error(`pinned image ${pin.imageId} is no longer in the results`);
      picked.push({ buf: await downloadCached(hit.id, hit.url), credit: hit.credit, query: pin.query, rank: hits.indexOf(hit) + 1 });
      used.add(keyOf(hit));
      log.push({ query: pin.query, rank: hits.indexOf(hit) + 1, imageId: hit.id, note: "pinned after visual review" });
    } catch (e) {
      skipped.push(`${productId} pin ${pin.imageId} "${pin.query}": ${(e as Error).message}`);
    }
  }
  return picked;
}

// ---------- docs ----------
interface ProdContent { productId: string; imageQueries: string[] }
const products = (catalogue as { productId: string; productName: string; slot: string }[]).filter((p) => !only || only.has(p.productId));
const contentOf = (id: string): ProdContent => JSON.parse(fs.readFileSync(path.join(CONTENT, `${id}.json`), "utf8"));

function writeQueriesDoc() {
  const lines = [
    "# Image search queries (V2a)",
    "",
    "Curated search words per product. `scripts/build-images.ts` tries them in order and takes one usable photo per query,",
    "then goes back for more if a product still has fewer than three. Hits are skipped when the tags show people, faces,",
    "logos, brand names, text or animals, when the photo is under 1000 px wide, or when another product already uses it.",
    "Tags miss a lot, so every pick was also checked by eye. The checked picks live in `scripts/content/image-pins.json`",
    "(query + Pixabay image ID); a pinned product uses exactly those photos. Remove a product's pins to go back to its queries.",
    "Rejected on visual review (V2a), although their tags passed: visible maker marks on routers, drives, servers, a laptop and a",
    "card terminal; app logos and app screens; a cat; cafe signs and a priced menu board; and off-topic scenes.",
    "To swap a photo: add `assets/raw/<id>/*.jpg` plus `source.txt` (`author=`, `license=`, `url=`) and run with `IMAGE_SOURCE=manual`,",
    "or edit the product's pins and re-run `npm.cmd run images:build -- --only <id>`.",
    "",
    "| Product | Name | Queries (in order) |",
    "|---|---|---|",
  ];
  for (const p of catalogue as { productId: string; productName: string }[]) {
    lines.push(`| ${p.productId} | ${p.productName} | ${[...new Set([...(pins[p.productId] ?? []).map((x) => x.query), ...contentOf(p.productId).imageQueries])].map((q) => `\`${q}\``).join(", ")} |`);
  }
  if (fs.existsSync(CHOICES)) {
    const ch = JSON.parse(fs.readFileSync(CHOICES, "utf8")) as typeof choiceLog;
    lines.push("", "## Picks (logged by the last run)", "", "| Product | Query used | Rank in results | Note |", "|---|---|---|---|");
    for (const [id, rows] of Object.entries(ch)) for (const r of rows) lines.push(`| ${id} | \`${r.query}\` | ${r.rank > 0 ? r.rank : "-"} | ${r.note ?? ""} |`);
  }
  fs.writeFileSync(path.join(ROOT, "docs", "IMAGE_QUERIES.md"), lines.join("\n") + "\n");
}

function writeCreditsDoc(manifest: Record<string, ManifestImage[]>) {
  const lines = [
    "# Asset credits (V2a product images)",
    "",
    "Product photos are downloaded (never hotlinked) and re-encoded to WebP and AVIF at 400, 800 and 1200 px wide.",
    "Pixabay images are used under the Pixabay Content License (credit is optional under that licence; we list it for transparency).",
    "Images labelled `Render` are our own branded placeholder art, not photographs. No Airtel logos or product photos are used.",
    "",
    "| Product | File | Source | Author | Licence | Page |",
    "|---|---|---|---|---|---|",
  ];
  for (const [id, imgs] of Object.entries(manifest)) {
    for (const im of imgs) {
      const c = im.credit;
      lines.push(`| ${id} | \`${im.src}\` | ${c.source} | ${c.author} | ${c.license} | ${c.pageUrl ? `<${c.pageUrl}>` : "-"} |`);
    }
  }
  fs.writeFileSync(path.join(ROOT, "docs", "ASSET_CREDITS.md"), lines.join("\n") + "\n");
}

async function writeContactSheet(manifest: Record<string, ManifestImage[]>) {
  const ids = (catalogue as { productId: string }[]).map((p) => p.productId);
  const T_W = 180, T_H = 120, GAP = 6, LABEL = 22, PER_ROW = 4, PAD = 14;
  const groupW = PER_PRODUCT * T_W + (PER_PRODUCT - 1) * GAP;
  const rows = Math.ceil(ids.length / PER_ROW);
  const W = PAD + PER_ROW * (groupW + PAD);
  const H = PAD + rows * (T_H + LABEL + PAD);
  const layers: OverlayOptions[] = [];
  for (let i = 0; i < ids.length; i++) {
    const gx = PAD + (i % PER_ROW) * (groupW + PAD);
    const gy = PAD + Math.floor(i / PER_ROW) * (T_H + LABEL + PAD);
    const name = (catalogue as { productId: string; productName: string }[])[i].productName.replace(/&/g, "and").replace(/</g, "");
    layers.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${groupW}" height="${LABEL}"><text x="0" y="16" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="bold" fill="#0F1A2E">${ids[i]}  ${name}</text></svg>`),
      left: gx, top: gy,
    });
    const imgs = manifest[ids[i]] ?? [];
    for (let k = 0; k < PER_PRODUCT; k++) {
      const im = imgs[k];
      if (!im) continue;
      const file = path.join(ROOT, "public", im.src.replace(/^\//, "").replace(/\.webp$/, "-400.webp"));
      if (!fs.existsSync(file)) continue;
      layers.push({ input: await sharp(file).resize(T_W, T_H, { fit: "cover" }).png().toBuffer(), left: gx + k * (T_W + GAP), top: gy + LABEL });
    }
  }
  fs.mkdirSync(path.dirname(SHEET), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background: "#F4F5F8" } }).composite(layers).png().toFile(SHEET);
}

function dirSize(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? dirSize(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
}

// ---------- main ----------
async function main() {
  console.log(`image source: ${source}${only ? ` (only ${[...only].join(",")})` : ""}`);
  const manifest: Record<string, ManifestImage[]> = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};
  if (fs.existsSync(CHOICES)) Object.assign(choiceLog, JSON.parse(fs.readFileSync(CHOICES, "utf8")));
  // images already chosen for products we are NOT re-running must not be picked again
  for (const [id, imgs] of Object.entries(manifest)) if (only && !only.has(id)) for (const im of imgs) if (im.credit.pageUrl) used.add(im.credit.pageUrl);
  const skipped: string[] = [];

  for (const p of products) {
    const content = contentOf(p.productId);
    let picked: Picked[] = [];
    if (source === "pixabay" && pins[p.productId]) {
      picked = await pickPinned(p.productId, pixabaySearch, skipped);
      if (picked.length < PER_PRODUCT) throw new Error(`${p.productId}: ${PER_PRODUCT - picked.length} pinned photo(s) failed: ${skipped.join("; ")}`);
    } else if (source === "pixabay" || source === "openverse") {
      const search = source === "pixabay" ? pixabaySearch : openverseSearch;
      picked = await pickFromSearch(p.productId, content.imageQueries, search, { skipped });
    } else if (source === "manual") {
      picked = await pickManual(p.productId);
    }
    // top up with renders so every product always has three images
    const kind = (JSON.parse(fs.readFileSync(path.join(CONTENT, `${p.productId}.json`), "utf8")) as { model3d: { kind: string } }).model3d.kind;
    for (let v = picked.length; v < PER_PRODUCT; v++) {
      picked.push({ buf: await renderPlaceholder(kind, v), credit: { source: "Render", author: "Accel Sathi (own artwork)", license: "Own work", pageUrl: "", tags: "" }, query: "render", rank: 0 });
    }
    if (fs.existsSync(path.join(OUT, p.productId))) fs.rmSync(path.join(OUT, p.productId), { recursive: true });
    manifest[p.productId] = [];
    for (let i = 0; i < picked.length; i++) {
      const { blur } = await writeVariants(p.productId, i + 1, picked[i].buf);
      manifest[p.productId].push({ src: `/products/${p.productId}/${i + 1}.webp`, alt: p.productName, w: 1200, h: 800, blur, credit: picked[i].credit, query: picked[i].query });
    }
    console.log(`${p.productId} ${p.productName}: ${picked.map((x) => (x.rank ? `${x.query}#${x.rank}` : "render")).join(" | ")}`);
  }

  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, 1) + "\n");
  fs.writeFileSync(CHOICES, JSON.stringify(Object.fromEntries(Object.entries(choiceLog).sort(([a], [b]) => a.localeCompare(b))), null, 1) + "\n");
  writeCreditsDoc(sorted);
  writeQueriesDoc();
  await writeContactSheet(sorted);
  if (skipped.length) console.warn(`skipped ${skipped.length}:\n  ${skipped.join("\n  ")}`);
  const mb = dirSize(OUT) / (1024 * 1024);
  console.log(`public/products total: ${mb.toFixed(2)} MB ${mb > 15 ? "(OVER the 15 MB budget!)" : "(within 15 MB)"}`);
  // belt and braces: the key must not be anywhere we wrote
  if (pixabayKey) {
    for (const f of [MANIFEST, CHOICES, path.join(ROOT, "docs", "ASSET_CREDITS.md"), path.join(ROOT, "docs", "IMAGE_QUERIES.md")]) {
      if (fs.readFileSync(f, "utf8").includes(pixabayKey)) throw new Error(`API key leaked into ${path.relative(ROOT, f)}`);
    }
  }
}

main().catch((e) => {
  console.error(String(e instanceof Error ? e.message : e).replace(pixabayKey || "\u0000", "***"));
  process.exit(1);
});
