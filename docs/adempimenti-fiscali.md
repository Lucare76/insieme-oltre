# Adempimenti fiscali – fase di preparazione
Branch dedicato, nessun accesso a servizi a pagamento. Non applicare la migrazione in produzione durante lo sviluppo.
## Funzioni
- Menu Contabilità, visibile e accessibile solo a owner e accountant. API con autenticazione esistente, no-store, RLS e nessun accesso diretto anon/authenticated a tabelle e vista.
- Lettura annuale e paginata degli incassi, join alla sola ricevuta attiva (univoca per movimento). Le ricevute non vengono modificate.
- Esclusione automatica di contanti, quote e categorie diverse da Donazioni, movimenti annullati/finanziari. Verificare anche la corretta classificazione contabile; eventuali liberalità in altre categorie richiedono riconciliazione.
- Controllo formale CF persone fisiche, compresa omocodia; non è una verifica all'anagrafe tributaria. Conferma esplicita di agevolabilità, correzione CF separata dalla ricevuta, opposizione documentata per singolo incasso. Controllare anche la data di iscrizione RUNTS e la documentazione bancaria.
- Raggruppamento per CF, centesimi interi e rilevazione di movimenti duplicati. CSV solo dopo esaurimento delle anomalie; è un prospetto di controllo NON telematico. EON00 separato, solo annualità chiuse e dopo conferma esplicita di tutte le restituzioni e dei dati ente; arrotondamento per donatore dopo aggregazione, 50 centesimi verso l’alto; importi arrotondati a zero bloccati per verifica.
- Archivio dichiarato manualmente per annualità chiuse, protocollo e note, snapshot locale scaricabile. Non costituisce una prova di invio; conservare file trasmesso e ricevute ufficiali esternamente. Una sola acquisizione per annualità; rettifiche/annullamenti dopo acquisizione vanno gestiti esternamente.
## Limiti / prima della messa in esercizio
- Tracciato EON00 implementato dal PDF ufficiale `Erogazioni_Enti_Terzo_Settore-SpecificheTecniche_20231025.pdf`, valido dal 2023: 1800 byte incluso CRLF, record 0/1/2/9. Verificare eventuali aggiornamenti per l’anno 2026 e collaudare con il software di controllo ufficiale prima dell’invio. Il file scaricato è da controllare, non è una ricevuta.
- Le restituzioni di liberalità sono inserite manualmente nel modulo EON00, per persona fisica e anno originale; non sono inferite dai rimborsi spese e non vengono salvate in database. Conservare prospetto restituzioni e file esternamente.
- Verificare natura dell'ente e soglia applicabile per obbligo/facoltà: il modulo non presume obbligo né diritto fiscale. Nessun invio automatico.
- Applicare la migrazione soltanto in ambiente di test, con dati sintetici, prima della produzione; backup e approvazione di Luca obbligatori.
- Riferimenti: https://www.agenziaentrate.gov.it/portale/schede/comunicazioni/comunicazione-erogazioni-liberali-2018 ; https://www1.agenziaentrate.gov.it/servizi/scadenzario/main.php?chi=3826&come=300&cosa=5605&entroil=16-03-2026&op=4 ; provvedimento 83793/2024 e decreto MEF 1 marzo 2024.
## Generazione EON00
I dati ente provengono dalla linea istituzionale del sito, tipo ODV 4. Il recapito email è modificabile; confermare il domicilio fiscale e l’invio diretto. Il generatore puro copre anche tipologie 1/2 (protocollo a 17 cifre) e intermediario, ma il gestionale espone solo l’invio ordinario; rettifiche, annullamenti e intermediari si gestiscono nel software ufficiale. Nessuna nuova migrazione, nessun invio, nessuna scrittura durante il download. Il prospetto archiviato resta il CSV locale, non uno snapshot EON00.
## Test locali
```sh
npx tsc --noEmit
npm run build
npx tsc app/api/associazione/adempimenti-fiscali/route.ts --strict --module commonjs --moduleResolution node --target es2022 --esModuleInterop --skipLibCheck --rootDir . --outDir /tmp/fiscal-build
FISCAL_TEST_BUILD=/tmp/fiscal-build node --test tests/fiscal-compliance.test.mjs tests/fiscal-compliance-db.test.mjs
# dopo build, avviare next start -p 3108; usare browser locale e API simulate
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs UI_BASE_URL=http://127.0.0.1:3108 UI_BROWSER_EXECUTABLE_PATH=/path/to/chromium node tests/fiscal-compliance-ui.mjs
```

## Verifica del 23 dicembre 2026
- Build di produzione Next.js e TypeScript passati; lint mirato passato.
- 5 test fiscali API/DB/unitari passati (PGlite locale, fetch simulato).
- Test UI fiscale superato a 1440 e 390 px con API simulate e Chromium portatile, senza dati reali.
- Suite `*.test.mjs`: 160/174 passati; gli stessi 14 fallimenti sono riprodotti su HEAD originale 776063e (155/169). Non comprendono il modulo fiscale.
- Software ufficiale: modulo di controllo EON00 in Desktop Telematico (avviso 18/12/2024: https://telematici.agenziaentrate.gov.it/Main/Avviso?id=20241217121243). Verificare che sia aggiornato per il 2026 prima dell'invio.

## EON00 – collaudo del 23 dicembre 2026
- 9 test fiscali passati (inclusi record, byte, importi, API privata, restituzioni e archivio di sole restituzioni); build e TypeScript passati, lint mirato passato.
- UI desktop 1440 e mobile 390: opposizione, chiusura annualità simulata, inserimento restituzione e download EON00 superati con dati fittizi.
- Suite 178: 161 passati, 12 falliti, 5 saltati; la baseline con la medesima configurazione ha 152 passati, gli stessi 12 falliti e 5 saltati. Nessun nuovo errore identificato.
- Il controllo Desktop Telematico EON00 non è stato eseguito: indispensabile prima di un invio reale. Nessuna trasmissione o modifica al DB di produzione effettuata.
