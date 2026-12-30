-- Il primo anno associativo (2026/27) termina il 31 dicembre 2027.
-- La chiave 2026 e le ricevute/movimenti storici restano immutati.
-- Se nel frattempo fosse stata creata una quota 2027, fermare la migrazione:
-- occorre verificare eventuali duplicazioni prima di modificare i dati.
ALTER TABLE public.association_membership_fees ADD CONSTRAINT association_membership_fee_period_key CHECK (fee_year <> 2027);
ALTER TABLE public.association_fee_reminder_settings
 DROP CONSTRAINT association_fee_reminder_due_year;
ALTER TABLE public.association_fee_reminder_settings
 ADD CONSTRAINT association_fee_reminder_due_year CHECK (
 (fee_year=2026 AND due_on BETWEEN DATE '2026-10-17' AND DATE '2027-12-31')
 OR (fee_year<>2026 AND fee_year<>2027 AND extract(year FROM due_on)::integer=fee_year)
);

-- Solo il promemoria già impostato a fine 2026, solo se non elaborato.
-- Non attivare nuovi promemoria e lasciare intatti gli eventuali invii storici.
UPDATE public.association_fee_reminder_settings s
 SET due_on=DATE '2027-12-31',updated_at=now()
 WHERE s.fee_year=2026 AND s.due_on=DATE '2026-12-31'
 AND NOT EXISTS (SELECT 1 FROM public.association_fee_reminder_deliveries d WHERE d.fee_year=s.fee_year);

CREATE OR REPLACE FUNCTION public.association_record_membership_fee(
 p_person uuid, p_year integer, p_cents bigint, p_paid_on date, p_account text, p_actor uuid
) RETURNS uuid
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE v_person public.association_register_people; v_movement uuid; v_fee uuid;
BEGIN
 -- Compatibilità con eventuali client precedenti: 2027 e 2026 sono lo stesso periodo.
 IF p_year=2027 THEN p_year:=2026; END IF;
 SELECT * INTO v_person FROM public.association_register_people
  WHERE id=p_person AND register_kind='soci';
 IF NOT FOUND OR (v_person.ended_on IS NOT NULL AND v_person.ended_on<p_paid_on) THEN
  RAISE EXCEPTION 'socio non attivo alla data del pagamento'; END IF;
 IF (CASE WHEN p_year=2026 THEN 2027 ELSE p_year END)<extract(year FROM v_person.admitted_on)::integer
    OR p_year>extract(year FROM current_date)::integer+1
    OR p_year IS NULL OR p_year<2020 OR p_cents IS NULL OR p_cents<=0 OR p_cents>100000000
    OR p_paid_on IS NULL OR p_paid_on>current_date OR p_paid_on<v_person.admitted_on
    OR p_account NOT IN ('bank','cash') OR p_actor IS NULL THEN
  RAISE EXCEPTION 'dati della quota associativa non validi'; END IF;
 IF EXISTS(SELECT 1 FROM public.association_membership_fees
   WHERE person_id=p_person AND fee_year=p_year AND NOT cancelled) THEN
  RAISE EXCEPTION 'quota associativa gia registrata per questo anno' USING errcode='23505';
 END IF;
 INSERT INTO public.association_movements(date,kind,amount_cents,account,category,project,description,private_note,created_by,updated_by)
 VALUES(p_paid_on,'income',p_cents,p_account,'Quote associative','',
  'Quota associativa '||(CASE WHEN p_year=2026 THEN '2026/27' ELSE p_year::text END)||' - '||v_person.full_name,'',p_actor,p_actor)
 RETURNING id INTO v_movement;
 INSERT INTO public.association_membership_fees(person_id,fee_year,movement_id,amount_cents,paid_on,payment_account,created_by)
 VALUES(p_person,p_year,v_movement,p_cents,p_paid_on,p_account,p_actor)
 RETURNING id INTO v_fee;
 RETURN v_fee;
END $$;
REVOKE ALL ON FUNCTION public.association_record_membership_fee(uuid,integer,bigint,date,text,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.association_record_membership_fee(uuid,integer,bigint,date,text,uuid)
 TO service_role;
