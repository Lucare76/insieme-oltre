-- Collega consegne parziali ad incassi documentati senza crearne uno nuovo.
alter table public.association_fundraising_sales
 add column if not exists existing_income boolean not null default false;
alter table public.association_fundraising_sales
 drop constraint if exists association_fundraising_sales_movement_id_key;
create unique index if not exists fundraising_one_active_product_per_income
 on public.association_fundraising_sales(movement_id,product) where cancelled_at is null;

create or replace function public.association_fundraising_use_receipt(
 p_sale_id uuid, p_receipt_id uuid, p_project text, p_product text,
 p_quantity integer, p_amount bigint, p_volunteer text, p_date date,
 p_actor uuid, p_reconcile boolean default false
) returns uuid language plpgsql set search_path = '' as $$
declare
 v_receipt public.association_receipts%rowtype;
 v_income public.association_movements%rowtype;
 v_sale public.association_fundraising_sales%rowtype;
 v_old public.association_movements%rowtype;
 v_stock public.association_fundraising_stock%rowtype;
 v_allocated bigint;
 v_sold bigint;
 v_before jsonb;
begin
 if p_sale_id is null or p_receipt_id is null or p_actor is null or
    p_project is null or length(trim(p_project)) not between 1 and 120 or
    (p_product is null or p_product not in ('panettone','candela')) or p_quantity is null or p_quantity not between 1 and 10000 or
    p_amount is null or p_amount <= 0 or p_amount > 9999999999 or
    p_volunteer is null or length(trim(p_volunteer)) not between 1 and 120 or
    p_date is null or p_date not between date '2000-01-01' and date '2199-12-31'
 then raise exception 'Dati della consegna non validi' using errcode='AR400'; end if;

 select * into v_stock from public.association_fundraising_stock
  where project=trim(p_project) and product=p_product for update;
 if not found then raise exception 'Imposta prima la disponibilità' using errcode='AR409'; end if;
 select * into v_receipt from public.association_receipts where id=p_receipt_id for update;
 if not found or v_receipt.cancelled or v_receipt.data->>'type' is distinct from 'fundraising'
 then raise exception 'Seleziona una ricevuta di raccolta fondi attiva' using errcode='AR409'; end if;
 select * into v_income from public.association_movements where id=v_receipt.movement_id for update;
 if not found or v_income.cancelled or v_income.kind <> 'income' or v_income.category is distinct from 'Raccolta fondi' or v_income.financial is true
 or v_income.amount_cents <> v_receipt.amount_cents
 then raise exception 'Incasso della ricevuta non valido' using errcode='AR409'; end if;

 select * into v_sale from public.association_fundraising_sales where id=p_sale_id for update;
 if found and v_sale.existing_income and v_sale.movement_id=v_income.id
    and v_sale.cancelled_at is null then return v_sale.id; end if;
 if p_reconcile then
  if v_sale.id is null or v_sale.cancelled_at is not null or v_sale.existing_income
   or v_sale.project<>trim(p_project) or v_sale.product<>p_product
   or v_sale.quantity<>p_quantity or v_sale.amount_cents<>p_amount
  then raise exception 'Consegna già modificata o non valida' using errcode='AR409'; end if;
  select * into v_old from public.association_movements where id=v_sale.movement_id for update;
  if not found or v_old.cancelled or v_old.kind<>'income' or v_old.category is distinct from 'Raccolta fondi' or v_old.financial is true or v_old.amount_cents<>p_amount
   or v_old.account<>v_income.account or v_old.id=v_income.id
   or exists(select 1 from public.association_receipts where movement_id=v_old.id and not cancelled)
  then raise exception 'La precedente entrata non è rettificabile automaticamente' using errcode='AR409'; end if;
 else
  if v_sale.id is not null then raise exception 'Identificativo consegna già usato' using errcode='AR409'; end if;
  select coalesce(sum(quantity),0) into v_sold from public.association_fundraising_sales
   where project=v_stock.project and product=p_product and cancelled_at is null;
  if v_sold+p_quantity>v_stock.total_units then raise exception 'Disponibilità insufficiente' using errcode='AR409'; end if;
 end if;

 if exists(select 1 from public.association_fundraising_sales where movement_id=v_income.id
   and cancelled_at is null and project<>v_stock.project)
 then raise exception 'Ricevuta già collegata a un’altra iniziativa' using errcode='AR409'; end if;
 if exists(select 1 from public.association_fundraising_sales where movement_id=v_income.id
   and product=p_product and cancelled_at is null and id<>p_sale_id)
 then raise exception 'Prodotto già collegato a questa ricevuta' using errcode='AR409'; end if;
 select coalesce(sum(amount_cents),0) into v_allocated
  from public.association_fundraising_sales where movement_id=v_income.id and cancelled_at is null and id<>p_sale_id;
 if v_allocated+p_amount>v_income.amount_cents
 then raise exception 'Importo superiore alla parte disponibile della ricevuta' using errcode='AR409'; end if;

 if p_reconcile then
  v_before:=to_jsonb(v_sale);
  update public.association_fundraising_sales set movement_id=v_income.id,existing_income=true
   where id=v_sale.id returning * into v_sale;
  insert into public.association_audit(entity,entity_id,actor_id,action,reason,before_data,after_data)
   values('association_fundraising_sales',v_sale.id,p_actor,'update',
    'Collegamento a ricevuta esistente; rettifica entrata duplicata',v_before,to_jsonb(v_sale));
  update public.association_movements set cancelled=true,updated_by=p_actor,
   cancellation_reason='Rettifica entrata duplicata: incasso già documentato da ricevuta'
   where id=v_old.id and cancelled=false;
  if not found then raise exception 'Rettifica non riuscita' using errcode='AR409'; end if;
 else
  insert into public.association_fundraising_sales(id,project,product,quantity,amount_cents,
   volunteer,sale_date,account,movement_id,created_by,existing_income)
  values(p_sale_id,v_stock.project,p_product,p_quantity,p_amount,trim(p_volunteer),p_date,
   v_income.account,v_income.id,p_actor,true) returning * into v_sale;
  insert into public.association_audit(entity,entity_id,actor_id,action,reason,after_data)
   values('association_fundraising_sales',v_sale.id,p_actor,'create','Consegna collegata a ricevuta esistente',to_jsonb(v_sale));
 end if;
 return p_sale_id;
