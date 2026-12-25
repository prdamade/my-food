-- Personal food app. Postgres on Supabase. Row level security on every table.
-- Rows a phone creates use an id made on the phone, so a retry cannot insert twice.
-- "Server only" tables are written by Edge Functions with the service role.

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- person ----------

-- Consent to AI photo scanning is stored on the auth user, because it can come before a profile exists.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  birth_date date not null check (birth_date > date '1900-01-01'),
  sex text not null check (sex in ('female','male','unspecified')),
  height_cm numeric(5,1) not null check (height_cm between 90 and 250),
  activity text not null check (activity in ('low','light','moderate','high')),
  goal text not null check (goal in ('lose','maintain','gain')),
  pace_kg_per_week numeric(3,2) not null default 0 check (pace_kg_per_week between 0 and 1),
  units text not null default 'imperial' check (units in ('imperial','metric')),
  timezone text not null default 'UTC',
  health_sync boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('diet','dislike','allergy')),
  value text not null check (length(value) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, value)
);

-- A new row per change, so old days keep the target they had.
create table public.targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  starts_on date not null,
  calories integer not null check (calories between 1200 and 8000),
  protein_g integer not null check (protein_g between 0 and 600),
  carbs_g integer not null check (carbs_g between 0 and 1200),
  fat_g integer not null check (fat_g between 0 and 500),
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, starts_on)
);

-- ---------- food reference (server only) ----------

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('open_food_facts','usda')),
  external_id text not null,
  barcode text,
  name text not null,
  brand text,
  serving_label text,
  serving_g numeric(8,2) check (serving_g > 0),
  per_100g jsonb not null,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);
create index on public.foods (barcode) where barcode is not null;

-- ---------- restaurants (server only) ----------

-- Google allows storing the place id only. The display name is fetched live.
-- brand_name comes from the restaurant's own menu page.
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  place_id text not null unique,
  brand_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- user_id is null for a menu found on the web, set for a menu that person photographed.
create table public.menus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  origin text not null check (origin in ('web','photo')),
  status text not null default 'pending' check (status in ('pending','ready','failed')),
  source_url text,
  error_code text,
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint web_menu_is_shared check ((origin = 'web') = (user_id is null)),
  constraint web_menu_has_restaurant check (origin = 'photo' or restaurant_id is not null)
);
create index on public.menus (restaurant_id, created_at desc);
create index on public.menus (user_id) where user_id is not null;
-- Two taps at once must not start two paid lookups for one restaurant.
create unique index one_pending_web_menu on public.menus (restaurant_id)
  where origin = 'web' and status = 'pending';

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references public.menus(id) on delete cascade,
  name text not null,
  description text,
  kind text not null check (kind in ('food','drink')),
  meal_times text[] not null default '{}'
    check (meal_times <@ array['breakfast','lunch','dinner']::text[]),
  calories integer not null check (calories between 0 and 10000),
  protein_g numeric(6,1) not null check (protein_g >= 0),
  carbs_g numeric(6,1) not null check (carbs_g >= 0),
  fat_g numeric(6,1) not null check (fat_g >= 0),
  nutrition_source text not null check (nutrition_source in ('official','estimated')),
  source_url text,
  possible_allergens text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint official_needs_source check (nutrition_source = 'estimated' or source_url is not null)
);
create index on public.menu_items (menu_id);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  score smallint not null check (score between 0 and 100),
  reason text not null,
  order_steps jsonb not null default '[]',
  swaps jsonb not null default '[]',
  calories_left integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recommendations (user_id, created_at desc);
create index on public.recommendations (menu_item_id);

create table public.favourites (
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, restaurant_id)
);
create index on public.favourites (restaurant_id);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  title text not null,
  details text,
  source_url text not null,
  ends_on date,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, title)
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  menu_id uuid not null references public.menus(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.chat_messages (user_id, menu_id, created_at);
create index on public.chat_messages (menu_id);

-- ---------- diary ----------

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  eaten_at timestamptz not null default now(),
  local_date date not null,
  name text not null,
  source text not null
    check (source in ('photo','barcode','label','search','text','restaurant','saved','manual')),
  status text not null default 'saved' check (status in ('analysing','draft','saved','failed')),
  servings numeric(6,2) not null default 1 check (servings > 0 and servings <= 100),
  calories integer not null default 0 check (calories between 0 and 10000),
  protein_g numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,1) not null default 0 check (fat_g >= 0),
  is_estimate boolean not null default true,
  photo_path text,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on public.meals (user_id, local_date);
create index on public.meals (menu_item_id) where menu_item_id is not null;

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null,
  user_id uuid not null,
  food_id uuid references public.foods(id) on delete set null,
  name text not null,
  amount numeric(8,2) not null default 1 check (amount > 0),
  unit text not null default 'serving',
  calories integer not null check (calories between 0 and 10000),
  protein_g numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,1) not null default 0 check (fat_g >= 0),
  confidence text check (confidence in ('low','medium','high')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Both columns, so an item can never hang off another person's meal.
  foreign key (meal_id, user_id) references public.meals(id, user_id) on delete cascade
);
create index on public.meal_items (meal_id, user_id);
create index on public.meal_items (food_id) where food_id is not null;

create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  yields numeric(6,2) not null default 1 check (yields > 0),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.saved_meals (user_id, name);

create table public.water_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_at timestamptz not null default now(),
  local_date date not null,
  amount_ml integer not null check (amount_ml between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.water_entries (user_id, local_date);

create table public.weight_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_at timestamptz not null default now(),
  local_date date not null,
  weight_kg numeric(5,2) not null check (weight_kg between 25 and 400),
  source text not null default 'manual' check (source in ('manual','health')),
  health_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, health_id)
);
create index on public.weight_entries (user_id, local_date);

