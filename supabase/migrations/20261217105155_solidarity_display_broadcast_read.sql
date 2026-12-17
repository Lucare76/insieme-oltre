-- Gli schermi pubblici possono ricevere soltanto annunci privi di dati personali.
-- Nessun permesso di invio viene concesso ad anon o authenticated.
create policy solidarity_display_broadcast_read on realtime.messages for select to anon, authenticated using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) in ('insieme-oltre-display-panettone','insieme-oltre-display-cesta'));
