create table public.finance_records (
  owner uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('profile', 'category', 'expense', 'goal', 'movement')),
  id text not null check (length(id) between 1 and 80),
  value jsonb,
  version bigint not null default 1 check (version > 0),
  primary key (owner, kind, id)
);

create table public.finance_receipts (
  owner uuid not null references auth.users(id) on delete cascade,
  op_id uuid not null,
  result jsonb not null,
  primary key (owner, op_id)
);

alter table public.finance_records enable row level security;
alter table public.finance_receipts enable row level security;
revoke all on public.finance_records, public.finance_receipts from anon, authenticated, public;

create function public.finance_snapshot(p_zone text)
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
  return coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) - 'owner')
    from public.finance_records r where r.owner = uid), '[]'::jsonb);
end;
$$;

create function public.finance_valid_date(p_date text)
returns boolean language plpgsql immutable set search_path = ''
as $$
begin
  return coalesce(p_date ~ '^\d{4}-\d{2}-\d{2}$' and p_date::date between date '1900-01-01' and date '9998-12-31', false);
exception when invalid_datetime_format or datetime_field_overflow then
  return false;
end;
$$;

create function public.finance_apply(p_op uuid, p_kind text, p_id text, p_base bigint, p_value jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  item public.finance_records%rowtype;
  result jsonb;
  amount_key text;
  reference_kind text;
  reference_id text;
  valid boolean := true;
begin
  if uid is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  if p_op is null or p_base is null or p_base < 0 or p_id is null or p_kind is null
    or length(p_id) not between 1 and 80 or p_kind not in ('category', 'expense', 'goal', 'movement') then
    raise exception 'Operação inválida' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select r.result into result from public.finance_receipts r where r.owner = uid and r.op_id = p_op;
  if found then return result; end if;

  select * into item from public.finance_records r where r.owner = uid and r.kind = p_kind and r.id = p_id;
  if coalesce(item.version, 0) <> p_base or (item.version is not null and item.value is null) then
    result := pg_catalog.jsonb_build_object('status', 'conflict', 'row',
      case when item.version is not null then pg_catalog.to_jsonb(item) - 'owner' end);
  else
    if p_value = 'null'::jsonb then p_value := null; end if;
    if p_value is null then
      valid := p_kind in ('expense', 'movement');
    elsif pg_catalog.jsonb_typeof(p_value) <> 'object' then
      valid := false;
    else
      case p_kind
        when 'category' then
          valid := pg_catalog.jsonb_typeof(p_value->'name') = 'string' and length(btrim(p_value->>'name')) between 1 and 40
            and pg_catalog.jsonb_typeof(p_value->'archived') = 'boolean';
        when 'expense' then
          amount_key := 'amount';
          reference_kind := 'category';
          reference_id := p_value->>'categoryId';
          valid := public.finance_valid_date(p_value->>'date')
            and pg_catalog.jsonb_typeof(p_value->'note') = 'string' and length(p_value->>'note') <= 240;
        when 'goal' then
          amount_key := 'target';
          valid := pg_catalog.jsonb_typeof(p_value->'name') = 'string' and length(btrim(p_value->>'name')) between 1 and 60
            and (p_value->'deadline' = 'null'::jsonb or public.finance_valid_date(p_value->>'deadline'));
        when 'movement' then
          amount_key := 'amount';
          reference_kind := 'goal';
          reference_id := p_value->>'goalId';
          valid := public.finance_valid_date(p_value->>'date') and (p_value->>'direction') in ('deposit', 'withdrawal');
      end case;
      if amount_key is not null then
        valid := valid and pg_catalog.jsonb_typeof(p_value->amount_key) = 'number'
          and (p_value->>amount_key) ~ '^[1-9][0-9]{0,10}$';
      end if;
      if reference_kind is not null then
        valid := valid and exists (select 1 from public.finance_records r where r.owner = uid
          and r.kind = reference_kind and r.id = reference_id and r.value is not null);
      end if;
    end if;

    if valid is not true then
      result := pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'Dados inválidos ou referência indisponível',
        'row', case when item.version is not null then pg_catalog.to_jsonb(item) - 'owner' end);
    else
      insert into public.finance_records (owner, kind, id, value)
        values (uid, p_kind, p_id, p_value)
        on conflict (owner, kind, id) do update
          set value = excluded.value, version = public.finance_records.version + 1
        returning * into item;
      result := pg_catalog.jsonb_build_object('status', 'ok', 'row', pg_catalog.to_jsonb(item) - 'owner');
    end if;
  end if;
  insert into public.finance_receipts (owner, op_id, result) values (uid, p_op, result);
  return result;
end;
$$;

revoke execute on function public.finance_valid_date(text) from public, anon, authenticated;
revoke execute on function public.finance_snapshot(text) from public, anon, authenticated;
revoke execute on function public.finance_apply(uuid, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.finance_snapshot(text) to authenticated;
grant execute on function public.finance_apply(uuid, text, text, bigint, jsonb) to authenticated;
