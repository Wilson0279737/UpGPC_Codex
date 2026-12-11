import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** A preview-only CSS viewport fixture. It never reads or changes the framed page. */
export async function writeReviewHarness(dist) {
  const preview = process.env.VITE_SITE_NOINDEX === 'true'
    || Boolean(process.env.CONTEXT && process.env.CONTEXT !== 'production');
  if (!preview) return;
  const directory = path.join(dist, '__review');
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'mobile.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Preview layout check | Upgrade Gaming PCs</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font: 16px/1.6 system-ui, sans-serif; color: #eee8f7; background: #100b1b; }
    main { width: min(1120px, calc(100% - 40px)); margin: 28px auto 40px; }
    h1 { margin: 0; font-size: 1.7rem; line-height: 1.3; letter-spacing: -.035em; }
    header>p { margin: 8px 0 20px; color: #cdbfdd; max-width: 850px; }
    .toolbar { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 18px 28px; border: 1px solid #b798d838; border-radius: 16px; padding: 16px 20px; background: #21152f; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 220px; }
    legend, nav>span { display: block; margin-bottom: 7px; color: #d9b8f5; font-size: .875rem; font-weight: 650; }
    .sizes { display: flex; gap: 14px; }
    label { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; cursor: pointer; }
    input { accent-color: #ce94ff; width: 17px; height: 17px; }
    nav { flex: 1 1 440px; }
    .pages { display: flex; flex-wrap: wrap; gap: 7px; }
    a { display: inline-flex; align-items: center; min-height: 40px; padding: 7px 13px; border: 1px solid #d5b4f23b; border-radius: 9px; color: #f0ddff; text-decoration: none; font-size: .875rem; }
    a:hover { background: #ab69dd24; border-color: #ddb5ff; }
    :focus-visible { outline: 3px solid #d6a1ff; outline-offset: 4px; }
    .readout { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin: 20px 0 12px; color: #cdbfdd; font-size: .875rem; }
    output { font-variant-numeric: tabular-nums; font-weight: 650; color: #f1e5ff; }
    .viewport-scroll { overflow: auto; padding: 4px 4px 22px; }
    .viewport-stage { min-width: max-content; display: flex; justify-content: center; }
    iframe { display: block; flex: 0 0 auto; box-sizing: content-box; width: 390px; height: 844px; border: 0; border-radius: 14px; outline: 1px solid #be97dd66; background: #190e29; box-shadow: 0 18px 55px #0005; }
    footer { margin-top: 10px; color: #baa9cd; font-size: .875rem; }
    @media (max-width: 600px) { main { width: calc(100% - 24px); margin-top: 18px; } .toolbar { padding: 14px; } }
  </style>
</head>
<body>
<main>
  <header><h1>Preview layout check</h1><p>Review the actual storefront at a selected CSS viewport width. This is a responsive browser layout check, not a physical-device or touch-device simulation.</p></header>
  <div class="toolbar">
    <fieldset><legend>Viewport width</legend><div class="sizes">
      <label><input class="viewport-width" type="radio" name="viewport-width" value="320">320 px</label>
      <label><input class="viewport-width" type="radio" name="viewport-width" value="390" checked>390 px</label>
      <label><input class="viewport-width" type="radio" name="viewport-width" value="768">768 px</label>
    </div></fieldset>
    <nav aria-label="Pages to review"><span>Page</span><div class="pages">
      <a href="/" target="storefront-review">Home</a>
      <a href="/products" target="storefront-review">Inventory</a>
      <a href="/products/marketplace-1418206210296136" target="storefront-review">Flame PC</a>
      <a href="/services/repairs" target="storefront-review">Repairs</a>
      <a href="/contact" target="storefront-review">Contact</a>
      <a href="/experience" target="storefront-review">Interactive showroom</a>
    </div></nav>
  </div>
  <div class="readout"><output id="viewport-size" aria-live="polite">390 × 844 CSS px</output><span>Scroll and navigate normally inside the preview.</span></div>
  <div class="viewport-scroll"><div class="viewport-stage"><iframe id="storefront-frame" name="storefront-review" src="/" title="Storefront responsive layout preview" width="390" height="844"></iframe></div></div>
  <footer>Preview-only review tool. The controls resize the outer frame; they do not inspect or modify its page, forms, storage, or application state.</footer>
</main>
<script>
  const frame = document.getElementById('storefront-frame');
  const readout = document.getElementById('viewport-size');
  document.querySelectorAll('.viewport-width').forEach(control => {
    control.addEventListener('change', () => {
      if (!control.checked || !['320', '390', '768'].includes(control.value)) return;
      frame.style.width = control.value + 'px';
      frame.width = control.value;
      readout.textContent = control.value + ' × 844 CSS px';
    });
  });
</script>
</body>
</html>\n`);
}
