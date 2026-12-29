import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { auditListing } from "../src/index.js";
import { readImageSize, readJpegSize, readPngSize } from "../src/images.js";
import { renderJson, renderMarkdown, renderPretty } from "../src/render.js";

// Minimal PNG: signature + IHDR chunk with the given dimensions.
// CRC bytes are zeroed; the reader under test does not verify them.
function pngFixture(width, height) {
  const buffer = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8); // IHDR length
  buffer.write("IHDR", 12, "ascii");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  buffer[24] = 8; // bit depth
  buffer[25] = 6; // colour type RGBA
  return buffer;
}

// Minimal JPEG: SOI + APP0 + SOF0 with the given dimensions + EOI.
function jpegFixture(width, height) {
  const app0 = Buffer.alloc(18);
  app0[0] = 0xff;
  app0[1] = 0xe0;
  app0.writeUInt16BE(16, 2);
  app0.write("JFIF\0", 4, "ascii");

  const sof = Buffer.alloc(19);
  sof[0] = 0xff;
  sof[1] = 0xc0;
  sof.writeUInt16BE(17, 2);
  sof[4] = 8; // precision
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 3; // components

  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "fab-listing-ready-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

const LONG_DESCRIPTION = `
Ultimate Desert Outpost is a modular environment pack for Unreal Engine 5.4.
It includes 48 assets: walls, watchtowers, tents, crates, barrels, and props
built for fast level dressing in survival and shooter projects. Every mesh
ships as native uasset content with FBX source files included for use in
other pipelines. The hero tower is 18,400 triangles, small props stay under
2,000 triangles, and the full set totals roughly 210k triangles. Materials
use a PBR workflow with 4K textures (base color, normal map, roughness and
metalness packed), plus material instances for quick color variation.
Collision is hand-tuned per mesh, LODs are generated for large structures,
and the included overview map demonstrates lighting, scale, and layout.
Blueprints are provided for doors and interactive props. The pack is
designed for PC and console targets and has been tested in a packaged
build. Documentation covers installation, folder structure, and how to
extend the kit with your own modules for future updates.
`;

async function completeListing(root) {
  await mkdir(join(root, "images"), { recursive: true });
  await mkdir(join(root, "docs"), { recursive: true });
  await Promise.all([
    writeFile(join(root, "title.txt"), "Ultimate Desert Outpost Environment Pack\n"),
    writeFile(join(root, "description.md"), LONG_DESCRIPTION),
    writeFile(
      join(root, "tags.txt"),
      ["desert", "outpost", "modular", "environment", "survival", "props"].join("\n"),
    ),
    writeFile(join(root, "price.txt"), "29.99 USD\n"),
    writeFile(join(root, "version.txt"), "1.2.0\n"),
    writeFile(join(root, "changelog.md"), "# Changelog\n\n## 1.2.0\n- Added watchtower variant.\n"),
    writeFile(
      join(root, "ai-disclosure.md"),
      "Some concept art was created with AI assistance. Enable the \"Created with AI\" label.\n",
    ),
    writeFile(
      join(root, "support.md"),
      "Support: support@example.com\nDocumentation: https://example.com/docs\n",
    ),
    writeFile(join(root, "images", "cover.png"), pngFixture(1920, 1080)),
    ...[1, 2, 3, 4, 5].map((n) =>
      writeFile(join(root, "images", `preview-${n}.jpg`), jpegFixture(1920, 1080)),
    ),
  ]);
}

test("reads PNG dimensions from the IHDR header", () => {
  assert.deepEqual(readPngSize(pngFixture(2560, 1440)), {
    format: "png",
    width: 2560,
    height: 1440,
  });
  assert.equal(readPngSize(Buffer.from("not a png")), null);
});

test("reads JPEG dimensions from the SOF segment", () => {
  assert.deepEqual(readJpegSize(jpegFixture(1280, 720)), {
    format: "jpeg",
    width: 1280,
    height: 720,
  });
  assert.equal(readJpegSize(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), null);
  assert.equal(readImageSize(Buffer.alloc(64)), null);
});

test("empty folder fails required checks and scores low", async (t) => {
  const root = await fixture(t);
  const report = await auditListing(root);

  assert.equal(report.summary.requiredFailed, 4); // title, description, cover, AI disclosure
  assert.equal(report.summary.score, 0);
  assert.equal(report.summary.grade, "F");
});

test("complete listing passes every check", async (t) => {
  const root = await fixture(t);
  await completeListing(root);

  const report = await auditListing(root);

  assert.equal(report.summary.requiredFailed, 0);
  assert.equal(report.summary.passed, report.summary.total);
  assert.equal(report.summary.score, 100);
  assert.equal(report.summary.grade, "A");
  assert.equal(report.images.filter((image) => image.isCover).length, 1);
  assert.equal(report.images.length, 6);
});

test("flags small cover, few previews, and missing AI disclosure", async (t) => {
  const root = await fixture(t);
  await mkdir(join(root, "images"), { recursive: true });
  await Promise.all([
    writeFile(join(root, "title.txt"), "Tiny Pack\n"),
    writeFile(join(root, "description.md"), "A small pack.\n"),
    writeFile(join(root, "images", "cover.png"), pngFixture(800, 450)),
    writeFile(join(root, "images", "preview-1.png"), pngFixture(640, 360)),
  ]);

  const report = await auditListing(root);
  const byId = Object.fromEntries(report.checks.map((result) => [result.id, result]));

  assert.equal(byId["cover-present"].passed, true);
  assert.equal(byId["cover-dimensions"].passed, false);
  assert.equal(byId["preview-count"].passed, false);
  assert.equal(byId["preview-dimensions"].passed, false);
  assert.equal(byId["ai-disclosure"].passed, false);
  assert.equal(byId["description-tech-details"].passed, false);
  assert.match(byId["ai-disclosure"].advice, /Created with AI/);
});

test("listing.json metadata satisfies file-based checks", async (t) => {
  const root = await fixture(t);
  await mkdir(join(root, "images"), { recursive: true });
  await writeFile(
    join(root, "listing.json"),
    JSON.stringify({
      title: "Modular Sci-Fi Corridor Kit",
      description: LONG_DESCRIPTION,
      tags: ["sci-fi", "corridor", "modular", "interior", "props"],
      price: 49.99,
      currency: "USD",
      version: "2.0.1",
      aiGenerated: false,
      supportEmail: "support@example.com",
      documentationUrl: "https://example.com/docs",
    }),
  );
  await writeFile(join(root, "images", "cover.jpg"), jpegFixture(1920, 1080));

  const report = await auditListing(root);
  const byId = Object.fromEntries(report.checks.map((result) => [result.id, result]));

  assert.equal(byId["title-present"].passed, true);
  assert.equal(byId["description-present"].passed, true);
  assert.equal(byId["tags"].passed, true);
  assert.equal(byId["price-info"].passed, true);
  assert.equal(byId["version-info"].passed, true);
  assert.equal(byId["ai-disclosure"].passed, true);
  assert.match(byId["ai-disclosure"].detail, /no AI/i);
  assert.equal(byId["support-contact"].passed, true);
  assert.equal(byId["documentation"].passed, true);
});

test("invalid listing.json is reported, not fatal", async (t) => {
  const root = await fixture(t);
  await writeFile(join(root, "listing.json"), "{ not json");

  const report = await auditListing(root);
  const metadata = report.checks.find((result) => result.id === "metadata-valid");

  assert.ok(metadata);
  assert.equal(metadata.passed, false);
});

test("renderers produce pretty, markdown, and JSON output", async (t) => {
  const root = await fixture(t);
  await completeListing(root);
  const report = await auditListing(root);

  assert.match(renderPretty(report), /Score: 100\/100 \(A\)/);
  assert.match(renderMarkdown(report), /\| PASS \| Product title present \|/);
  const parsed = JSON.parse(renderJson(report));
  assert.equal(parsed.summary.score, 100);
  assert.equal(parsed.title, "Ultimate Desert Outpost Environment Pack");
});
