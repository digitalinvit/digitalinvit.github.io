import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SOURCE_URL = process.env.CRAFTYART_URL || "https://jhdigitalinvitation.online/";
const DATA_PATH = path.join(ROOT, "data.js");
const SECONDARY_DATA_PATHS = [
  path.join(ROOT, "krishnadigitalinvitation", "data.js")
];
const INDEX_PATH = path.join(ROOT, "index.html");
const CSS_PATH = path.join(ROOT, "styles.css");
const APP_PATH = path.join(ROOT, "app.js");
const STANDALONE_PATH = path.join(ROOT, "jh-digital-invitation-standalone.html");

const DRY_RUN = process.argv.includes("--dry-run");
const REBUILD_ONLY = process.argv.includes("--rebuild-only");
const FORCE_FULL = process.argv.includes("--full") || process.env.FORCE_FULL_SYNC === "true";

const START_MARKER = "/* TEMPLATES_START */";
const END_MARKER = "/* TEMPLATES_END */";

function normalizeText(value = "") {
  return value
    .toLowerCase()
    .replace(/\bweding\b/g, "wedding")
    .replace(/\(\d{5,12}\)\s*$/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeThumbKey(url = "") {
  try {
    const u = new URL(url);
    return path.basename(u.pathname).toLowerCase();
  } catch {
    return url.split("?")[0].split("/").pop().toLowerCase();
  }
}

function cleanTitle(raw = "") {
  return raw
    .replace(/\(\d{5,12}\)\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/\bweding\b/gi, "Wedding")
    .trim();
}

function detectCategory(title = "") {
  const t = title.toLowerCase();
  if (/(caricature|portrait|couple design)/.test(t)) return "caricature";
  if (/(krishna|radha|swaminarayan|laddu gopal|hanuman|ram mandir|devotional|divine|ganesha blessings|puja)/.test(t)) {
    return "divine-theme";
  }
  if (/(simant|simat|seemant|seemantham|shrimant|baby shower|godh bharai|pregnancy)/.test(t)) {
    return "simant-baby-shower";
  }
  if (/(gujarati|ganesh notru|kankotri)/.test(t)) return "gujarati-wedding";
  return "royal-wedding";
}

function detectTags(title = "", category = "", format = "card") {
  const tags = [];
  const rules = [
    ["Gujarati", /gujarati|kankotri/i],
    ["Simant", /simant|simat|seemant|seemantham|shrimant/i],
    ["Baby Shower", /baby shower|godh bharai/i],
    ["Krishna", /krishna|laddu gopal/i],
    ["Radha Krishna", /radha krishna|krishna and radha/i],
    ["Swaminarayan", /swaminarayan/i],
    ["Caricature", /caricature|portrait/i],
    ["Royal", /royal|rajwadi|palace|luxury|heritage/i],
    ["Floral", /floral|lotus|garden|marigold|sunflower/i],
    ["Peacock", /peacock/i],
    ["3D Video", /\b3d\b/i],
    ["Ganesh", /ganesh/i],
    ["Traditional", /traditional|cultural/i],
    ["Modern", /modern/i],
    ["English", /english/i]
  ];
  for (const [label, regex] of rules) {
    if (regex.test(title)) tags.push(label);
  }
  if (tags.length === 0) {
    tags.push(category === "simant-baby-shower" ? "Simant" : "Wedding");
  }
  if (format === "video" && !tags.includes("Video") && !tags.includes("3D Video")) {
    tags.push("Video");
  }
  return [...new Set(tags)].slice(0, 4);
}

function isRealNumericId(id) {
  return /^\d{5,12}$/.test(String(id || "").trim());
}

function loadExistingData() {
  const raw = fs.readFileSync(DATA_PATH, "utf8");
  const startIdx = raw.indexOf(START_MARKER);
  const endIdx = raw.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error(`Missing ${START_MARKER} / ${END_MARKER} markers in data.js`);
  }

  const sandbox = { window: {} };
  vm.runInNewContext(raw, sandbox);
  const templates = sandbox.window?.PORTFOLIO_DATA?.templates;
  if (!Array.isArray(templates)) {
    throw new Error("Could not read window.PORTFOLIO_DATA.templates from data.js");
  }
  return { raw, startIdx, endIdx, templates };
}

function formatTemplatesBlock(templates) {
  const formatted = JSON.stringify(templates, null, 2)
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
  return `${START_MARKER}\n  templates: ${formatted.trimStart()}\n  `;
}

function writeTemplatesToFile(filePath, templates) {
  const raw = fs.readFileSync(filePath, "utf8");
  const sIdx = raw.indexOf(START_MARKER);
  const eIdx = raw.indexOf(END_MARKER);
  if (sIdx === -1 || eIdx <= sIdx) return false;
  const updated = raw.slice(0, sIdx) + formatTemplatesBlock(templates) + raw.slice(eIdx);
  fs.writeFileSync(filePath, updated, "utf8");
  return true;
}

function bumpHtmlCacheBusters() {
  const stamp = String(Math.floor(Date.now() / 1000));
  for (const rel of ["index.html", path.join("krishnadigitalinvitation", "index.html")]) {
    const hp = path.join(ROOT, rel);
    if (!fs.existsSync(hp)) continue;
    const raw = fs.readFileSync(hp, "utf8");
    const updated = raw.replace(/(data\.js\?v=)[^"]+/g, `$1${stamp}`);
    if (updated !== raw) fs.writeFileSync(hp, updated, "utf8");
  }
  console.log(`Bumped data.js cache-buster to v=${stamp}`);
}

function rebuildStandaloneHtml() {
  const html = fs.readFileSync(INDEX_PATH, "utf8");
  const css = fs.readFileSync(CSS_PATH, "utf8");
  const dataJs = fs.readFileSync(DATA_PATH, "utf8");
  const appJs = fs.readFileSync(APP_PATH, "utf8");

  let single = html.replace(/<link rel="stylesheet" href="styles\.css[^"]*" \/>/, () => `<style>\n${css}\n</style>`);
  single = single.replace(/<script src="data\.js[^"]*"><\/script>/, () => `<script>\n${dataJs}\n</script>`);
  single = single.replace(/<script src="app\.js[^"]*"><\/script>/, () => `<script>\n${appJs}\n</script>`);
  const wwDataPath = path.join(ROOT, "wedding-websites-data.js");
  const wwAppPath = path.join(ROOT, "wedding-websites.js");
  if (fs.existsSync(wwDataPath)) {
    const wwDataJs = fs.readFileSync(wwDataPath, "utf8");
    single = single.replace(/<script src="wedding-websites-data\.js[^"]*"><\/script>/, () => `<script>\n${wwDataJs}\n</script>`);
  }
  if (fs.existsSync(wwAppPath)) {
    const wwAppJs = fs.readFileSync(wwAppPath, "utf8");
    single = single.replace(/<script src="wedding-websites\.js[^"]*"><\/script>/, () => `<script>\n${wwAppJs}\n</script>`);
  }

  fs.writeFileSync(STANDALONE_PATH, single, "utf8");
  console.log(`Rebuilt standalone HTML (${Math.round(single.length / 1024)} KB)`);
}

async function closeAnyModal(page) {
  try {
    const closed = await page.evaluate(() => {
      const overlay = [...document.querySelectorAll("div.fixed")].find(
        (d) => d.className.includes("z-[999]") || (d.querySelector('a[href*="wa.me"]') && d.querySelector("video, img"))
      );
      if (!overlay) return false;
      const closeBtn =
        overlay.querySelector('button[aria-label="Name"]') ||
        [...overlay.querySelectorAll("button")].find((b) => {
          const r = b.getBoundingClientRect();
          return r.width >= 24 && r.width <= 44 && r.height >= 24 && r.height <= 44 && b.textContent.trim() === "" && b.querySelector('svg path[d*="m4 4"]');
        });
      if (closeBtn) {
        closeBtn.click();
        return true;
      }
      // Fallback: click outer backdrop corner
      overlay.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 16, clientY: 16 }));
      return true;
    });
    if (closed) {
      await page.waitForFunction(
        () => ![...document.querySelectorAll("div.fixed")].some((d) => d.className.includes("z-[999]")),
        null,
        { timeout: 2500 }
      ).catch(() => {});
    }
    await page.waitForTimeout(80);
  } catch {
    // ignore
  }
}

