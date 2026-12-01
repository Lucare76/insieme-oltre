import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {calculateFundraising}=require(process.env.FUNDRAISING_TEST_BUILD+'/fundraisingReport.js');
test('una consegna collegata a ricevuta storica appartiene alla raccolta effettiva una sola volta',()=>{
 const base={date:'2026-11-30',kind:'income',amount_cents:2000,description:'Panettone',category:'Raccolta fondi',cancelled:false};
 const items=[{...base,id:'a',project:'NATALE 2026',fundraising_project:'Natale Solidale 2026'}, {...base,id:'b',project:'Natale Solidale 2026',cancelled:true}, {...base,id:'c',project:'NATALE 2026'}];
 assert.equal(calculateFundraising(items,'Natale Solidale 2026').income,2000);
 assert.equal(calculateFundraising(items,'NATALE 2026').income,2000);
});
