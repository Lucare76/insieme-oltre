# Numeri Solidali — show 3D sugli schermi pubblici

Lo show accompagna l'annuncio di un numero sugli schermi `/numeri-solidali/schermo` (panettone) e
`/numeri-solidali/schermo-cesta` (cesta). Dura circa 28 secondi in sei fasi: apertura, conto alla
rovescia, vortice, suspense, rivelazione, gran finale.

## Il numero mostrato è sempre quello del sistema

- Lo show non sceglie, non estrae e non modifica numeri. Riceve solo i numeri che arrivano dai canali
  di sempre (`lib/numberDisplayChannel.ts`, non modificato): annuncio dall'amministrazione (stesso
  browser, altre schede, Supabase Realtime) e tabellone aggiornato ogni 15 secondi.
- Prima di partire, lo show rilegge dalla scena 3D le cifre costruite e il numero stampato sulla
  pallina protagonista. Se non coincidono con il numero ricevuto, quel numero passa subito
  all'animazione classica e l'errore finisce nella console del browser.
- Se il 3D non è pronto entro 6 secondi dall'arrivo di un numero, quel numero va in animazione
  classica senza attese.
- Durante il vortice si vedono le 90 palline numerate e nel conto alla rovescia il 3, 2, 1: fanno
  parte della scena. Il numero annunciato compare solo nella rivelazione, con la scritta
  "✦ NUMERO SCELTO ✦".
- Test automatici: `node --test tests/cinematic-show.test.mjs`.

## Pre-show (l'attesa)

Quando nessun numero è in corso, lo schermo della card spesa mostra un ciclo di 40 secondi che si ripete
senza stacchi: luci e logo, la macchina con le 90 palline, il cuore formato dai numeri, il ritorno al
punto di partenza. Le palline sono scenografia: il pre-show non estrae e non annuncia numeri.

- La regia è in `lib/cinematicShow/preshow.ts`: tempi, frasi, camera e posizioni dipendono solo dal
  tempo. 3D, versione 2D, frasi e musica leggono lo stesso orologio.
- Quando arriva un numero le luci convergono per 1,7 secondi, poi parte lo show. Alla fine l'attesa
  riprende da sola, senza ricaricare la pagina.
- La musica è originale, generata nel browser (72 battiti al minuto, 12 misure). Parte solo dopo
  **Attiva audio**.
- Se il computer rallenta, la qualità scende per gradi. Senza scheda grafica adatta, o con "riduci
  movimento" attivo, si vede la versione 2D.
- Se la connessione ha problemi compare "Connessione da verificare": nessun numero viene dato per registrato.
- Tasto **I** o **Mostra tabellone**: spegne e riaccende il pre-show.
- Test automatici: `node --test tests/preshow.test.mjs`.

## Modalità classica (emergenza)

È l'animazione di prima dello show 3D, identica: 10 secondi, con la scritta "Un numero, un sorriso
in più!". In modalità classica il 3D non viene nemmeno caricato.

Si attiva in uno di questi modi, anche a show in corso (il numero riparte subito in classica):

| Come | Dove |
| --- | --- |
| Pulsante **Usa animazione classica** | sotto il tabellone, accanto a "Schermo intero" |
| Pulsante **Classica** | in basso a destra durante lo show |
| Tasto **C** | sulla tastiera collegata allo schermo |
| Indirizzo con `?classica=1` | ad esempio `/numeri-solidali/schermo?classica=1` |

Per tornare allo show 3D: lo stesso pulsante ("Animazione classica attiva" / "Show 3D"), di nuovo
il tasto C oppure `?classica=0`.

La scelta resta salvata su quel dispositivo, anche dopo un aggiornamento della pagina, e vale
per tutte le schede aperte nello stesso browser. Ogni schermo va impostato per conto suo: non
esiste un interruttore centrale, perché richiederebbe modifiche all'amministrazione e al database.

La classica parte da sola anche sui dispositivi senza scheda grafica adatta e con "riduci
movimento" attivo.

## Parametri di prova

| Parametro | Effetto |
| --- | --- |
| `?prova=42` | show con il 42, marcato "PROVA · non è un numero registrato". Solo su quel dispositivo, non invia nulla. |
| `&istante=20` | ferma lo show al secondo 20 (solo insieme a `prova`) |
| `?attesa=1&scena=18` | ferma il pre-show al secondo 18 (da 0 a 40), per controllare un'immagine |
| `?qualita=alta` / `leggera` / `2d` / `ridotto` | forza una qualità |
| `?classica=1` / `?classica=0` | accende o spegne la modalità classica |
| `?diagnostica=1` | sotto i comandi mostra modalità, audio, coda e ultimi numeri ricevuti con l'orario |

## Controllo finale prima dell'evento (da fare sugli schermi veri)

Attenzione: un annuncio inviato dall'amministrazione, anche dalla preview, passa dal canale
Supabase condiviso con la produzione e arriva a **tutti** gli schermi aperti, compresi quelli
pubblici. Fai il controllo quando gli schermi pubblici sono spenti, oppure avvisa chi li guarda.

### 1. Sincronizzazione tra dispositivi

1. Apri su ogni schermo (TV, proiettore, computer, telefono) l'indirizzo dello schermo con
   `?diagnostica=1`, ad esempio `/numeri-solidali/schermo?diagnostica=1`.
