alter table ingredients enable row level security;
alter table ingredient_units enable row level security;
alter table recipes enable row level security;
alter table recipe_ingredients enable row level security;
alter table meal_plans enable row level security;
alter table meal_plan_entries enable row level security;
alter table shopping_list_checks enable row level security;
alter table shopping_list_extras enable row level security;
alter table pantry_items enable row level security;

-- Catalog + recipes: read global (user_id is null) and own; write only own.
create policy ingredients_read on ingredients for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy ingredients_write on ingredients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy recipes_read on recipes for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy recipes_write on recipes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy ingredient_units_read on ingredient_units for select to authenticated
  using (exists (select 1 from ingredients i where i.id = ingredient_id
    and (i.user_id is null or i.user_id = (select auth.uid()))));
create policy ingredient_units_write on ingredient_units for all to authenticated
  using (exists (select 1 from ingredients i where i.id = ingredient_id
    and i.user_id = (select auth.uid())))
  with check (exists (select 1 from ingredients i where i.id = ingredient_id
    and i.user_id = (select auth.uid())));

create policy recipe_ingredients_read on recipe_ingredients for select to authenticated
  using (exists (select 1 from recipes r where r.id = recipe_id
    and (r.user_id is null or r.user_id = (select auth.uid()))));
create policy recipe_ingredients_write on recipe_ingredients for all to authenticated
  using (exists (select 1 from recipes r where r.id = recipe_id
    and r.user_id = (select auth.uid())))
  with check (exists (select 1 from recipes r where r.id = recipe_id
    and r.user_id = (select auth.uid())));

-- User-owned data
create policy meal_plans_all on meal_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pantry_items_all on pantry_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy meal_plan_entries_all on meal_plan_entries for all to authenticated
  using (exists (select 1 from meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())));
create policy shopping_list_checks_all on shopping_list_checks for all to authenticated
  using (exists (select 1 from meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())));
create policy shopping_list_extras_all on shopping_list_extras for all to authenticated
  using (exists (select 1 from meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())));

-- Copy-on-first-login: clones global seed rows into the caller's own rows.
-- Idempotent: does nothing if the user already has recipes or ingredients.
create function clone_seed_for_user() returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from recipes where user_id = uid)
     or exists (select 1 from ingredients where user_id = uid) then
    return;
  end if;

  create temp table ing_map on commit drop as
    select id as old_id, gen_random_uuid() as new_id
    from ingredients where user_id is null;
  create temp table rec_map on commit drop as
    select id as old_id, gen_random_uuid() as new_id
    from recipes where user_id is null;

  insert into ingredients (id, user_id, name, category, base_unit, package_size,
    package_label, shelf_life_days_opened, is_pantry_staple)
  select m.new_id, uid, i.name, i.category, i.base_unit, i.package_size,
    i.package_label, i.shelf_life_days_opened, i.is_pantry_staple
  from ingredients i join ing_map m on m.old_id = i.id;

  insert into ingredient_units (ingredient_id, unit, to_base)
  select m.new_id, u.unit, u.to_base
  from ingredient_units u join ing_map m on m.old_id = u.ingredient_id;

  insert into recipes (id, user_id, title, slots, instructions, notes,
    prep_ahead, batch_cookable, is_active, source)
  select m.new_id, uid, r.title, r.slots, r.instructions, r.notes,
    r.prep_ahead, r.batch_cookable, r.is_active, r.source
  from recipes r join rec_map m on m.old_id = r.id;

  insert into recipe_ingredients (recipe_id, ingredient_id, quantity, quantity_max,
    unit, is_optional, alt_group, estimated, sort_order)
  select rm.new_id, im.new_id, ri.quantity, ri.quantity_max, ri.unit,
    ri.is_optional, ri.alt_group, ri.estimated, ri.sort_order
  from recipe_ingredients ri
  join rec_map rm on rm.old_id = ri.recipe_id
  join ing_map im on im.old_id = ri.ingredient_id;
end $$;

revoke all on function clone_seed_for_user() from public, anon;
grant execute on function clone_seed_for_user() to authenticated;
