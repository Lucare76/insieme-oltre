-- Rettifiche fisiche, indipendenti da incassi, ricevute e consegne.
alter table public.association_fundraising_stock
 add column inventory_adjustment_units integer not null default 0
 check (inventory_adjustment_units between -1000000 and 1000000);

create table public.association_fundraising_inventory_adjustments (
 id uuid primary key,
 project text not null,
 product text not null,
 before_units integer not null check (before_units >= 0),
 counted_units integer not null check (counted_units between 0 and 1000000),
 delta_units integer generated always as (counted_units-before_units) stored,
 reason text not null check (length(trim(reason)) between 10 and 500),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key (project,product) references public.association_fundraising_stock(project,product)
);
alter table public.association_fundraising_inventory_adjustments enable row level security;
revoke all on public.association_fundraising_inventory_adjustments from public,anon,authenticated;
grant select,insert on public.association_fundraising_inventory_adjustments to service_role;
create index fundraising_adjustment_project_idx on public.association_fundraising_inventory_adjustments(project,created_at desc);

create or replace function public.association_fundraising_reconcile_stock(
 p_id uuid,p_project text,p_product text,p_expected_available integer,p_counted integer,p_reason text,p_actor uuid
) returns uuid language plpgsql set search_path='' as $$
declare s public.association_fundraising_stock%rowtype;
 a public.association_fundraising_inventory_adjustments%rowtype;
 used_units bigint; available bigint; revised bigint;
begin
 if p_id is null or p_actor is null or p_project is null or length(trim(p_project)) not between 1 and 120
 or p_product is null or p_product not in ('panettone','candela')
 or p_expected_available is null or p_expected_available < 0
 or p_counted is null or p_counted not between 0 and 1000000
 or p_reason is null or length(trim(p_reason)) not between 10 and 500
 then raise exception 'Dati della rettifica non validi' using errcode='AR400'; end if;
 select * into s from public.association_fundraising_stock
 where project=trim(p_project) and product=p_product for update;
 if not found then raise exception 'Imposta prima la disponibilità' using errcode='AR409'; end if;
 select * into a from public.association_fundraising_inventory_adjustments where id=p_id;
 if found then
  if a.project<>s.project or a.product<>p_product or a.before_units<>p_expected_available
   or a.counted_units<>p_counted or a.reason<>trim(p_reason) or a.created_by<>p_actor
  then raise exception 'Richiesta già utilizzata con dati diversi' using errcode='AR409'; end if;
  return a.id;
 end if;
 select coalesce(sum(quantity),0) into used_units from public.association_fundraising_sales
 where project=s.project and product=s.product and cancelled_at is null;
 available:=s.total_units+s.inventory_adjustment_units-used_units;
 if available<>p_expected_available then
  raise exception 'Giacenza modificata: aggiorna la pagina e ricontrolla' using errcode='AR409';
 end if;
 if available=p_counted then return null; end if;
 revised:=s.inventory_adjustment_units+p_counted-available;
 if revised not between -1000000 and 1000000 then
  raise exception 'Rettifica fuori limite' using errcode='AR400';
 end if;
 insert into public.association_fundraising_inventory_adjustments(id,project,product,before_units,counted_units,reason,created_by)
 values(p_id,s.project,s.product,p_expected_available,p_counted,trim(p_reason),p_actor);
 update public.association_fundraising_stock set inventory_adjustment_units=revised::integer,updated_at=now()
 where project=s.project and product=s.product;
 return p_id;
