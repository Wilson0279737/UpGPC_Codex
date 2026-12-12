// Keep the editor's pre-save checks and the build's content checks in sync.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const realDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

function text(errors, value, field, max = 3000, required = true) {
  if (value == null || value === '') {
    if (required) errors.push(`${field} is required.`);
    return;
  }
  if (typeof value !== 'string' || !value.trim() || value.length > max) errors.push(`${field} must contain 1–${max} characters.`);
}

export function validImagePath(value) {
  return typeof value === 'string'
    && /^\/(?:uploads|optimized)\/[a-zA-Z0-9_ /.-]+\.(?:png|jpe?g|webp)$/i.test(value)
    && !value.includes('..');
}

function image(errors, value, field, required = false) {
  if ((value == null || value === '') && !required) return;
  if (!validImagePath(value)) errors.push(`${field}: choose a JPG, PNG, or WebP from the image library.`);
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return typeof value === 'string' && value.length <= 4000 && !/[\u0000-\u0020\u007f]/.test(value)
      && url.protocol === 'https:' && !url.username && !url.password && !!url.hostname;
  } catch { return false; }
}

export function validMarketplaceUrl(value) {
  if (!httpsUrl(value)) return false;
  const url = new URL(value);
  return ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com'].includes(url.hostname)
    && !url.port && /^\/marketplace\/item\/\d+\/?$/.test(url.pathname);
}

export function productProblems(product) {
  const errors = [];
  if (!record(product)) return ['This PC entry is invalid.'];
  text(errors, product.title, 'PC name', 160);
  text(errors, product.description, 'Description', 6000);
  if (!['draft', 'available', 'reserved', 'sold'].includes(product.status)) errors.push('Choose draft, available, reserved, or sold.');
  if (product.formFactor != null && product.formFactor !== '' && !['desktop', 'laptop'].includes(product.formFactor)) errors.push('Choose desktop or laptop for the system type.');
  if (product.price != null && product.price !== '' && (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price < 0.01 || product.price > 100000)) errors.push('The price must be a number from $0.01 to $100,000, or blank.');
  image(errors, product.image, 'PC photo');
  text(errors, product.imageAlt, 'Photo description', 300, false);
  for (const key of ['cpu', 'gpu', 'ram', 'storage']) text(errors, product[key], key, 300, false);
  text(errors, product.brand, 'System brand', 160, false);
  text(errors, product.warrantyNote, 'PC warranty note', 3000, false);
  if (product.condition != null && product.condition !== '' && !['new','used','refurbished'].includes(product.condition)) errors.push('Choose new, used, or refurbished, or leave condition blank until verified.');
  if (product.updatedAt != null && product.updatedAt !== '' && !realDate(product.updatedAt)) errors.push('Content update date must be a real date in YYYY-MM-DD format.');
  const hasMarketplaceUrl = product.marketplaceUrl != null && product.marketplaceUrl !== '';
  if (hasMarketplaceUrl && !validMarketplaceUrl(product.marketplaceUrl)) errors.push('Marketplace link must be an HTTPS Facebook Marketplace item URL, not a profile or search page.');
  if (product.marketplaceVerifiedOn != null && product.marketplaceVerifiedOn !== '') {
    const date = product.marketplaceVerifiedOn;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))
      || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) errors.push('Marketplace check date must be a real date in YYYY-MM-DD format.');
    if (!hasMarketplaceUrl) errors.push('Add this PC’s Marketplace link before recording its check date.');
  }
  return errors;
}

