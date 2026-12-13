import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildPreview } from "./generate-closecut-campaigns.mjs";
import { checkPagesArtifact } from "./check-pages-artifact.mjs";
import { validateConfig } from "../closecut/campaigns/contracts.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const assetDir = "closecut/assets/coffee-and-credits";
const assets = [
  "assets/brand/closecut.png", "assets/brand/samperios.png",
  "assets/samperios/equipo-360.webp", "assets/samperios/equipo-540.webp", "assets/samperios/equipo-768.webp",
  "campaign-landing.css", "partner-profile.css", "homepage-collaborations.css",
  "bounded-json.mjs", "experience/experience.css", "experience/experience.mjs",
  "experience/state.mjs", "experience/ticket-export.mjs", "experience/ticket-renderer.mjs",
  "experience/movie-contract.mjs", "experience/movie-search.mjs",
  "experience/fonts/syne-700-latin.woff2", "experience/fonts/dm-sans-500-latin.woff2",
  "experience/fonts/OFL-syne.txt", "experience/fonts/OFL-dm-sans.txt",
  "metrics/client.mjs", "metrics/contract.mjs",
];

export function releaseFiles(source, sitemap) {
  validateConfig(source);
  if (source.campaign.id !== "coffee-and-credits" || source.campaign.status !== "draft") {
    throw new Error("Expected the draft Coffee & Credits source");
  }
  const candidate = structuredClone(source);
  candidate.campaign.status = "live"; // Ephemeral rendering only; never written to source.
  for (const mark of Object.values(candidate.campaign.ticket.wordmarks)) {
    mark.src = mark.src.replace("/_campaign-preview/", `/${assetDir}/`);
    if (!assets.includes(mark.src.slice(assetDir.length + 2))) throw new Error("Wordmark not allowlisted");
  }
  candidate.locations = candidate.locations.map(({ preliminary, id, partnerId }) => ({
    id, partnerId, status: "verified",
    // Only the labels and pin destinations cleared for release copy; omit unverified commercial fields.
    details: { name: preliminary.name, address: preliminary.releaseAddress, directionsUrl: preliminary.directionsUrl },
  }));
  const files = buildPreview([candidate], { preview: false });
  const { routes } = JSON.parse(files.get("routes.json"));
  files.delete("routes.json");
  const indexable = routes.filter(({ kind }) => ["landing", "partner"].includes(kind));
  if (!sitemap.endsWith("</urlset>\n") || indexable.some(({ url }) => sitemap.includes(url))) {
    throw new Error("Expected the unmodified public sitemap");
  }
  files.set("sitemap.xml", sitemap.replace("</urlset>", indexable.map(({ url }) =>
    `  <url>\n    <loc>${url}</loc>\n  </url>`).join("\n") + "\n</urlset>"));
  const destinations = routes.filter(({ kind }) => kind === "qr").map(({ url, entryPoint }) => ({
    locationId: entryPoint.locationId, editionId: entryPoint.editionId, url,
  }));
  if (destinations.length !== 12 || new Set(destinations.map(({ url }) => url)).size !== 12) {
    throw new Error("Expected twelve unique print destinations");
  }
  return { files, destinations };
}

function prepare(base, output) {
  base = fs.realpathSync(base);
  output = path.resolve(output);
  const parent = fs.realpathSync(path.dirname(output));
  output = path.join(parent, path.basename(output));
  if ([fs.realpathSync(repo), base].some(root => output === root || output.startsWith(root + path.sep))) {
    throw new Error("Candidate must be outside the repository and base artifact");
  }
  checkPagesArtifact(base);
  const source = JSON.parse(fs.readFileSync(path.join(repo, "closecut/campaigns/coffee-and-credits.json"), "utf8"));
  const { files, destinations } = releaseFiles(source, fs.readFileSync(path.join(base, "sitemap.xml"), "utf8"));
  fs.mkdirSync(output); // Refuse to overlay an existing directory.
  const site = path.join(output, "site");
  fs.cpSync(base, site, { recursive: true, errorOnExist: true, force: false });
  for (const [file, body] of files) {
    const destination = path.join(site, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, body);
  }
  for (const file of assets) {
    const destination = path.join(site, assetDir, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(repo, "_campaign-preview", file), destination, fs.constants.COPYFILE_EXCL);
  }
  fs.writeFileSync(path.join(output, "qr-manifest.json"), JSON.stringify({ version: 1, destinations }, null, 2) + "\n");
  console.log(`Prepared ${site} and twelve print URLs (nothing published)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 4) throw new Error("Usage: node scripts/coffee-and-credits-release.mjs BASE_PAGES_ARTIFACT NEW_OUTPUT_DIRECTORY");
    prepare(...process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
