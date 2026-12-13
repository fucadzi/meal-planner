-- Recipe classification used for grouping in plan generation.
create type dish_type as enum ('soup', 'snack', 'main');

alter table recipes add column dish_type dish_type not null default 'main';

update recipes set dish_type = 'soup'
  where title ~* '(zupa|zupu|boršč|buljon)';
update recipes set dish_type = 'snack'
  where dish_type = 'main' and slots = array['snack']::meal_slot[];

create or replace function clone_seed_for_user() returns void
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
    prep_ahead, batch_cookable, is_active, source, dish_type)
  select m.new_id, uid, r.title, r.slots, r.instructions, r.notes,
    r.prep_ahead, r.batch_cookable, r.is_active, r.source, r.dish_type
  from recipes r join rec_map m on m.old_id = r.id;

  insert into recipe_ingredients (recipe_id, ingredient_id, quantity, quantity_max,
    unit, is_optional, alt_group, estimated, sort_order)
  select rm.new_id, im.new_id, ri.quantity, ri.quantity_max, ri.unit,
    ri.is_optional, ri.alt_group, ri.estimated, ri.sort_order
  from recipe_ingredients ri
  join rec_map rm on rm.old_id = ri.recipe_id
  join ing_map im on im.old_id = ri.ingredient_id;
end $$;