end $$;
revoke all on function public.association_fundraising_reconcile_stock(uuid,text,text,integer,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.association_fundraising_reconcile_stock(uuid,text,text,integer,integer,text,uuid) to service_role;

-- Le operazioni esistenti devono rispettare anche le rettifiche.
create or replace function public.association_fundraising_stock_set(
 p_project text, p_product text, p_units integer, p_actor uuid
) returns void language plpgsql set search_path = '' as $$
declare used_units bigint; adjustment integer;
begin
 if p_project is null or length(trim(p_project)) not between 1 and 120
 or p_product not in ('panettone','candela')
 or p_units is null or p_units not between 0 and 1000000 then
  raise exception 'stock non valido';
 end if;
 if p_actor is null then raise exception 'utente non valido'; end if;
 insert into public.association_fundraising_stock(project,product,total_units,min_price_cents)
 values(trim(p_project),p_product,0,case when p_product='panettone' then 2000 else 500 end)
 on conflict (project,product) do nothing;
 select inventory_adjustment_units into adjustment from public.association_fundraising_stock where project=trim(p_project) and product=p_product for update;
 select coalesce(sum(quantity),0) into used_units from public.association_fundraising_sales
 where project=trim(p_project) and product=p_product and cancelled_at is null;
 if p_units + adjustment < used_units then raise exception 'stock inferiore ai prodotti gia consegnati'; end if;
 update public.association_fundraising_stock set total_units=p_units, updated_at=now()
 where project=trim(p_project) and product=p_product;
end $$;

create or replace function public.association_fundraising_sell(
 p_project text, p_product text, p_quantity integer, p_amount bigint,
 p_volunteer text, p_date date, p_account text, p_actor uuid
) returns uuid language plpgsql set search_path = '' as $$
declare s public.association_fundraising_stock; sold bigint; m_id uuid; sale_id uuid;
begin
 if p_project is null or length(trim(p_project)) not between 1 and 120
 or p_product not in ('panettone','candela')
 or p_quantity is null or p_quantity not between 1 and 10000
 or p_amount is null or p_amount <= 0 or p_amount > 9999999999
 or p_volunteer is null or length(trim(p_volunteer)) not between 1 and 120
 or p_account not in ('cash','bank')
 or p_date is null or p_date not between date '2000-01-01' and date '2199-12-31'
 then raise exception 'dati consegna non validi'; end if;
 if p_actor is null then raise exception 'utente non valido'; end if;
 select * into s from public.association_fundraising_stock
 where project=trim(p_project) and product=p_product for update;
 if not found then raise exception 'impostare prima la disponibilita'; end if;
 if p_amount < p_quantity::bigint * s.min_price_cents then raise exception 'importo inferiore al contributo minimo'; end if;
 select coalesce(sum(quantity),0) into sold from public.association_fundraising_sales
 where project=s.project and product=s.product and cancelled_at is null;
 if sold + p_quantity > s.total_units + s.inventory_adjustment_units then raise exception 'disponibilita insufficiente'; end if;
 insert into public.association_movements(date,kind,amount_cents,account,category,project,description,private_note,created_by,updated_by)
 values(p_date,'income',p_amount,p_account,'Raccolta fondi',s.project,
   'Contributi per '||p_quantity::text||' '||case when p_product='panettone' then 'panettoni solidali' else 'candele solidali' end,
   'Volontario: '||trim(p_volunteer),p_actor,p_actor)
 returning id into m_id;
 insert into public.association_fundraising_sales(project,product,quantity,amount_cents,volunteer,sale_date,account,movement_id,created_by)
 values(s.project,s.product,p_quantity,p_amount,trim(p_volunteer),p_date,p_account,m_id,p_actor)
 returning id into sale_id;
 return sale_id;
end $$;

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
  if v_sold+p_quantity>v_stock.total_units+v_stock.inventory_adjustment_units then raise exception 'Disponibilità insufficiente' using errcode='AR409'; end if;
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

create or replace function public.association_fundraising_sell_mixed(
 p_id uuid,p_project text,p_panettoni integer,p_candele integer,
 p_panettone_amount bigint,p_candela_amount bigint,p_volunteer text,
 p_date date,p_account text,p_actor uuid
) returns uuid language plpgsql set search_path = '' as $$
declare
 s public.association_fundraising_stock%rowtype;
 m public.association_movements%rowtype;
 v_sold bigint; v_quantity integer; v_amount bigint; v_description text; v_sale uuid;
begin
 if p_id is null or p_actor is null or p_project is null or length(trim(p_project)) not between 1 and 120
 or p_panettoni is null or p_panettoni not between 1 and 10000
 or p_candele is null or p_candele not between 1 and 10000
 or p_panettone_amount is null or p_panettone_amount not between 1 and 9999999999
 or p_candela_amount is null or p_candela_amount not between 1 and 9999999999
 or p_panettone_amount+p_candela_amount>9999999999
 or p_volunteer is null or length(trim(p_volunteer)) not between 1 and 120
 or p_date is null or p_date not between date '2000-01-01' and date '2199-12-31'
 or p_account is null or p_account not in ('cash','bank')
 then raise exception 'Dati della consegna mista non validi' using errcode='AR400'; end if;
 -- Ordine stabile, condiviso con l’annullamento: nessun salvataggio parziale.
 perform 1 from public.association_fundraising_stock
  where project=trim(p_project) order by product for update;
 if (select count(*) from public.association_fundraising_stock where project=trim(p_project))<>2
 then raise exception 'Imposta prima la disponibilità di panettoni e candele' using errcode='AR409'; end if;
 select * into m from public.association_movements where id=p_id;
 if found then
  if m.cancelled or m.created_by<>p_actor or m.kind<>'income' or m.category<>'Raccolta fondi'
   or m.project<>trim(p_project) or m.date<>p_date or m.account<>p_account
   or m.amount_cents<>p_panettone_amount+p_candela_amount
   or (select count(*) from public.association_fundraising_sales where movement_id=p_id and cancelled_at is null)<>2
   or not exists(select 1 from public.association_fundraising_sales where movement_id=p_id and product='panettone'
     and quantity=p_panettoni and amount_cents=p_panettone_amount and volunteer=trim(p_volunteer) and not existing_income and cancelled_at is null)
   or not exists(select 1 from public.association_fundraising_sales where movement_id=p_id and product='candela'
     and quantity=p_candele and amount_cents=p_candela_amount and volunteer=trim(p_volunteer) and not existing_income and cancelled_at is null)
  then raise exception 'Richiesta già utilizzata con dati diversi: aggiorna le consegne' using errcode='AR409'; end if;
  return m.id;
 end if;
 for s in select * from public.association_fundraising_stock where project=trim(p_project) order by product loop
  v_quantity:=case when s.product='panettone' then p_panettoni else p_candele end;
  v_amount:=case when s.product='panettone' then p_panettone_amount else p_candela_amount end;
  if v_amount<v_quantity::bigint*s.min_price_cents
  then raise exception 'Importo inferiore al contributo minimo' using errcode='AR400'; end if;
  select coalesce(sum(quantity),0) into v_sold from public.association_fundraising_sales
   where project=s.project and product=s.product and cancelled_at is null;
  if v_sold+v_quantity>s.total_units+s.inventory_adjustment_units
  then raise exception 'Disponibilità insufficiente per %',s.product using errcode='AR409'; end if;
 end loop;
 v_description:=p_panettoni::text||case when p_panettoni=1 then ' panettone solidale' else ' panettoni solidali' end
  ||' + '||p_candele::text||case when p_candele=1 then ' candela solidale' else ' candele solidali' end;
 insert into public.association_movements(id,date,kind,amount_cents,account,category,project,description,private_note,created_by,updated_by)
 values(p_id,p_date,'income',p_panettone_amount+p_candela_amount,p_account,'Raccolta fondi',trim(p_project),v_description,
  'Volontario: '||trim(p_volunteer),p_actor,p_actor);
 for s in select * from public.association_fundraising_stock where project=trim(p_project) order by product loop
  v_quantity:=case when s.product='panettone' then p_panettoni else p_candele end;
  v_amount:=case when s.product='panettone' then p_panettone_amount else p_candela_amount end;
  insert into public.association_fundraising_sales(project,product,quantity,amount_cents,volunteer,sale_date,account,movement_id,created_by)
  values(s.project,s.product,v_quantity,v_amount,trim(p_volunteer),p_date,p_account,p_id,p_actor) returning id into v_sale;
  insert into public.association_audit(entity,entity_id,actor_id,action,reason,after_data)
  select 'association_fundraising_sales',id,p_actor,'create','Consegna mista con unico incasso',to_jsonb(sale)
   from public.association_fundraising_sales sale where id=v_sale;
 end loop;
 return p_id;
end $$;
