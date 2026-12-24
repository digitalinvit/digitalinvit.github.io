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

const START_MARKER = "/* TEMPLATES_START */";
const END_MARKER = "/* TEMPLATES_END */";

function normalizeText(value = "") {
  return value
    .toLowerCase()
    .replace(/\bweding\b/g, "wedding")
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

function writeTemplatesIntoData(raw, startIdx, endIdx, templates) {
  const formatted = JSON.stringify(templates, null, 2)
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
  const replacement = `${START_MARKER}\n  templates: ${formatted.trimStart()}\n  `;
  const updated = raw.slice(0, startIdx) + replacement + raw.slice(endIdx);
  fs.writeFileSync(DATA_PATH, updated, "utf8");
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

async function scrapeCraftyArtTemplates() {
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

    // Wait for real template thumbnails to appear
    await page.waitForSelector('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]', {
      timeout: 45000
    });
    await page.waitForTimeout(2500);

    // Scroll repeatedly so lazy-loaded cards / pagination render completely
    let stableRounds = 0;
    let prevCount = 0;
    for (let i = 0; i < 18 && stableRounds < 3; i++) {
      await page.evaluate(async () => {
        window.scrollTo(0, document.body.scrollHeight);
        // Click a visible Load More / Show More button if CraftyArt uses pagination
        const buttons = [...document.querySelectorAll("button")];
        const moreBtn = buttons.find((b) =>
          /load more|show more|view more/i.test(b.textContent || "") &&
          b.offsetParent !== null &&
          !b.disabled
        );
        if (moreBtn) moreBtn.click();
      });

      await page.waitForTimeout(1400);
      const count = await page.evaluate(
        () => document.querySelectorAll('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]').length
      );
      if (count === prevCount) {
        stableRounds++;
      } else {
        stableRounds = 0;
        prevCount = count;
      }
    }

    const items = await page.evaluate(() => {
      const seen = new Set();
      const results = [];
      const imgs = [...document.querySelectorAll('img[src*="craftyartapp.com/uploadedFiles/thumb_file/"]')];

      for (const img of imgs) {
        const src = img.currentSrc || img.getAttribute("src") || "";
        if (!src || seen.has(src)) continue;
        seen.add(src);

        // Find the closest card container that holds the title / Order Now button
        let card = img.closest("article, li, [class*='card'], [class*='template'], [class*='item']");
        if (!card) card = img.parentElement?.parentElement?.parentElement || img.parentElement;

        let title = (img.getAttribute("alt") || "").trim();
        if (!title || title.length < 6) {
          const heading = card?.querySelector("h1, h2, h3, h4, h5, p, [class*='title']");
          if (heading?.textContent) title = heading.textContent.trim();
        }
        if (!title) continue;

        const hasVideoUi = Boolean(
          card?.querySelector("video, [aria-label*='play' i], [aria-label*='video' i], [class*='play' i], [class*='video' i]") ||
          /\bvideo\b/i.test(title)
        );

        // Attempt to read numeric template ID from card attributes or links if available
        const cardHtml = card?.outerHTML || "";
        const idMatch = cardHtml.match(/(?:template[_-]?id|#)(\d{6,10})/i);

        results.push({
          rawId: idMatch ? idMatch[1] : null,
          title,
          thumb: src,
          format: hasVideoUi ? "video" : "card"
        });
      }
      return results;
    });

    console.log(`Extracted ${items.length} unique cards from ${SOURCE_URL}`);
    return items;
  } finally {
    await browser.close();
  }
}

function nextSequentialId(existingTemplates) {
  let maxNum = 0;
  for (const t of existingTemplates) {
    const m = String(t.id || "").match(/^jh-(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return () => `jh-${String(++maxNum).padStart(3, "0")}`;
}

async function main() {
  if (REBUILD_ONLY) {
    rebuildStandaloneHtml();
    return;
  }

  const { raw, startIdx, endIdx, templates: existing } = loadExistingData();
  const scraped = await scrapeCraftyArtTemplates();

  // Safety guard: never touch data.js if page failed to render properly
  if (scraped.length < 10) {
    console.warn(`Safety guard triggered: only ${scraped.length} cards found. Leaving data.js untouched.`);
    process.exit(0);
  }

  const existingThumbKeys = new Set(existing.map((t) => normalizeThumbKey(t.thumb)));
  const existingTitles = new Set(existing.map((t) => normalizeText(t.title)));
  const existingIds = new Set(existing.map((t) => String(t.id)));
  const makeId = nextSequentialId(existing);

  const newlyAdded = [];
  for (const item of scraped) {
    const tKey = normalizeThumbKey(item.thumb);
    const cleanedTitle = cleanTitle(item.title);
    const nTitle = normalizeText(cleanedTitle);
    if (!cleanedTitle || existingThumbKeys.has(tKey) || existingTitles.has(nTitle)) continue;

    let id = item.rawId && !existingIds.has(item.rawId) ? item.rawId : makeId();
    while (existingIds.has(id)) id = makeId();

    const category = detectCategory(cleanedTitle);
    const format = item.format === "video" || /\bvideo\b/i.test(cleanedTitle) ? "video" : "card";

    const newTpl = {
      id,
      title: cleanedTitle,
      thumb: item.thumb,
      category,
      format,
      featured: true, // show newly added CraftyArt designs right at the top!
      tags: detectTags(cleanedTitle, category, format)
    };

    newlyAdded.push(newTpl);
    existingThumbKeys.add(tKey);
    existingTitles.add(nTitle);
    existingIds.add(id);
  }

  if (newlyAdded.length === 0) {
    console.log(`No new designs found. Portfolio already up to date (${existing.length} templates).`);
    return;
  }

  console.log(`Found ${newlyAdded.length} new design(s):`);
  newlyAdded.forEach((d) => console.log(`  + [${d.category} | ${d.format}] ${d.title}`));

  if (DRY_RUN) {
    console.log("Dry run complete — no files were modified.");
    return;
  }

  // Place brand-new designs at the front so visitors see latest work first
  const merged = [...newlyAdded, ...existing];
  writeTemplatesIntoData(raw, startIdx, endIdx, merged);
  // Keep secondary brand portfolio data files automatically in sync with identical templates!
  for (const secPath of SECONDARY_DATA_PATHS) {
    if (fs.existsSync(secPath)) {
      const secRaw = fs.readFileSync(secPath, "utf8");
      const sIdx = secRaw.indexOf(START_MARKER);
      const eIdx = secRaw.indexOf(END_MARKER);
      if (sIdx !== -1 && eIdx > sIdx) {
        const formatted = JSON.stringify(merged, null, 2)
          .split("\n")
          .map((line) => `  ${line}`)
          .join("\n");
        const replacement = `${START_MARKER}\n  templates: ${formatted.trimStart()}\n  `;
        fs.writeFileSync(secPath, secRaw.slice(0, sIdx) + replacement + secRaw.slice(eIdx), "utf8");
        console.log(`Synced templates to ${path.relative(ROOT, secPath)}`);
      }
    }
  }
  rebuildStandaloneHtml();

  console.log(`Updated data.js: ${existing.length} -> ${merged.length} templates.`);
}

main().catch((err) => {
  console.error("Sync failed (existing portfolio data remains safe):", err.message);
  process.exit(1);
});
