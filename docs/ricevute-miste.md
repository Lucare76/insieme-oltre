# Ricevuta raccolta fondi + donazione libera

1. Registrare la consegna nella raccolta fondi come di consueto (es. 2 panettoni, 40 €). Non includere la donazione nella valorizzazione dei beni.
2. In Ricevute, Nuova ricevuta → Raccolta fondi → Collega un’entrata già registrata. Selezionare l’incasso dei beni.
3. Inserire la donazione aggiuntiva (es. 10 €). Se è già contabilizzata, selezionare il suo movimento, senza creare un nuovo incasso; altrimenti viene registrata all’emissione. Data, conto e metodo di pagamento devono coincidere.
4. Verificare anteprima: 40 € raccolta fondi, 10 € erogazione liberale, 50 € totale. Emettere e inviare una sola ricevuta. L’anteprima non scrive nel database.
5. L’annullamento del documento conserva gli incassi. Per riemettere collegare entrambi i movimenti esistenti. Solo la quota liberale può essere valutata fiscalmente secondo i criteri già presenti; non è automaticamente agevolabile.

La migrazione SQL è prerequisito dell’emissione mista. Eseguire i test Postgres in ambiente isolato e verificare anteprima, email, bilancio e inventario prima del rilascio. Non applicare in produzione finché non verificata.
