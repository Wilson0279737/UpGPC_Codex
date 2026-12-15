import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateContent } from '../scripts/content-validation.mjs';
import { visibleProducts, searchProducts, soldProducts, searchSoldProducts } from '../src/lib/inventory.mjs';
import { productProblems, siteProblems, servicesProblems } from '../public/admin/content-rules.js';

const read = file => JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const site = read('../src/content/site.json');
const services = read('../src/content/services.json');
const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const pc = {title:'Test system',description:'Real system description',status:'available'};
const validate = (product = pc, override = site) => validateContent(override,services,[{file:'test-system.json',data:product}],publicRoot);

test('current site and a PC with optional pricing and no photo are valid',()=>{
  assert.deepEqual(validate(),[]);
  assert.deepEqual(validate({...pc,price:null}),[]);
});
test('public catalog hides drafts and sold systems and sorts available before reserved',()=>{
  const products=[{title:'Reserved',status:'reserved'},{title:'Draft',status:'draft'},{title:'Sold',status:'sold'},{title:'Available',status:'available'},{title:'Unknown',status:'unexpected'}];
  assert.deepEqual(visibleProducts(products).map(p=>p.title),['Available','Reserved']);
  assert.equal(products.length,5);
});
test('the sold archive excludes current stock and private drafts',()=>{
  const records=[{title:'Current',status:'available'},{title:'Reserved',status:'reserved'},{title:'Private draft',status:'draft'},{title:'Sold B',status:'sold'},{title:'Sold A',status:'sold'},{title:'Invalid',status:'unexpected'}];
  assert.deepEqual(soldProducts(records).map(p=>p.title),['Sold A','Sold B']);
  assert.deepEqual(visibleProducts(records).map(p=>p.title),['Current','Reserved']);
  assert.equal(records.length,6);
});
test('sold search and type filters never offer current stock or unknown prices as bargains',()=>{
  const records=[{title:'Desktop',status:'sold',gpu:'RTX 4070',price:700},{title:'Laptop',status:'sold',formFactor:'laptop',gpu:'RTX 4070',price:900},{title:'Unknown price',status:'sold',gpu:'RTX 4070'},{title:'Current',status:'available',gpu:'RTX 4070',price:100}];
  assert.deepEqual(searchSoldProducts(records,{query:'4070',sort:'price-low'}).map(p=>p.title),['Desktop','Laptop','Unknown price']);
  assert.deepEqual(searchSoldProducts(records,{formFactor:'laptop'}).map(p=>p.title),['Laptop']);
  assert.deepEqual(searchSoldProducts(records,{formFactor:'desktop',sort:'price-high'}).map(p=>p.title),['Desktop','Unknown price']);
  assert.deepEqual(searchSoldProducts(records,{query:'not found'}),[]);
});
test('system types are optional and reject unsupported values',()=>{
  for(const formFactor of [undefined,'','desktop','laptop']) assert.deepEqual(productProblems({...pc,formFactor}),[]);
  for(const formFactor of ['console',false,{},7]) assert.ok(productProblems({...pc,formFactor}).some(e=>e.includes('system type')));
});
test('invalid prices and statuses block the build',()=>{
  for(const price of [-1,0,'500',NaN,Infinity,100001]) assert.ok(validate({...pc,price}).some(e=>e.includes('price')));
  assert.ok(validate({...pc,status:'oops'}).some(e=>e.includes('draft, available')));
});

test('catalog search matches specifications and prices sort with unknown prices last',()=>{
  const products=[{title:'PC A',status:'available',price:800,gpu:'RTX 4060'},{title:'PC B',status:'reserved',price:500,gpu:'RTX 3060'},{title:'PC C',status:'available',gpu:'RTX 4060'}];
  assert.deepEqual(searchProducts(products,{query:'RTX 4060',sort:'price-high'}).map(p=>p.title),['PC A','PC C']);
  assert.deepEqual(searchProducts(products,{availability:'available',sort:'price-low'}).map(p=>p.title),['PC A','PC C']);
  assert.deepEqual(searchProducts(products,{query:'not listed'}),[]);
});
test('photos require an existing local image and permit the PC name as alternate text',()=>{
  for(const image of ['https://example.com/pc.jpg','/uploads/../secret.jpg','/uploads/missing.jpg','/uploads/pc.svg']) assert.ok(validate({...pc,image,imageAlt:'PC photo'}).some(e=>e.includes('photo')));
  assert.deepEqual(validate({...pc,image:site.home.image}),[]);
  assert.deepEqual(validate({...pc,image:site.home.image,imageAlt:'PC photo'}),[]);
});
test('contact validation rejects email query injection and unsafe link protocols',()=>{
  const changed=structuredClone(site);changed.business.email='shop@example.com?bcc=someone@example.com';changed.business.facebookUrl='javascript:alert(1)';
  const errors=validate(pc,changed);assert.ok(errors.some(e=>e.includes('email')));assert.ok(errors.some(e=>e.includes('HTTPS')));
});
test('CMS targets the preview branch and defaults new listings to draft',()=>{
  const config=read('../public/admin/config.json');
  assert.equal(config.backend.branch,'codex/cms-preview');
  assert.deepEqual(config.backend.auth_methods,['token']);
  assert.equal(config.collections.find(c=>c.name==='products').fields.find(f=>f.name==='status').default,'draft');
  assert.equal(config.media_folder,'project/public/uploads');
});

