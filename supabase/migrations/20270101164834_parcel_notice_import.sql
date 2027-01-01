begin;

create function public.parcel_notice_matches(
  p_owner text, p_merchant text, p_order_number text, p_tracking_number text, p_carrier text
) returns setof public.parcel_packages language sql stable set search_path = '' as $$
  with candidates as (
    select p as package, (p_tracking_number <> '' and
      lower(p.tracking_number) = lower(p_tracking_number)) as exact_tracking
    from public.parcel_packages p
    join public.parcel_orders o on (o.owner_id, o.id) = (p.owner_id, p.order_id)
    where p.owner_id = p_owner and (
      (p_merchant <> '' and p_order_number <> '' and
        lower(o.merchant) = lower(p_merchant) and lower(o.order_number) = lower(p_order_number) and
        (p_tracking_number = '' or p.tracking_number = '' or
          lower(p.tracking_number) = lower(p_tracking_number)))
      or
      (p_carrier <> '' and p_tracking_number <> '' and
        lower(p.carrier) = lower(p_carrier) and lower(p.tracking_number) = lower(p_tracking_number) and
        (p_merchant = '' or lower(o.merchant) = lower(p_merchant)) and
        (p_order_number = '' or o.order_number = '' or lower(o.order_number) = lower(p_order_number)))
    )
  )
  select (c.package).* from candidates c
  where c.exact_tracking or not exists (select 1 from candidates where exact_tracking);
$$;

create function public.parcel_import_notice(
  p_owner text, p_id uuid, p_name text, p_merchant text, p_order_number text,
  p_tracking_number text, p_carrier text, p_state text, p_source text, p_payment text,
  p_if_modified_at timestamptz, p_review_message_id text
) returns void language plpgsql set search_path = '' as $$
declare
  prior_state text;
  resolved_state text := p_state;
  resolved_payment text := p_payment;
  matching_ids uuid[];
  state_order constant text[] := array['preparing', 'transit', 'pickup', 'done'];
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner, 0));
  select array_agg(id) into matching_ids from public.parcel_notice_matches(
    p_owner, p_merchant, p_order_number, p_tracking_number, p_carrier
  );
  if (p_if_modified_at is null and matching_ids is not null) or
    (p_if_modified_at is not null and not coalesce(p_id = any(matching_ids), false)) then
    raise exception using errcode = 'PT409', message = 'Notice match has changed.';
  end if;

  if p_if_modified_at is not null then
    select state into prior_state from public.parcel_packages where owner_id = p_owner and id = p_id;
    if array_position(state_order, prior_state) > array_position(state_order, p_state) then
      resolved_state := prior_state;
    end if;
    if exists (
      select 1 from public.parcel_payments where owner_id = p_owner and package_id = p_id and state = 'paid'
    ) then
      resolved_payment := 'paid';
    end if;
  end if;

  perform public.parcel_save_package(
    p_owner, p_id, p_name, p_merchant, p_order_number, p_tracking_number, p_carrier,
    resolved_state, p_source, resolved_payment, p_if_modified_at, p_review_message_id
  );

  if p_source = 'paste' and prior_state is not null and resolved_state <> prior_state then
    update public.parcel_events set evidence = 'paste' where id = (
      select id from public.parcel_events
      where owner_id = p_owner and package_id = p_id order by id desc limit 1
    );
  end if;
end;
$$;

revoke execute on function public.parcel_notice_matches(text, text, text, text, text),
  public.parcel_import_notice(text, uuid, text, text, text, text, text, text, text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.parcel_notice_matches(text, text, text, text, text),
  public.parcel_import_notice(text, uuid, text, text, text, text, text, text, text, text, timestamptz, text)
  to service_role;

commit;
