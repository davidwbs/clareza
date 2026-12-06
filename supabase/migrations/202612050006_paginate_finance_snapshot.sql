-- Reuse the same defaults for old clients and for bounded synchronization pages.
create function clareza_private.seed_finance_account(p_zone text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  zone text := 'America/Sao_Paulo';
begin
  if uid is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  if not exists (select 1 from public.finance_records where owner = uid and kind = 'profile' and id = 'default') then
    if exists (select 1 from pg_catalog.pg_timezone_names where name = p_zone) then zone := p_zone; end if;
    insert into public.finance_records (owner, kind, id, value) values
      (uid, 'profile', 'default', pg_catalog.jsonb_build_object('zone', zone)),
      (uid, 'category', 'alimentacao', '{"name":"Alimentação","archived":false}'),
      (uid, 'category', 'moradia', '{"name":"Moradia","archived":false}'),
      (uid, 'category', 'transporte', '{"name":"Transporte","archived":false}'),
      (uid, 'category', 'lazer', '{"name":"Lazer","archived":false}'),
      (uid, 'category', 'saude', '{"name":"Saúde","archived":false}'),
      (uid, 'category', 'outros', '{"name":"Outros","archived":false}');
  end if;

  insert into public.finance_records (owner, kind, id, value)
  select uid, 'payment', seed.id, pg_catalog.jsonb_build_object(
    'name', seed.name, 'type', seed.type, 'color', seed.color, 'holder', '', 'archived', false)
  from (values
    ('common-pix', 'Pix', 'pix', 'pine'),
    ('common-transfer', 'Transferência', 'transfer', 'blue'),
    ('common-cash', 'Dinheiro', 'cash', 'graphite'),
    ('common-boleto', 'Boleto', 'other', 'amber'),
    ('common-digital-wallet', 'Carteira digital', 'other', 'violet')
  ) as seed(id, name, type, color)
  where not exists (
    select 1 from public.finance_records existing
    where existing.owner = uid and existing.kind = 'payment' and existing.value->>'type' = seed.type
      and (seed.type <> 'other' or lower(btrim(existing.value->>'name')) = lower(seed.name))
  )
  on conflict (owner, kind, id) do nothing;

  return uid;
end;
$$;

revoke all on function clareza_private.seed_finance_account(text) from public, anon, authenticated;

create or replace function public.finance_snapshot(p_zone text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := clareza_private.seed_finance_account(p_zone);
begin
  return coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) - 'owner')
    from public.finance_records r where r.owner = uid), '[]'::jsonb);
end;
$$;

create function public.finance_snapshot_page(p_zone text, p_after_kind text, p_after_id text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  if (p_after_kind is null) <> (p_after_id is null)
    or (p_after_id is not null and length(p_after_id) not between 1 and 80)
    or (p_after_kind is not null and p_after_kind not in
      ('profile', 'category', 'expense', 'goal', 'movement', 'payment', 'debt', 'debtPayment')) then
    raise exception 'Cursor inválido' using errcode = '22023';
  end if;
  if p_after_kind is null then
    uid := clareza_private.seed_finance_account(p_zone);
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(page) order by page.kind, page.id)
    from (
      select r.kind, r.id, r.value, r.version
      from public.finance_records r
      where r.owner = uid and (p_after_kind is null or (r.kind, r.id) > (p_after_kind, p_after_id))
      order by r.kind, r.id limit 500
    ) page
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.finance_snapshot_page(text, text, text) from public, anon, authenticated;
grant execute on function public.finance_snapshot_page(text, text, text) to authenticated;
