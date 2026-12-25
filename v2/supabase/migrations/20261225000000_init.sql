create table public.ranches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  listing_id text, url text, name text, address text, city text, state text, zip text, county text, apn text,
  price numeric check (price between 0 and 1e10), acres numeric check (acres between 0 and 1e7),
  lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  image_url text check (image_url ~ '^https?://'), status text, notes text check (length(notes) <= 10000),
  source text not null check (source in ('email', 'form', 'claude')),
  listing_as_of timestamptz,  -- how fresh price and status are; older news never overwrites newer
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,     -- kept so a weekly alert does not bring a removed ranch back
  check (url ~ '^https?://'),
  unique (user_id, listing_id)
);
create table public.facts (
  ranch_id uuid not null references public.ranches(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,59}$'),
  value text not null check (length(value) between 1 and 50000),
  source text not null check (length(source) between 1 and 500),
  is_estimate boolean not null,
  updated_at timestamptz not null default now(),
  primary key (ranch_id, key)
);
create table public.history (
  ranch_id uuid not null references public.ranches(id) on delete cascade,
  at timestamptz not null, note text not null, primary key (ranch_id, at, note)
);
create table public.ingest_tokens (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token_hash text not null unique, last_seen_at timestamptz
);

alter table public.ranches enable row level security;
alter table public.facts enable row level security;
alter table public.history enable row level security;
alter table public.ingest_tokens enable row level security;
create policy own on public.ranches for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on public.facts for all to authenticated
  using (exists (select 1 from public.ranches r where r.id = ranch_id and r.user_id = (select auth.uid())))
  with check (exists (select 1 from public.ranches r where r.id = ranch_id and r.user_id = (select auth.uid())));
create policy own on public.history for all to authenticated
  using (exists (select 1 from public.ranches r where r.id = ranch_id and r.user_id = (select auth.uid())))
  with check (exists (select 1 from public.ranches r where r.id = ranch_id and r.user_id = (select auth.uid())));
-- Connected apps such as Claude cannot see or replace the email key.
create policy own on public.ingest_tokens for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'client_id' is null)
  with check (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'client_id' is null);

revoke all on public.ranches, public.facts, public.history, public.ingest_tokens from anon;
grant select, insert, update, delete on public.ranches, public.facts, public.history, public.ingest_tokens to authenticated;

create function public.money(n numeric) returns text language sql immutable set search_path = '' as
$$ select case when n is null then 'unknown' else '$' || pg_catalog.to_char(n, 'FM999,999,999,990') end $$;

create function public.list_ranches() returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' - 'deleted_at' order by r.created_at desc), '[]'::jsonb)
  from (select * from public.ranches where user_id = (select auth.uid()) and deleted_at is null order by created_at desc limit 500) r
$$;

create function public.get_ranch(p_id uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'ranch', to_jsonb(r) - 'user_id' - 'deleted_at',
    'facts', coalesce((select jsonb_agg(to_jsonb(f) - 'ranch_id' order by f.key) from public.facts f where f.ranch_id = r.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'note', h.note) order by h.at desc, h.note) from public.history h where h.ranch_id = r.id), '[]'::jsonb))
  from public.ranches r where r.id = p_id and r.user_id = (select auth.uid()) and r.deleted_at is null
$$;

