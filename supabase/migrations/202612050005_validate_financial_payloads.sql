-- Keep the existing implementation and receipts while narrowing the public input contract.
begin;

create schema if not exists clareza_private;
revoke all on schema clareza_private from public, anon, authenticated;

alter function public.finance_apply(uuid, text, text, bigint, jsonb) set schema clareza_private;
revoke all on function clareza_private.finance_apply(uuid, text, text, bigint, jsonb) from public, anon, authenticated;

create function public.finance_apply(p_op uuid, p_kind text, p_id text, p_base bigint, p_value jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  allowed text[];
begin
  if auth.uid() is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  if p_value is not null and p_value <> 'null'::jsonb then
    allowed := case p_kind
      when 'category' then array['name', 'archived']
      when 'payment' then array['name', 'holder', 'model', 'type', 'color', 'archived']
      when 'debt' then array['kind', 'name', 'creditor', 'total', 'monthly', 'count', 'firstDue']
      when 'debtPayment' then array['debtId', 'installment', 'paidOn', 'debtVersion']
      when 'expense' then array['amount', 'date', 'categoryId', 'note', 'paymentId', 'paymentType']
      when 'goal' then array['name', 'target', 'deadline']
      when 'movement' then array['goalId', 'amount', 'direction', 'date']
    end;

    if pg_catalog.pg_column_size(p_value) > 4096
      or pg_catalog.jsonb_typeof(p_value) <> 'object' or allowed is null then
      -- The old function records an ordinary validation conflict for a non-object value.
      p_value := 'false'::jsonb;
    elsif p_value - allowed <> '{}'::jsonb
      or (p_kind = 'expense' and (
        pg_catalog.jsonb_typeof(p_value->'categoryId') is distinct from 'string'
        or pg_catalog.jsonb_typeof(p_value->'date') is distinct from 'string'
        or (p_value->>'paymentType' is not null and
          (p_value->>'paymentType') not in ('pix', 'transfer', 'cash', 'boleto', 'digitalWallet', 'credit', 'debit'))
      ))
      or (p_kind = 'movement' and (
        pg_catalog.jsonb_typeof(p_value->'goalId') is distinct from 'string'
        or pg_catalog.jsonb_typeof(p_value->'date') is distinct from 'string'
      )) then
      p_value := 'false'::jsonb;
    end if;
  end if;
  return clareza_private.finance_apply(p_op, p_kind, p_id, p_base, p_value);
end;
$$;

revoke all on function public.finance_apply(uuid, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.finance_apply(uuid, text, text, bigint, jsonb) to authenticated;
commit;
