begin;

create table public.parcel_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  merchant text not null check (char_length(merchant) between 1 and 60),
  order_number text not null default '' check (char_length(order_number) <= 70),
  unique (owner_id, id)
);

create unique index parcel_orders_reference
  on public.parcel_orders (owner_id, lower(merchant), lower(order_number))
  where order_number <> '';

create table public.parcel_packages (
  id uuid not null,
  owner_id text not null,
  order_id uuid not null,
  name text not null check (char_length(name) between 1 and 100),
  tracking_number text not null default '' check (char_length(tracking_number) <= 70),
  carrier text not null default '' check (char_length(carrier) <= 80),
  state text not null check (state in ('preparing', 'transit', 'pickup', 'done')),
  source text not null check (source in ('manual', 'paste', 'gmail')),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id),
  foreign key (owner_id, order_id) references public.parcel_orders (owner_id, id)
);

create index parcel_packages_owner_updated on public.parcel_packages (owner_id, updated_at desc);

create table public.parcel_payments (
  owner_id text not null,
  package_id uuid not null,
  method text not null check (method in ('unknown', 'cod')),
  state text not null check (state in ('unknown', 'paid', 'due')),
  primary key (owner_id, package_id),
  foreign key (owner_id, package_id) references public.parcel_packages (owner_id, id) on delete cascade
);

create table public.parcel_events (
  id bigint generated always as identity primary key,
  owner_id text not null,
  package_id uuid not null,
  state text not null check (state in ('preparing', 'transit', 'pickup', 'done')),
  evidence text not null check (evidence in ('manual', 'paste', 'gmail')),
  happened_at timestamptz not null default now(),
  foreign key (owner_id, package_id) references public.parcel_packages (owner_id, id) on delete cascade
);

create index parcel_events_package on public.parcel_events (owner_id, package_id, id desc);

create table public.parcel_gmail_connections (
  owner_id text primary key,
  connection_id uuid not null unique default gen_random_uuid(),
  encrypted_refresh_token text not null,
  history_id text,
  status text not null default 'connected' check (status in ('connected', 'reauthorize')),
  last_synced_at timestamptz,
  last_attempted_at timestamptz,
  lease_until timestamptz,
  lease_id uuid,
  unique (owner_id, connection_id)
);

create table public.parcel_gmail_oauth_states (
  digest text primary key,
  owner_id text not null,
  expires_at timestamptz not null
);

create table public.parcel_gmail_review (
  owner_id text not null,
  connection_id uuid not null,
  message_id text not null,
  merchant text not null,
  order_number text not null,
  tracking_number text not null,
  name text not null,
  carrier text not null,
  suggested_state text not null check (suggested_state in ('preparing', 'transit', 'pickup', 'done')),
  received_at timestamptz not null,
  review_status text not null default 'pending' check (review_status in ('pending', 'handled')),
  primary key (connection_id, message_id),
  foreign key (owner_id, connection_id) references public.parcel_gmail_connections (owner_id, connection_id) on delete cascade
);

alter table public.parcel_orders enable row level security;
alter table public.parcel_packages enable row level security;
alter table public.parcel_payments enable row level security;
alter table public.parcel_events enable row level security;
alter table public.parcel_gmail_connections enable row level security;
alter table public.parcel_gmail_oauth_states enable row level security;
alter table public.parcel_gmail_review enable row level security;

revoke all on public.parcel_orders, public.parcel_packages, public.parcel_payments, public.parcel_events,
  public.parcel_gmail_connections, public.parcel_gmail_oauth_states, public.parcel_gmail_review
  from public, anon, authenticated;
grant select, insert, update, delete on public.parcel_orders, public.parcel_packages, public.parcel_payments,
  public.parcel_events, public.parcel_gmail_connections, public.parcel_gmail_oauth_states, public.parcel_gmail_review
  to service_role;
grant usage, select on sequence public.parcel_events_id_seq to service_role;

