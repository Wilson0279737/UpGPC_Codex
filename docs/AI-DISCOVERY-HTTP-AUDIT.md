# Hosted discovery verification

## Final targeted Deploy Preview check — passed

Preview: https://deploy-preview-10--website3-2.netlify.app

Audited commit: `8db97762cc7ea346f966d0a7f64643d3db6425c5`.
Netlify's commit status reported the deploy preview successful before checking.
Audit completed: December 11, 2026 at 6:02:57 p.m. Central
(December 12, 2026 at 00:02:57 UTC).

The final targeted check passed **51 of 51 assertions across eight actual HTTP
GET requests**. It verified the final warranty content, sitemap modification date,
preview review tool, responsive CSS correction, and representative response
handling. It was not a repeat of the broader 195-check route audit below.

| Final response | HTTP status | Delivered bytes | Readable body characters |
| --- | ---: | ---: | ---: |
| `/` | 200 | 21,258 | 1,657 |
| `/products/marketplace-1418206210296136` | 200 | 20,243 | 1,991 |
| `/robots.txt` | 200 | 320 | Not applicable |
| `/sitemap.xml` | 200 | 1,093 | Not applicable |
| `/missingfinal404` | 404 | 10,112 | 692 |
| `/__review/mobile.html` | 200 | 4,667 | 485 |

- The Flame page's initial HTML includes the verified, product-specific note:
  “The showroom card for this PC lists a 3-month warranty. Ask the shop for the
  coverage and exclusions in writing before purchase.” The current $2,099 price,
  Intel Core i7-14700F, NVIDIA GeForce RTX 4070 SUPER, 32 GB DDR5, and 1 TB NVMe SSD
  remain visible. Parsed Product/Offer markup matches these source values,
  specifies USD, and reports `InStock`.
- The 14-URL sitemap remains valid XML. Flame's entry now has the truthful content
  modification date `<lastmod>2026-12-11</lastmod>`. The preview review tool is not
  included in the sitemap.
- `robots.txt` remains a plain-text robots document with explicit OAI-SearchBot
  access and the canonical production sitemap URL. A second Flame request with
  the simulated OAI-SearchBot user agent returned identical bytes. This remains
  a request simulation, not evidence of a real OpenAI crawler visit.
- Home and Flame retain their correct production canonical URLs, readable
  initial HTML, and preview noindex metadata. All six representative responses
  contained `noindex` in `X-Robots-Tag` and returned directly without redirects.
- The arbitrary missing route returns an actual HTTP 404 with the “Page not
  found” document and no canonical. The mobile review tool returns HTTP 200 with
  noindex metadata, a noindex header, and no canonical.
- The homepage links `/assets/index-54xCYUQj.css`, which returned HTTP 200 as CSS
  (70,601 bytes). Its delivered content includes `body{min-width:0}`, confirming
  the responsive width correction reached the hosted deployment. Browser layout
  and workflow checks are recorded separately.

These observations apply to the deploy preview, not a production release. Body
character counts exclude scripts/styles and collapse whitespace, as in the
earlier audit. The passing route, alias, sold-product, private-page, and service
checks below remain evidence from their stated earlier commit.

## Corrected Deploy Preview audit — passed

Preview: https://deploy-preview-10--website3-2.netlify.app

Audited commit: `079a3a03f43e75ab1142fcb25de924f25f45d1e5`.
Source tree: `02319b39871de1d24892bb6f55b955709dcf59ce`.
Audit completed: December 11, 2026 at 23:57:46 UTC.

The corrected deployment passed **195 of 195 HTTP and content checks**. These
were actual anonymous GET requests against the hosted preview, rather than the
local preview server. All 14 sitemap URLs were checked at the corresponding
preview-host paths; their declared canonicals continue to use the production
domain. The preview remains deliberately excluded from indexing.

| Representative path | HTTP status | Delivered bytes | Readable body characters |
| --- | ---: | ---: | ---: |
| `/` | 200 | 21,258 | 1,657 |
| `/products` | 200 | 24,446 | 1,712 |
| `/products/marketplace-1418206210296136` | 200 | 20,294 | 2,042 |
| `/products/marketplace-950491627306021` (sold) | 200 | 17,510 | 1,884 |
| `/services/repairs` | 200 | 15,388 | 1,633 |
| `/visit` | 200 | 14,969 | 1,830 |
| `/policies` | 200 | 14,184 | 1,802 |
| `/experience` | 200 | 27,571 | 3,643 |
| `/account` | 200 | 10,855 | 1,011 |
| Arbitrary missing page and missing product | 404 | 10,112 | 692 |

Body counts exclude script/style content and collapse whitespace. The individual
PC page includes its title, recorded specifications, price, availability,
condition guidance, location, and policy text before JavaScript executes.

