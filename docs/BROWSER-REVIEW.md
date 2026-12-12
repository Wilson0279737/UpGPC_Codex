# Browser review: discovery and interactive showroom

Reviewed December 11, 2026 (America/Chicago). Final application code:
`baab6ffdf2a5ac0b3330a3d8c7d5df47ef272e3e`.

- [Storefront preview](https://deploy-preview-10--website3-2.netlify.app/)
- [Interactive showroom](https://deploy-preview-10--website3-2.netlify.app/experience)
- [Flame product page](https://deploy-preview-10--website3-2.netlify.app/products/marketplace-1418206210296136)
- [Pull request 10](https://github.com/Wilson0279737/UpGPC_Codex/pull/10)

## Desktop and customer flows

The actual Netlify preview was opened in Chrome at a 1363 CSS-pixel window width.
The document's content width and scroll width were both 1348 pixels, accounting
for the vertical scrollbar. The original purple/navy branding, logo, photographs,
header, shopping cards and footer remain in place.

- The homepage links to ordinary product and service URLs. Clicking a current
  PC opens its full detail page; a direct visit and reload also work after the
  hosted redirect correction documented in the HTTP audit.
- Flame's page visibly presents its photograph, $2,099 price, all four recorded
  specifications, condition-confirmation text, listing-check date and contact,
  Marketplace, visit and policy links. The verified 3-month showroom-card
  warranty note appears in its final page. No missing product images were seen.
- Selecting the inventory's $500 budget filter leaves the $99 HP system; removing
  the filter restores both current PCs. Quick view still opens the URL-addressed
  dialog, Escape closes it, and its full-page link opens the new product URL.
- The contact page shows all seven days of the verified schedule. Its map button
  opens the embedded Google map and changes to the matching hide control.
  Phone, email and directions targets were inspected; no test phone call or
  customer message was sent.
- The final experience route loads its own stylesheet in the delivered HTML.
  Browser console review found no site-origin error or warning. An unrelated
  browser-extension metadata message was excluded from that assessment.

## Interactive showroom

The desktop review exercised the comparison divider by pointer drag (50 to 81)
and keyboard Home (0); component separation/reassembly controls; the photograph
motion and dither burst controls; the magnetic-letter impulse; the full spotlight
reveal; gravity reset and Space-key motion; all three zoom-scene choices; and the
split-flap control, which changed its accessible word from PLAY to BUILD.
Projected photo points and moved/rotated gravity letters were visible during
review. The liquid section's artwork is scoped separately from readable text.

The motion control switched the page into its paused state, hid the two animated
canvases, restored ordinary photographs and disabled animation-only controls.
The pause preference survived a page reload; motion was re-enabled afterward.
OS reduced-motion behavior and touch-release cleanup were reviewed in source;
this browser session did not emulate an OS preference or a physical touch device.

The PC diagram is illustrative, the portrait uses an existing shop photograph,
and the nested zoom comprises three scenes with a normal exit. These are not
claims about the internal layout or performance of a specific inventory item.

## Narrow-screen verification

The browser service did not expose a viewport-emulation API. A preview-only
`/__review/mobile.html` fixture therefore hosts the actual site in a 320- or
390-pixel-wide, 844-pixel-high iframe. It uses normal frame navigation and does
not inspect or alter the framed app. This is an actual responsive CSS/browser
layout check, not a physical-phone, Safari or touch-hardware test. The generator
and build assertions ensure that the fixture is absent from production.

At 390 pixels, the mobile menu opened, the Explore link navigated correctly and
the menu closed. Inventory controls and the quick-view dialog fit the frame;
the dialog's full-page link transitioned to the product page. The final Flame
page had a 375-pixel content width and equal scroll width, with its warranty
note present. The 15-pixel difference is the browser's vertical scrollbar.

At 320 pixels, an inherited `body { min-width: 320px }` initially forced overflow
when that scrollbar reduced the available space to 305 pixels. It was changed
to `min-width: 0`. Hosted retests of home, repairs, contact and the interactive
showroom then measured 305-pixel content and scroll widths with no horizontal
overflow. The seven-cell flap board and its controls were visually reviewed.

The initial mobile comparison captions could splice unrelated words at the
divider. The final stylesheet puts the build caption in the left half and the
shop caption in the right half, with smaller mobile type. Screenshots at both
320 and 390 pixels and at desktop width confirmed separate, readable captions.
The keyboard-controlled divider still changes normally.

## Boundaries and release

Customer accounts intentionally remain disabled in Deploy Previews under the
existing environment policy. The production configuration built successfully
with `VITE_CUSTOMER_ACCOUNTS=true` and `CONTEXT=production`, and all 39 content
and account-session tests passed. This is not a claim that live Google OAuth,
customer account writes or authenticated CMS publishing were exercised here.
The existing identity implementation and CMS review branch are retained.

Actual anonymous HTTP and structured-data results are documented separately in
[AI-DISCOVERY-HTTP-AUDIT.md](AI-DISCOVERY-HTTP-AUDIT.md). Simulated crawler access
does not demonstrate actual OpenAI crawling or indexing. Search Console exposed
no verified property in the connected account, and private Netlify request logs
and bot-protection settings were unavailable in the signed-out hosting session.

Production `main` remains at the audited baseline. The existing `AGENTS.md`
requires explicit owner release instruction before merging or publishing.
Before release, check for newer CMS edits, incorporate them safely, and bring
the CMS review branch forward with the approved implementation. After release,
repeat the essential HTTP checks on the production domain and record the live
commit. The separate legal packet is a draft and is not published by this PR.
