# Bilancio e rendicontazione annuale (prima versione)
Sezione Contabilità → Bilancio annuale, riservata ai ruoli owner/accountant già abilitati.
Lettura del libro mastro via API già autenticata, nessuna migrazione e nessuna scrittura contabile.
Riferimento: DM 18 febbraio 2026, G.U. 67 del 21/03/2026, Modello E (https://www.gazzettaufficiale.it/eli/id/2026/03/21/26A01414/SG).
Il prospetto è una bozza ispirata alle sezioni del Modello E, non una certificazione o un file pronto per il deposito. Le classificazioni sono proposte da verificare; le conferme e gli importi effettivi sono temporanei. I trasferimenti sono esclusi dai ricavi/costi, i saldi iniziali e i movimenti finanziari sono separati; le vendite non vengono sommate di nuovo alle entrate già registrate.
Da completare prima dell'uso definitivo: esatti moduli ufficiali per il deposito, rendiconti e relazioni di ogni raccolta occasionale, controllo giustificativi, revisione persistente con audit e approvazione/verbale, archiviazione e blocco esercizio. Nessun invio al RUNTS.
Test del calcolo: `node --experimental-strip-types --test tests/annual-report.test.mjs` (Node 22.6+).
