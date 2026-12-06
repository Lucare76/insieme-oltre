-- A confirmed cash payment, its receipt, and all its numbers commit together.
-- No personal data is exposed through the public number availability endpoint.
create table public.association_solidarity_numbers (
 number smallint primary key check (number between 1 and 90),
 receipt_id uuid not null references public.association_receipts(id),
 assigned_at timestamptz not null default now()
);
alter table public.association_solidarity_numbers enable row level security;
revoke all on public.association_solidarity_numbers from public, anon, authenticated;
grant select, insert, delete on public.association_solidarity_numbers to service_role;

-- Cancelling an existing receipt releases its numbers in the same transaction.
-- The original number list remains in the immutable receipt description.
create function public.association_solidarity_release_on_cancel()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.cancelled and not old.cancelled then
  delete from public.association_solidarity_numbers where receipt_id=new.id;
 end if;
 return new;
end $$;
revoke all on function public.association_solidarity_release_on_cancel() from public, anon, authenticated;
grant execute on function public.association_solidarity_release_on_cancel() to service_role;
create trigger association_solidarity_receipt_cancel after update of cancelled on public.association_receipts
 for each row execute function public.association_solidarity_release_on_cancel();

create function public.association_solidarity_confirm_cash(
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
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('solidarity:' || p_id::text,0));
 select * into r from public.association_receipts where id=p_id;
 if found then
  select array_agg(number::integer order by number) into v_existing
   from public.association_solidarity_numbers where receipt_id=p_id;
  if r.cancelled or r.created_by<>p_actor or r.data is distinct from p_data
   or r.issuer is distinct from p_issuer or v_existing is distinct from v_numbers then
   raise exception 'idempotency conflict' using errcode='AR409';
  end if;
  return r;
 end if;
 -- Lock sorted numbers to avoid deadlocks and serialize competing selections.
 foreach n in array v_numbers loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('solidarity-number:' || n::text,0));
 end loop;
 if exists(select 1 from public.association_solidarity_numbers where number=any(v_numbers)) then
  raise exception 'Uno o più numeri sono già stati assegnati. Aggiorna la disponibilità.' using errcode='AR409';
 end if;
 v_income := jsonb_build_object(
  'date',(now() at time zone 'Europe/Rome')::date,'kind','income',
  'amount_cents',cardinality(v_numbers)*100,'account','cash',
  'category','Raccolta fondi','project','Natale Solidale 2026',
  'description','Numeri solidali: ' || array_to_string(v_numbers, ', '),'private_note','');
 select * into r from public.association_issue_receipt_with_income(p_id,p_actor,p_data,p_issuer,v_income);
 insert into public.association_solidarity_numbers(number,receipt_id)
  select x,p_id from unnest(v_numbers) x;
 return r;
end $$;
revoke all on function public.association_solidarity_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.association_solidarity_confirm_cash(uuid,uuid,integer[],jsonb,jsonb) to service_role;