async function extractModalDetails(page, prevThumbUrl = "") {
  try {
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("div.fixed")].some(
          (d) =>
            (d.className.includes("z-[999]") || d.offsetParent !== null) &&
            d.querySelector('a[href*="wa.me"]')
        ),
      null,
      { timeout: 4000 }
    );
  } catch {
    return null;
  }

  // Wait briefly if a video element exists and its src is still populating
  await page.waitForFunction(
    () => {
      const overlay = [...document.querySelectorAll("div.fixed")].find(
        (d) => d.className.includes("z-[999]") && d.querySelector('a[href*="wa.me"]')
      );
      if (!overlay) return true;
      const vid = overlay.querySelector("video");
      return !vid || Boolean(vid.getAttribute("src") || vid.querySelector("source[src]"));
    },
    null,
    { timeout: 1400 }
  ).catch(() => {});

  await page.waitForTimeout(120);

  return page.evaluate(() => {
    const modals = [...document.querySelectorAll("div.fixed")].filter(
      (d) => d.className.includes("z-[999]") || d.querySelector('a[href*="wa.me"]')
    );
    const modal = modals[modals.length - 1];
    if (!modal) return null;

    const text = modal.innerText || "";
    const waLinks = [...modal.querySelectorAll('a[href*="wa.me"]')];
    const waLink = waLinks[waLinks.length - 1]?.getAttribute("href") || "";
    let decodedWa = waLink;
    try {
      decodedWa = decodeURIComponent(waLink);
    } catch {
      // keep raw
    }

    const waIdMatch = decodedWa.match(/\(#(\d{5,12})\)/);
    const titleIdMatch = text.match(/\((\d{5,12})\)/);
    const realId = waIdMatch ? waIdMatch[1] : (titleIdMatch ? titleIdMatch[1] : null);

    const vidEl = modal.querySelector("video");
    const videoUrl =
      vidEl?.getAttribute("src") ||
      vidEl?.querySelector("source")?.getAttribute("src") ||
      "";
    const cleanVideo = videoUrl && /^https?:\/\/.+\.mp4/i.test(videoUrl) ? videoUrl : null;

    const imgs = [...modal.querySelectorAll("img")]
      .map((im) => im.currentSrc || im.getAttribute("src") || "")
      .filter((src) => /craftyartapp\.com\/uploadedFiles\/thumb_file\//i.test(src));
    const gallery = [...new Set(imgs)];

    return { realId, videoUrl: cleanVideo, gallery };
  });
}

async function scrapeCraftyArtTemplates(existingByThumb) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const bustUrl = `${SOURCE_URL}${SOURCE_URL.includes("?") ? "&" : "?"}_sync=${Date.now()}`;
    console.log(`Opening ${bustUrl} ...`);
    try {
      await page.goto(bustUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    } catch (firstErr) {
      console.warn(`First load slow (${firstErr.message}), retrying once...`);
      await page.goto(SOURCE_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
    }

    await page.waitForSelector('button[title="Preview design"], img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]', {
      timeout: 45000
    });
    await page.waitForTimeout(2200);

    // Read expected total count text if displayed (e.g., "95 Total Templates")
    const expectedTotal = await page.evaluate(() => {
      const m = (document.body.innerText || "").match(/(\d+)\s+Total\s+Templates/i);
      return m ? Number(m[1]) : 0;
    });
    if (expectedTotal) console.log(`CraftyArt reports ${expectedTotal} Total Templates`);

    // Scroll & click LOAD MORE until all templates render
    let stableRounds = 0;
    let prevCount = 0;
    for (let i = 0; i < 24 && stableRounds < 3; i++) {
      const clicked = await page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
        const btns = [...document.querySelectorAll("button")];
        const moreBtn = btns.find(
          (b) => /load more|show more|view more/i.test(b.textContent || "") && b.offsetParent !== null && !b.disabled
        );
        if (moreBtn) {
          moreBtn.click();
          return true;
        }
        return false;
      });
      await page.waitForTimeout(clicked ? 2200 : 1200);
      const count = await page.evaluate(
        () => document.querySelectorAll('button[title="Preview design"]').length ||
              document.querySelectorAll('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]').length
      );
      if (expectedTotal && count >= expectedTotal && !clicked) break;
      if (count === prevCount && !clicked) {
        stableRounds++;
      } else {
        stableRounds = 0;
        prevCount = count;
      }
    }

    // Tag each card's Preview button directly (NO substring match on Tailwind `items-center`!)
    const baseItems = await page.evaluate(() => {
      const previewBtns = [...document.querySelectorAll('button[title="Preview design"]')];
      const seen = new Set();
      const results = [];

      const findCardForBtn = (btn) => {
        let cur = btn.parentElement;
        while (cur && cur !== document.body) {
          const hasImg = cur.querySelector('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]');
          const hasH2 = cur.querySelector("h2, h3");
          const btnCount = cur.querySelectorAll('button[title="Preview design"]').length;
          if (hasImg && hasH2 && btnCount === 1) return cur;
          cur = cur.parentElement;
        }
        return btn.parentElement?.parentElement || btn.parentElement;
      };

      previewBtns.forEach((btn, idx) => {
        btn.setAttribute("data-sync-btn", String(idx));
        const card = findCardForBtn(btn);
        const img = card?.querySelector('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]');
        const src = img?.currentSrc || img?.getAttribute("src") || "";
        if (!src || seen.has(src)) return;
        seen.add(src);

        const h2 = card?.querySelector("h2, h3");
        const title = (h2?.textContent || img?.getAttribute("alt") || "").trim();
        if (!title) return;

        const hasVideoUi = Boolean(
          card?.querySelector('video, button[aria-label*="mute" i], button[title*="mute" i]') ||
          /\bvideo\b/i.test(title)
        );
        results.push({ syncBtnIdx: idx, title, thumb: src, hasVideoUi });
      });

      return results;
    });

    console.log(`Extracted ${baseItems.length} unique cards from ${SOURCE_URL}`);

    // Open preview modal to capture REAL numeric CraftyArt ID + REAL MP4 videoUrl + gallery
    let enriched = 0;
    let videoFound = 0;
    let idFound = 0;
    for (let i = 0; i < baseItems.length; i++) {
      const item = baseItems[i];
      const key = normalizeThumbKey(item.thumb);
      const cached = existingByThumb.get(key);
      const needsId = !cached || !isRealNumericId(cached.id);
      const needsVideo = item.hasVideoUi && (!cached || !cached.videoUrl);
      const shouldOpen = FORCE_FULL || needsId || needsVideo;

      if (!shouldOpen && cached) {
        item.realId = cached.id;
        item.videoUrl = cached.videoUrl || null;
        item.gallery = cached.gallery || null;
        if (item.videoUrl) videoFound++;
        if (isRealNumericId(item.realId)) idFound++;
        continue;
      }

      try {
        await closeAnyModal(page);
        const clicked = await page.evaluate((bIdx) => {
          const btn = document.querySelector(`button[data-sync-btn="${bIdx}"]`);
          if (!btn) return false;
          btn.scrollIntoView({ block: "center", behavior: "instant" });
          btn.click();
          return true;
        }, item.syncBtnIdx);

        if (clicked) {
          const details = await extractModalDetails(page, item.thumb);
          if (details) {
            item.realId = details.realId || (cached && isRealNumericId(cached.id) ? cached.id : null);
            item.videoUrl = details.videoUrl || (cached?.videoUrl || null);
            item.gallery = details.gallery?.length ? details.gallery : (cached?.gallery || null);
            enriched++;
            if (item.videoUrl) videoFound++;
            if (isRealNumericId(item.realId)) idFound++;
            if (enriched <= 3 || enriched % 20 === 0) {
              console.log(`  [${enriched}] #${item.realId || "?"} | ${item.videoUrl ? "MP4" : "CARD"} | ${item.title.slice(0, 48)}`);
            }
          }
          await closeAnyModal(page);
        }
      } catch (err) {
        console.warn(`  [skip modal] ${item.title}: ${err.message}`);
        await closeAnyModal(page);
      }
    }

    console.log(`Modal sync complete: opened ${enriched} modal(s) | real IDs: ${idFound}/${baseItems.length} | MP4 videos: ${videoFound}`);
    return { items: baseItems, expectedTotal };
  } finally {
    await browser.close();
  }
}

