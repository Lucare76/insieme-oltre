-- Tabelle isolate: nessuna modifica alle ricevute o ai movimenti.
create table public.association_fiscal_reviews (
 movement_id uuid primary key references public.association_movements(id),
 decision text not null check(decision in ('eligible','excluded','opposed')),
 review_tax_code text check(review_tax_code is null or review_tax_code ~ '^[A-Z0-9]{16}$'),
 reason text not null check(length(trim(reason)) between 5 and 500),
 reviewed_version integer not null,
 reviewed_receipt_id uuid references public.association_receipts(id),
 reviewed_by uuid not null references auth.users(id),
 reviewed_at timestamptz not null default now()
);
create table public.association_fiscal_outcomes (
 id uuid primary key default gen_random_uuid(),
 tax_year integer not null check(tax_year between 2026 and 2199),
 status text not null check(status in ('accepted','rejected','not_sent')),
 protocol text not null check(length(protocol) <= 100),
 note text not null check(length(trim(note)) between 5 and 1000),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='array'),
 recorded_by uuid not null references auth.users(id),
 recorded_at timestamptz not null default now()
);
create unique index association_fiscal_one_accepted on public.association_fiscal_outcomes(tax_year) where status='accepted';
 alter table public.association_fiscal_reviews enable row level security;
alter table public.association_fiscal_outcomes enable row level security;
revoke all on public.association_fiscal_reviews,public.association_fiscal_outcomes from public,anon,authenticated;
grant select,insert,update on public.association_fiscal_reviews to service_role;
grant select,insert on public.association_fiscal_outcomes to service_role;

create view public.association_fiscal_sources with (security_invoker=true) as
select m.id,m.date,m.amount_cents,m.account,m.category,m.description,m.cancelled,m.financial,m.version,
 r.id receipt_id,r.number receipt_number,r.data->>'type' receipt_type,r.data->>'payment' receipt_payment,
 r.amount_cents receipt_amount,r.payment_date receipt_date,r.data->>'name' donor_name,r.data->>'tax_code' tax_code,
 f.decision,f.review_tax_code,f.reason,f.reviewed_version,f.reviewed_receipt_id
from public.association_movements m
left join public.association_receipts r on r.movement_id=m.id and not r.cancelled
left join public.association_fiscal_reviews f on f.movement_id=m.id
where m.kind='income';
revoke all on public.association_fiscal_sources from public,anon,authenticated;
grant select on public.association_fiscal_sources to service_role;

-- Serialize reviews and outcome recording for the same year; preserve the audit trail without touching receipts.
create function public.association_fiscal_review(p_id uuid,p_actor uuid,p_decision text,p_cf text,p_reason text,p_version integer,p_receipt uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare m public.association_movements; current_receipt uuid; old_decision text;
begin
 select * into m from public.association_movements where id=p_id;
 if not found then raise exception 'Movimento non trovato' using errcode='AR404'; end if;
 perform pg_catalog.pg_advisory_xact_lock(20261223,extract(year from m.date)::int);
 select id into current_receipt from public.association_receipts where movement_id=p_id and not cancelled;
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

create function public.association_fiscal_outcome_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(20261223,new.tax_year);
 if exists(select 1 from public.association_fiscal_outcomes where tax_year=new.tax_year and status='accepted')
 then raise exception 'Annualità già comunicata' using errcode='AR409'; end if;
 if new.tax_year >= extract(year from now() at time zone 'Europe/Rome') then
 raise exception 'Annualità non chiusa' using errcode='AR400'; end if;
 if new.status<>'not_sent' and length(trim(new.protocol))=0 then raise exception 'Protocollo richiesto' using errcode='AR400'; end if;
 return new;
end $$;
revoke all on function public.association_fiscal_outcome_guard() from public,anon,authenticated;
grant execute on function public.association_fiscal_outcome_guard() to service_role;
create trigger association_fiscal_outcome_guard before insert on public.association_fiscal_outcomes for each row execute function public.association_fiscal_outcome_guard();
