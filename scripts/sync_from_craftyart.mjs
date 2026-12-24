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

function rebuildStandaloneHtml() {
  const html = fs.readFileSync(INDEX_PATH, "utf8");
  const css = fs.readFileSync(CSS_PATH, "utf8");
  const dataJs = fs.readFileSync(DATA_PATH, "utf8");
  const appJs = fs.readFileSync(APP_PATH, "utf8");

  let single = html.replace(/<link rel="stylesheet" href="styles\.css[^"]*" \/>/, () => `<style>\n${css}\n</style>`);
  single = single.replace(/<script src="data\.js[^"]*"><\/script>/, () => `<script>\n${dataJs}\n</script>`);
  single = single.replace(/<script src="app\.js[^"]*"><\/script>/, () => `<script>\n${appJs}\n</script>`);

  fs.writeFileSync(STANDALONE_PATH, single, "utf8");
  console.log(`Rebuilt standalone HTML (${Math.round(single.length / 1024)} KB)`);
}

async function closeAnyModal(page) {
  try {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(120);
    const stillOpen = await page.evaluate(() => {
      const closeBtn = document.querySelector(
        '[role="dialog"] button[aria-label*="close" i], .fixed button[aria-label*="close" i], .fixed button.rounded-full'
      );
      if (closeBtn && closeBtn.offsetParent !== null) {
        closeBtn.click();
        return true;
      }
      // Fallback: find visible close X button inside overlay
      const overlays = [...document.querySelectorAll("div.fixed")].filter(
        (el) => el.offsetParent !== null && (el.querySelector("video") || el.querySelector('a[href*="wa.me"]'))
      );
      if (overlays.length) {
        const btns = [...overlays[overlays.length - 1].querySelectorAll("button")];
        const xBtn = btns.find((b) => {
          const r = b.getBoundingClientRect();
          return r.width > 18 && r.width < 56 && r.height > 18 && r.height < 56 && (b.textContent.trim() === "" || b.textContent.trim() === "×" || b.textContent.trim() === "✕");
        });
        if (xBtn) {
          xBtn.click();
          return true;
        }
      }
      return false;
    });
    if (stillOpen) await page.waitForTimeout(140);
  } catch {
    // ignore close error
  }
}

