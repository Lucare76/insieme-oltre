-- Prova separata per il logo trasparente: conserva gli esiti delle versioni precedenti.
alter table public.association_christmas_test_deliveries
 drop constraint association_christmas_test_deliveries_campaign_check;
alter table public.association_christmas_test_deliveries
 add constraint association_christmas_test_deliveries_campaign_check
 check(campaign in ('natale-2026-test-v1','natale-2026-test-v2','natale-2026-test-v3'));
