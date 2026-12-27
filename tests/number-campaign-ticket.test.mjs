import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {solidarityTicketMessage}=require(process.env.NUMBERS_TEST_BUILD+'/lib/solidarityTicket.js');
test('email della card: premio esatto, data e importo della partecipazione',()=>{
 const m=solidarityTicketMessage({name:'Persona',numbers:[9,2],confirmedPaid:true,campaign:'cesta',drawOn:'2027-01-05',drawMethod:'napoli'});
 assert.match(m.text,/card spesa Decò del valore di 25 €/);
 assert.match(m.text,/5 gennaio 2027/);assert.match(m.text,/ruota di Napoli/);assert.match(m.text,/contanti: 4,00 €/);assert.match(m.text,/scatola con prodotti natalizi/);
 assert.doesNotMatch(m.text,/cesta|22 dicembre|6 gennaio/);
});
