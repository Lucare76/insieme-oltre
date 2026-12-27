-- Update the official announced prize for the Decò drawing.
-- prize_value_cents=2500 is the card's face value only; no value is assigned to the box.
-- Preserve prior immutable receipts and all ticket assignments.
UPDATE public.association_number_campaigns
SET title='Card Decò e scatola con prodotti natalizi',
    prize='una card spesa Decò del valore di 25 € e una scatola con prodotti natalizi'
WHERE id='cesta' AND status='active'
  AND prize_value_cents=2500 AND draw_on=DATE '2027-01-05';

DO $$ BEGIN
 IF NOT EXISTS(
  SELECT 1 FROM public.association_number_campaigns WHERE id='cesta'
  AND prize='una card spesa Decò del valore di 25 € e una scatola con prodotti natalizi'
  AND prize_value_cents=2500
 ) THEN
  RAISE EXCEPTION 'Prize update not applied: campaign does not meet expected conditions';
 END IF;
END $$;

-- Keep the cash and receipt descriptions aligned with the prize shown in the UI.
create or replace function public.association_basket_confirm_cash(
 p_id uuid, p_actor uuid, p_numbers integer[], p_data jsonb, p_issuer jsonb
) returns public.association_receipts
language plpgsql security invoker set search_path='' as $$
declare
 r public.association_receipts;
 n integer;
 v_numbers integer[];
 v_existing integer[];
 v_income jsonb;
 v_contribution_cents integer;
 v_bundle_size integer;
 v_bundle_price_cents integer;
 v_total_cents integer;
begin
 if p_id is null or p_actor is null or p_numbers is null
   or cardinality(p_numbers) not between 1 and 90
   or exists (select 1 from unnest(p_numbers) x where x is null or x not between 1 and 90)
   or (select count(distinct x) from unnest(p_numbers) x) <> cardinality(p_numbers)
   or p_data->>'type' is distinct from 'fundraising'
   or p_data->>'payment' is distinct from 'cash' then
  raise exception 'invalid solidarity allocation' using errcode='AR400';
 end if;
 select array_agg(x order by x) into v_numbers from unnest(p_numbers) x;
 p_data := jsonb_set(p_data, '{description}', to_jsonb('Numeri solidali - card Decò da 25 € e scatola con prodotti natalizi: ' || array_to_string(v_numbers, ', ')));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('basket:' || p_id::text,0));
 select * into r from public.association_receipts where id=p_id;
 if found then
  select array_agg(number::integer order by number) into v_existing
   from public.association_basket_numbers where receipt_id=p_id;
  if r.cancelled or r.created_by<>p_actor or r.data is distinct from p_data
   or r.issuer is distinct from p_issuer or v_existing is distinct from v_numbers then
   raise exception 'idempotency conflict' using errcode='AR409';
  end if;
  return r;
 end if;
 -- Lock sorted numbers to avoid deadlocks and serialize competing selections.
 foreach n in array v_numbers loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('basket-number:' || n::text,0));
 end loop;
 if exists(select 1 from public.association_basket_numbers where number=any(v_numbers)) then
  raise exception 'Uno o più numeri sono già stati assegnati. Aggiorna la disponibilità.' using errcode='AR409';
 end if;
 -- Read the unit amount from the active campaign while holding a row share lock.
 -- A concurrent price change waits until the financial transaction finishes.
 select contribution_cents,bundle_size,bundle_price_cents into v_contribution_cents,v_bundle_size,v_bundle_price_cents
   from public.association_number_campaigns where id='cesta' and status='active' for share;
 if not found or v_contribution_cents is null or v_contribution_cents < 1 then
   raise exception 'Prezzo del numero non configurato o campagna inattiva.' using errcode='AR409';
 end if;
 -- The discount is based on the number of tickets in THIS receipt.
 -- The campaign row is locked until the ledger and allocations commit.
 if v_bundle_size is not null then
   if v_bundle_size < 2 or v_bundle_price_cents is null or v_bundle_price_cents < 1 then
     raise exception 'Promozione non configurata.' using errcode='AR409';
   end if;
   v_total_cents := (cardinality(v_numbers) / v_bundle_size) * v_bundle_price_cents
                   + mod(cardinality(v_numbers), v_bundle_size) * v_contribution_cents;
 else
   v_total_cents := cardinality(v_numbers) * v_contribution_cents;
 end if;
 v_income := jsonb_build_object(
  'date',(now() at time zone 'Europe/Rome')::date,'kind','income',
  'amount_cents',v_total_cents,'account','cash',
  'category','Raccolta fondi','project','Natale Solidale 2026',
  'description','Numeri solidali - card Decò da 25 € e scatola con prodotti natalizi: ' || array_to_string(v_numbers, ', '),'private_note','');
 select * into r from public.association_issue_receipt_with_income(p_id,p_actor,p_data,p_issuer,v_income);
 insert into public.association_basket_numbers(number,receipt_id)
  select x,p_id from unnest(v_numbers) x;
 return r;
end $$;
revoke all on function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) to service_role;


