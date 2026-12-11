-- Enums
create type meal_slot as enum ('breakfast','lunch','dinner','snack');
create type ingredient_category as enum
  ('vegetables','fruit_berries','dairy','meat_fish','eggs','grains_bread',
   'legumes','nuts_seeds','canned','frozen','sauces','pantry');
create type plan_status as enum ('draft','active','saved','archived');

-- Ingredient catalog (user_id null = global/seeded)
create table ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  name text not null,
  category ingredient_category not null,
  base_unit text not null check (base_unit in ('g','ml','pcs')),
  package_size numeric check (package_size is null or package_size > 0),
  package_label text,
  shelf_life_days_opened int,
  is_pantry_staple boolean not null default false,
  unique nulls not distinct (user_id, name)
);

create table ingredient_units (
  ingredient_id uuid not null references ingredients on delete cascade,
  unit text not null,
  to_base numeric not null check (to_base > 0),
  primary key (ingredient_id, unit)
);

create table recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  title text not null,
  slots meal_slot[] not null check (cardinality(slots) > 0),
  instructions text,
  notes text,
  prep_ahead boolean not null default false,
  batch_cookable boolean not null default false,
  is_active boolean not null default true,
  source text default 'uztura_plans',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes on delete cascade,
  ingredient_id uuid not null references ingredients,
  quantity numeric not null check (quantity >= 0),
  quantity_max numeric,
  unit text not null,
  is_optional boolean not null default false,
  alt_group text,
  estimated boolean not null default false,
  sort_order int not null default 0
);
create index on recipe_ingredients (recipe_id);

create table meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text,
  description text,
  status plan_status not null default 'draft',
  is_template boolean not null default false,
  source_plan_id uuid references meal_plans on delete set null,
  start_date date not null,
  days int not null check (days between 1 and 31),
  persons int not null default 1 check (persons > 0),
  settings jsonb not null default '{}',
  score jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on meal_plans (user_id, status);
-- at most one active plan per user
create unique index one_active_plan_per_user on meal_plans (user_id) where status = 'active';

create table meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references meal_plans on delete cascade,
  day_index int not null check (day_index >= 0),
  slot meal_slot not null,
  recipe_id uuid references recipes,
  skipped boolean not null default false,
  servings numeric not null default 1 check (servings > 0),
  alt_choices jsonb not null default '{}',
  locked boolean not null default false,
  unique (plan_id, day_index, slot),
  check (skipped or recipe_id is not null)
);

create table shopping_list_checks (
  plan_id uuid not null references meal_plans on delete cascade,
  ingredient_id uuid not null references ingredients,
  checked boolean not null default false,
  checked_packages numeric,
  have_at_home boolean not null default false,
  primary key (plan_id, ingredient_id)
);

create table shopping_list_extras (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references meal_plans on delete cascade,
  ingredient_id uuid references ingredients,
  label text not null,
  quantity numeric,
  unit text,
  checked boolean not null default false
);

create table pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  ingredient_id uuid not null references ingredients,
  quantity numeric not null check (quantity >= 0),
  is_opened boolean not null default false,
  expires_on date,
  updated_at timestamptz not null default now()
);
create index on pantry_items (user_id);

-- updated_at maintenance
create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger recipes_updated before update on recipes
  for each row execute function set_updated_at();
create trigger meal_plans_updated before update on meal_plans
  for each row execute function set_updated_at();
create trigger pantry_items_updated before update on pantry_items
  for each row execute function set_updated_at();
