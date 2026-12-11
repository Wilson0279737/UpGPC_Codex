# Hosted discovery verification

## Initial Deploy Preview audit — failed, correction pending deployment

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

This section records the initial failing deployment. A passing local build does
not supersede it; the updated hosted deployment must be checked separately.
