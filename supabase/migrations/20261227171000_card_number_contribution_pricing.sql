-- Stage 1: configuration and transactional ledger. Preserve the existing 1 EUR
-- amount until the public/admin clients and API have been deployed.
alter table public.association_number_campaigns
  add column if not exists contribution_cents integer not null default 100
  check (contribution_cents between 1 and 100000);
comment on column public.association_number_campaigns.contribution_cents is
  'Contribution requested per number, in euro cents. Prize value is stored separately.';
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
 p_data := jsonb_set(p_data, '{description}', to_jsonb('Numeri solidali - card spesa Decò da 25 €: ' || array_to_string(v_numbers, ', ')));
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
 select contribution_cents into v_contribution_cents
   from public.association_number_campaigns where id='cesta' and status='active' for share;
 if not found or v_contribution_cents is null or v_contribution_cents < 1 then
   raise exception 'Prezzo del numero non configurato o campagna inattiva.' using errcode='AR409';
 end if;
 v_income := jsonb_build_object(
  'date',(now() at time zone 'Europe/Rome')::date,'kind','income',
  'amount_cents',cardinality(v_numbers)*v_contribution_cents,'account','cash',
  'category','Raccolta fondi','project','Natale Solidale 2026',
  'description','Numeri solidali - card spesa Decò da 25 €: ' || array_to_string(v_numbers, ', '),'private_note','');
 select * into r from public.association_issue_receipt_with_income(p_id,p_actor,p_data,p_issuer,v_income);
 insert into public.association_basket_numbers(number,receipt_id)
  select x,p_id from unnest(v_numbers) x;
 return r;
end $$;
revoke all on function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) to service_role;
