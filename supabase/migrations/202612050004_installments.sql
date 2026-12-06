alter table public.finance_records drop constraint finance_records_kind_check;
alter table public.finance_records add constraint finance_records_kind_check
  check (kind in ('profile', 'category', 'expense', 'goal', 'movement', 'payment', 'debt', 'debtPayment'));

-- Keep the existing RPC contract and store schedules and installment acknowledgements.
create or replace function public.finance_apply(p_op uuid, p_kind text, p_id text, p_base bigint, p_value jsonb)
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
    or length(p_id) not between 1 and 80 or p_kind not in ('category', 'expense', 'goal', 'movement', 'payment', 'debt', 'debtPayment') then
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
        when 'payment' then
          valid := pg_catalog.jsonb_typeof(p_value->'name') = 'string' and length(btrim(p_value->>'name')) between 1 and 40
            and pg_catalog.jsonb_typeof(p_value->'holder') = 'string' and length(p_value->>'holder') <= 60
            and (not (p_value ? 'model') or (pg_catalog.jsonb_typeof(p_value->'model') = 'string' and length(p_value->>'model') <= 32))
            and pg_catalog.jsonb_typeof(p_value->'archived') = 'boolean'
            and (p_value->>'type') in ('credit', 'debit', 'pix', 'transfer', 'cash', 'other')
            and (p_value->>'color') in ('violet', 'amber', 'blue', 'pine', 'graphite', 'rose');
        when 'debt' then
          valid := pg_catalog.jsonb_typeof(p_value->'name') = 'string' and length(btrim(p_value->>'name')) between 1 and 60
            and pg_catalog.jsonb_typeof(p_value->'creditor') = 'string' and length(p_value->>'creditor') <= 60
            and p_value->>'kind' in ('loan', 'purchase')
            and pg_catalog.jsonb_typeof(p_value->'count') = 'number' and (p_value->>'count') ~ '^[1-9][0-9]{0,2}$'
            and pg_catalog.jsonb_typeof(p_value->'monthly') = 'number' and (p_value->>'monthly') ~ '^[1-9][0-9]{0,10}$'
            and pg_catalog.jsonb_typeof(p_value->'total') = 'number' and (p_value->>'total') ~ '^[1-9][0-9]{0,10}$'
            and public.finance_valid_date(p_value->>'firstDue');
          if valid is true then
            valid := (p_value->>'count')::int <= 360
              and (p_value->>'total')::bigint > (p_value->>'monthly')::bigint * ((p_value->>'count')::int - 1)
              and (p_value->>'firstDue')::date + pg_catalog.make_interval(months => (p_value->>'count')::int - 1) < date '9999-01-01';
          end if;
          if valid is true and item.version is not null then
            valid := item.value->>'kind' = p_value->>'kind';
            if (item.value - 'name' - 'creditor') is distinct from (p_value - 'name' - 'creditor') then
              valid := valid and not exists (
                select 1 from public.finance_records r where r.owner = uid and r.kind = 'debtPayment'
                  and r.value->>'debtId' = p_id and r.value->>'paidOn' is not null
              );
            end if;
          end if;
        when 'debtPayment' then
          valid := pg_catalog.jsonb_typeof(p_value->'debtId') = 'string' and length(p_value->>'debtId') > 0
            and pg_catalog.jsonb_typeof(p_value->'installment') = 'number' and (p_value->>'installment') ~ '^[1-9][0-9]{0,2}$'
            and pg_catalog.jsonb_typeof(p_value->'debtVersion') = 'number' and (p_value->>'debtVersion') ~ '^[1-9][0-9]{0,14}$'
            and (p_value->'paidOn' = 'null'::jsonb or public.finance_valid_date(p_value->>'paidOn'))
            and p_id = (p_value->>'debtId') || ':' || (p_value->>'installment');
          if valid is true then
            valid := exists (select 1 from public.finance_records r
              where r.owner = uid and r.kind = 'debt' and r.id = (p_value->>'debtId') and r.value is not null
                and r.version = (p_value->>'debtVersion')::bigint
                and (p_value->>'installment')::int <= (r.value->>'count')::int);
          end if;
        when 'expense' then
          amount_key := 'amount';
          reference_kind := 'category';
          reference_id := p_value->>'categoryId';
          valid := public.finance_valid_date(p_value->>'date')
            and pg_catalog.jsonb_typeof(p_value->'note') = 'string' and length(p_value->>'note') <= 240;
          if p_value->>'paymentId' is not null then
            valid := valid and pg_catalog.jsonb_typeof(p_value->'paymentId') = 'string' and exists (
              select 1 from public.finance_records r where r.owner = uid and r.kind = 'payment'
                and r.id = (p_value->>'paymentId') and r.value is not null
            );
          end if;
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
