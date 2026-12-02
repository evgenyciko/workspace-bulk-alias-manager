#!/usr/bin/env node
/**
 * Google Workspace Bulk Alias Manager
 * Add or remove email aliases for many users from a CSV file,
 * using the Admin SDK Directory API with a service account (domain-wide delegation).
 *
 * Safe by default: runs as a dry run and only changes data with --apply.
 *
 * Usage:
 *   node index.js aliases.csv            # dry run, shows what would change
 *   node index.js aliases.csv --apply    # make the changes
 */
const fs = require("fs");
const path = require("path");
const { google } = require("googleapis");

const KEY_FILE = process.env.GOOGLE_KEY_FILE || "service-account.json";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL; // a Workspace admin the service account acts as
const DELAY_MS = Number(process.env.DELAY_MS || 250); // pause between calls to stay under API quotas

const args = process.argv.slice(2);
const csvFile = args.find((a) => !a.startsWith("--"));
const APPLY = args.includes("--apply");

function fail(msg) {
  console.error("Error: " + msg);
  process.exit(1);
}

// Simple CSV reader for: user,alias,action
function readCsv(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const header = lines.shift().toLowerCase().split(",").map((h) => h.trim());
  ["user", "alias", "action"].forEach((col) => {
    if (!header.includes(col)) fail(`CSV must have a "${col}" column`);
  });
  return lines.map((line, i) => {
    const cells = line.split(",").map((c) => c.trim());
    const row = Object.fromEntries(header.map((h, j) => [h, cells[j] || ""]));
    row.line = i + 2;
    row.action = row.action.toLowerCase();
    return row;
  });
}

function validate(row) {
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  if (!email.test(row.user)) return "invalid user email";
  if (!email.test(row.alias)) return "invalid alias email";
  if (!["add", "remove"].includes(row.action)) return 'action must be "add" or "remove"';
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!csvFile) fail("give a CSV file, for example: node index.js aliases.csv");
  if (!fs.existsSync(csvFile)) fail(`file not found: ${csvFile}`);

  const rows = readCsv(csvFile);
  console.log(`${rows.length} rows read from ${csvFile}`);
  console.log(APPLY ? "Mode: APPLY (changes will be made)\n" : "Mode: DRY RUN (no changes, add --apply to run)\n");

  let directory = null;
  if (APPLY) {
    if (!ADMIN_EMAIL) fail("set ADMIN_EMAIL to a Workspace admin address");
    if (!fs.existsSync(KEY_FILE)) fail(`service account key not found: ${KEY_FILE}`);
    const auth = new google.auth.GoogleAuth({
      keyFile: KEY_FILE,
      scopes: ["https://www.googleapis.com/auth/admin.directory.user.alias"],
      clientOptions: { subject: ADMIN_EMAIL },
    });
    directory = google.admin({ version: "directory_v1", auth });
  }

  const report = [["line", "user", "alias", "action", "result", "detail"]];
  let ok = 0, skipped = 0, failed = 0;

  for (const row of rows) {
    const problem = validate(row);
    if (problem) {
      report.push([row.line, row.user, row.alias, row.action, "skipped", problem]);
      skipped++;
      continue;
    }
    if (!APPLY) {
      report.push([row.line, row.user, row.alias, row.action, "would run", ""]);
      continue;
    }
    try {
      if (row.action === "add") {
        await directory.users.aliases.insert({ userKey: row.user, requestBody: { alias: row.alias } });
      } else {
        await directory.users.aliases.delete({ userKey: row.user, alias: row.alias });
      }
      report.push([row.line, row.user, row.alias, row.action, "ok", ""]);
      ok++;
    } catch (err) {
      const detail = (err.errors && err.errors[0] && err.errors[0].message) || err.message;
      report.push([row.line, row.user, row.alias, row.action, "failed", detail.replace(/,/g, ";")]);
      failed++;
    }
    await sleep(DELAY_MS);
  }

  const out = path.join(path.dirname(path.resolve(csvFile)), `report-${Date.now()}.csv`);
  fs.writeFileSync(out, report.map((r) => r.join(",")).join("\n"));

  if (APPLY) console.log(`Done: ${ok} ok, ${failed} failed, ${skipped} skipped`);
  else console.log(`Dry run: ${rows.length - skipped} rows ready, ${skipped} skipped`);
  console.log(`Report saved: ${out}`);
}

main().catch((e) => fail(e.message));
