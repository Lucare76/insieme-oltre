-- Prova degli auguri autorizzata esclusivamente per Luca. Nessun accesso alla rubrica.
create table public.association_christmas_test_deliveries (
 id uuid primary key default gen_random_uuid(),
 campaign text not null unique check(campaign='natale-2026-test-v1'),
 recipient_email text not null check(recipient_email='luca_renna@hotmail.com'),
 status text not null default 'queued' check(status in ('queued','sending','accepted','failed','unknown')),
 capability_hash text unique check(capability_hash ~ '^[0-9a-f]{64}$'),
 capability_expires_at timestamptz,
 requested_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), attempted_at timestamptz, completed_at timestamptz,
 provider_message_id text,
 constraint christmas_capability_expiry check(
  (capability_hash is null and capability_expires_at is null) or
  (capability_hash is not null and capability_expires_at is not null))
);
alter table public.association_christmas_test_deliveries enable row level security;
revoke all on public.association_christmas_test_deliveries from public,anon,authenticated;
grant select,insert,update on public.association_christmas_test_deliveries to service_role;
