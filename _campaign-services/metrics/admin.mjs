import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { campaignId, editions, locations, retentionCutoff, utcDay, validDay } from "./data.mjs";

const serviceDirectory = path.dirname(fileURLToPath(import.meta.url));

const reportColumns = {
  metrics: ["day", "campaign_id", "location_id", "edition_id", "entry_channel", "event_type", "destination_location_id", "count"],
  distribution: ["day", "campaign_id", "location_id", "edition_id", "printed", "available", "distributed"],
};
const tableNames = { metrics: "daily_metrics", distribution: "physical_distribution" };

function transaction(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function initialize(db) {
  const folder = path.join(serviceDirectory, "migrations");
  transaction(db, () => {
    for (const file of fs.readdirSync(folder).sort().filter(name => /^\d+_[a-z_]+\.sql$/.test(name))) {
      db.exec(fs.readFileSync(path.join(folder, file), "utf8"));
    }
  });
}

export function exportCsv(db, kind, { from, to, location } = {}) {
  if (!Object.hasOwn(reportColumns, kind) || !validDay(from) || !validDay(to) || from > to
      || (location !== undefined && !locations.has(location))) throw new Error("Invalid report scope");
  const columns = reportColumns[kind];
  const filter = location === undefined ? "" : " AND location_id = ?";
  const args = location === undefined ? [campaignId, from, to] : [campaignId, from, to, location];
  const order = columns.slice(0, -1).join(", ");
  const rows = db.prepare(`SELECT ${columns.join(", ")} FROM ${tableNames[kind]}
    WHERE campaign_id = ? AND day BETWEEN ? AND ?${filter} ORDER BY ${order}`).all(...args);
  const cell = value => {
    const text = String(value);
    // Preserve integer counts, but prevent spreadsheet formulas from imported data.
    if (typeof value === "string" && /^[=+@\-\t\r\n]/.test(text)) return `"'${text.replaceAll('"', '""')}"`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [columns.join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\n") + "\n";
}

export function importDistribution(db, csv, { today = utcDay(new Date()) } = {}) {
  if (!validDay(today) || Buffer.byteLength(csv, "utf8") > 256 * 1024) throw new Error("Invalid distribution import");
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trimEnd().split("\n");
  if (header !== reportColumns.distribution.join(",")) throw new Error("Invalid distribution header");
  const ids = new Set();
  const rows = lines.map((line, index) => {
    const items = line.split(",");
    const [day, campaign, location, edition, printed, available, distributed] = items;
    const quantity = value => /^(0|[1-9]\d{0,5})$/.test(value ?? "");
    const total = Number(printed);
    const open = Number(available);
    const delivered = Number(distributed);
    const key = [day, campaign, location, edition].join("/");
    if (items.length !== 7 || !validDay(day) || day > today || campaign !== campaignId
      || !locations.has(location) || !editions.has(edition) || ![printed, available, distributed].every(quantity)
      || open + delivered > total || ids.has(key)) throw new Error(`Invalid distribution row ${index + 2}`);
    ids.add(key);
    return [day, campaign, location, edition, total, open, delivered];
  });
  const statement = db.prepare(`INSERT INTO physical_distribution
    (day, campaign_id, location_id, edition_id, printed, available, distributed) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(day, campaign_id, location_id, edition_id) DO UPDATE SET
      printed = excluded.printed, available = excluded.available, distributed = excluded.distributed`);
  return transaction(db, () => {
    for (const row of rows) statement.run(...row);
    return rows.length;
  });
}

export function purgeExpired(db, asOf, { dryRun = true } = {}) {
  const cutoff = retentionCutoff(asOf);
  if (dryRun) return { cutoff, rows: db.prepare("SELECT COUNT(*) AS total FROM daily_metrics WHERE day < ?").get(cutoff).total };
  return { cutoff, rows: db.prepare("DELETE FROM daily_metrics WHERE day < ?").run(cutoff).changes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  let db;
  try {
    const valid = (command === "init" && args.length === 0)
      || (command === "import-distribution" && args.length === 1)
      || (command === "export" && (args.length === 3 || args.length === 4))
      || (command === "purge" && (args.length === 1 || (args.length === 2 && args[1] === "--apply")));
    if (!valid) throw new Error("Usage: admin.mjs init | import-distribution CSV | export metrics|distribution FROM TO [LOCATION] | purge AS_OF [--apply]");
    process.umask(0o077);
    const directory = path.join(serviceDirectory, ".local");
    const database = path.join(directory, "metrics.sqlite");
    if (fs.lstatSync(directory, { throwIfNoEntry: false })?.isSymbolicLink()
        || fs.lstatSync(database, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Local database cannot be a symlink");
    if (command === "init") fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    else if (!fs.existsSync(database)) throw new Error("Initialize the local database first");
    db = new DatabaseSync(database);
    if (command === "init") initialize(db);
    if (command === "import-distribution") {
      if (fs.statSync(args[0]).size > 256 * 1024) throw new Error("Invalid distribution import");
      console.log(`Imported ${importDistribution(db, fs.readFileSync(args[0], "utf8"))} aggregate rows.`);
    }
    if (command === "export") process.stdout.write(exportCsv(db, args[0], { from: args[1], to: args[2], location: args[3] }));
    if (command === "purge") console.log(JSON.stringify(purgeExpired(db, args[0], { dryRun: args[1] !== "--apply" })));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    db?.close();
  }
}
