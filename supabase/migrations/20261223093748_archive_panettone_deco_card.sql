-- Conserva il tabellone concluso e converte solo l'iniziativa ancora vuota.
lock table public.association_solidarity_numbers, public.association_basket_numbers in share row exclusive mode;
do $$ begin
 if exists(select 1 from public.association_basket_numbers) then
  raise exception 'Il tabellone da convertire contiene assegnazioni: nessuna modifica applicata';
 end if;
end $$;
create table public.association_number_campaigns (
 id text primary key check(id in ('panettone','cesta')),
 title text not null,
 status text not null check(status in ('active','archived')),
 prize text not null,
 prize_value_cents integer check(prize_value_cents > 0),
 draw_on date,
 draw_method text not null check(draw_method in ('napoli','local','pending')),
 winner_name text,
 archived_at timestamptz,
 archived_numbers integer[],
 check(status <> 'archived' or archived_at is not null)
);
alter table public.association_number_campaigns enable row level security;
revoke all on public.association_number_campaigns from public,anon,authenticated;
grant select,update on public.association_number_campaigns to service_role;
insert into public.association_number_campaigns(id,title,status,prize,draw_on,draw_method,winner_name,archived_at,archived_numbers)
 select 'panettone','Panettone solidale','archived','un panettone','2026-12-22','napoli','Rosario Regine',now(),
 coalesce(array_agg(number::integer order by number),'{}'::integer[])
 from public.association_solidarity_numbers;
insert into public.association_number_campaigns(id,title,status,prize,prize_value_cents,draw_on,draw_method)
 values('cesta','Card spesa solidale Decò','active','una card spesa Decò del valore di 25 €',2500,'2027-01-05','napoli');

-- Il vincolo vive anche nel database: una vecchia scheda non può riaprire lo storico.
create function public.association_number_campaign_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_status text;
begin
 select status into v_status from public.association_number_campaigns
 where id=TG_ARGV[0] for share;
 if not found or v_status <> 'active' then
  raise exception 'Tabellone archiviato: non è più possibile assegnare nuovi numeri.' using errcode='AR409';
 end if;
 return new;
end $$;
revoke all on function public.association_number_campaign_guard() from public,anon,authenticated;
grant execute on function public.association_number_campaign_guard() to service_role;
create trigger solidarity_campaign_open before insert on public.association_solidarity_numbers
 for each row execute function public.association_number_campaign_guard('panettone');
create trigger basket_campaign_open before insert on public.association_basket_numbers
 for each row execute function public.association_number_campaign_guard('cesta');

-- Stessa atomicità, idempotenza e contabilità; cambia soltanto la descrizione del premio.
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
 v_income := jsonb_build_object(
  'date',(now() at time zone 'Europe/Rome')::date,'kind','income',
  'amount_cents',cardinality(v_numbers)*100,'account','cash',
  'category','Raccolta fondi','project','Natale Solidale 2026',
  'description','Numeri solidali - card spesa Decò da 25 €: ' || array_to_string(v_numbers, ', '),'private_note','');
 select * into r from public.association_issue_receipt_with_income(p_id,p_actor,p_data,p_issuer,v_income);
 insert into public.association_basket_numbers(number,receipt_id)
  select x,p_id from unnest(v_numbers) x;
 return r;
end $$;
revoke all on function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) to service_role;
