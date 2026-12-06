create or replace function public.finance_snapshot(p_zone text)
returns jsonb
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

  return coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) - 'owner')
    from public.finance_records r where r.owner = uid), '[]'::jsonb);
end;
$$;