test('page edits get the same field errors before saving as during a build',()=>{
  const changed=structuredClone(site);
  changed.home.title='x'.repeat(161);
  changed.business.phone='call the shop';
  changed.business.email='shop@example.com?subject=changed';
  changed.business.mapEmbedUrl='https://example.com/embed';
  const beforeSave=siteProblems(changed);
  assert.ok(beforeSave.some(e=>e.includes('heading')));
  assert.ok(beforeSave.some(e=>e.includes('phone')));
  assert.ok(beforeSave.some(e=>e.includes('email')));
  assert.ok(beforeSave.some(e=>e.includes('Google Maps embed')));
  assert.deepEqual(validateContent(changed,services,[],publicRoot),beforeSave);
});

test('service edits reject missing highlights, long buttons, and unsafe destinations before saving',()=>{
  const changed=structuredClone(services);
  changed.cards[0].points=[];
  changed.cards[0].ctaLabel='x'.repeat(101);
  changed.cards[0].ctaPath='https://example.com';
  const beforeSave=servicesProblems(changed);
  assert.ok(beforeSave.some(e=>e.includes('highlights')));
  assert.ok(beforeSave.some(e=>e.includes('button label')));
  assert.ok(beforeSave.some(e=>e.includes('destination')));
  assert.deepEqual(validateContent(site,changed,[],publicRoot),beforeSave);
});

test('invalid shapes and falsy photo values fail with useful errors instead of crashing',()=>{
  for(const invalid of [null,[],false,0,'invalid']) {
    assert.ok(productProblems(invalid).length);
    assert.ok(siteProblems(invalid).length);
    assert.ok(servicesProblems(invalid).length);
  }
  for(const image of [0,false,[],{}]) assert.ok(productProblems({...pc,image}).some(e=>e.includes('photo')));
  for(const section of ['business','home','about','contact','inventory']) {
    assert.doesNotThrow(()=>validateContent({...site,[section]:null},services,[],publicRoot));
    assert.ok(siteProblems({...site,[section]:null}).length);
  }
});

test('embedded maps accept Google embed links and reject ordinary or deceptive web links',()=>{
  for(const mapEmbedUrl of ['https://www.google.com/maps/embed?pb=example','https://www.google.com/maps/embed/v1/place?key=example&q=Swartz+Creek']) {
    assert.deepEqual(siteProblems({...site,business:{...site.business,mapEmbedUrl}}),[]);
  }
  for(const mapEmbedUrl of ['https://www.google.com/maps/place/shop','https://www.google.com.example.com/maps/embed','https://user:password@www.google.com/maps/embed','https://www.goo\ngle.com/maps/embed']) {
    assert.ok(siteProblems({...site,business:{...site.business,mapEmbedUrl}}).length);
  }
});

test('all optional product fields can be blank and valid prices include cents',()=>{
  assert.deepEqual(productProblems({...pc,price:899.99,image:'',imageAlt:'',cpu:'',gpu:'',ram:'',storage:'',marketplaceUrl:'',marketplaceVerifiedOn:''}),[]);
  assert.deepEqual(productProblems({...pc,price:''}),[]);
});

test('Marketplace buttons accept only secure Facebook item links',()=>{
  for (const marketplaceUrl of [
    'https://www.facebook.com/marketplace/item/1418206210296136/',
    'https://facebook.com/marketplace/item/4712244895764549',
    'https://m.facebook.com/marketplace/item/123/?ref=share',
    'https://web.facebook.com/marketplace/item/123/'
  ]) assert.deepEqual(productProblems({...pc,marketplaceUrl}),[]);
  for (const marketplaceUrl of [
    'javascript:alert(1)', 'http://facebook.com/marketplace/item/123/',
    'https://www.facebook.com/marketplace/profile/123/',
    'https://www.facebook.com/marketplace/search/?query=pc',
    'https://facebook.com.example.com/marketplace/item/123/',
    'https://user:password@facebook.com/marketplace/item/123/',
    'https://facebook.com:444/marketplace/item/123/',
    'https://facebook.com/marketplace/item/not-a-listing/',
    false, {}, ' https://facebook.com/marketplace/item/123/'
  ]) assert.ok(productProblems({...pc,marketplaceUrl}).some(e=>e.includes('Marketplace link')));
});

