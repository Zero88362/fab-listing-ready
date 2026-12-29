export function renderJson(report) {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function statusMark(result) {
  return result.passed ? "PASS" : result.level === "required" ? "FAIL" : "WARN";
}

export function renderPretty(report) {
  const lines = [];
  lines.push(`fab-listing-ready — ${report.title ?? report.name}`);
  lines.push(`Folder: ${report.root}`);
  lines.push(
    `Score: ${report.summary.score}/100 (${report.summary.grade})  ` +
      `${report.summary.passed}/${report.summary.total} checks passed, ` +
      `${report.summary.requiredFailed} required failed`,
  );
  lines.push("");
  for (const result of report.checks) {
    lines.push(`[${statusMark(result)}] ${result.title} (${result.level}, weight ${result.weight})`);
    lines.push(`       ${result.detail}`);
    if (result.advice) lines.push(`       -> ${result.advice}`);
  }
  lines.push("");
  lines.push(
    "Note: sizes and counts are recommendations. Confirm current specs in the official Fab documentation before submitting.",
  );
  return `${lines.join("\n")}\n`;
}

export function renderMarkdown(report) {
  const lines = [];
  lines.push(`# Fab listing readiness — ${report.title ?? report.name}`);
  lines.push("");
  lines.push(
    `**Score: ${report.summary.score}/100 (${report.summary.grade})** — ` +
      `${report.summary.passed}/${report.summary.total} checks passed, ` +
      `${report.summary.requiredFailed} required failed.`,
  );
  lines.push("");
  lines.push("| Status | Check | Level | Detail |");
  lines.push("| --- | --- | --- | --- |");
  for (const result of report.checks) {
    const detail = result.detail.replace(/\|/g, "\\|");
    lines.push(`| ${statusMark(result)} | ${result.title} | ${result.level} | ${detail} |`);
  }
  const advice = report.checks.filter((result) => result.advice);
  if (advice.length) {
    lines.push("");
    lines.push("## Next steps");
    lines.push("");
    for (const result of advice) {
      lines.push(`- **${result.title}:** ${result.advice}`);
    }
  }
  lines.push("");
  lines.push(
    "> Sizes and counts are recommendations. Confirm current specs in the official Fab documentation before submitting.",
  );
  return `${lines.join("\n")}\n`;
}
