import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ease, layers, pose, scrollAmount } from '../src/components/homeMachineMotion.ts';

test('no blocking intro, even on fresh loads', () => {
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /brand-intro|machine-status/);
  assert.ok(existsSync('public/rig/assembled.webp'));
  assert.ok(existsSync('public/rig/compact.webp'));
});
test('all layers have bounded texture coordinates and corresponding assets', () => {
  const bounds = JSON.parse(readFileSync('src/components/rigBounds.json', 'utf8'));
  assert.equal(layers.length,9);
  for (const layer of layers) {
    const [x,y,w,h] = bounds[layer.id];
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x+w <= 1232 && y+h <= 1232);
    assert.ok(existsSync('public/rig/' + layer.id + (layer.id === 'glass' ? '.svg' : '.webp')));
    assert.equal(Math.abs(pose(layer,0).x),0);
    assert.equal(pose(layer,1).y, layer.y);
  }
});
test('scrolling either direction is bounded and reversible for phones and large monitors', () => {
  for (const width of [280,360,768,1440,2560]) {
    assert.equal(scrollAmount(-50,width),0);
    assert.equal(scrollAmount(320,width),1);
    const values = Array.from({length:301}, (_,i) => scrollAmount(i,width));
    assert.deepEqual(values, [...values].sort((a,b) => a-b));
    assert.deepEqual(values.reverse(), Array.from({length:301}, (_,i) => scrollAmount(300-i,width)));
  }
});
test('interpolation stops at exact endpoints and handles a reversal without overshoot', () => {
  for (const ms of [8,16,33]) {
    let p = 0;
    for (let i=0; i<100; i++) p = ease(p,1,ms);
    assert.equal(p,1);
    for (let i=0; i<100; i++) p = ease(p,0,ms);
    assert.equal(p,0);
    assert.ok(ease(.4,0,ms)<.4 && ease(.4,1,ms)>.4);
  }
});