test('Marketplace check dates require an item link and a real calendar date',()=>{
  const linked={...pc,marketplaceUrl:'https://www.facebook.com/marketplace/item/123/'};
  assert.deepEqual(productProblems({...linked,marketplaceVerifiedOn:'2026-11-15'}),[]);
  assert.deepEqual(productProblems({...linked,marketplaceVerifiedOn:'2024-02-29'}),[]);
  for(const marketplaceVerifiedOn of ['2026-02-29','2026-04-31','2026-13-01','11/15/2026','2026-11-15T12:00:00Z',false,{},123]) {
    assert.ok(productProblems({...linked,marketplaceVerifiedOn}).some(e=>e.includes('real date')));
  }
  assert.ok(productProblems({...pc,marketplaceVerifiedOn:'2026-11-15'}).some(e=>e.includes('Marketplace link')));
});

test('product condition is explicit and unknown conditions are never silently treated as new',()=>{
  for (const condition of [undefined, '', 'new', 'used', 'refurbished']) assert.deepEqual(productProblems({...pc,condition}), []);
  for (const condition of ['like new', 'unknown', false, {}]) assert.ok(productProblems({...pc,condition}).some(error=>error.includes('condition')));
});

test('content modification dates reject impossible dates rather than inventing sitemap dates',()=>{
  assert.deepEqual(productProblems({...pc,updatedAt:'2024-02-29'}), []);
  for (const updatedAt of ['2026-02-29','2026-04-31','tomorrow',false]) assert.ok(productProblems({...pc,updatedAt}).some(error=>error.includes('Content update date')));
});

test('product warranty notes are optional bounded text and use the shared CMS validation',()=>{
  for (const warrantyNote of [undefined, null, '', 'The showroom card lists a 3-month warranty. Ask the shop for coverage details.']) {
    assert.deepEqual(productProblems({...pc,warrantyNote}), []);
  }
  for (const warrantyNote of [false, {}, 123, '   ', 'x'.repeat(3001)]) {
    assert.ok(productProblems({...pc,warrantyNote}).some(error=>error.includes('PC warranty note')));
  }
});

test('opening schedules cannot be removed, overlap days, or contain invalid times',()=>{
  for (const openingHours of [undefined,null,[],[{days:['Monday'],opens:'25:00',closes:'17:00'}],[{days:['Monday'],opens:'11:00',closes:'17:00'},{days:['Monday'],opens:'12:00',closes:'16:00'}]]) {
    assert.ok(siteProblems({...site,business:{...site.business,openingHours}}).some(error=>/hours/i.test(error)));
  }
  assert.deepEqual(siteProblems(site),[]);
});

test('service page slugs remain safe and unique for generated links and files',()=>{
  for (const slug of ['../account','custom?draft=true','https://example.com']) {
    const changed=structuredClone(services);changed.pages[0].slug=slug;
    assert.ok(servicesProblems(changed).some(error=>error.includes('addresses')));
  }
  const duplicate=structuredClone(services);duplicate.pages[1].slug=duplicate.pages[0].slug;
  assert.ok(servicesProblems(duplicate).some(error=>error.includes('unique')));
});

test('hardware search accepts reordered terms and common spacing on current and sold PCs', () => {
  const listing = { ...pc, gpu: 'RTX 4070 SUPER', cpu: 'Intel Core i7-14700F', ram: '32 GB DDR5' };
  const sold = { ...listing, status: 'sold' };
  const options = { query: '32GB  4070super i714700F' };
  assert.deepEqual(searchProducts([sold, listing], options), [listing]);
  assert.deepEqual(searchSoldProducts([sold, listing], options), [sold]);
  assert.deepEqual(searchProducts([listing], { query: 'RTX4070 64GB' }), []);
  assert.deepEqual(searchProducts([listing], { query: 'superintel' }), []);
});

test('shopping categories use listing copy and leave unmarked systems in All PCs', () => {
  const gaming = { ...pc, title: 'Gaming PC' };
  const workstation = { ...pc, description: 'Everyday desktop' };
  const unmarked = { ...pc, title: 'Desktop', description: 'Visit Upgrade Gaming PCs.' };
  const catalog = [gaming, workstation, unmarked, { ...gaming, status: 'sold' }];
  assert.deepEqual(searchProducts(catalog, { type: 'gaming' }), [gaming]);
  assert.deepEqual(searchProducts(catalog, { type: 'everyday' }), [workstation]);
  assert.equal(searchProducts(catalog).length, 3);
});

test('search accepts a typo in a word but keeps hardware numbers and acronyms exact', () => {
  const listing = { ...pc, title: 'Gaming desktop', gpu: 'RTX 4070 SUPER', cpu: 'Intel Core i7-14700F', ram: '32 GB DDR5' };
  const sold = { ...listing, status: 'sold' };
  for (const query of ['gmaing 4070', '14700f', 'GAMNG i7.14700f', 'desktopp', '32gb gamung', 'RTX-4070/SUPER']) {
    assert.deepEqual(searchProducts([listing], { query }), [listing]);
    assert.deepEqual(searchSoldProducts([sold], { query }), [sold]);
  }
  for (const query of ['RTX 4080', 'GTX 4070', '14700K', 'gmaing 64gb', '4060super', '4070 ti']) {
    assert.deepEqual(searchProducts([listing], { query }), []);
  }
});
