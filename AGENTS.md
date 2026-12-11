<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
<!-- ...existing code... -->
<!-- END:nextjs-agent-rules -->

## Project: Meal Planner

Web app that builds a menu for X days from existing recipes in the database (Supabase / Postgres).

### Goals

- Generate a menu for selected meals (breakfast / lunch / dinner, any combination).
- Support preselected seasonal ingredients and required / preferred / excluded ingredients.
- Reuse the same main ingredients across meals where possible.
- Follow the plate principle: 50% veg, 25% protein, 25% carbs (target per meal type).

### Data model

- **meal_type**: lookup table (`breakfast`, `lunch`, `dinner`) with `target_veg`, `target_protein`, `target_carb`, `tolerance`.
- **ingredient**: `canonical_id` (single level, merges variants such as "cherry tomato" into "tomato"), `category`, `default_role`, `seasonal_months[]` (empty = year-round), `default_unit`, `grams_per_unit`, `diet_flags[]`, `is_staple`.
- **recipe**: one row per recipe, with no join tables.
  - `meal_types[]`
  - `plate_roles[]` (derived from the keys of `plate_shares`)
  - `plate_shares` jsonb, e.g. `{"veg":0.5,"protein":0.25,"carb":0.25}`
  - `ingredients` jsonb: `[{ingredient_id, qty, unit, qty_grams, role, is_main, note}]`
  - `ingredient_ids[]` and `main_ingredient_ids[]` (canonical ids, derived)
  - `diet_flags[]`, `season_tags[]`, `batch_friendly`, `share_source` (`computed` / `manual`)
- **menu**: `user_id`, `days`, `meals[]`, `filters` jsonb, `created_at`.
- **menu_slot**: `menu_id`, `day_index`, `meal_type`, `locked`.
- **menu_slot_item**: `slot_id`, `recipe_id`, `role`, `portion_share`, `locked`. One slot holds several recipes, one per plate role.

### Rules

- There is no `recipe_kind`. Whether a recipe is complete or partial comes from `plate_roles` (3 roles = complete meal).
- Removed fields: prep/cook time and allergens. Do not re-add them.
- `ingredient_ids`, `main_ingredient_ids` and `plate_roles` are derived by the `recipe_derive_trg` trigger. Never write them by hand. Write `ingredients` and `plate_shares` only.
- Overlap scoring uses `main_ingredient_ids` only, excluding staples (salt, oil, water).
- Shares are computed from `qty_grams` grouped by role (`fat` and `flavoring` are ignored) and normalized. Skip recomputation when `share_source = 'manual'`.
- Shares are proportions and are independent of `servings`.
- If `ingredient.canonical_id` changes, re-derive affected recipes: `UPDATE recipe SET ingredients = ingredients WHERE ingredient_ids @> ARRAY[:id]::uuid[];`
- Array elements have no foreign keys, so the app must validate ingredient ids.
- Reference tables (`meal_type`, `ingredient`, `recipe`) are read-only for `authenticated`. Writes go through the service role. Menu tables are owner-only via RLS.

### Generation algorithm

1. Slots = `days × selected meals`.
2. Candidate pool per slot: recipes matching the meal type, with hard filters (diet, excluded ingredients) never relaxed.
3. Compose each slot: pick a primary recipe, compute the plate gap, fill it with partial recipes (`plate_roles <@ gap`). Covering all three roles is a hard constraint. Exact proportions are a soft score within the tolerance.
4. Score: `w1·seasonal_hits + w2·overlap_with_chosen + w5·plate_fit − w3·repeat_penalty + w4·jitter`. Overlap has diminishing returns. Repeat penalty applies to the same recipe or the same main protein on consecutive days.
5. Greedy fill, most constrained slots first, then hill-climbing refinement (200–500 iterations) that swaps unlocked items.
6. Required and seasonal ingredients are constraints. Reserve slots for them before the greedy fill. They can be satisfied by any item in a slot.

### API

- `POST /menus/generate`: `{days, meals[], seasonal_ingredient_ids[], filters, overlap_strength}`. Returns a draft with `items[]`, `plate_breakdown` and a score breakdown per slot. Does not persist.
- `POST /menus`: saves a draft.
- `POST /menus/:id/slots/:slotId/reroll`: respects locks, re-scores with the other slots fixed.
- `GET /menus/:id/shopping-list`: aggregates ingredients, normalizes units, sums quantities.

### UI

- Setup form: days, meal checkboxes, seasonal ingredient picker (defaults from the current month), ingredient reuse slider (maps to w2).
- Result grid (days × meals): stacked items with role badges, lock, reroll and swap per item or per slot.
- Side panel: shared ingredients and the shopping list.
- Explainability: show why each recipe was picked.

### Query examples

```sql
-- any of the selected ingredients
SELECT id, title FROM recipe
WHERE 'dinner' = ANY(meal_types) AND ingredient_ids && :selected_ids;

-- all of the selected ingredients
SELECT id, title FROM recipe
WHERE 'dinner' = ANY(meal_types) AND ingredient_ids @> :selected_ids;

-- complete meals
SELECT id, title FROM recipe
WHERE plate_roles @> ARRAY['veg','protein','carb']::plate_role[];
```

### Pitfalls

- Ingredient normalization (`canonical_id`) drives overlap quality, so keep the data clean.
- Classification edge cases need explicit rules: potatoes (carb), legumes (protein and carb), cheese and nuts (protein vs fat).
- Breakfast often does not fit 50/25/25, so use the per-meal-type targets.
- Leftovers: a `batch_friendly` dinner can feed the