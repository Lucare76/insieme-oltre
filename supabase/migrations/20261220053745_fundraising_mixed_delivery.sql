-- Una consegna mista ha due righe di magazzino e un solo movimento contabile.
-- Nessuna riscrittura di incassi o ricevute preesistenti.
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
  if v_sold+v_quantity>s.total_units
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
revoke all on function public.association_fundraising_sell_mixed(uuid,text,integer,integer,bigint,bigint,text,date,text,uuid) from public,anon,authenticated;
grant execute on function public.association_fundraising_sell_mixed(uuid,text,integer,integer,bigint,bigint,text,date,text,uuid) to service_role;

create or replace function public.association_fundraising_cancel(p_id uuid,p_actor uuid,p_reason text)
returns void language plpgsql set search_path = '' as $$
declare s public.association_fundraising_sales%rowtype;
begin
 if p_actor is null or p_reason is null or length(trim(p_reason)) not between 10 and 500
 then raise exception 'Motivazione obbligatoria' using errcode='AR400'; end if;
 select * into s from public.association_fundraising_sales where id=p_id;
 if not found then raise exception 'Consegna inesistente' using errcode='AR409'; end if;
 perform 1 from public.association_fundraising_stock where project=s.project order by product for update;
 select * into s from public.association_fundraising_sales where id=p_id for update;
 if s.cancelled_at is not null then raise exception 'Consegna già annullata' using errcode='AR409'; end if;
 if not s.existing_income then
  perform set_config('app.fundraising_cancel','yes',true);
  update public.association_movements set cancelled=true,cancellation_reason=trim(p_reason),updated_by=p_actor
   where id=s.movement_id and cancelled=false;
  if not found then raise exception 'Movimento non annullabile' using errcode='AR409'; end if;
  update public.association_fundraising_sales set cancelled_at=now(),cancelled_by=p_actor
   where movement_id=s.movement_id and cancelled_at is null and not existing_income;
  perform set_config('app.fundraising_cancel','',true);
 else
  update public.association_fundraising_sales set cancelled_at=now(),cancelled_by=p_actor where id=s.id;
 end if;
end $$;

-- La vecchia rettifica di un solo prodotto non deve spezzare un incasso misto.
create or replace function public.association_fundraising_guard_mixed_link()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.movement_id is distinct from old.movement_id and not old.existing_income and exists(
  select 1 from public.association_fundraising_sales where movement_id=old.movement_id and id<>old.id
   and cancelled_at is null and not existing_income
 ) then raise exception 'La consegna mista ha un unico incasso: emetti la ricevuta collegandola a questa entrata' using errcode='AR409'; end if;
 return new;
end $$;
create trigger fundraising_mixed_link_guard before update of movement_id on public.association_fundraising_sales
 for each row execute function public.association_fundraising_guard_mixed_link();
revoke all on function public.association_fundraising_guard_mixed_link() from public,anon,authenticated;
grant execute on function public.association_fundraising_guard_mixed_link() to service_role;
revoke all on function public.association_fundraising_cancel(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.association_fundraising_cancel(uuid,uuid,text) to service_role;
