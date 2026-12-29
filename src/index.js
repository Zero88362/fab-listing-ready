import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { readImageSize } from "./images.js";

// Recommended values only. Fab's exact media and listing specifications
// change over time; always confirm against the official Fab documentation
// before submitting a product.
export const RECOMMENDATIONS = {
  titleMinChars: 10,
  titleMaxChars: 80,
  descriptionMinWords: 120,
  coverMinWidth: 1920,
  coverMinHeight: 1080,
  previewMinCount: 5,
  previewMinWidth: 1280,
  previewMinHeight: 720,
  tagsMin: 5,
  tagsMax: 15,
};

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const COVER_PATTERN = /^(cover|thumbnail|thumb|hero|main)[-_.]/i;
const COVER_EXACT = /^(cover|thumbnail|thumb|hero|main)\.(png|jpe?g)$/i;

async function pathExists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function readTextIfPresent(path) {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

async function firstText(root, names) {
  for (const name of names) {
    const text = await readTextIfPresent(join(root, name));
    if (text !== null) return { name, text };
  }
  return null;
}

async function listImages(root) {
  const found = [];
  const directories = [root, join(root, "images"), join(root, "media"), join(root, "previews")];
  for (const directory of directories) {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;
      const path = join(directory, entry.name);
      let size = null;
      try {
        // Headers live at the start of the file; 256 KiB is plenty even
        // for JPEGs with large EXIF blocks.
        const handle = await readFile(path);
        size = readImageSize(handle.subarray(0, 256 * 1024));
      } catch {
        size = null;
      }
      found.push({ name: entry.name, path, size });
    }
  }
  found.sort((a, b) => a.name.localeCompare(b.name));
  return found;
}

