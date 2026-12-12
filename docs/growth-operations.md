# CloseCut and portfolio: release and growth operations

## Website publication

- Run the site audit, JavaScript syntax checks, sitemap XML validation, and Git whitespace checks. Check the three marketing locales, the first-memory demo, privacy and support, the portfolio, and the published Library reader and PDF links.
- CloseCut 1.5 marketing is active in EN, ES-MX, and pt-BR with reviewed, existing artwork. Preview parameters do not change the page. Keep the original review branch local; do not merge it into production.
- The Library ships the Experience Design, Engineering Architecture, and Quality, Release & Operations editions. Product Vision, Backend & Security, and Brand & Growth are withheld pending public-edition preparation. Removing files from the current site does not retract prior Git objects, downloads, or external caches.

## Search setup

1. In Google Search Console, add the **Domain** property `azulrk.com`. Copy its TXT token to the apex of the existing DNS zone, leaving all existing DNS records intact. Once the TXT propagates, click **Verify**.
2. In **Sitemaps**, submit `https://www.azulrk.com/sitemap.xml`; check processing status. Use **URL Inspection** for the portfolio home, all three CloseCut marketing routes, and both guides in all three languages. Compare the Google-selected and declared canonical, run a live test when mismatched, and request indexing for eligible updated pages if needed.
3. In Bing Webmaster Tools, import the verified Search Console property or verify with Bing's provided method. Submit the same sitemap if not imported. Check processing and URL Inspection; submission does not establish indexing.

## Website analytics

GA4 is disabled in this revision; App Store links and the first-memory demo work without it. No website analytics ingestion is expected. Before a future re-enable, verify consent before any script or requests, withdrawal and first-party cookie cleanup, and matching localized notices. In the GA4 property verify the web stream, retention and deletion settings, access roles, enhanced measurement, data redaction, cross-domain settings, and that Google Signals, ads personalization, and advertising links are off unless separately approved. Do not forward raw URLs, referrers, campaign values, form or prompt content, or user IDs. Validate allowed CTA events with synthetic data, GA4 DebugView, and browser network inspection. A CTA click is not an App Store download.

## Rollback

Create a corrective commit on current main that restores only the affected behavior from the preceding production revision. Preserve GA4 disablement, website privacy disclosures, and the three-edition Library classification. Validate the correction and verify its GitHub Pages build and live routes.

## Localized journeys

Use the language selector to switch between equivalents of the landing page, both guides, Library, and Support. Verify Features returns to the chosen language’s homepage and the brand link preserves that language. Library books and the full support reference remain in English and are labeled as such. The first-memory demo uses only the current page and the clipboard when the visitor explicitly copies; it does not send, save, or import the memory. Verify that navigating away clears any draft.