async function main() {
  if (REBUILD_ONLY) {
    rebuildStandaloneHtml();
    return;
  }

  const { raw, startIdx, endIdx, templates: existing } = loadExistingData();
  const existingByThumb = new Map();
  const existingByTitle = new Map();
  for (const t of existing) {
    existingByThumb.set(normalizeThumbKey(t.thumb), t);
    existingByTitle.set(normalizeText(t.title), t);
  }

  const { items: scraped, expectedTotal } = await scrapeCraftyArtTemplates(existingByThumb);

  // Safety guard: never modify data if page failed to render properly
  if (scraped.length < 20) {
    console.warn(`Safety guard triggered: only ${scraped.length} cards found. Leaving data.js untouched.`);
    process.exit(0);
  }
  if (expectedTotal && scraped.length < expectedTotal - 3) {
    console.warn(`Partial scrape guard: scraped ${scraped.length} vs expected ${expectedTotal}. Will add/enrich without deleting.`);
  }

  const allowDeletions = !expectedTotal || scraped.length >= expectedTotal - 1;

  // Build exact live mirror preserving curated tags/featured flags & order (CraftyArt top order!)
  const usedIds = new Set();
  const merged = [];
  let addedCount = 0;
  let updatedCount = 0;

  for (const item of scraped) {
    const tKey = normalizeThumbKey(item.thumb);
    const cleanedTitle = cleanTitle(item.title);
    const nTitle = normalizeText(cleanedTitle);
    const prev = existingByThumb.get(tKey) || existingByTitle.get(nTitle);

    let id = item.realId || (prev && isRealNumericId(prev.id) ? prev.id : prev?.id || `tpl-${merged.length + 1}`);
    if (usedIds.has(String(id))) {
      id = `${id}-${merged.length + 1}`;
    }
    usedIds.add(String(id));

    const category = prev?.category || detectCategory(cleanedTitle);
    const videoUrl = item.videoUrl || prev?.videoUrl || undefined;
    const format = videoUrl || item.hasVideoUi || /\bvideo\b/i.test(cleanedTitle) ? "video" : "card";
    const gallery = item.gallery?.length > 1 ? item.gallery : (prev?.gallery?.length > 1 ? prev.gallery : undefined);
    const tags = prev?.tags?.length ? prev.tags : detectTags(cleanedTitle, category, format);
    const featured = prev ? Boolean(prev.featured) : true;

    const obj = {
      id: String(id),
      title: cleanedTitle,
      thumb: item.thumb,
      ...(videoUrl ? { videoUrl } : {}),
      ...(gallery ? { gallery } : {}),
      category,
      format,
      featured,
      tags
    };

    if (!prev) {
      addedCount++;
      console.log(`  + NEW [#${obj.id} | ${format}${videoUrl ? " | MP4" : ""}] ${obj.title}`);
    } else if (
      String(prev.id) !== String(obj.id) ||
      (prev.videoUrl || "") !== (obj.videoUrl || "") ||
      (prev.gallery?.length || 0) !== (obj.gallery?.length || 0)
    ) {
      updatedCount++;
    }

    merged.push(obj);
  }

  // If scrape was partial, preserve any un-seen existing templates
  if (!allowDeletions) {
    const seenThumbs = new Set(merged.map((m) => normalizeThumbKey(m.thumb)));
    for (const prev of existing) {
      if (!seenThumbs.has(normalizeThumbKey(prev.thumb))) merged.push(prev);
    }
  }

  const removedCount = allowDeletions ? Math.max(0, existing.length + addedCount - merged.length) : 0;

  if (addedCount === 0 && updatedCount === 0 && removedCount === 0) {
    console.log(`Portfolio already 100% in sync (${merged.length} templates).`);
    return;
  }

  console.log(`Sync diff: +${addedCount} added | ~${updatedCount} enriched (real ID/video) | -${removedCount} removed | total ${existing.length} -> ${merged.length}`);

  if (DRY_RUN) {
    console.log("Dry run complete — no files were modified.");
    return;
  }

  writeTemplatesToFile(DATA_PATH, merged);
  for (const secPath of SECONDARY_DATA_PATHS) {
    if (fs.existsSync(secPath) && writeTemplatesToFile(secPath, merged)) {
      console.log(`Synced exact mirror to ${path.relative(ROOT, secPath)}`);
    }
  }
  bumpHtmlCacheBusters();
  rebuildStandaloneHtml();
}

main().catch((err) => {
  console.error("Sync failed (existing portfolio data remains safe):", err.message);
  process.exit(1);
});
