#!/usr/bin/env node

import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { auditListing } from "./index.js";
import { renderJson, renderMarkdown, renderPretty } from "./render.js";

const HELP = `fab-listing-ready — audit a Fab asset-pack listing folder

Usage:
  fab-listing-ready [path] [options]

Options:
  --format <pretty|json|markdown>  Output format (default: pretty)
  --output <file>                  Write the report to a file
  --strict                         Exit with code 1 when required checks fail
  --help                           Show this help
  --version                        Show the version

Examples:
  fab-listing-ready ./my-asset-pack-listing
  fab-listing-ready . --format markdown --output LISTING-REPORT.md
  fab-listing-ready . --strict
`;

async function packageVersion() {
  try {
    const text = await readFile(new URL("../package.json", import.meta.url), "utf8");
    return JSON.parse(text).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function parseArgs(argv) {
  const options = {
    path: ".",
    format: "pretty",
    output: null,
    strict: false,
    help: false,
    version: false,
  };

  let positionalSeen = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--version" || arg === "-v") {
      options.version = true;
    } else if (arg === "--strict") {
      options.strict = true;
    } else if (arg === "--format" || arg === "-f") {
      options.format = argv[++i];
    } else if (arg === "--output" || arg === "-o") {
      options.output = argv[++i];
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}\n\n${HELP}`);
    } else if (!positionalSeen) {
      options.path = arg;
      positionalSeen = true;
    } else {
      throw new Error(`Unexpected argument: ${arg}\n\n${HELP}`);
    }
  }

  if (!["pretty", "json", "markdown"].includes(options.format)) {
    throw new Error(`Invalid format: ${options.format} (expected pretty, json, or markdown)`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(HELP);
    return;
  }
  if (options.version) {
    process.stdout.write(`${await packageVersion()}\n`);
    return;
  }

  const report = await auditListing(resolve(options.path));
  const rendered =
    options.format === "json"
      ? renderJson(report)
      : options.format === "markdown"
        ? renderMarkdown(report)
        : renderPretty(report);

  if (options.output) {
    await writeFile(options.output, rendered, "utf8");
    process.stdout.write(`Report written to ${options.output}\n`);
  } else {
    process.stdout.write(rendered);
  }

  if (options.strict && report.summary.requiredFailed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 2;
});
