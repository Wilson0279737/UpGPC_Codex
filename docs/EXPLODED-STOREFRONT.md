# Interactive storefront review

[Draft PR 12](https://github.com/Wilson0279737/UpGPC_Codex/pull/12) · [Netlify review site](https://deploy-preview-12--website3-2.netlify.app/)

This candidate includes changes through e4639b8 from PR 11 and replaces its startup sequence. Review PR 12 against main as a single release. Leave the other PRs independent. No production settings or data migration are required. The branch retains the existing CMS, account session, Marketplace links and contact channels. Proposed checkout and eBay changes in PRs 9 and 8 remain separate.

## Blue storefront revision · December 14, 2026

The three main destinations are **Shop PCs**, **Repairs & more** and **Visit us**. Category links go straight to filtered inventory. All four service choices open in one form. The older deep links, policies, contact page, sold listings and buying guide remain available. Individual listings lead with their own photo, price and call action. Specifications stay visible and the rest of the description and policies expand on demand.

### Visual identity

- The owner’s vector is checked in unchanged at `project/src/assets/upgrade.svg`. Its blue gradient anchors the palette, with white surfaces and a tangerine accent. Only the trusted asset is inlined. Each animated instance has its own SVG IDs.
- A direct, unfiltered homepage load presents a 1.32-second fan, graphics card and letter animation over white. The page renders underneath. Scroll, key or pointer input immediately clears it. Internal navigation, links to specific sections, a paused motion preference, reduced motion and disabled JavaScript skip it. The menu assembles the logo, the footer folds and reopens it, and delayed lazy routes show it while needed.
- The exploded PC remains the main interactive illustration. The animation assets are independent of real listings. See the motion table below for desktop and mobile controls.

### Shopping and contact checks

| Customer need | Implementation and review |
| --- | --- |
| Sticky action and a single primary choice | Check a product on a short screen. Its price and primary call link remain reachable while scrolling. The listing page fades into view so the bar stays anchored. In stock Quick View prioritizes Marketplace where available. |
| Upfront total | Price.tsx shows the listing unchanged and estimates taxable in-store purchases assuming a pre-tax amount plus [Michigan sales tax](https://www.michigan.gov/taxes/business-taxes/sales-use-tax). Confirm this pricing convention before release. Estimates use integer cents. Unknown prices and sold history get no tax estimate. No checkout was added. |
| Live preview and forgiving search | Type a misspelling or a differently spaced GPU name. Numeric capacities and model numbers do not use word correction. Quick view cycles through the matches, and the service form previews the email as you type. |
| Labels and validation | Check visible names for the menu, call, preview, save and comparison controls. Blur an empty service inquiry and correct it in place. A chosen symptom can be enough to start an email. Customers send their own email. |
| Address completion | On Visit us, open the optional starting address and type part of a road. Suggestions use a local US Census TIGER/Line 2025 street and ZIP index for Genesee County. The index is requested only on expansion. House numbers are carried through without validation. Any location can be entered manually. Only submitting the form sends the selected origin to Maps. Closing the field omits it. See scripts/prepare-streets.py for the source and refresh procedure. |
| Defaults and history | In-stock systems come first. Deep links choose the service and switching choices keeps drafts separate. Quick views and detail visits remember up to four available or reserved listing IDs in session storage. Clear history leaves account saves alone. |

### Revision evidence

The local production build validated 140 HTML documents. All 49 unit tests and 175 browser checks passed, including 22 automated axe checks. Eleven viewport sizes covered 320 to 2560 pixels, including a short landscape viewport. Additional phone-width runs in Chromium, Firefox and WebKit exercised tap targets, suppressed outgoing requests while typing, intercepted the Maps handoff with and without an origin, and opened recently viewed products. A simulated provider-settings response confirmed the Google sign-in entry from home and direct guide visits at 390 and 1440 pixels. No real login, inquiry, payment or CMS write was attempted.

The mobile menu review exposed an icon alignment issue when a row had no trailing arrow. The CSS now applies the trailing margin only to a second icon. A shorter quick preview photo keeps buying actions visible on a 390 × 844 viewport. The production-shaped build and preview build both completed. ESLint reported one existing Fast Refresh warning in AuthProvider.tsx and no errors.

| Local cold-load median | Prior PR head c871698 | Blue version d2d7c40 |
| --- | ---: | ---: |
| Largest contentful paint | 808 ms | 856 ms |
| Cumulative layout shift | 0 | 0 |
| Menu tap event duration | 80 ms | 88 ms |
| Initial transfer | 597,942 B | 619,317 B |

Five alternating runs per build used the same local Chromium harness at 390 × 844, 4× CPU slowdown, 120 ms latency and 2.5 Mbps download. The extra artwork and UI cost about 21 KB. Lab LCP can be recorded underneath the logo, so allow for the visible intro separately. One action’s event duration cannot establish field INP. These numbers precede the final menu alignment adjustment. Historical measurements further down cover the earlier design.

### Release gate and rollback

Use the latest PR checks and [Netlify preview](https://deploy-preview-12--website3-2.netlify.app/). Check phone hardware, protected authentication and price assumptions before release. Hold production until the owner explicitly approves. To undo this revision while preserving the earlier exploded storefront, branch from the PR tip and revert the revision commits after c871698 in reverse order. For a complete rollback before release, leave the draft unmerged. No database rollback is needed.

## Customer walkthrough

1. From the homepage, go straight to stock or repairs. Try both routes again mid-animation. Scroll down to separate the PC, then reverse. Choose a component and press Escape. In the footer, pause decorative motion and reload.
2. Open Shop PCs, try a category, type a hardware model quickly, clear the search, select two systems and follow the comparison URL in another tab. Check actual stock, prices, reserved status, seller links and the sold archive against CMS records. The category shortcuts use words in listing copy. PCs without a clear category remain visible in All PCs.
3. Visit a listing, inspect its photo and use the contact options. The sticky bar shows pickup pricing while the listing description expands on demand.
4. Choose repair help from Contact and enter sample details. Inspect the generated draft before using any email app. The site never sends it. Verify the store schedule, address and telephone. Locations, contacts and business hours come from existing shop content.
5. Open Our story and Visit us, resize or rotate while the menu is open, test browser Back and follow the address and telephone links. Do a physical iOS and Android check before release.

## Motion and controls

| Experience | Where and why | Desktop and keyboard | Phone |
| --- | --- | --- | --- |
| Exploded PC | Homepage and legacy buying guide | Hover for perspective. Drag or use the toggle, then tab through four disclosures. Scroll drives the homepage only | Swipe sideways or tap. Vertical movement stays native |
| Before and after | Our story compares renovation and finished showroom photographs | Drag or use range keys | Slide the divider |
| Liquid distortion | A ripple follows the cooling photo on Services | Move over the image or click | Touch the photo |
| Particle portrait | Our story samples the photograph with the shop sign | Move over the photo or use its replay control | Touch or replay |
| Dither explosion | Product inspection marks the shift to detail | Activate Inspect photo detail. Move to pan | Tap to inspect and move a finger to pan |
| Magnetic lettering | Shop PCs on the homepage | The text follows the cursor inside a stationary link | A press pulls the label toward the contact point |
| Spotlight | A light reveals the texture around product pictures | Move across a card image | Touch the image |
| Gravity letters | Come play in the home visit section | Enter the section with the pointer or focus a link | Press the section |
| Infinite zoom | Visit us cycles through exterior, showroom and a build | Activate a hotspot or a named view | Tap or swipe between views |
| Split flap | The count above inventory changes with filters | Type or change a filter | Search or tap a category |

The shared motion preference defers to the operating system. Pausing keeps stable views and all essential routes. The PC still switches views on request without interpolating. The artwork is an original illustrative Blender model, with pre-rendered layers transformed in the browser. It is not a live 3D configurator. Initial phone imagery is about 52 KB. Optional component textures load after the hero decodes or on demand. A failed texture leaves the assembled image visible.

## Review findings and changes

| Review | Finding and response |
| --- | --- |
| Creative direction, UI and conversion | The previous startup sequence competed with immediate access to products. The store promise, shop and service routes now share the opening screen. A compact landscape treatment brings both actions above the fold at 844 × 390. |
| 3D, motion and mobile | Early scroll tests clipped the case roof. The desktop illustration stays in view through separation. A vector glass panel replaced a 205 KB transparent render. A rapid tap just after a swipe sometimes lost the browser click. Short stationary touches now work on release. |
| Front end and QA | Rapid typing could discard characters in URL-driven search. Synchronous input updates preserve the query. A slow guide chunk also triggered React 421 on direct loads. Motion preferences update as a transition. Direct visits hydrate with the guide module available, so an early signed-out session update also leaves the original guide heading in place. The production account flag was exercised locally with simulated Google provider settings on desktop and phone, up to the sign-in button. Both have regression tests. |
| Accessibility and customer trust | The PC does not gate products. Keyboard and static paths work without a gesture. The slider uses real shop photographs. Stock data, terms and contact handoffs remain explicit. Automated checks still need human screen-reader and device review. |
| Search and privacy | The build checks canonicals, structured data, private exclusions, sitemap and real 404s. Preview responses carry noindex. Inquiry details stay local until a customer selects a handoff. The map loads on request. Browser tests isolate outside services. |
| Performance | The first implementation took 144 ms at the median to open the mobile menu. Mounting its links before the tap removed a second layout. The final sample is below. |

## Reproduce validation

Use Node 22 in project. CI installs its browser tooling separately from storefront dependencies.

```sh
npm ci
npm run build
npm test
npm run lint
npm install --no-save --package-lock=false --ignore-scripts playwright@1.56.1 @axe-core/playwright@4.10.2
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
QA_RUNS=5 node tests/storefront-lab.mjs
```

To compare, set QA_BASELINE to a separate built dist directory at e4639b8. QA_OUTPUT selects the output directory. Results below use the candidate at c337f95 before the follow-up for account-enabled direct guide visits. The benchmark alternates the two builds on a loopback server with gzip, a fresh Chromium context, 390 × 844 CSS pixels, 2× density, CPU slowdown of 4×, 120 ms latency and 2.5 Mbps download. It samples through load plus 2.2 seconds, then opens the menu.

| Median of five cold loads per build | PR 11 baseline | PR 12 candidate |
| --- | ---: | ---: |
| First contentful paint | 628 ms | 724 ms |
| Largest contentful paint | 1,844 ms | 808 ms |
| Cumulative layout shift | 0 | 0 |
| Navigation duration | 2,357 ms | 1,745 ms |
| Initial transfer | 600,019 B | 597,845 B |
| Menu input event duration | 48 ms | 80 ms |

The slowest menu sample was 200 ms. Event Timing for one action does not establish field INP. The old and new LCP elements were the hardware photograph and compact render respectively. Main JavaScript grew from about 107 to 113 KB gzip. No new runtime library was added for animation. Lab timing does not predict revenue, search placement or frame rate on physical devices.

## Artwork and release

Run the following from the repository root only when regenerating artwork. Blender 4.3 with Cycles and ImageMagick are development tools. Netlify uses the checked-in textures.

```sh
RIG_MODE=beauty blender --background --python art/rig.py
RIG_MODE=layers blender --background --python art/rig.py
bash art/export-rig.sh
```

The exporter uses the transparent renders to update the cropping bounds and WebP files. Keep the lightweight glass.svg aligned by hand when changing camera or panel geometry.

Review the latest commit's checks and Netlify link in PR 12. Account sign-in is production-specific. Use isolated provider configuration and test users for live authentication checks. Verify any inventory changes on main before authorizing release. Leave main untouched pending separate approval. To withdraw a preview, close the draft. If released later, revert the release merge or squash through a new reviewed PR and preserve subsequent CMS changes. An authorized emergency rollback can restore the preceding known-good Netlify deploy while the source revert is prepared.
