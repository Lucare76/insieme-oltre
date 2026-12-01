import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {generalLedger}=require(process.env.LEDGER_TEST_BUILD+'/generalLedger.js');
const base={description:'Test',project:'',category:'Altro',cancelled:false};
test('saldi progressivi, giroconto, depositi e movimenti annullati',()=>{
 const entries=[
  {...base,id:'a',date:'2025-12-01',kind:'opening',account:'cash',amount_cents:5000},
  {...base,id:'b',date:'2026-01-02',kind:'income',account:'bank',amount_cents:2000,financial:true},
  {...base,id:'c',date:'2026-01-03',kind:'transfer',account:'cash',amount_cents:1000},
  {...base,id:'d',date:'2026-01-04',kind:'expense',account:'cash',amount_cents:2000,financial:true},
  {...base,id:'e',date:'2026-01-05',kind:'income',account:'cash',amount_cents:999999,cancelled:true},
 ];
 const result=generalLedger(entries,'2026');
 assert.equal(result.openingCash,5000);assert.equal(result.openingBank,0);assert.equal(result.rows.length,3);
 assert.equal(result.rows[0].bankIn,2000);assert.equal(result.rows[1].cashOut,1000);assert.equal(result.rows[1].bankIn,1000);
 assert.equal(result.cash,2000);assert.equal(result.bank,3000);
 assert.equal(generalLedger(entries,'2027').cash,2000);
});
test('movimenti dello stesso giorno seguono la registrazione',()=>{
 const data=[{...base,id:'a',date:'2026-01-01',created_at:'2026-01-01T10:00:00Z',kind:'income',account:'cash',amount_cents:500},{...base,id:'b',date:'2026-01-01',created_at:'2026-01-01T09:00:00Z',kind:'income',account:'cash',amount_cents:200}];
 const r=generalLedger(data,'');assert.equal(r.rows[0].item.id,'b');assert.equal(r.rows[0].cash,200);assert.equal(r.cash,700);
});
