CREATE OR REPLACE FUNCTION public.association_cancel_membership_fee_with_receipt(
 p_movement uuid, p_version integer, p_actor uuid, p_reason text, p_confirm_receipt boolean
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_movement public.association_movements;
 v_fee public.association_membership_fees;
 v_after public.association_membership_fees;
BEGIN
 IF p_confirm_receipt IS DISTINCT FROM true OR p_movement IS NULL OR p_actor IS NULL OR p_version IS NULL OR
    p_reason IS NULL OR length(trim(p_reason)) NOT BETWEEN 10 AND 500 THEN
   RAISE EXCEPTION 'dati di rettifica non validi' USING errcode='22023';
 END IF;
 SELECT * INTO v_fee FROM public.association_membership_fees WHERE movement_id=p_movement;
 IF NOT FOUND THEN RAISE EXCEPTION 'quota non trovata' USING errcode='40001'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('membership:' || v_fee.id::text,0));
 SELECT * INTO v_movement FROM public.association_movements
   WHERE id=p_movement FOR UPDATE;
 IF NOT FOUND OR v_movement.cancelled OR v_movement.version<>p_version
 THEN RAISE EXCEPTION 'movimento gia annullato o modificato, aggiorna l elenco'
   USING errcode='40001'; END IF;
 SELECT * INTO v_fee FROM public.association_membership_fees
   WHERE movement_id=p_movement FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'nessuna quota collegata al movimento' USING errcode='22023'; END IF;
 IF v_fee.cancelled THEN RAISE EXCEPTION 'quota associativa gia annullata'
   USING errcode='40001'; END IF;
 -- Se l'email e' stata tentata o la ricevuta contabile e' gia' emessa,
 -- serve un'operazione manuale separata per non perdere la tracciabilita'.
 IF EXISTS (SELECT 1 FROM public.association_membership_receipt_deliveries
            WHERE fee_id=v_fee.id AND status IN ('sending','unknown'))
 OR EXISTS (SELECT 1 FROM public.association_receipt_resend_attempts
            WHERE source='membership' AND source_id=v_fee.id AND status IN ('sending','unknown')) THEN
   RAISE EXCEPTION 'invio o reinvio in corso o incerto: verificare prima della rettifica'
    USING errcode='40001';
 END IF;
 IF EXISTS (SELECT 1 FROM public.association_receipts
            WHERE movement_id=p_movement AND NOT cancelled) THEN
   RAISE EXCEPTION 'annulla prima la ricevuta contabile collegata'
    USING errcode='40001';
 END IF;

 UPDATE public.association_membership_fees SET cancelled=true,
  cancellation_reason=trim(p_reason),cancelled_by=p_actor,cancelled_at=now()
  WHERE id=v_fee.id RETURNING * INTO v_after;
 UPDATE public.association_movements SET cancelled=true,
  cancellation_reason=trim(p_reason),updated_by=p_actor
  WHERE id=p_movement;
 INSERT INTO public.association_audit(entity,entity_id,actor_id,action,reason,before_data,after_data)
 VALUES('association_membership_fees',v_fee.id,p_actor,'cancel',
   trim(p_reason),to_jsonb(v_fee),to_jsonb(v_after));
 RETURN v_fee.id;
END $$;
REVOKE ALL ON FUNCTION public.association_cancel_membership_fee_with_receipt(uuid,integer,uuid,text,boolean)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.association_cancel_membership_fee_with_receipt(uuid,integer,uuid,text,boolean) TO service_role;

