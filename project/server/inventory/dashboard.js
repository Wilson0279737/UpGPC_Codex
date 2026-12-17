const el = id => document.getElementById(id);
const stamp = value => new Date(value).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
let token = sessionStorage.getItem('inventory') || '';
let current, timer;

function message(text) {
  clearTimeout(timer);
  el('notice').textContent = text;
  el('notice').hidden = false;
  timer = setTimeout(() => { el('notice').hidden = true; }, 6500);
}

function lock() {
  sessionStorage.removeItem('inventory');
  token = '';
  el('panel').hidden = true;
  el('welcome').hidden = false;
}

async function call(path, payload = {}) {
  const response = await fetch('/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session': token },
    body: JSON.stringify(payload), cache: 'no-store', redirect: 'error',
  });
  if (response.status === 401) lock();
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed. Reopen the desktop shortcut.');
  return result;
}

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function renderPcs(state) {
  const verified = new Map(state.lastFacebook.map(item => [item.url, item]));
  const cards = new Map(state.pcs.map(item => [item.marketplaceUrl, item]));
  for (const [url, item] of verified) cards.set(url, item);
  el('pcs').replaceChildren();
  for (const [url, pc] of cards) {
    const id = url.split('/item/')[1]?.split('/')[0];
    const checked = verified.get(url);
    const price = typeof pc.price === 'number' ? pc.price : Number(pc.price?.replace(/[$,]/g, ''));
    const info = checked ? Date.parse(checked.endsAt) > Date.now() ? 'Confirmed until ' + stamp(checked.endsAt) : 'Expired'
      : state.inventory.managedFacebookIds.includes(id) ? 'Off the website' : 'From website · unverified';
    const row = node('div', '');
    row.className = 'row';
    const details = node('div', '');
    details.append(node('b', pc.title), node('p', info + (Number.isFinite(price) ? ' · $' + price.toLocaleString() : '')));
    const edit = node('button', 'Review');
    edit.className = 'secondary';
    edit.onclick = () => {
      const form = el('facebook').elements;
      form.url.value = url;
      form.title.value = pc.title;
      form.price.value = Number.isFinite(price) ? price : '';
      form.status.value = 'available';
      el('fbStatus').onchange();
      form.status.focus();
    };
    row.append(details, edit);
    el('pcs').append(row);
  }
}

async function show(reset = false) {
  current = await call('status');
  const { target, attemptedAt, nextAt, published, watch, issues, inventory, busy } = current;
  el('welcome').hidden = true;
  el('panel').hidden = false;
  el('targetName').textContent = target ? 'Sending to ' + new URL(target).hostname : 'Local preview only';
  el('timing').textContent = busy ? 'Checking inventory…' : 'Last run ' + stamp(attemptedAt) + '  ·  Next check ' + stamp(nextAt);
  const connected = current.ebay || current.catalog || watch;
  el('delivery').textContent = (target ? (published?.target === target ? 'Last delivered ' + stamp(published.at) + '.' : 'No confirmed delivery yet.') : 'Website delivery is off.') +
    (connected ? '' : ' No automatic sources connected.');
  el('issues').replaceChildren(...Object.values(issues).map(text => node('p', text)));
  el('channels').replaceChildren();
  for (const [source, label] of [['ebay','eBay'], ['facebook','Marketplace'], ['catalog','Meta catalog']]) {
    const snapshot = inventory.sources.find(s => s.source === source);
    const box = node('div', label);
    box.append(node('b', snapshot?.items.length ?? '—'), node('span', snapshot ? 'As of ' + stamp(snapshot.checkedAt) : 'No current data'));
    el('channels').append(box);
  }
  for (const button of document.querySelectorAll('[data-disconnect]')) {
    const source = button.dataset.disconnect;
    button.hidden = !current[source];
    el(source + 'State').textContent = current[source] ? 'Connected' : 'Not connected';
  }
  el('fbState').textContent = watch ? 'File import' : 'Manual updates';
  el('feed').textContent = current.feedPath;
  el('watch').textContent = watch ? 'Stop file import' : 'Enable file import';
  el('manual').hidden = watch;
  el('deliveryState').textContent = target ? 'Enabled' : 'Off';
  el('previewKey').value = current.previewKey;
  el('productionKey').value = current.productionKey;
  if (reset) {
    el('destination').value = target.includes('netlify.app') ? 'preview' : target;
    el('target').elements.preview.value = target.includes('netlify.app') ? target : '';
    el('destination').onchange();
  }
  renderPcs(current);
}

async function run(action, input, form) {
  const controls = Array.from(document.querySelectorAll('button'));
  controls.forEach(button => { button.disabled = true; });
  try {
    message('Working…');
    const result = await call(action, input);
    if (form) form.reset();
    if (result.url) {
      el('approveLink').href = result.url;
      el('approval').hidden = false;
      el('approveLink').focus();
      message('Continue to eBay using the approval link.');
      return;
    }
    el('method').onchange();
    el('fbStatus').onchange();
    if (action === 'approval') el('approval').hidden = true;
    await show(true);
    message(Object.keys(current.issues).length ? 'Review the warnings at the top of the dashboard.' :
      action === 'sync' ? 'Check complete.' : 'Saved.');
  } catch (error) { message(error.message); }
  finally { controls.forEach(button => { button.disabled = false; }); }
}

el('method').onchange = () => {
  const useToken = el('method').value === 'token';
  el('token').hidden = !useToken;
  el('consent').hidden = useToken;
  el('ebay').elements.ruName.required = !useToken;
  el('ebay').elements.refreshToken.required = useToken;
  el('ebayButton').textContent = useToken ? 'Verify and connect eBay' : 'Prepare sign-in';
};
el('destination').onchange = () => {
  el('previewUrl').hidden = el('destination').value !== 'preview';
  el('target').elements.preview.required = !el('previewUrl').hidden;
};
el('fbStatus').onchange = () => {
  el('available').hidden = el('fbStatus').value !== 'available';
  el('facebook').elements.price.required = el('facebook').elements.title.required = !el('available').hidden;
};
for (const form of document.forms) {
  form.onsubmit = event => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(form));
    let action = form.id;
    if (action === 'ebay' && el('method').value === 'consent') action = 'authorize';
    if (action === 'facebook') payload.price = Number(payload.price);
    if (action === 'target') {
      const selection = el('destination').value;
      payload.target = selection === 'preview' ? payload.preview.replace(/\/$/, '') : selection;
      if (selection.startsWith('https:') && !confirm('Send inventory to the live store now and on future checks?')) return;
    }
    void run(action, payload, form);
  };
}
for (const button of document.querySelectorAll('[data-disconnect]')) {
  button.onclick = () => {
    if (confirm('Remove this connection and its synced listings?')) void run('disconnect', { source: button.dataset.disconnect });
  };
}
el('sync').onclick = () => run('sync');
el('watch').onclick = () => {
  if (current.watch || confirm('Replace tracked Facebook listings on each complete import?')) void run('watch', { watch: !current.watch });
};
el('logout').onclick = async () => {
  try { await call('logout'); } finally { lock(); location.reload(); }
};

async function start() {
  if (location.hash) {
    const code = location.hash.slice(1);
    history.replaceState(null, '', '/');
    token = (await call('login', { code })).token;
    sessionStorage.setItem('inventory', token);
  }
  if (token) await show(true);
}
start().catch(error => message(error.message));
setInterval(() => {
  if (token && !document.hidden) show().catch(() => message('Server unavailable. Open the desktop shortcut to restart.'));
}, 30000);
