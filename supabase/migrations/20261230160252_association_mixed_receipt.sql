-- Ricevuta unica con due movimenti distinti; nessun dato preesistente modificato.
alter table public.association_receipts add column donation_movement_id uuid references public.association_movements(id);
create unique index association_receipts_active_donation on public.association_receipts(donation_movement_id) where not cancelled and donation_movement_id is not null;

-- Protegge anche dai percorsi di emissione storici e dagli aggiornamenti dei movimenti.
create or replace function public.association_guard_receipted_movement() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.association_receipts where (movement_id=old.id or donation_movement_id=old.id) and not cancelled) then
  raise exception 'cancel receipt first' using errcode='40001';
 end if;
 return new;
end $$;

create function public.association_guard_receipt_links() returns trigger language plpgsql security invoker set search_path='' as $$
declare m public.association_movements; d public.association_movements; donation bigint;
begin
 -- Serialize all receipt inserts using the existing movement rows.
 perform 1 from public.association_movements where id in (new.movement_id,new.donation_movement_id) order by id for update;
 if exists(select 1 from public.association_receipts where not cancelled and
   (movement_id in (new.movement_id,new.donation_movement_id) or donation_movement_id in (new.movement_id,new.donation_movement_id))) then
  raise exception 'receipt already issued' using errcode='40001';
 end if;
 if new.donation_movement_id is null then
  if new.data ? 'donation_amount_cents' or new.data ? 'donation_movement_id' then raise exception 'Invalid mixed receipt'; end if;
  return new;
 end if;
 select * into m from public.association_movements where id=new.movement_id;
 select * into d from public.association_movements where id=new.donation_movement_id;
 donation := (new.data->>'donation_amount_cents')::bigint;
 if m.id is null or d.id is null or m.id=d.id or m.cancelled or d.cancelled or m.financial or d.financial
  or m.kind<>'income' or d.kind<>'income' or m.category<>'Raccolta fondi' or d.category<>'Donazioni'
  or m.date<>d.date or m.account<>d.account or new.payment_date<>m.date
  or new.data->>'type' is distinct from 'fundraising'
  or new.data->>'donation_movement_id' is distinct from d.id::text
  or donation is distinct from d.amount_cents
  or new.amount_cents <> m.amount_cents+d.amount_cents
  or new.data->>'payment' not in ('cash','bank_transfer','card')
  or m.account is distinct from (case when new.data->>'payment'='cash' then 'cash' else 'bank' end) then
  raise exception 'Incassi non coerenti con la ricevuta mista' using errcode='AR409';
 end if;
 return new;
end $$;
revoke all on function public.association_guard_receipt_links() from public,anon,authenticated;
grant execute on function public.association_guard_receipt_links() to service_role;
create trigger association_receipt_links_guard before insert on public.association_receipts for each row execute function public.association_guard_receipt_links();

create function public.association_issue_mixed_receipt(
 p_id uuid,p_movement uuid,p_version integer,p_actor uuid,p_data jsonb,p_issuer jsonb,
 p_donation uuid,p_donation_version integer
) returns public.association_receipts language plpgsql security invoker set search_path='' as $$
declare m public.association_movements; d public.association_movements; r public.association_receipts; donation bigint;
begin
 if p_id is null or p_actor is null or p_movement is null or p_data is null or p_issuer is null then raise exception 'Dati mancanti'; end if;
 donation := (p_data->>'donation_amount_cents')::bigint;
 if donation is null or donation<=0 or donation>9999999999 or p_data->>'type' is distinct from 'fundraising'
  or coalesce(p_data->>'payment','') not in ('cash','bank_transfer','card') or p_data ? 'donation_movement_id'
  or p_donation=p_movement then raise exception 'Donazione aggiuntiva non valida' using errcode='AR400'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('receipt-mixed:'||p_id::text,0));
 perform 1 from public.association_movements where id in (p_movement,p_donation) order by id for update;
 select * into m from public.association_movements where id=p_movement;
 select * into r from public.association_receipts where id=p_id;
 if found then
  if r.cancelled or r.created_by<>p_actor or r.movement_id<>p_movement or r.donation_movement_id is null
   or (p_donation is not null and r.donation_movement_id<>p_donation)
   or (r.data-'donation_movement_id') is distinct from p_data or r.issuer is distinct from p_issuer then
   raise exception 'idempotency conflict' using errcode='AR409';
  end if;
  return r;
 end if;
 if m.id is null or m.version is distinct from p_version or m.cancelled or m.financial or m.kind<>'income'
  or m.category<>'Raccolta fondi' or m.date>(now() at time zone 'Europe/Rome')::date
  or m.account is distinct from (case when p_data->>'payment'='cash' then 'cash' else 'bank' end) then
  raise exception 'Incasso raccolta fondi non valido' using errcode='AR409';
 end if;
 if exists(select 1 from public.association_receipts where not cancelled and
  (movement_id in (p_movement,p_donation) or donation_movement_id in (p_movement,p_donation))) then
  raise exception 'Incasso già associato a una ricevuta' using errcode='AR409';
 end if;
 if p_donation is not null then
  select * into d from public.association_movements where id=p_donation;
  if d.id is null or d.version is distinct from p_donation_version or d.cancelled or d.financial
   or d.kind<>'income' or d.category<>'Donazioni' or d.date<>m.date or d.account<>m.account or d.amount_cents<>donation then
   raise exception 'Donazione già registrata non coerente' using errcode='AR409';
  end if;
 else
  select * into d from public.association_save_movement(null,null,p_actor,jsonb_build_object(
   'date',m.date,'kind','income','amount_cents',donation,'account',m.account,'category','Donazioni',
   'project',m.project,'description','Donazione libera aggiuntiva - '||left(p_data->>'name',120),'private_note',''),null);
 end if;
 insert into public.association_receipts(id,movement_id,donation_movement_id,data,issuer,amount_cents,payment_date,created_by,updated_by)
 values(p_id,m.id,d.id,p_data||jsonb_build_object('donation_movement_id',d.id),p_issuer,m.amount_cents+d.amount_cents,m.date,p_actor,p_actor)
 returning * into r;
 insert into public.association_audit(entity,entity_id,actor_id,action,after_data)
 values('association_receipts',r.id,p_actor,'issue',to_jsonb(r));
 return r;
