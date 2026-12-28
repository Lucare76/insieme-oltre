import {test} from "node:test";
import assert from "node:assert/strict";
import {annualReport,suggest} from "../lib/annualReport.ts";
const base={description:"Test",project:"",category:"Altro",cancelled:false,account:"cash"};
const m=(id,date,kind,amount_cents,extra={})=>({...base,id,date,kind,amount_cents,...extra});
test("giroconti, apertura, cancellati, anni e deposito non raddoppiano i ricavi",()=>{
 const items=[m("a","2025-12-01","opening",10000),m("b","2026-01-01","income",2000,{account:"bank",financial:true,category:"Deposito da restituire"}),m("c","2026-01-02","expense",2000,{financial:true,category:"Restituzione deposito"}),m("d","2026-01-03","transfer",3000),m("e","2026-01-04","income",5000,{category:"Raccolta fondi",project:"Natale Solidale 2026"}),m("f","2026-01-05","expense",1000,{category:"BUSTE PANETTONIQ"}),m("g","2026-01-06","expense",99999,{cancelled:true}),m("h","2027-01-01","income",9000)];
 const r=annualReport(items,"2026");
 assert.equal(r.income,7000);assert.equal(r.expense,3000);assert.equal(r.management.income,5000);assert.equal(r.management.expense,1000);assert.equal(r.capitalNet,0);assert.equal(r.cash,9000);assert.equal(r.bank,5000);assert.equal(r.reconciliation,0);assert.equal(r.campaigns.length,1);assert.equal(r.campaigns[0][1].expense,1000);assert.equal(r.net,4000);
});
test("movimenti ambigui e classificazioni temporanee",()=>{
 const item=m("a","2026-03-01","expense",1000);
 assert.equal(suggest(item).section,"review");
 assert.equal(annualReport([item],"2026").unresolved,1);
 const r=annualReport([item],"2026",{a:{section:"A"}});
 assert.equal(r.unresolved,0);assert.equal(r.unconfirmed,0);assert.equal(r.totals.A.expense,1000);assert.equal(item.category,"Altro");
});
test("saldo di apertura nell'anno e raccolta senza progetto",()=>{
 const r=annualReport([m("a","2026-01-01","opening",2000),m("b","2026-01-02","income",500,{category:"Raccolta fondi"})],"2026");
 assert.equal(r.openingAdjustments,2000);assert.equal(r.income,500);assert.equal(r.cash,2500);assert.equal(r.reconciliation,0);assert.equal(r.unresolved,1);
});
