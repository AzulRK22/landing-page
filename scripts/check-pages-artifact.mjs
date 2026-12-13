import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const publicFiles = ["closecut/index.html", "closecut/es/index.html", "closecut/pt-br/index.html", "sitemap.xml"];
const unlaunchedRoutes = /(?:^|\/)closecut\/(?:coffee-and-credits|es\/(?:coffee-and-credits|collaborations\/samperios))(?:\/|$)/;
const secretPattern = /\b(?:TMDB_READ_TOKEN|METRICS_DB|METRICS_ALLOWED_ORIGINS)\b|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/;
const textFile = /\.(?:html|md|txt|js|mjs|json|css|svg|xml|yml|yaml|toml|csv)$/i;

function excluded(file) {
  const segments = file.split("/");
  return segments.some(name => ["_campaign-services", "_campaign-preview", ".wrangler", ".local", ".git"].includes(name)
    || name.startsWith(".dev.vars") || name.startsWith(".env") || /^wrangler.*\.(?:toml|jsonc?)$/i.test(name))
    || /(?:^|\/)closecut\/campaigns(?:\/|$)/.test(file)
    || /^(?:scripts\/(?:coffee-and-credits-|generate-closecut-campaigns|check-pages-artifact)|docs\/coffee-and-credits-)/.test(file)
    || /\.(?:sqlite(?:3)?|sql|db)(?:-(?:wal|shm))?$/i.test(file)
    || unlaunchedRoutes.test(file);
}

export function checkPagesArtifact(directory, source = repo) {
  const root = fs.realpathSync(directory);
  if (root === fs.realpathSync(source)) throw new Error("Provide a built Pages artifact, not the source checkout");
  const failures = [];

  function walk(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const absolute = path.join(folder, entry.name);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      if (entry.isSymbolicLink() || excluded(relative)) failures.push(`Excluded path: ${relative}`);
      else if (entry.isDirectory()) walk(absolute);
      else if (entry.isFile() && textFile.test(relative) && secretPattern.test(fs.readFileSync(absolute, "utf8"))) {
        failures.push(`Private marker in: ${relative}`);
      }
    }
  }

  walk(root);
  for (const relative of publicFiles) {
    const deployed = path.join(root, relative);
    const expected = path.join(source, relative);
    if (!fs.statSync(deployed, { throwIfNoEntry: false })?.isFile()) failures.push(`Missing public file: ${relative}`);
    else if (!fs.readFileSync(deployed).equals(fs.readFileSync(expected))) failures.push(`Changed public file: ${relative}`);
  }
  if (failures.length) throw new Error(failures.join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: node scripts/check-pages-artifact.mjs PATH_TO_UNPACKED_SITE");
    checkPagesArtifact(process.argv[2]);
    console.log("Pages artifact passed: excluded paths and private markers absent; public homepages and sitemap unchanged.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