create table public.exercise_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_at timestamptz not null default now(),
  local_date date not null,
  name text not null,
  minutes integer check (minutes between 0 and 1440),
  steps integer check (steps between 0 and 200000),
  calories integer not null default 0 check (calories between 0 and 10000),
  source text not null default 'manual' check (source in ('manual','health')),
  health_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, health_id)
);
create index on public.exercise_entries (user_id, local_date);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  local_time time not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.reminders (user_id);

-- ---------- groups and referrals ----------

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  join_code text not null unique default encode(uuid_send(gen_random_uuid()), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.groups (owner_id);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null check (length(nickname) between 1 and 30),
  shared_score smallint check (shared_score between 0 and 100),
  shared_streak integer check (shared_streak >= 0),
  shared_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index on public.group_members (user_id);

create table public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table public.referrals (
  invited_id uuid primary key references auth.users(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (invited_id <> inviter_id)
);
create index on public.referrals (inviter_id);

-- ---------- access and cost control (server only) ----------

create table public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('owner','demo')),
  plan text not null check (plan in ('monthly','yearly','owner')),
  status text not null check (status in ('trial','active','expired')),
  trial_ends_at timestamptz,
  renews_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task text not null
    check (task in ('meal','menu_web','menu_photo','pick','healthify','chat','deals')),
  request_id uuid not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  searches integer not null default 0,
  cost_microusd bigint not null default 0,
  outcome text not null default 'started' check (outcome in ('started','ok','refused','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, request_id)
);
create index on public.ai_calls (user_id, created_at);

-- ---------- daily totals ----------

create view public.daily_totals with (security_invoker = true) as
select user_id, local_date,
       sum(calories)::integer as calories,
       sum(protein_g) as protein_g,
       sum(carbs_g) as carbs_g,
       sum(fat_g) as fat_g,
       count(*)::integer as meal_count
from public.meals
where status = 'saved'
group by user_id, local_date;

-- ---------- group functions ----------

-- Security definer, because a policy on group_members cannot query itself.
create function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members
                 where group_id = gid and user_id = (select auth.uid()));
$$;

create function public.create_group(group_name text, nick text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid; uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.groups (owner_id, name) values (uid, group_name) returning id into gid;
  insert into public.group_members (group_id, user_id, nickname) values (gid, uid, nick);
  return gid;
end $$;

create function public.join_group(code text, nick text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid; uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select id into gid from public.groups where join_code = code;
  if gid is null then raise exception 'group_not_found'; end if;
  insert into public.group_members (group_id, user_id, nickname) values (gid, uid, nick)
    on conflict (group_id, user_id) do nothing;
  return gid;
end $$;

-- ---------- row level security ----------

do $$
declare t text;
begin
  foreach t in array array['profiles','preferences','targets','foods','restaurants','menus',
    'menu_items','recommendations','favourites','deals','chat_messages','meals','meal_items',
    'saved_meals','water_entries','weight_entries','exercise_entries','reminders','groups',
    'group_members','referral_codes','referrals','subscriptions','ai_calls']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;

  -- The person reads and writes their own rows.
  foreach t in array array['preferences','targets','favourites','meals','meal_items','saved_meals',
    'water_entries','weight_entries','exercise_entries','reminders']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy own_rows on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;

  -- The person reads their own rows. Only the server writes.
  foreach t in array array['recommendations','chat_messages','referral_codes','subscriptions','ai_calls']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy read_own on public.%I for select to authenticated
      using (user_id = (select auth.uid()))', t);
  end loop;

  -- Shared reference data. Only the server writes.
  foreach t in array array['foods','restaurants','deals']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy read_shared on public.%I for select to authenticated using (true)', t);
  end loop;

  foreach t in array array['profiles','preferences','targets','foods','restaurants','menus',
    'menu_items','recommendations','deals','meals','meal_items','saved_meals','water_entries',
    'weight_entries','exercise_entries','reminders','groups','group_members','subscriptions','ai_calls']
  loop
    execute format('create trigger touch before update on public.%I
      for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

grant select, insert, update on public.profiles to authenticated;
create policy own_profile on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.menus, public.menu_items to authenticated;
create policy read_menu on public.menus for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy read_menu_items on public.menu_items for select to authenticated
  using (exists (select 1 from public.menus m where m.id = menu_id));

grant select on public.referrals to authenticated;
create policy read_own_referrals on public.referrals for select to authenticated
  using ((select auth.uid()) in (invited_id, inviter_id));

grant select, delete on public.groups to authenticated;
grant update (name) on public.groups to authenticated;
create policy read_group on public.groups for select to authenticated using (public.is_group_member(id));
create policy edit_group on public.groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy drop_group on public.groups for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Joining goes through join_group(), so a known group id is not enough to get in.
grant select, delete on public.group_members to authenticated;
grant update (nickname, shared_score, shared_streak, shared_on) on public.group_members to authenticated;
create policy read_members on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
create policy edit_self on public.group_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy leave_group on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.daily_totals from anon, authenticated;
grant select on public.daily_totals to authenticated;

revoke execute on function public.is_group_member(uuid), public.create_group(text, text),
  public.join_group(text, text) from public, anon;
grant execute on function public.is_group_member(uuid), public.create_group(text, text),
  public.join_group(text, text) to authenticated;

-- Stated outright, because some projects do not give the server role access to new tables.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to service_role;

-- Meal photos: private bucket, one folder per person.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg']);
create policy own_photos on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
