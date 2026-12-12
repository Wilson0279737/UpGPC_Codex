import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const script=readFileSync('index.html','utf8').match(/<script id="brand-intro-script">([\s\S]*?)<\/script>/)![1];
function harness(options: {path?:string;search?:string;hash?:string;reduced?:boolean;paused?:boolean;back?:boolean;missingLogo?:boolean;storageBlocked?:boolean;missingCss?:boolean}={}) {
  const documentEvents=new Map<string,Function>(), windowEvents=new Map<string,Function>();
  const timers=new Map<number,{fn:Function;ms:number}>();
  let next=0,removed=false;
  const logo={complete:!options.missingLogo,naturalWidth:options.missingLogo?0:480,addEventListener:()=>{}};
  const intro={hidden:true,style:{removeProperty:()=>{}},querySelector:()=>logo,remove:()=>{removed=true},addEventListener:()=>{}};
  const preference={matches:!!options.reduced,addEventListener:()=>{},removeEventListener:()=>{}};
  const document={visibilityState:'visible',getElementById:()=>intro,addEventListener:(n:string,fn:Function)=>documentEvents.set(n,fn),removeEventListener:(n:string)=>documentEvents.delete(n)};
  const window={matchMedia:()=>preference,addEventListener:(n:string,fn:Function)=>windowEvents.set(n,fn),removeEventListener:(n:string)=>windowEvents.delete(n)};
  const localStorage={getItem:()=>{if(options.storageBlocked)throw Error('blocked');return options.paused?'paused':null}};
  runInNewContext(script,{document,window,localStorage,scrollY:0,getComputedStyle:()=>({getPropertyValue:()=>options.missingCss?'':'yes'}),location:{pathname:options.path??'/',search:options.search??'',hash:options.hash??''},performance:{getEntriesByType:()=>[{type:options.back?'back_forward':'navigate'}]},setTimeout:(fn:Function,ms:number)=>{timers.set(++next,{fn,ms});return next},clearTimeout:(id:number)=>timers.delete(id)});
  return {intro,timers,documentEvents,windowEvents,removed:()=>removed,fire:(ms:number)=>[...timers.values()].find(t=>t.ms===ms)?.fn()};
}
test('entry intro has a bounded duration',()=>{const h=harness();assert.equal(h.intro.hidden,false);assert.ok([...h.timers.values()].some(t=>t.ms===1400));h.fire(1400);assert.equal(h.removed(),true);assert.equal(h.documentEvents.size,0);assert.equal(h.windowEvents.size,0);});
test('reduced motion, pause, deep links, private pages and Back skip',()=>{for(const o of [{reduced:true},{paused:true},{path:'/account'},{path:'/products'},{search:'?x=1'},{hash:'#on-the-floor'},{back:true}]){const h=harness(o);assert.equal(h.removed(),true);assert.equal(h.timers.size,0);}});
test('missing logo or stylesheet fails open',()=>{const h=harness({missingLogo:true});h.fire(300);assert.equal(h.removed(),true);assert.equal(h.timers.size,0);assert.equal(harness({missingCss:true}).removed(),true);});
test('keyboard, pointer and wheel dismiss immediately',()=>{for(const [kind,event] of [['document','keydown'],['document','pointerdown'],['window','wheel']]){const h=harness();(kind==='document'?h.documentEvents:h.windowEvents).get(event)?.();assert.equal(h.removed(),true);assert.equal(h.timers.size,0);}});
test('blocked storage does not break homepage',()=>{const h=harness({storageBlocked:true});assert.equal(h.intro.hidden,false);h.fire(1400);assert.equal(h.removed(),true);});