2. Su ogni schermo tocca **Attiva audio show** e poi **Schermo intero**.
3. Da un altro dispositivo, con l'accesso dell'amministrazione, annuncia un numero di prova.
4. Su ogni schermo controlla che:
   - lo show parta entro pochi secondi;
   - il numero rivelato sia quello annunciato;
   - in "Ultimi numeri ricevuti" compaia lo stesso numero, con orari vicini tra uno schermo e l'altro.
5. Annuncia due numeri di fila e controlla che arrivino entrambi, in ordine. Il secondo usa la
   versione breve, di circa 16 secondi.
6. Spegni il Wi-Fi di uno schermo per un minuto, riaccendilo e annuncia un altro numero: deve
   arrivare dopo la riconnessione (se il collegamento in tempo reale tarda, entro 15 secondi
   dal tabellone).
7. Aggiorna la pagina di uno schermo a metà show: lo show deve riprendere dal punto in cui era.
8. Sullo schermo della cesta un numero del panettone non deve comparire, e viceversa.

### 2. Audio su dispositivo reale

1. Tocca **Attiva audio show** e annuncia un numero.
2. Controlla a orecchio, sulle casse o sull'impianto vero:
   - colpo d'apertura;
   - conto alla rovescia;
   - crescendo nel vortice;
   - un attimo di silenzio prima della rivelazione;
   - accordo trionfale;
   - chiusura morbida.
3. Il volume va regolato sull'impianto: la colonna sonora ha un picco a −1 dBFS e nessuna distorsione.
4. Dopo un aggiornamento della pagina l'audio torna con il primo tocco. Compare il messaggio
   "Tocca lo schermo per riattivare l'audio".

### 3. Schermo intero

1. Tocca **Schermo intero**, poi annuncia un numero: lo show deve coprire tutto lo schermo, con il
   numero grande e centrato.
2. Entra ed esci dallo schermo intero durante uno show: l'immagine si adatta senza ripartire.
3. Prova il tasto C e il pulsante **Classica** in schermo intero.

## Test del progetto che non passano (precedenti allo show)

Lanciando `node --test tests/*.test.mjs` falliscono 20 test. Sono gli stessi 20 anche con le
pagine dello schermo com'erano su `main` prima dello show: non dipendono da questo lavoro. Il
progetto non ha uno script `test` in `package.json`; la CI (`.github/workflows/seo-verify.yml`)
esegue solo `tests/seo-contract.test.mjs`.

I test dello show (`tests/cinematic-show.test.mjs`, 9 test) passano tutti.

### A. Richiedono una compilazione TypeScript temporanea (12 fallimenti)

Questi test importano il codice compilato da una cartella indicata da una variabile d'ambiente.
Senza la variabile cercano moduli in `undefined/…` e falliscono all'avvio.

| File | Fallimenti | Variabile richiesta |
| --- | --- | --- |
| `tests/access-api.test.mjs` | 1 | `ACCESS_TEST_BUILD` |
| `tests/accounting.test.mjs` | 2 | `ACCOUNTING_TEST_BUILD` |
| `tests/accounting-api.test.mjs` | 1 | `ACCOUNTING_TEST_BUILD` |
| `tests/advances-api.test.mjs` | 1 | `ADVANCES_TEST_BUILD` |
| `tests/contact.test.mjs` | 1 | `CONTACT_TEST_BUILD` |
| `tests/fundraising-movement-api.test.mjs` | 1 | `FUNDRAISING_TEST_BUILD` |
| `tests/fundraising-reconciliation.test.mjs` | 1 | `FUNDRAISING_TEST_BUILD` |
| `tests/general-ledger.test.mjs` | 1 | `LEDGER_TEST_BUILD` |
| `tests/general-ledger-pdf.test.mjs` | 1 | `LEDGER_PDF_TEST_BUILD` |
| `tests/receipts.test.mjs` | 1 | `RECEIPTS_TEST_BUILD` |
| `tests/whatsapp-api.test.mjs` | 1 | `WA_TEST_BUILD` |

### B. Controlli sul testo delle pagine di amministrazione non più aggiornati (8 fallimenti)

Questi test cercano frammenti esatti di codice o di testo nelle pagine di amministrazione, che nel
frattempo sono cambiate. Lo show non tocca nessuna di queste pagine.

| File | Test | Testo cercato e non trovato |
| --- | --- | --- |
| `tests/admin-manual-access-invite-contract.test.mjs` | la UI richiede la conferma amministrativa e la successiva approvazione | `confirm: fields.confirm === "on"` |
| `tests/admin-members-feedback-contract.test.mjs` | form permessi mostra i problemi vicino al pulsante e recupera da errore di refresh | condizione sul form permessi |
| `tests/member-name-corrections-contract.test.mjs` | interfaccia corregge la persona esistente e mostra lo storico | `>Correggi nome</button>` |
| `tests/membership-fees-contract.test.mjs` | registrazione solo con conferma e validazione; PDF senza donazione | `Scarica ricevuta PDF` |
| `tests/membership-fee-submit-feedback-contract.test.mjs` | pulsante registra quota risponde con messaggi anche quando mancano dati | `<form noValidate onSubmit={e=>void save(e)}>` |
| `tests/membership-receipts-email-contract.test.mjs` | lo storico invii evita doppie email anche con richieste concorrenti | `Invia ricevuta via email` |
| `tests/treasurer-social-registers-contract.test.mjs` | tesoriere entra nei Libri sociali mantenendo escluse le semplici utenze socio | `["owner","president","accountant"].includes(me.user.role)` |
| `tests/treasurer-social-registers-contract.test.mjs` | account approvato non viene automaticamente inserito nel Libro soci | come sopra |
