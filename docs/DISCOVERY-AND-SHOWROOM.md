# Search discovery and interactive showroom

## Scope and release

Prepared December 11, 2026 against production source `cb05bd4db3ec3ed5be5a5bcd707857b4f2518b95` on `codex/ai-discovery-interactive-showroom`. Review through the existing Netlify Deploy Preview workflow. A merge into `main` is a production release; follow the owner release instruction in `AGENTS.md`. The unrelated custom-build/payment draft branches are not incorporated.

## Confirmed baseline

Direct HTTP requests to `/`, `/services`, `/products`, `/about`, `/contact`, `/account`, and a deliberately missing path returned the same 2,464-byte homepage document with an empty React root. Each initially declared the homepage canonical and `index,follow`. The missing path returned 200. The rendered browser had business and inventory content, so this establishes a delivery/readability gap, not proof that any specific search engine failed to render or index it.

The real project is React 18, TypeScript, Vite 6, React Router, and Tailwind under `project/`. Netlify project `website3-2` builds `main`. Sveltia writes file-backed content on `codex/cms-preview`; Netlify Identity manages customer accounts separately. The old `upgrade-gaming-pcs-website` repository and nested `Site1.0/` are not this application.

`robots.txt` and `sitemap.xml` were already real 200 responses with correct content types. The old sitemap had five URLs. HTTP-to-HTTPS and www-to-apex redirects already worked. There was no explicit GPTBot opt-out. Product detail selections were dialogs at `?pc=...` or `#pc-...`, not independent product pages.

## Implementation

- Build-time rendering runs the same React application and CMS data used by the browser. It produces page-specific headings, business information, links, product details, and metadata. Public pages hydrate; existing URL-driven filter/dialog and account callback flows initialize safely when they differ from the canonical document.
- Current PCs and the sold archive have stable `/products/<record-id>` pages. Available and reserved PCs are in the sitemap. Sold pages clearly label historical prices, use `noindex`, and have no current Offer. Draft products remain absent.
- Product cards use ordinary HTML links and retain a quick-view control. Existing hash/query links, shortlist, external Marketplace links, mail, and phone actions remain supported.
- Service pages cover repairs, upgrades, trade-ins, and custom builds. Visiting and policy information have focused pages and internal links. The public policy page reports current information and directs customers to confirm unverified terms; it does not adopt a separate legal draft.
- Shared metadata generates `ElectronicsStore`, `Service`, `Product`, `Offer`, breadcrumbs, social tags, and canonical URLs. No ratings, reviews, performance claims, unknown product conditions, shipping charges, or product brands are invented.
- `updatedAt` is an optional, validated real content date for product sitemap entries. The existing Marketplace verification date is displayed as that check date, not reused as a content modification date.
- Generated Netlify routing serves only known public pages and `/account`; unknown URLs receive the rendered 404 document with HTTP 404. Existing owner-workspace redirects remain. `robots.txt` and XML stay actual files.
- Public `OAI-SearchBot` access is explicit. Its group repeats private restrictions. The prior public GPTBot behavior remains unchanged. Admin/account/Identity paths stay excluded, and account/admin responses are noindex. Deploy and branch previews are noindex through both markup and headers.
- The interactive page is a lazy-loaded route. Its own stylesheet is included in its initial HTML so the static page is styled. The homepage does not fetch that optional route's script or CSS.

## Content sources and owner workflow

The public name, phone, address, email, profile links, regular hours and customer copy are in `src/content/site.json`; service pages are in `services.json`; inventory remains one JSON file per PC. The CMS adds condition, actual system brand, product-specific warranty notes, and actual modification date without changing existing product facts or stock status. Two PCs were marked available and 124 sold in the source, last Marketplace-checked November 15, 2026. These are the site's recorded statuses, not independently confirmed present-day stock.

The existing Flame showroom photograph visibly advertises a 3-month warranty. Only that product receives a factual warranty note, with detailed coverage and exclusions still requiring written confirmation. Adding this content is recorded with a genuine December 11, 2026 modification date; its older Marketplace-check date remains intact. This does not adopt the separately prepared legal draft or invent warranty coverage for other PCs.

Google Maps was inspected directly on December 11: Monday through Saturday 11:00–17:00 Eastern, Sunday closed. Visible tables and schema use the same structured schedule. Holiday notes link to Google Maps. This is not an automatic Google Maps synchronization: change the CMS schedule when regular hours change.