export function siteProblems(site) {
  const errors = [];
  if (!record(site) || ['business', 'home', 'about', 'contact', 'inventory'].some(section => !record(site[section]))) return ['Website content is missing a required section.'];
  text(errors, site.business.name, 'Business name', 160);
  if (!record(site.policies)) errors.push('Warranty and service information is required.');
  else for (const key of ['warranty','repairs','tradeIns','pickup','shipping']) text(errors, site.policies[key], `Policy: ${key}`, 3000);
  if (site.business.hoursVerifiedOn != null && site.business.hoursVerifiedOn !== '' && !realDate(site.business.hoursVerifiedOn)) errors.push('Hours verification date must be a real date in YYYY-MM-DD format.');
  if (site.business.openingHours == null) errors.push('Regular opening hours are required; verify them against Google Maps.');
  if (site.business.openingHours != null) {
    if (!Array.isArray(site.business.openingHours) || site.business.openingHours.length < 1 || site.business.openingHours.length > 7) errors.push('Opening hours must contain up to seven schedules.');
    else {
      const seen = new Set();
      for (const hours of site.business.openingHours) {
        if (!record(hours) || !Array.isArray(hours.days) || !hours.days.length || hours.days.some(day => !weekdays.includes(day))) { errors.push('Opening hours must include valid weekdays.'); continue; }
        for (const day of hours.days) { if (seen.has(day)) errors.push(`Opening hours: ${day} is listed more than once.`); seen.add(day); }
        if (![hours.opens,hours.closes].every(value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) || hours.closes <= hours.opens) errors.push('Opening hours require valid opening and later closing times in HH:MM format.');
      }
    }
  }
  for (const section of ['home', 'about', 'contact', 'inventory']) {
    text(errors, site[section].title, `${section}: heading`, 160);
    text(errors, site[section].description, `${section}: introduction`);
  }
  text(errors, site.about.body, 'About: story', 6000);
  text(errors, site.inventory.emptyMessage, 'Inventory: empty message');
  image(errors, site.home.image, 'Home photo', true);
  text(errors, site.home.imageAlt, 'Home: photo description', 300);
  for (const key of ['phone', 'email', 'streetAddress', 'city', 'state', 'postalCode', 'hoursNote']) text(errors, site.business[key], `Contact: ${key}`, key === 'hoursNote' ? 1000 : 200);
  if (typeof site.business.phone !== 'string' || !/^[+()\d .-]+$/.test(site.business.phone) || !/^\d{10,15}$/.test(site.business.phone.replace(/\D/g, ''))) errors.push('Contact: phone must contain 10–15 digits.');
  if (typeof site.business.email !== 'string' || !/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(site.business.email)) errors.push('Contact: email is invalid.');
  for (const key of ['googleMapsUrl', 'mapEmbedUrl', 'facebookUrl', 'marketplaceUrl']) {
    if (!httpsUrl(site.business[key])) errors.push(`Contact: ${key} must be a valid HTTPS URL.`);
  }
  if (httpsUrl(site.business.mapEmbedUrl)) {
    const embed = new URL(site.business.mapEmbedUrl);
    if (!['www.google.com', 'maps.google.com', 'google.com'].includes(embed.hostname) || !/^\/maps\/embed(?:\/|$)/.test(embed.pathname)) errors.push('Contact: embedded map must use a Google Maps embed URL. Use Share → Embed a map in Google Maps.');
  }
  return errors;
}

export function servicesProblems(services) {
  if (!record(services)) return ['Service content is invalid.'];
  const errors = [];
  text(errors, services.title, 'Services: heading', 160);
  text(errors, services.description, 'Services: introduction');
  if (!Array.isArray(services.cards) || services.cards.length < 1 || services.cards.length > 8) errors.push('Services: add 1–8 cards.');
  for (const [index, card] of (Array.isArray(services.cards) ? services.cards : []).entries()) {
    const field = `Service ${index + 1}`;
    if (!record(card)) { errors.push(`${field} is invalid.`); continue; }
    text(errors, card.title, `${field}: name`, 160);
    text(errors, card.description, `${field}: description`);
    text(errors, card.ctaLabel, `${field}: button label`, 100);
    if (!['repair', 'computer'].includes(card.icon)) errors.push(`${field}: choose a repair or computer icon.`);
    if (!['/contact', '/products', '/services', '/about'].includes(card.ctaPath)) errors.push(`${field}: invalid button destination.`);
    if (!Array.isArray(card.points) || card.points.length < 1 || card.points.length > 8) errors.push(`${field}: add 1–8 highlights.`);
    for (const point of Array.isArray(card.points) ? card.points : []) text(errors, point, `${field}: highlight`, 300);
  }
  if (!Array.isArray(services.pages) || services.pages.length < 1 || services.pages.length > 8) errors.push('Services: add 1–8 detailed pages.');
  const slugs = new Set();
  for (const page of Array.isArray(services.pages) ? services.pages : []) {
    if (!record(page)) { errors.push('Service page is invalid.'); continue; }
    if (!['repairs','upgrades','trade-ins','custom-builds'].includes(page.slug) || slugs.has(page.slug)) errors.push('Service page addresses must be supported and unique.');
    slugs.add(page.slug);
    text(errors, page.title, 'Service page: title', 160);
    text(errors, page.description, 'Service page: introduction', 3000);
    text(errors, page.body, 'Service page: details', 6000);
    text(errors, page.ctaLabel, 'Service page: call button', 100);
    if (!Array.isArray(page.steps) || !page.steps.length || page.steps.length > 8) errors.push('Service page: add 1–8 preparation steps.');
    for (const step of Array.isArray(page.steps) ? page.steps : []) text(errors, step, 'Service page: step', 500);
  }
  return errors;
}
