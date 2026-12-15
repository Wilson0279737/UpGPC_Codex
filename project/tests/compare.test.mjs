import test from 'node:test';
import assert from 'node:assert/strict';
import {toggleComparison,comparisonProducts} from '../src/lib/compare.mjs';
const products=[{id:'a',status:'available'},{id:'b',status:'reserved'},{id:'c',status:'sold'},{id:'d',status:'draft'},{id:'e',status:'available'},{id:'f',status:'available'}];
test('compare limit and toggle',()=>{assert.deepEqual(toggleComparison(['a','b','e'],'f',['a','b','e','f']),['a','b','e']);assert.deepEqual(toggleComparison(['a','b'],'a',['a','b']),['b']);});
test('comparison filters unknown, draft and sold and deduplicates',()=>assert.deepEqual(comparisonProducts(products,['missing','a','a','c','d','b','e','f']).map(pc=>pc.id),['a','b','e']));
test('invalid ids never added',()=>assert.deepEqual(toggleComparison(['a','missing'],'bad',['a']),['a']));
