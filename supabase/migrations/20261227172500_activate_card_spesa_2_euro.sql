-- Final activation: 2 EUR per number for the Decò card only.
-- Executed after the compatible site and cash/receipt backend were deployed.
-- Safe to reapply: the final DO guard ensures configuration remains consistent.
update public.association_number_campaigns
  set contribution_cents = 200
  where id = 'cesta' and status = 'active' and contribution_cents = 100;

do $$
begin
  if (select contribution_cents from public.association_number_campaigns where id = 'cesta') is distinct from 200 then
    raise exception 'Card spesa unit contribution was not set to 2 EUR';
  end if;
end $$;

-- Historic panettone campaign remains at its original 1 EUR per number.
