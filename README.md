# fab-listing-ready

[![CI](https://github.com/Zero88362/fab-listing-ready/actions/workflows/ci.yml/badge.svg)](https://github.com/Zero88362/fab-listing-ready/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933.svg)](https://nodejs.org/)

**A fast, transparent readiness audit for Epic Fab asset-pack listings.**

`fab-listing-ready` is a zero-dependency command-line tool that checks the
listing materials you prepare before submitting a product to
[Fab](https://www.fab.com): title, description, cover and preview images,
tags, price, version, changelog, AI-use disclosure, support contact, and
documentation. It produces a weighted score and an actionable report —
locally, without uploading your assets anywhere.

> **Note on numbers:** image sizes, counts, and lengths in this tool are
> *recommendations* based on common marketplace practice, not official Fab
> specifications. Fab's exact media and listing requirements change over
> time; always confirm against the official Fab documentation before
> submitting.

## Why fab-listing-ready?

Most listing rejections and weak launches come from fixable material
problems: a tiny cover image, two previews, a description with no technical
details, or a missing AI disclosure. Keeping listing materials in a folder
under version control — and auditing that folder before every submission —
turns those surprises into a checklist you can run in CI.

- **Private by design:** audits run locally and require no network access.
- **Easy to adopt:** no runtime dependencies or configuration files.
- **Actionable:** failed checks include a concrete next step.
- **Automation-friendly:** terminal, Markdown, and stable JSON output,
  plus a `--strict` exit code for CI gates.
- **Transparent:** check weights and scoring logic are public and reviewable.

## Listing folder layout

Point the tool at a folder laid out like this (every file is optional;
missing pieces are reported):

```text
my-asset-pack-listing/
├── title.txt            # product title
├── description.md       # full product description
├── tags.txt             # one tag per line (or comma separated)
├── price.txt            # e.g. "29.99 USD"
├── version.txt          # e.g. "1.2.0"
├── changelog.md         # release notes
├── ai-disclosure.md     # AI-use statement (see below)
├── support.md           # support email / documentation links
├── docs/                # optional documentation
└── images/
    ├── cover.png        # cover image (thumbnail/hero also recognised)
    ├── preview-1.png    # preview images (PNG or JPEG)
    └── ...
```

Alternatively, keep structured metadata in `listing.json`:

```json
{
  "title": "Ultimate Desert Outpost Environment Pack",
  "tags": ["desert", "outpost", "modular", "environment", "survival"],
  "price": 29.99,
  "currency": "USD",
  "version": "1.2.0",
  "aiGenerated": true,
  "supportEmail": "support@example.com",
  "documentationUrl": "https://example.com/docs"
}
```

A complete example lives in [`examples/sample-listing`](examples/sample-listing).

## What it checks

| Check | Level | What "good" looks like (recommended) |
| --- | --- | --- |
| Product title present | required | `title.txt` or `listing.json` title |
| Title length | recommended | 10–80 characters |
| Description present | required | `description.md` |
| Description length | recommended | at least ~120 words |
| Technical details | recommended | covers at least 3 of: formats, engine/version, triangle counts, materials/textures, package contents |
| Cover image present | required | `cover.*` / `thumbnail.*` / `hero.*` |
| Cover dimensions | recommended | at least 1920×1080 |
| Preview count | recommended | at least 5 besides the cover |
| Preview dimensions | recommended | each at least 1280×720 |
| Tags | recommended | 5–15 specific tags |
| Price recorded | recommended | `price.txt` or metadata price |
| Version recorded | recommended | semantic version like `1.2.0` |
| Changelog | recommended | `changelog.md` with release notes |
| AI-use disclosure | required | statement of whether AI was used |
| Support contact | recommended | support email and/or link |
| Documentation | recommended | docs link or `docs/` folder |

Image dimensions are read directly from PNG/JPEG headers — no image library
required.

### About the AI disclosure check

Fab requires AI-generated content to be labelled with its
**"Created with AI"** marker, and undisclosed AI content can be reported
and removed. The audit therefore treats an explicit AI-use statement as a
required check: `ai-disclosure.md` should say plainly whether AI tools were
used, and if they were, remind you to enable the label at submission time.
A statement that no AI was used also passes — the point is that the
decision is recorded, not improvised.

## Quick start

Node.js 20 or newer is required.

```bash
npx fab-listing-ready ./my-asset-pack-listing
```

Until the first npm release, clone the repository and run:

```bash
node ./src/cli.js /path/to/your/listing-folder
```

## Usage

Human-readable terminal output is the default:

```bash
fab-listing-ready ./my-asset-pack-listing
```

```text
fab-listing-ready — Ultimate Desert Outpost Environment Pack
Folder: /path/to/my-asset-pack-listing
Score: 100/100 (A)  16/16 checks passed, 0 required failed

[PASS] Product title present (required, weight 8)
       Title: "Ultimate Desert Outpost Environment Pack"
...
```

Markdown and JSON reports for reviews and tooling:

```bash
fab-listing-ready . --format markdown --output LISTING-REPORT.md
fab-listing-ready . --format json
```

Fail CI when required checks do not pass:

```bash
fab-listing-ready . --strict
```

## Submission checklist

Before you submit on Fab, a quick human pass still matters:

- [ ] Title is searchable and matches the product exactly
- [ ] Description states formats, engine versions, triangle counts,
      texture resolutions, and exactly what is included
- [ ] Cover reads well at thumbnail size; previews show overview,
      close-ups, wireframe/topology, scale, and in-context shots
- [ ] Tags are specific; no keyword stuffing
- [ ] Price and version match the build you are uploading
- [ ] AI disclosure is accurate and the "Created with AI" label is set
      if applicable
- [ ] Support email and documentation links work
- [ ] Current media/listing specs re-checked in the official Fab docs

## Development

```bash
npm test                                       # node --test suite
node ./src/cli.js examples/sample-listing      # audit the sample listing
```

## License

[MIT](LICENSE) © Henry Singe (Lagrange Studio)