create function public.parcel_save_package(
  p_owner text, p_id uuid, p_name text, p_merchant text, p_order_number text,
  p_tracking_number text, p_carrier text, p_state text, p_source text, p_payment text,
  p_if_modified_at timestamptz default null, p_review_message_id text default null
) returns void language plpgsql set search_path = '' as $$
declare
  old_package public.parcel_packages%rowtype;
  target_order uuid;
  target_source text := p_source;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner, 0));
  select * into old_package from public.parcel_packages where owner_id = p_owner and id = p_id;
  if old_package.id is not null then
    if p_if_modified_at is distinct from old_package.updated_at then
      raise exception using errcode = 'PT409', message = 'Package changed on another device.';
    end if;
    target_source := old_package.source;
  elsif p_if_modified_at is not null then
    raise exception using errcode = 'PT409', message = 'Package no longer exists.';
  end if;

  if p_review_message_id is not null then
    update public.parcel_gmail_review set review_status = 'handled'
      where owner_id = p_owner and message_id = p_review_message_id and review_status = 'pending';
    if not found then
      raise exception using errcode = 'PT409', message = 'Notification was already reviewed.';
    end if;
    target_source := 'gmail';
  elsif p_source = 'gmail' and old_package.id is null then
    raise exception using errcode = 'PT400', message = 'Missing Gmail notification evidence.';
  end if;

  if p_order_number <> '' then
    select id into target_order from public.parcel_orders where
      owner_id = p_owner and lower(merchant) = lower(p_merchant) and lower(order_number) = lower(p_order_number);
  end if;
  if target_order is null then
    insert into public.parcel_orders (owner_id, merchant, order_number)
      values (p_owner, p_merchant, p_order_number) returning id into target_order;
  end if;

  insert into public.parcel_packages (id, owner_id, order_id, name, tracking_number, carrier, state, source)
    values (p_id, p_owner, target_order, p_name, p_tracking_number, p_carrier, p_state, target_source)
  on conflict (owner_id, id) do update set order_id = excluded.order_id, name = excluded.name,
    tracking_number = excluded.tracking_number, carrier = excluded.carrier, state = excluded.state,
    source = excluded.source, updated_at = now();

  insert into public.parcel_payments (owner_id, package_id, method, state)
    values (p_owner, p_id, case when p_payment = 'cod' then 'cod' else 'unknown' end,
      case p_payment when 'paid' then 'paid' when 'cod' then 'due' else 'unknown' end)
  on conflict (owner_id, package_id) do update set method = excluded.method, state = excluded.state;

  if old_package.state is distinct from p_state then
    insert into public.parcel_events (owner_id, package_id, state, evidence)
      values (p_owner, p_id, p_state, case when p_review_message_id is not null then 'gmail'
        when old_package.id is not null then 'manual' else target_source end);
  end if;

  if old_package.order_id is distinct from target_order then
    delete from public.parcel_orders o where o.owner_id = p_owner and o.id = old_package.order_id and
      not exists (select 1 from public.parcel_packages p where p.order_id = o.id);
  end if;
end;
$$;

create function public.parcel_delete_package(p_owner text, p_id uuid, p_if_modified_at timestamptz)
returns void language plpgsql set search_path = '' as $$
declare
  removed_order uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner, 0));
  delete from public.parcel_packages where owner_id = p_owner and id = p_id and updated_at = p_if_modified_at
    returning order_id into removed_order;
  if not found then raise exception using errcode = 'PT409', message = 'Package changed on another device.'; end if;
  delete from public.parcel_orders o where o.owner_id = p_owner and o.id = removed_order and
    not exists (select 1 from public.parcel_packages p where p.order_id = o.id);
end;
$$;

create function public.parcel_take_gmail_lease(p_owner text)
returns setof public.parcel_gmail_connections language sql set search_path = '' as $$
  update public.parcel_gmail_connections set lease_id = gen_random_uuid(), lease_until = now() + interval '5 minutes',
    last_attempted_at = now()
    where owner_id = p_owner and status = 'connected' and (lease_until is null or lease_until < now())
    returning *;
$$;

create function public.parcel_set_gmail_connection(p_owner text, p_token text)
returns void language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner, 0));
  delete from public.parcel_gmail_connections where owner_id = p_owner;
  insert into public.parcel_gmail_connections (owner_id, encrypted_refresh_token) values (p_owner, p_token);
end;
$$;

revoke execute on function public.parcel_save_package(text, uuid, text, text, text, text, text, text, text, text, timestamptz, text),
  public.parcel_delete_package(text, uuid, timestamptz), public.parcel_take_gmail_lease(text), public.parcel_set_gmail_connection(text, text)
  from public, anon, authenticated;
grant execute on function public.parcel_save_package(text, uuid, text, text, text, text, text, text, text, text, timestamptz, text),
  public.parcel_delete_package(text, uuid, timestamptz), public.parcel_take_gmail_lease(text), public.parcel_set_gmail_connection(text, text) to service_role;

commit;
