-- Offerta: 2 € a numero, 5 € ogni tre numeri. Un solo premio: card spesa Decò da 25 € e scatola natalizia.
-- Si applica solo a tabellone vuoto: nessuno deve aver pagato con il vecchio prezzo.
lock table public.association_basket_numbers in share row exclusive mode;
do $$ begin
 if exists(select 1 from public.association_basket_numbers) then
  raise exception 'Il tabellone contiene già assegnazioni al vecchio prezzo: nessuna modifica applicata';
 end if;
end $$;
update public.association_number_campaigns
 set title='Card spesa Decò e scatola natalizia',
  prize='una card spesa Decò del valore di 25 € e una scatola con prodotti natalizi',
  prize_value_cents=null -- il valore della scatola non è stato indicato
 where id='cesta';

-- Nome nuovo e vecchia funzione rimossa: il sito precedente non può più registrare incassi a 1 €.
drop function public.association_basket_confirm_cash(uuid,uuid,integer[],jsonb,jsonb);
create function public.association_basket_confirm_offer(
 p_id uuid, p_actor uuid, p_numbers integer[], p_data jsonb, p_issuer jsonb, p_amount_cents integer
) returns public.association_receipts
language plpgsql security invoker set search_path='' as $$
declare
 r public.association_receipts;
 n integer;
 v_numbers integer[];
 v_existing integer[];
 v_income jsonb;
 v_amount integer;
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
 -- 5 € ogni tre numeri, 2 € per ciascuno degli altri.
 v_amount := (cardinality(v_numbers) / 3) * 500 + (cardinality(v_numbers) % 3) * 200;
 if p_amount_cents is distinct from v_amount then
  raise exception 'Il prezzo è stato aggiornato. Ricarica la pagina e controlla il totale.' using errcode='AR409';
 end if;
 p_data := jsonb_set(p_data, '{description}', to_jsonb('Numeri solidali - card spesa Decò da 25 € e scatola natalizia: ' || array_to_string(v_numbers, ', ')));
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
  'amount_cents',v_amount,'account','cash',
  'category','Raccolta fondi','project','Natale Solidale 2026',
  'description','Numeri solidali - card spesa Decò da 25 € e scatola natalizia: ' || array_to_string(v_numbers, ', '),'private_note','');
 select * into r from public.association_issue_receipt_with_income(p_id,p_actor,p_data,p_issuer,v_income);
 insert into public.association_basket_numbers(number,receipt_id)
  select x,p_id from unnest(v_numbers) x;
 return r;
end $$;
revoke all on function public.association_basket_confirm_offer(uuid,uuid,integer[],jsonb,jsonb,integer) from public, anon, authenticated;
grant execute on function public.association_basket_confirm_offer(uuid,uuid,integer[],jsonb,jsonb,integer) to service_role;