To publish a content update, keep using the existing CMS review branch and release workflow. Every build validates content and regenerates pages, metadata and sitemap together. Before this feature's production release, fast-forward the persistent `codex/cms-preview` branch to the reviewed implementation after checking that it has no newer owner edits; never force-overwrite it. This brings the new CMS fields and rendering pipeline to subsequent edits.

## Ten interactions

All are on `/experience`, with ordinary scrolling, a motion toggle, OS reduced-motion behavior, static fallback content, and touch/keyboard alternatives.

| Effect | Section anchor |
| --- | --- |
| Exploded component diagram | `#exploded-view` |
| Before/after hero divider | `#before-after` |
| Liquid section artwork | `#liquid-distortion` |
| Photograph as 3D points | `#particle-portrait` |
| Dither-to-light burst | `#dither-explosion` |
| Repelling spring letters | `#magnetic-type` |
| Spotlight alternate scene | `#spotlight-reveal` |
| Falling and flickable letters | `#gravity-headline` |
| Nested scroll zoom | `#infinite-zoom` |
| Split-flap word board | `#split-flap` |

The component diagram is explicitly illustrative. The portrait uses an existing shop-team photograph. No new animation runtime or external tracking is introduced. Loops stop when hidden/offscreen or settled, and physics bursts are bounded.

## Verification

`npm run build` includes TypeScript, CMS validation, both Vite builds, static rendering, and the generated-output checks. The integrated build produces 140 HTML documents (139 page documents plus 404), including 2 current PC pages, 124 sold pages, four service pages and 14 sitemap URLs. `npm test` passes 39 content and account-session checks, including new condition/date/warranty-note/hours/page-address validation. The production configuration was also built with `VITE_CUSTOMER_ACCOUNTS=true` and `CONTEXT=production`.

`scripts/check-built-site.mjs` compares output to real CMS records, parses JSON-LD, checks canonical URLs, prices/specifications, warranty notes, sold/unknown-condition behavior, sitemap inclusion, private restrictions, meaningful HTML, and 404 routing. It also verifies lazy page styles are linked before JavaScript, rejects Netlify-normalized redirect loops, and ensures the responsive review fixture is omitted from production. Actual hosted results are in [the HTTP audit](AI-DISCOVERY-HTTP-AUDIT.md); visual and customer-flow checks are in [the browser review](BROWSER-REVIEW.md).

The review version is https://deploy-preview-10--website3-2.netlify.app/ and the pull request is https://github.com/Wilson0279737/UpGPC_Codex/pull/10. The preview is deliberately noindex. Production `main` has not been merged or redeployed as part of this task; `AGENTS.md` requires the owner's explicit release instruction first.

A request with an OAI-SearchBot User-Agent is a simulation from the tester's IP. Actual crawler visits require hosting request logs and comparison against OpenAI's published IP ranges. Neither passing tests nor a feed can guarantee indexing, rankings, or recommendations.

## Separate discovery opportunities

The current [OpenAI product upload schema](https://developers.openai.com/commerce/specs/file-upload/products) requires stable IDs, title, description, product URL, brand, seller name, image URL, availability, price, target countries and store country. The new detail URLs and existing inventory can supply most fields. The actual system brand and condition still need confirmation; omitting condition must not imply that a used/refurbished system is new. Do not invent those fields or submit sold archive entries as available. Confirm in-store fulfillment eligibility and complete Business Hub onboarding before submission. A US market value alone does not promise nationwide shipping.

The owner can [claim the business in ChatGPT Business Hub](https://chatgpt.com/business-hub/) and complete the available verification. Match the website and address; continue an existing claim rather than duplicating it. [OpenAI's owner guidance](https://help.openai.com/en/articles/20001635-setting-up-your-business-on-chatgpt) says claiming does not guarantee preferential recommendations. Feed submission is separate from checkout or advertising onboarding.

The connected Google account's Search Console property chooser showed no matching property, so there was no verified property on which to inspect indexing or submit a sitemap. Netlify's public deployment details were readable, but the session was signed out of its private settings and request logs. Submit the production sitemap after release once a verified property is available. No new search/property account, IP policy, paid integration, or analytics service is configured by this source change.

## Standards consulted

- [OpenAI crawler documentation](https://developers.openai.com/api/docs/bots) and its [current search IP list](https://openai.com/searchbot.json).
- [Google product snippet guidance](https://developers.google.com/search/docs/appearance/structured-data/product-snippet).
- [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
- [Schema.org ElectronicsStore](https://schema.org/ElectronicsStore), [Product](https://schema.org/Product), and [Service](https://schema.org/Service).
- [Netlify redirect handling](https://docs.netlify.com/manage/routing/redirects/redirect-options/).