function parseTags(text) {
  if (!text) return [];
  return text
    .split(/[\n,;]+/)
    .map((tag) => tag.replace(/^[-*#\s]+/, "").trim())
    .filter(Boolean);
}

function countWords(text) {
  if (!text) return 0;
  const latin = text.match(/[A-Za-z0-9][A-Za-z0-9'-]*/g) ?? [];
  const cjk = text.match(/[一-鿿぀-ヿ가-힯]/g) ?? [];
  return latin.length + cjk.length;
}

const TECH_SIGNALS = [
  {
    id: "formats",
    label: "file formats (e.g. FBX, uasset, blend)",
    pattern: /\b(fbx|obj|uasset|umap|blend|glb|gltf|usd|abc|ma|mb|max)\b/i,
  },
  {
    id: "engine",
    label: "engine / version (e.g. Unreal Engine 5.x)",
    pattern: /(unreal engine|ue\s?5(\.\d+)?|ue\s?4(\.\d+)?|unity\s?\d)/i,
  },
  {
    id: "geometry",
    label: "triangle / polygon counts",
    pattern: /(\d[\d,.]*\s*(k|m)?\s*(tris|triangles|polys|polygons|verts|vertices|faces)\b|triangle count|poly count)/i,
  },
  {
    id: "materials",
    label: "materials / textures (e.g. PBR, 4K textures)",
    pattern: /\b(pbr|materials?|textures?|4k|2k|8k|normal map|roughness)\b/i,
  },
  {
    id: "contents",
    label: "package contents (asset / mesh counts)",
    pattern: /(\d+\s*(assets|meshes|props|models|blueprints|materials)\b|includes|contents)/i,
  },
];

function check(id, title, level, weight, passed, detail, advice) {
  return { id, title, level, weight, passed, detail, advice: passed ? null : advice };
}

/**
 * Audit a Fab listing-materials folder.
 *
 * Recognised layout (all optional, missing pieces are reported):
 *   listing.json        structured metadata (title, price, tags, ...)
 *   title.txt           product title
 *   description.md      product description
 *   tags.txt            one tag per line (or comma separated)
 *   price.txt           price / currency note
 *   version.txt         product version
 *   changelog.md        release notes
 *   ai-disclosure.md    AI-use statement ("Created with AI" reminder)
 *   support.md          support email / documentation links
 *   cover.png           cover image (also images/, media/, previews/)
 *   images/*.png|jpg    preview images
 */
export async function auditListing(root) {
  const metadataText = await readTextIfPresent(join(root, "listing.json"));
  let metadata = {};
  let metadataError = null;
  if (metadataText !== null) {
    try {
      metadata = JSON.parse(metadataText);
    } catch (error) {
      metadataError = error.message;
    }
  }

  const titleFile = await firstText(root, ["title.txt", "title.md"]);
  const title = (metadata.title ?? titleFile?.text ?? "").trim().split("\n")[0].trim();

  const descriptionFile = await firstText(root, [
    "description.md",
    "description.txt",
    "DESCRIPTION.md",
  ]);
  const description = metadata.description ?? descriptionFile?.text ?? "";

  const tagsFile = await firstText(root, ["tags.txt", "tags.md", "keywords.txt"]);
  const tags = Array.isArray(metadata.tags) ? metadata.tags : parseTags(tagsFile?.text);

  const priceFile = await firstText(root, ["price.txt", "price.md"]);
  const priceText = [metadata.price, metadata.currency, priceFile?.text]
    .filter((value) => value !== undefined && value !== null && value !== "")
    .join(" ")
    .trim();

  const versionFile = await firstText(root, ["version.txt", "VERSION"]);
  const version = String(metadata.version ?? versionFile?.text ?? "").trim();

  const changelogFile = await firstText(root, ["changelog.md", "CHANGELOG.md", "release-notes.md"]);
  const disclosureFile = await firstText(root, [
    "ai-disclosure.md",
    "ai-disclosure.txt",
    "AI-DISCLOSURE.md",
  ]);
  const supportFile = await firstText(root, ["support.md", "support.txt", "SUPPORT.md"]);
  const supportText = [
    metadata.supportEmail,
    metadata.supportUrl,
    metadata.documentationUrl,
    supportFile?.text,
  ]
    .filter(Boolean)
    .join("\n");

  const images = await listImages(root);
  const cover =
    images.find((image) => COVER_EXACT.test(image.name)) ??
    images.find((image) => COVER_PATTERN.test(image.name)) ??
    null;
  const previews = images.filter((image) => image !== cover);

  const results = [];
  const R = RECOMMENDATIONS;

  results.push(
    check(
      "title-present",
      "Product title present",
      "required",
      8,
      title.length > 0,
      title ? `Title: "${title}"` : "No title.txt or listing.json title found.",
      "Add title.txt (or a title field in listing.json) with the exact product title you will paste into Fab.",
    ),
  );

  results.push(
    check(
      "title-length",
      "Title length in recommended range",
      "recommended",
      4,
      title.length >= R.titleMinChars && title.length <= R.titleMaxChars,
      title
        ? `${title.length} characters (recommended ${R.titleMinChars}-${R.titleMaxChars}).`
        : "No title to measure.",
      `Aim for ${R.titleMinChars}-${R.titleMaxChars} characters: descriptive, searchable, not truncated in listings. Confirm current limits in the Fab docs.`,
    ),
  );

  results.push(
    check(
      "description-present",
      "Description file present",
      "required",
      8,
      description.trim().length > 0,
      descriptionFile
        ? `Found ${descriptionFile.name}.`
        : metadata.description
          ? "Description taken from listing.json."
          : "No description.md found.",
      "Add description.md with the full product description so it can be reviewed and versioned before submission.",
    ),
  );

  const words = countWords(description);
  results.push(
    check(
      "description-length",
      "Description is substantial",
      "recommended",
      6,
      words >= R.descriptionMinWords,
      `${words} words (recommended at least ${R.descriptionMinWords}).`,
      "Expand the description: what is included, who it is for, how it is used, and what is not included.",
    ),
  );

  const techFound = TECH_SIGNALS.filter((signal) => signal.pattern.test(description));
  const techMissing = TECH_SIGNALS.filter((signal) => !signal.pattern.test(description));
  results.push(
    check(
      "description-tech-details",
      "Description covers technical details",
      "recommended",
      8,
      techFound.length >= 3,
      techFound.length
        ? `Covers: ${techFound.map((s) => s.label).join("; ")}.`
        : "No technical details detected in the description.",
      `Buyers filter on technical details. Add: ${techMissing.map((s) => s.label).join("; ")}.`,
    ),
  );

  results.push(
    check(
      "cover-present",
      "Cover image present",
      "required",
      10,
      cover !== null,
      cover ? `Cover: ${cover.name}.` : "No cover/thumbnail/hero image found.",
      "Add cover.png (or thumbnail/hero) in the listing folder or images/. The cover is the first thing buyers see in search results.",
    ),
  );

  const coverSize = cover?.size ?? null;
  results.push(
    check(
      "cover-dimensions",
      "Cover dimensions meet recommendation",
      "recommended",
      6,
      Boolean(coverSize && coverSize.width >= R.coverMinWidth && coverSize.height >= R.coverMinHeight),
      coverSize
        ? `${cover.name} is ${coverSize.width}x${coverSize.height} (recommended at least ${R.coverMinWidth}x${R.coverMinHeight}).`
        : cover
          ? `Could not read dimensions of ${cover.name} (unsupported or corrupt header).`
          : "No cover image to measure.",
      `Export the cover at ${R.coverMinWidth}x${R.coverMinHeight} or larger so it stays sharp on product pages. Confirm current media specs in the Fab docs.`,
    ),
  );

  results.push(
    check(
      "preview-count",
      "Enough preview images",
      "recommended",
      8,
      previews.length >= R.previewMinCount,
      `${previews.length} preview image(s) besides the cover (recommended at least ${R.previewMinCount}).`,
      `Add at least ${R.previewMinCount} previews: overview, close-ups, wireframe/topology, scale reference, and in-context shots.`,
    ),
  );

  const smallPreviews = previews.filter(
    (image) =>
      !image.size || image.size.width < R.previewMinWidth || image.size.height < R.previewMinHeight,
  );
  results.push(
    check(
      "preview-dimensions",
      "Preview dimensions meet recommendation",
      "recommended",
      6,
      previews.length > 0 && smallPreviews.length === 0,
      previews.length === 0
        ? "No preview images to measure."
        : smallPreviews.length === 0
          ? `All ${previews.length} previews are at least ${R.previewMinWidth}x${R.previewMinHeight}.`
          : `Below ${R.previewMinWidth}x${R.previewMinHeight} or unreadable: ${smallPreviews
              .map((i) => (i.size ? `${i.name} (${i.size.width}x${i.size.height})` : `${i.name} (unreadable)`))
              .join(", ")}.`,
      `Re-export small previews at ${R.previewMinWidth}x${R.previewMinHeight} or larger. Confirm current media specs in the Fab docs.`,
    ),
  );

  results.push(
    check(
      "tags",
      "Tags / keywords listed",
      "recommended",
      6,
      tags.length >= R.tagsMin && tags.length <= R.tagsMax,
      tags.length
        ? `${tags.length} tag(s): ${tags.join(", ")} (recommended ${R.tagsMin}-${R.tagsMax}).`
        : "No tags.txt or listing.json tags found.",
      `List ${R.tagsMin}-${R.tagsMax} specific tags buyers would search for (style, genre, use case, engine). Avoid repeating words already in the title.`,
    ),
  );

  const priceLooksValid =
    /\bfree\b/i.test(priceText) || /\d+(\.\d{1,2})?/.test(priceText);
  results.push(
    check(
      "price-info",
      "Price information recorded",
      "recommended",
      5,
      priceText.length > 0 && priceLooksValid,
      priceText ? `Price note: ${priceText.split("\n")[0]}` : "No price.txt or listing.json price found.",
      "Record the intended price and currency in price.txt (or listing.json) so pricing decisions are reviewed, not improvised at submission time.",
    ),
  );

  results.push(
    check(
      "version-info",
      "Version information recorded",
      "recommended",
      5,
      /\d+\.\d+(\.\d+)?/.test(version),
      version ? `Version: ${version.split("\n")[0]}` : "No version.txt or listing.json version found.",
      "Record the product version (e.g. 1.0.0) in version.txt and keep it in sync with the uploaded build.",
    ),
  );

  results.push(
    check(
      "changelog",
      "Changelog / release notes present",
      "recommended",
      4,
      Boolean(changelogFile && changelogFile.text.trim().length > 0),
      changelogFile ? `Found ${changelogFile.name}.` : "No changelog.md found.",
      "Keep a changelog.md; buyers and reviewers use it to judge whether a product is maintained.",
    ),
  );

  const disclosureText = disclosureFile?.text ?? "";
  const declaresAi =
    metadata.aiGenerated === true ||
    /\b(created with ai|ai[- ]generated|generated with ai|ai[- ]assisted)\b/i.test(disclosureText);
  const declaresNoAi =
    metadata.aiGenerated === false ||
    /\b(no ai|not ai|without ai|hand[- ]made|manually (created|modelled|modeled))\b/i.test(
      disclosureText,
    );
  results.push(
    check(
      "ai-disclosure",
      "AI-use disclosure statement present",
      "required",
      8,
      Boolean(disclosureFile) || metadata.aiGenerated !== undefined,
      declaresAi
        ? "AI use is declared. Reminder: enable Fab's \"Created with AI\" label on the listing."
        : declaresNoAi
          ? "Statement says no AI was used."
          : disclosureFile
            ? `Found ${disclosureFile.name}, but it does not clearly state whether AI was used.`
            : "No ai-disclosure.md found.",
      "Add ai-disclosure.md stating plainly whether AI tools were used. If they were, enable Fab's \"Created with AI\" label when submitting; undisclosed AI content can be reported and removed.",
    ),
  );

  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/.test(supportText);
  const hasUrl = /https?:\/\/[^\s)]+/.test(supportText);
  results.push(
    check(
      "support-contact",
      "Support contact recorded",
      "recommended",
      5,
      hasEmail || hasUrl,
      hasEmail || hasUrl
        ? `Support info found${hasEmail ? " (email)" : ""}${hasUrl ? " (link)" : ""}.`
        : "No support email or link found in support.md / listing.json.",
      "Add support.md with a support email and/or documentation link buyers can reach after purchase.",
    ),
  );

  const docsPresent =
    Boolean(metadata.documentationUrl) ||
    (await pathExists(join(root, "docs"))) ||
    /documentation|docs?\b/i.test(supportText);
  results.push(
    check(
      "documentation",
      "Documentation available",
      "recommended",
      4,
      docsPresent,
      docsPresent
        ? "Documentation link or docs/ folder found."
        : "No documentation link or docs/ folder found.",
      "Link setup/usage documentation (or add a docs/ folder). Good docs reduce refunds and support load.",
    ),
  );

  if (metadataError) {
    results.push(
      check(
        "metadata-valid",
        "listing.json is valid JSON",
        "required",
        4,
        false,
        `listing.json could not be parsed: ${metadataError}`,
        "Fix the JSON syntax in listing.json; metadata was ignored for this audit.",
      ),
    );
  }

  const totalWeight = results.reduce((sum, result) => sum + result.weight, 0);
  const earned = results
    .filter((result) => result.passed)
    .reduce((sum, result) => sum + result.weight, 0);
  const score = totalWeight === 0 ? 0 : Math.round((earned / totalWeight) * 100);
  const grade =
    score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";

  return {
    root,
    name: basename(root) || root,
    title: title || null,
    images: images.map((image) => ({
      name: image.name,
      format: image.size?.format ?? null,
      width: image.size?.width ?? null,
      height: image.size?.height ?? null,
      isCover: image === cover,
    })),
    checks: results,
    summary: {
      score,
      grade,
      passed: results.filter((result) => result.passed).length,
      total: results.length,
      requiredFailed: results.filter(
        (result) => result.level === "required" && !result.passed,
      ).length,
    },
  };
}
