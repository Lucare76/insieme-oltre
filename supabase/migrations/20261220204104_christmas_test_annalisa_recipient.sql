-- Seconda destinataria della prova, autorizzata esplicitamente; deduplica per persona e versione.
alter table public.association_christmas_test_deliveries
 drop constraint association_christmas_test_deliveries_campaign_key;
alter table public.association_christmas_test_deliveries
 add constraint christmas_test_campaign_recipient_key unique(campaign,recipient_email);
alter table public.association_christmas_test_deliveries
 drop constraint association_christmas_test_deliveries_recipient_email_check;
alter table public.association_christmas_test_deliveries
 add constraint association_christmas_test_deliveries_recipient_email_check
 check(recipient_email in ('luca_renna@hotmail.com','annalisaileniaiacono@gmail.com'));
