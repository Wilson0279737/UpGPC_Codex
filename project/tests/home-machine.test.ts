import test from 'node:test';
import assert from 'node:assert/strict';
import { clamp01, smooth, machineProgress, sampleMachine } from '../src/components/homeMachineMotion.ts';

test('progress is bounded and finite',()=>{assert.equal(clamp01(NaN),0);assert.equal(machineProgress(120,100,200),0);assert.equal(machineProgress(0,100,200),.5);assert.equal(machineProgress(-200,100,200),1);});
test('scene boundaries follow the narrative',()=>{assert.deepEqual([0,.15,.44,.75,1].map(p=>sampleMachine(p).scene),['standby','ignition','power','showroom','inventory']);});
test('ignition and reveal stay continuous and reversible',()=>{for(let i=0;i<100;i++){const a=sampleMachine(i/100),b=sampleMachine((i+1)/100);assert.ok(b.ignition>=a.ignition);assert.ok(b.portal>=a.portal);assert.ok(b.logoOpacity<=a.logoOpacity);assert.ok(Math.abs(b.logoOpacity-a.logoOpacity)<.09);assert.deepEqual(sampleMachine(i/100),a);}assert.equal(sampleMachine(1).portal,1);assert.equal(sampleMachine(1).logoOpacity,0);assert.equal(sampleMachine(0).logoOpacity,1);});
test('lighting and aperture remain bounded across the sequence',()=>{for(let i=0;i<=100;i++){const s=sampleMachine(i/100);for(const n of [s.traceOpacity,s.logoOpacity,s.shopOpacity,s.haloOpacity,s.sweepOpacity])assert.ok(n>=0&&n<=1);assert.ok(s.portalX>=0&&s.portalX<=48);assert.ok(s.portalY>=0&&s.portalY<=43);}assert.equal(smooth(0,.1,.6),0);assert.equal(smooth(1,.1,.6),1);});

test('showroom caption is not painted inside a partially opened aperture',()=>{assert.equal(sampleMachine(.90).captionOpacity,0);assert.equal(sampleMachine(.94).captionOpacity,0);assert.equal(sampleMachine(1).captionOpacity,1);});