end $$;

create or replace function public.association_fundraising_cancel(p_id uuid,p_actor uuid,p_reason text)
returns void language plpgsql set search_path = '' as $$
declare s public.association_fundraising_sales%rowtype;
begin
 if p_actor is null or p_reason is null or length(trim(p_reason)) not between 10 and 500
 then raise exception 'Motivazione obbligatoria' using errcode='AR400'; end if;
 select * into s from public.association_fundraising_sales where id=p_id for update;
 if not found or s.cancelled_at is not null then raise exception 'Consegna già annullata o inesistente' using errcode='AR409'; end if;
 perform 1 from public.association_fundraising_stock where project=s.project and product=s.product for update;
 if not s.existing_income then
  perform set_config('app.fundraising_cancel','yes',true);
  update public.association_movements set cancelled=true,cancellation_reason=trim(p_reason),updated_by=p_actor
   where id=s.movement_id and cancelled=false;
  if not found then raise exception 'Movimento non annullabile' using errcode='AR409'; end if;
  perform set_config('app.fundraising_cancel','',true);
 end if;
 update public.association_fundraising_sales set cancelled_at=now(),cancelled_by=p_actor where id=s.id;
end $$;
-- Una ricevuta usata per lo scarico non può essere annullata lasciando consegne orfane.
create or replace function public.association_fundraising_protect_receipt()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.cancelled and not old.cancelled and exists(
  select 1 from public.association_fundraising_sales
  where movement_id=old.movement_id and existing_income and cancelled_at is null
 ) then
  raise exception 'La ricevuta è collegata a una consegna: gestisci prima il collegamento in Raccolte fondi.' using errcode='AR409';
 end if;
 return new;
end $$;
drop trigger if exists fundraising_existing_receipt_guard on public.association_receipts;
create trigger fundraising_existing_receipt_guard before update of cancelled on public.association_receipts
 for each row execute function public.association_fundraising_protect_receipt();

revoke all on function public.association_fundraising_protect_receipt() from public,anon,authenticated;
revoke all on function public.association_fundraising_use_receipt(uuid,uuid,text,text,integer,bigint,text,date,uuid,boolean) from public,anon,authenticated;
grant execute on function public.association_fundraising_use_receipt(uuid,uuid,text,text,integer,bigint,text,date,uuid,boolean) to service_role;
revoke all on function public.association_fundraising_cancel(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.association_fundraising_cancel(uuid,uuid,text) to service_role;