### Observed routing, crawler, and content results

- All 14 public sitemap paths returned HTTP 200 with an appropriate heading and
  the corresponding production canonical URL. No redirect loop remained.
- Fourteen alias requests covered `/index.html`, clean-page trailing slashes,
  `.html`, and nested `index.html` forms. Slash aliases served the same document;
  `.html` and nested `index.html` aliases redirected to their clean paths. All
  resolved successfully. `/admin` redirected once to `/admin/` and served the
  existing editor entry page.
- `robots.txt` returned HTTP 200, `text/plain`, and explicit OAI-SearchBot public
  access with private-path restrictions. `sitemap.xml` returned HTTP 200 with an
  XML content type and parsed successfully as a 14-URL sitemap.
- Each of 15 representative paths was requested both normally and with the
  documented OAI-SearchBot user-agent string. Both requests received identical
  body bytes and the expected status, including 404 responses. **The alternate
  user agent was a simulation, not an actual OpenAI crawler.**
- Successfully returned preview responses had `X-Robots-Tag` values containing
  `noindex`; page metadata also excluded the preview from indexing. Account and
  missing-page HTML had no indexable canonical. Existing administrative access
  was inspected anonymously without signing in or altering CMS content.
- The current Flame PC's Product/Offer price matched the CMS at $2,099 USD, its
  availability was `InStock`, and its recorded specifications were visible in
  the initial HTML. The inventory page contained a normal HTML link to it.
- The sampled sold Omen PC had Product markup but no active Offer, carried
  noindex metadata, and was omitted from the current-stock sitemap.
- The repair Service markup matched its visible CMS title and description.
  ElectronicsStore name, address, and opening-hours data matched the shared
  business settings; the visit page visibly included the schedule and Sunday
  closure.
- `/experience` linked both shared and experience-specific CSS in its initial
  HTML. Both stylesheets returned HTTP 200 with CSS content types, so styling
  does not depend on running the lazy page's JavaScript.

This audit does not establish production deployment, search-engine indexing,
real crawler visits, authenticated account behavior, or visual/mobile quality.
Browser and mobile review are tracked separately. Production logs and webmaster
consoles were not used for these checks.

## Initial Deploy Preview audit — failed, subsequently corrected above

Preview: https://deploy-preview-10--website3-2.netlify.app

Audited commit: `cd538c525421893da484e13160263f64d620d6fb`.

Actual anonymous HTTP GET checks were performed on December 11, 2026 UTC. The
audit included 30 representative requests (15 URLs with each of two user agents),
all 14 sitemap URLs mapped to the preview host, and 14 canonical URL aliases.
The second user agent used the documented OAI-SearchBot string as a simulation;
these checks do not prove a visit by an actual OpenAI crawler or search indexing.

| Request | Observed result |
| --- | --- |
| `/` | HTTP 200; 21,258 response bytes; 1,657 characters of readable body text; correct production canonical; parseable store structured data. |
| `/products`, individual current/sold products, services, visit, policies, experience, account | HTTP 301 with `Location` equal to the requested clean path; subsequent requests repeat indefinitely. |
| `/robots.txt` | HTTP 200 with a robots text document, not the React shell. |
| `/sitemap.xml` | HTTP 200; valid sitemap XML with 14 canonical public URLs. |
| `/admin` | One redirect to `/admin/`, then HTTP 200 with the editor entry page. |
| Arbitrary nonexistent page and nonexistent product | HTTP 404 with the rendered “Page not found” document and no canonical. |

Successfully returned preview documents had an `X-Robots-Tag` containing
`noindex`. Standard and simulated-crawler requests received identical bytes for
the successfully returned pages. No body comparison is claimed for routes that
could not complete because of the redirect loop. Sold-page metadata, product
schema, and the experience stylesheet require another hosted check after the
route correction is deployed.

### Confirmed defect and correction

The generated rule `/experience/ /experience 301!` also matched `/experience` at
Netlify's edge. Netlify normalizes trailing slashes before matching redirect
rules. Its [official redirect documentation](https://docs.netlify.com/manage/routing/redirects/redirect-options/#trailing-slash)
explicitly identifies this pattern as an infinite redirect.

The correction removes slash-only redirects, retains `.html` and `index.html`
aliases, preserves explicit page rewrites and the real 404 fallback, and disables
Pretty URLs post-processing in `netlify.toml` so the host does not rewrite the
generated links and hydration markup. Slash aliases are allowed to serve the
same document with its clean canonical URL. The build check now rejects
redirects whose source and destination are equal after Netlify-style trailing
slash normalization. Production CMS redirects remain unchanged.

This section preserves the initial failing deployment evidence. The separate
hosted retest above confirms the correction; the local build alone was not used
to claim the hosted issue resolved.