end $$;
revoke all on function public.association_issue_mixed_receipt(uuid,uuid,integer,uuid,jsonb,jsonb,uuid,integer) from public,anon,authenticated;
grant execute on function public.association_issue_mixed_receipt(uuid,uuid,integer,uuid,jsonb,jsonb,uuid,integer) to service_role;

create or replace view public.association_fiscal_sources with (security_invoker=true) as
select m.id,m.date,m.amount_cents,m.account,m.category,m.description,m.cancelled,m.financial,m.version,
 r.id receipt_id,r.number receipt_number,case when r.donation_movement_id=m.id then 'donation' else r.data->>'type' end receipt_type,r.data->>'payment' receipt_payment,
 case when r.donation_movement_id=m.id then (r.data->>'donation_amount_cents')::bigint when r.donation_movement_id is not null then r.amount_cents-(r.data->>'donation_amount_cents')::bigint else r.amount_cents end receipt_amount,r.payment_date receipt_date,r.data->>'name' donor_name,r.data->>'tax_code' tax_code,
 f.decision,f.review_tax_code,f.reason,f.reviewed_version,f.reviewed_receipt_id
from public.association_movements m
left join public.association_receipts r on (r.movement_id=m.id or r.donation_movement_id=m.id) and not r.cancelled
left join public.association_fiscal_reviews f on f.movement_id=m.id
where m.kind='income';
revoke all on public.association_fiscal_sources from public,anon,authenticated;
grant select on public.association_fiscal_sources to service_role;


create or replace function public.association_fiscal_review(p_id uuid,p_actor uuid,p_decision text,p_cf text,p_reason text,p_version integer,p_receipt uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare m public.association_movements; current_receipt uuid; old_decision text;
begin
 select * into m from public.association_movements where id=p_id;
 if not found then raise exception 'Movimento non trovato' using errcode='AR404'; end if;
 perform pg_catalog.pg_advisory_xact_lock(20261223,extract(year from m.date)::int);
 select id into current_receipt from public.association_receipts where (movement_id=p_id or donation_movement_id=p_id) and not cancelled;
 if m.version<>p_version or current_receipt is distinct from p_receipt then raise exception 'Dati variati, ricaricare' using errcode='AR409'; end if;
 if exists(select 1 from public.association_fiscal_outcomes where tax_year=extract(year from m.date) and status='accepted')
 then raise exception 'Annualità già comunicata: gestire eventuali rettifiche con il consulente' using errcode='AR409'; end if;
 select decision into old_decision from public.association_fiscal_reviews where movement_id=p_id;
 insert into public.association_fiscal_reviews(movement_id,decision,review_tax_code,reason,reviewed_version,reviewed_receipt_id,reviewed_by)
 values(p_id,p_decision,p_cf,p_reason,p_version,p_receipt,p_actor)
 on conflict(movement_id) do update set decision=excluded.decision,review_tax_code=excluded.review_tax_code,reason=excluded.reason,
 reviewed_version=excluded.reviewed_version,reviewed_receipt_id=excluded.reviewed_receipt_id,reviewed_by=excluded.reviewed_by,reviewed_at=now();
 insert into public.association_audit(entity,entity_id,actor_id,action,before_data,after_data) values ('association_fiscal_reviews',p_id,p_actor,'fiscal_review',jsonb_build_object('decision',old_decision),jsonb_build_object('decision',p_decision));
end $$;
revoke all on function public.association_fiscal_review(uuid,uuid,text,text,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.association_fiscal_review(uuid,uuid,text,text,text,integer,uuid) to service_role;