async function extractModalDetails(page, expectedTitleKey) {
  // Wait briefly for modal with wa.me link or heading containing "(123456)"
  try {
    await page.waitForFunction(
      () => {
        const dialogs = [...document.querySelectorAll("div.fixed, [role='dialog']")];
        return dialogs.some((d) => d.offsetParent !== null && (d.querySelector('a[href*="wa.me"]') || d.querySelector("video[src*='.mp4']")));
      },
      null,
      { timeout: 3500 }
    );
  } catch {
    return null;
  }

  // Wait up to 900ms extra if a <video> exists but src is still populating
  try {
    await page.waitForFunction(
      () => {
        const modal = [...document.querySelectorAll("div.fixed, [role='dialog']")].find(
          (d) => d.offsetParent !== null && d.querySelector('a[href*="wa.me"]')
        );
        if (!modal) return true;
        const vid = modal.querySelector("video");
        return !vid || Boolean(vid.getAttribute("src") || vid.querySelector("source[src]"));
      },
      null,
      { timeout: 1000 }
    );
  } catch {
    // card may simply be static
  }

  await page.waitForTimeout(160);

  return page.evaluate(() => {
    const modals = [...document.querySelectorAll("div.fixed, [role='dialog']")].filter(
      (d) => d.offsetParent !== null && (d.querySelector('a[href*="wa.me"]') || d.querySelector("video"))
    );
    const modal = modals[modals.length - 1];
    if (!modal) return null;

    const text = modal.innerText || "";
    const waLink = modal.querySelector('a[href*="wa.me"]')?.getAttribute("href") || "";
    let decodedWa = waLink;
    try {
      decodedWa = decodeURIComponent(waLink);
    } catch {
      // keep raw
    }

    // Real numeric CraftyArt template ID from (#74652014) in WhatsApp link or "(74652014)" in heading
    const waIdMatch = decodedWa.match(/\(#(\d{5,12})\)/);
    const titleIdMatch = text.match(/\((\d{5,12})\)/);
    const realId = waIdMatch ? waIdMatch[1] : (titleIdMatch ? titleIdMatch[1] : null);

    // Real MP4 video URL
    const vidEl = modal.querySelector("video");
    const videoUrl =
      vidEl?.getAttribute("src") ||
      vidEl?.querySelector("source")?.getAttribute("src") ||
      "";
    const cleanVideo = videoUrl && /^https?:\/\/.+\.mp4/i.test(videoUrl) ? videoUrl : null;

    // Gallery slide thumbnails inside modal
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

    await page.waitForSelector('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]', {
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
        () => document.querySelectorAll('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]').length
      );
      if (expectedTotal && count >= expectedTotal && !clicked) break;
      if (count === prevCount && !clicked) {
        stableRounds++;
      } else {
        stableRounds = 0;
        prevCount = count;
      }
    }

    // Collect every visible card's base info + index of its preview button
    const cardCount = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]')];
      const seen = new Set();
      let idx = 0;
      for (const img of imgs) {
        const src = img.currentSrc || img.getAttribute("src") || "";
        if (!src || seen.has(src)) continue;
        seen.add(src);
        let card = img.closest("article, li, [class*='card'], [class*='template'], [class*='item']");
        if (!card) card = img.parentElement?.parentElement?.parentElement || img.parentElement;
        if (card) card.setAttribute("data-sync-idx", String(idx++));
      }
      return idx;
    });

    const baseItems = await page.evaluate(() => {
      const seen = new Set();
      const results = [];
      const imgs = [...document.querySelectorAll('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]')];
      for (const img of imgs) {
        const src = img.currentSrc || img.getAttribute("src") || "";
        if (!src || seen.has(src)) continue;
        seen.add(src);
        let card = img.closest("article, li, [class*='card'], [class*='template'], [class*='item']");
        if (!card) card = img.parentElement?.parentElement?.parentElement || img.parentElement;

        let title = (img.getAttribute("alt") || "").trim();
        if (!title || title.length < 6) {
          const heading = card?.querySelector("h1, h2, h3, h4, h5, p, [class*='title']");
          if (heading?.textContent) title = heading.textContent.trim();
        }
        if (!title) continue;

        const hasVideoUi = Boolean(
          card?.querySelector("video, [aria-label*='play' i], [aria-label*='video' i], [aria-label*='mute' i], [class*='play' i], [class*='video' i]") ||
          /\bvideo\b/i.test(title)
        );
        const syncIdx = card?.getAttribute("data-sync-idx");
        results.push({ syncIdx, title, thumb: src, hasVideoUi });
      }
      return results;
    });

    console.log(`Extracted ${baseItems.length} unique cards from ${SOURCE_URL}`);

    // Open preview modal to capture REAL numeric CraftyArt ID + REAL MP4 videoUrl + gallery
    // Skip modal click only if we already cached realId AND (not video OR already cached videoUrl) and !FORCE_FULL
    let enriched = 0;
    let videoFound = 0;
    let idFound = 0;
    for (const item of baseItems) {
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

      if (item.syncIdx === null || item.syncIdx === undefined) continue;

      try {
        const clicked = await page.evaluate((sIdx) => {
          const card = document.querySelector(`[data-sync-idx="${sIdx}"]`);
          if (!card) return false;
          card.scrollIntoView({ block: "center", behavior: "instant" });
          const btn =
            card.querySelector('button[title="Preview design"]') ||
            card.querySelector('button[aria-label*="preview" i]') ||
            card.querySelector("img");
          if (!btn) return false;
          btn.click();
          return true;
        }, item.syncIdx);

        if (clicked) {
          const details = await extractModalDetails(page, normalizeText(item.title));
          if (details) {
            item.realId = details.realId || (cached && isRealNumericId(cached.id) ? cached.id : null);
            item.videoUrl = details.videoUrl || (cached?.videoUrl || null);
            item.gallery = details.gallery?.length ? details.gallery : (cached?.gallery || null);
            enriched++;
            if (item.videoUrl) videoFound++;
            if (isRealNumericId(item.realId)) idFound++;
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
  rebuildStandaloneHtml();
}

main().catch((err) => {
  console.error("Sync failed (existing portfolio data remains safe):", err.message);
  process.exit(1);
});