-- p_id null adds a ranch; otherwise only the fields present in p change.
create function public.save_ranch(p_id uuid, p jsonb, p_source text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid(); cur public.ranches; t timestamptz := now(); is_new boolean := false;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_id is null then
    if p->>'listing_id' is not null then
      select * into cur from public.ranches where user_id = uid and listing_id = p->>'listing_id' for update;
    end if;
    if cur.id is not null and cur.deleted_at is null then return jsonb_build_object('id', cur.id, 'existed', true); end if;
    if cur.id is null then
      insert into public.ranches (user_id, listing_id, source) values (uid, p->>'listing_id', p_source) returning * into cur;
      is_new := true;
    else
      update public.ranches set deleted_at = null where id = cur.id;
      p := jsonb_strip_nulls(p);
    end if;
    insert into public.history values (cur.id, t, case when p_source = 'claude' then 'Added by Claude' else 'Added by hand' end) on conflict do nothing;
  else
    select * into cur from public.ranches where id = p_id and user_id = uid and deleted_at is null for update;
    if cur.id is null then return null; end if;
  end if;
  if not is_new then
    if p ? 'price' and (p->>'price')::numeric is distinct from cur.price then
      insert into public.history values (cur.id, t, 'Price changed from ' || public.money(cur.price) || ' to ' || public.money((p->>'price')::numeric)) on conflict do nothing;
    end if;
    if p ? 'status' and p->>'status' is distinct from cur.status then
      insert into public.history values (cur.id, t, 'Status changed from ' || coalesce(cur.status, 'unknown') || ' to ' || coalesce(p->>'status', 'unknown')) on conflict do nothing;
    end if;
  end if;
  update public.ranches r set
    listing_id = case when p ? 'listing_id' then p->>'listing_id' else r.listing_id end,
    url = case when p ? 'url' then p->>'url' else r.url end,
    name = case when p ? 'name' then p->>'name' else r.name end,
    address = case when p ? 'address' then p->>'address' else r.address end,
    city = case when p ? 'city' then p->>'city' else r.city end,
    state = case when p ? 'state' then p->>'state' else r.state end,
    zip = case when p ? 'zip' then p->>'zip' else r.zip end,
    county = case when p ? 'county' then p->>'county' else r.county end,
    apn = case when p ? 'apn' then p->>'apn' else r.apn end,
    price = case when p ? 'price' then (p->>'price')::numeric else r.price end,
    acres = case when p ? 'acres' then (p->>'acres')::numeric else r.acres end,
    lat = case when p ? 'lat' then (p->>'lat')::double precision else r.lat end,
    lng = case when p ? 'lng' then (p->>'lng')::double precision else r.lng end,
    image_url = case when p ? 'image_url' then p->>'image_url' else r.image_url end,
    status = case when p ? 'status' then p->>'status' else r.status end,
    notes = case when p ? 'notes' then p->>'notes' else r.notes end,
    listing_as_of = case when (p ? 'price' and (p->>'price')::numeric is distinct from cur.price)
                          or (p ? 'status' and p->>'status' is distinct from cur.status) then t else r.listing_as_of end,
    updated_at = t
  where r.id = cur.id;
  return jsonb_build_object('id', cur.id, 'existed', false);
end $$;

create function public.delete_ranch(p_id uuid) returns boolean language sql security invoker set search_path = '' as $$
  with d as (update public.ranches set deleted_at = now() where id = p_id and user_id = (select auth.uid()) and deleted_at is null returning 1)
  select exists (select 1 from d)
$$;

create function public.set_facts(p_id uuid, p_facts jsonb) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.ranches where id = p_id and user_id = auth.uid() and deleted_at is null) then return false; end if;
  insert into public.facts (ranch_id, key, value, source, is_estimate)
    select p_id, f->>'key', f->>'value', f->>'source', (f->>'is_estimate')::boolean from jsonb_array_elements(p_facts) f
  on conflict (ranch_id, key) do update set value = excluded.value, source = excluded.source, is_estimate = excluded.is_estimate, updated_at = now();
  return true;
end $$;

-- The Gmail script has no login, only a random 256-bit key that can do this one thing.
create function public.ingest_events(p_token text, p_events jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid; e jsonb; cur public.ranches; d timestamptz; n integer := 0; c text; ep numeric; note_price boolean;
begin
  update public.ingest_tokens set last_seen_at = now()
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') returning user_id into uid;
  if uid is null then raise exception 'bad key' using errcode = '28000'; end if;
  if jsonb_array_length(p_events) > 500 then raise exception 'too many events'; end if;
  for e in select x from jsonb_array_elements(p_events) x order by (x->>'date')::timestamptz loop
    d := least((e->>'date')::timestamptz, now()); ep := (e->>'price')::numeric; cur := null;
    insert into public.ranches (user_id, listing_id, source, price, status, listing_as_of, created_at)
      values (uid, e->>'listingId', 'email', ep, e->>'status', d, d) on conflict (user_id, listing_id) do nothing;
    select * into cur from public.ranches where user_id = uid and listing_id = e->>'listingId' for update;
    n := n + 1;
    if cur.deleted_at is not null and not (e->>'kind' = 'saved' and d > cur.deleted_at) then continue; end if;
    if e->>'kind' = 'saved' then
      insert into public.history values (cur.id, d, 'Saved on Land.com at ' || public.money(ep)) on conflict do nothing;
    end if;
    note_price := true;
    for c in select jsonb_array_elements_text(e->'changes') loop
      insert into public.history values (cur.id, d, left(c, 300)) on conflict do nothing;
      if c ilike 'price%' then note_price := false; end if;
    end loop;
    if note_price and ep is distinct from cur.price and ep is not null and cur.price is not null and d > cur.listing_as_of then
      insert into public.history values (cur.id, d, 'Price changed from ' || public.money(cur.price) || ' to ' || public.money(ep)) on conflict do nothing;
    end if;
    -- Fill blanks only, so nothing typed in by hand or by Claude is overwritten.
    update public.ranches r set deleted_at = null, updated_at = now(), created_at = least(r.created_at, d),
      address = coalesce(r.address, e->>'address'), city = coalesce(r.city, e->>'city'), state = coalesce(r.state, e->>'state'),
      zip = coalesce(r.zip, e->>'zip'), county = coalesce(r.county, e->>'county'), acres = coalesce(r.acres, (e->>'acres')::numeric),
      image_url = coalesce(r.image_url, e->>'imageUrl'),
      url = case when r.url is null or (r.url like '%/property/1/%' and e->>'url' not like '%/property/1/%') then e->>'url' else r.url end
      where r.id = cur.id;
    update public.ranches r set price = coalesce(ep, r.price), status = coalesce(e->>'status', r.status), listing_as_of = d
      where r.id = cur.id and (r.listing_as_of is null or r.listing_as_of <= d);
  end loop;
  return n;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.money, public.list_ranches, public.get_ranch, public.save_ranch, public.delete_ranch, public.set_facts to authenticated;
grant execute on function public.ingest_events to anon, authenticated;
