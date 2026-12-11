# Meal Planner App — Implementation Plan (Next.js + Supabase)

## Context
The user has a nutritionist's meal plan (`Uztura_plans.txt`, Latvian) with ~13 breakfasts, ~12 lunches, ~12 snacks, ~11 dinners. They want an app that:
1. Stores these recipes in a database (and allows adding/editing recipes).
2. Generates a meal plan for N days (breakfast, lunch, dinner, 1 snack per day).
3. Minimizes food waste by favouring recipes that share ingredients (especially perishables / partially used packages).
4. Respects repetition rules: a recipe max **3 times per 7-day window** and never more than **3 consecutive days**.
5. Allows easy swapping of individual meals and full editing of a generated plan (add/remove days, skip meals, change portions).
6. Produces a shopping list for the final plan that updates live after every edit, accounts for food already at home, and allows manual extras.
7. Lets the user save generated/edited plans into a separate "Saved plans" section and reuse them later (as a template for new dates).

This is a greenfield project, independent of the current repo. The plan is written so it can be split across multiple AI coding agents: each phase has a clear scope, inputs, outputs and acceptance criteria.

### Assumptions (change before starting if wrong)
- Single household user, but Supabase Auth + RLS by `user_id` so it can be multi-user later.
- UI language: Latvian (strings in one `messages/lv.ts` file so English can be added).
- One portion per recipe = one person's meal; plan has a "persons" multiplier (default 1).
- Spices, salt, oil, water are "pantry staples": shown in a separate section of the shopping list, ignored by waste scoring.

---

## Tech stack (all agents must follow)
- **Next.js 15** (App Router, Server Components, Server Actions), **TypeScript strict**.
- **No `any`** anywhere — use specific or generic types (`unknown` + Zod narrowing for external data).
- **Supabase**: Postgres, Auth (magic link), RLS, `supabase` CLI for migrations, `supabase gen types typescript` → `src/types/database.ts`.
- `@supabase/ssr` for server/client clients.
- **Zod** for form + API validation; **react-hook-form** for recipe editor.
- **Tailwind + shadcn/ui** for UI; **dnd-kit** for drag-and-drop swapping (optional, phase 6).
- **Vitest** for unit tests (planner, shopping list, unit conversion); **Playwright** for one E2E smoke test.
- Planner logic is a **pure TypeScript module** (`src/lib/planner/`) with no DB/framework imports, so it is testable in isolation.

## Repository layout
```
/supabase
  migrations/0001_schema.sql
  migrations/0002_rls.sql
  seed.sql                      # generated from seed/recipes.json
/seed
  recipes.json                  # structured recipes parsed from Uztura_plans.txt
  ingredients.json              # ingredient catalog with package sizes / shelf life
  build-seed.ts                 # JSON -> seed.sql
/src
  app/
    (auth)/login/page.tsx
    recipes/page.tsx            # list + filters
    recipes/new/page.tsx
    recipes/[id]/page.tsx       # view/edit
    ingredients/page.tsx        # manage catalog (package sizes, shelf life)
    plans/page.tsx              # current/draft plans
    plans/saved/page.tsx        # "Saved plans" section (saved + templates + archive)
    plans/new/page.tsx          # generate form (optionally from a saved template)
    plans/[id]/page.tsx         # plan grid + edit/swap
    plans/[id]/shopping/page.tsx
    pantry/page.tsx             # "Mājās ir" — food already at home
  lib/
    supabase/{server,client}.ts
    planner/                    # PURE logic
      types.ts
      constraints.ts
      scoring.ts
      generate.ts
      alternatives.ts           # ranked swap candidates
      *.test.ts
    shopping/
      aggregate.ts
      diff.ts                   # list before/after an edit -> "+1 avokado"
      units.ts
      *.test.ts
  types/database.ts             # generated
  messages/lv.ts
```

---

## Data model (Supabase / Postgres)

```sql
-- enums
create type meal_slot as enum ('breakfast','lunch','dinner','snack');
create type ingredient_category as enum
  ('vegetables','fruit_berries','dairy','meat_fish','eggs','grains_bread',
   'legumes','nuts_seeds','canned','frozen','sauces','pantry');

create table ingredients (
  id uuid pk default gen_random_uuid(),
  user_id uuid references auth.users,         -- null = global/seeded
  name text not null,                         -- "Biezpiens 0,5%"
  category ingredient_category not null,
  base_unit text not null check (base_unit in ('g','ml','pcs')),
  package_size numeric,                       -- e.g. 180 (g) for biezpiens, 1 for paprika
  package_label text,                         -- "iepakojums 180 g"
  shelf_life_days_opened int,                 -- perishability after opening/cutting (avocado 2, yogurt 4, rice 365)
  is_pantry_staple boolean default false,     -- spices, salt, oil -> excluded from waste
  unique (user_id, name)
);

-- conversions from human units to base unit, per ingredient
create table ingredient_units (
  ingredient_id uuid references ingredients on delete cascade,
  unit text not null,                         -- 'ēdamk.', 'tējk.', 'šķēle', 'gab.', 'bundža'
  to_base numeric not null,                   -- 1 ēdamk. čia = 12 g
  primary key (ingredient_id, unit)
);

create table recipes (
  id uuid pk default gen_random_uuid(),
  user_id uuid references auth.users,
  title text not null,
  slots meal_slot[] not null,                 -- lunch+dinner are interchangeable -> both listed
  instructions text,
  notes text,                                 -- e.g. "pagatavot iepriekšējā vakarā"
  prep_ahead boolean default false,
  batch_cookable boolean default false,       -- soups, lasagna: can cover 2-3 days
  is_active boolean default true,             -- soft-disable instead of delete
  source text default 'uztura_plans',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table recipe_ingredients (
  id uuid pk default gen_random_uuid(),
  recipe_id uuid references recipes on delete cascade,
  ingredient_id uuid references ingredients,
  quantity numeric not null,                  -- min of range ("1,5-2 banāni" -> 1.5)
  quantity_max numeric,                       -- max of range (2)
  unit text not null,                         -- base unit or a unit from ingredient_units
  is_optional boolean default false,
  alt_group text,                             -- "VAI" choices share a group key: 'protein' -> lasis | vista
  sort_order int default 0
);

create type plan_status as enum ('draft','active','saved','archived');

create table meal_plans (
  id uuid pk default gen_random_uuid(),
  user_id uuid references auth.users not null,
  name text,
  description text,                           -- user note, e.g. "Laba nedēļa, maz atkritumu"
  status plan_status not null default 'draft',
  is_template boolean not null default false, -- saved plan reusable for new dates
  source_plan_id uuid references meal_plans on delete set null, -- plan it was copied from
  start_date date not null,
  days int not null check (days between 1 and 31),
  persons int not null default 1,
  settings jsonb not null default '{}',       -- weights, excluded recipes, seed
  score jsonb,                                -- last computed waste stats
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table meal_plan_entries (
  id uuid pk default gen_random_uuid(),
  plan_id uuid references meal_plans on delete cascade,
  day_index int not null,                     -- 0..days-1
  slot meal_slot not null,
  recipe_id uuid references recipes,          -- null when skipped
  skipped boolean not null default false,     -- "ēdu ārpus mājas" — no recipe, no ingredients
  servings numeric not null default 1 check (servings > 0), -- per-meal portion multiplier (× plan persons)
  alt_choices jsonb default '{}',             -- {"protein": "<ingredient_id>"}
  locked boolean default false,               -- locked entries are kept on regenerate
  unique (plan_id, day_index, slot),
  check (skipped or recipe_id is not null)
);

-- shopping list is computed; only user state is stored
create table shopping_list_checks (
  plan_id uuid references meal_plans on delete cascade,
  ingredient_id uuid references ingredients,
  checked boolean default false,
  checked_packages numeric,                   -- package count at the moment it was ticked
  have_at_home boolean default false,         -- "jau ir mājās" for this plan only
  primary key (plan_id, ingredient_id)
);

-- manual items not coming from recipes (kafija, tualetes papīrs, extra āboli)
create table shopping_list_extras (
  id uuid pk default gen_random_uuid(),
  plan_id uuid references meal_plans on delete cascade,
  ingredient_id uuid references ingredients,  -- optional link to catalog
  label text not null,
  quantity numeric,
  unit text,
  checked boolean default false
);

-- food already at home, used by planner + shopping list
create table pantry_items (
  id uuid pk default gen_random_uuid(),
  user_id uuid references auth.users not null,
  ingredient_id uuid references ingredients not null,
  quantity numeric not null,                  -- in base unit
  is_opened boolean default false,
  expires_on date,                            -- optional; opened items default to today + shelf_life_days_opened
  updated_at timestamptz default now()
);
```

**RLS**: users read global rows (`user_id is null`) + own rows; write only own rows. Editing a global (seeded) recipe creates a user-owned copy ("fork on edit") — or simpler: on first login, seeded recipes are copied to the user. **Recommended: copy-on-first-login** via a Postgres function `clone_seed_for_user()` called after sign-up.

---

## Planner algorithm (`src/lib/planner`)

### Inputs
```ts
interface PlannerInput {
  days: number;
  persons: number;
  recipes: PlannerRecipe[];            // active recipes with resolved ingredients in base units
  ingredients: Map<string, PlannerIngredient>; // package_size, shelf_life, is_pantry
  locked: PlanEntry[];                 // entries to keep (incl. skipped entries and custom servings)
  pantry: PantryStock[];               // food at home -> starts as already-"bought" packages in the simulation
  seed?: number;                       // deterministic randomness for tests / "regenerate"
  weights?: Partial<ScoreWeights>;
}
```

### Hard constraints (`constraints.ts`)
- Each day has exactly one entry per slot (breakfast, lunch, dinner, snack); an entry is either a recipe or `skipped`.
- Skipped entries are never filled by the generator and don't count towards repetition limits.
- Recipe usable only in slots listed in `recipe.slots` (lunch ↔ dinner interchangeable via data).
- Recipe count ≤ 3 in any rolling 7-day window (counted across all slots).
- Same recipe not on > 3 consecutive days.
- Same recipe not twice on the same day (e.g., beet soup at lunch and dinner).
- Locked entries are never changed.

### Soft objective (`scoring.ts`) — lower is better
1. **Waste**: simulate purchase per ingredient. Needed quantity = recipe quantity × entry `servings` × plan `persons`. Pantry stock is the initial state (opened items with their expiry; using them up early is rewarded, letting them expire is counted as waste). Walk days in order; when an ingredient is needed and no open package has enough remaining *non-expired* quantity, "buy" `ceil(need / package_size)` packages, opened on that day, expiring after `shelf_life_days_opened`. Waste = leftover quantity that expires before the plan ends (+ leftover at plan end for perishables with shelf life < 3 days). Normalize per ingredient as fraction of a package so grams vs pieces are comparable. Pantry staples ignored.
2. **Ingredient sharing bonus** implicitly captured by (1) — reusing an opened avocado/mozzarella/yogurt pot within its shelf life reduces waste.
3. **Shopping list size**: small penalty per distinct non-pantry ingredient (fewer things to buy).
4. **Variety**: small penalty for repeating the same recipe on adjacent days, so the plan doesn't collapse to the minimum allowed variety.
5. **Batch cooking bonus** (optional): `batch_cookable` recipes repeated on consecutive days get a small bonus (fits the "sagataves 2-3 dienām" guidance).

`ScoreWeights` default: `{ waste: 10, distinctIngredients: 1, adjacentRepeat: 2, batchBonus: -1 }`. Exposed in plan settings as a simple "Minimize waste ↔ More variety" slider.

### Resolving "VAI" alternatives
For each `alt_group` in a placed recipe, the planner picks the option that gives the lowest waste given the current plan (e.g., choose salmon for the tortilla if salmon is already bought for lunch). Stored in `alt_choices`; user can override in UI.

### Generation (`generate.ts`)
1. **Greedy construction**: fill days in order, slot by slot; for each slot pick the candidate with best marginal score that satisfies constraints (randomized tie-break from `seed`).
2. **Local search**: ~2–5k iterations (runs < 200 ms for 14 days): random move = replace one unlocked entry, or swap two entries of compatible slots; accept if score improves (or simulated-annealing acceptance with cooling). Re-check hard constraints on every move.
3. Return entries + `ScoreReport` (`totalWaste`, per-ingredient leftovers, distinct ingredient count).
- If constraints are unsatisfiable (e.g., too few recipes for a slot over many days), return a typed error listing the slot and the shortfall.

### Swap suggestions (`alternatives.ts`)
`rankAlternatives(plan, dayIndex, slot) → { recipe, altChoices, scoreDelta, valid, reason? }[]` — shows every recipe for that slot, sorted by score delta, invalid ones greyed with the reason ("jau 3× šonedēļ").

Also: **"Re-optimize unlocked"** button — locks the user's manual picks and re-runs generation for the rest.

### Validation on manual edits
Manual edits may break soft rules but hard constraints are checked by `validatePlan(plan) → Violation[]`. The UI shows violations as warnings on the affected cells ("Ēdiens 4× nedēļā") and does not block saving — the user has the last word.

### Where it runs
Server Action in `app/plans/actions.ts`: load recipes+ingredients from Supabase → call pure planner → persist entries. No Edge Function needed.

---

## Editing a generated plan
All edits are Server Actions in `app/plans/[id]/actions.ts`; each returns the updated plan **and** the shopping list diff (see below). UI updates optimistically (`useOptimistic`) and rolls back on error.

| Edit | Behaviour |
|------|-----------|
| Replace meal | Side sheet with ranked alternatives (`rankAlternatives`) or free search in all recipes |
| Move / swap | Drag-and-drop between compatible cells (lunch ↔ dinner allowed) |
| Change "VAI" option | Chips on the cell, e.g. lasis / vista |
| Change portions | Stepper on the cell: 0.5, 1, 1.5, 2… (`servings`) — e.g. cook double for tomorrow |
| Skip meal | "Izlaist" → entry becomes `skipped`; "Atjaunot" restores the generator's pick |
| Clear meal | Empty slot that "Pārģenerēt neslēgtos" will fill |
| Lock / unlock | Locked entries survive re-optimization |
| Add / remove days | Add day at end (filled by generator, respecting constraints with existing days) or remove any day (later days shift; `days` updated) |
| Change start date / persons | Plan-level settings; shopping list recomputed |
| Undo | Last 20 edits kept in client state; one-click undo |

Any edit sets `updated_at` and, if the plan was `saved`, prompts: "Saglabāt izmaiņas" vs "Saglabāt kā jaunu plānu".

---

## Saved plans section (`/plans/saved`)
- **Statuses**: `draft` (just generated, being edited) → `active` (the plan you're following now, max one) → `saved` (kept in the section) → `archived` (hidden by default, restorable).
- **Save**: button on the plan page "Saglabāt plānu" → name + optional note; plan appears in the Saved section with its waste score, number of days and date created.
- **Saved section list**: cards with name, dates, days, persons, waste summary, recipe thumbnails per day; filters: saved / templates / archived; search by name or recipe.
- **Actions per saved plan**: open (view/edit), duplicate, rename, archive/restore, delete (confirm), "Izmantot kā šablonu" (`is_template = true`).
- **Reuse**: `/plans/new` has a "No saglabāta plāna" option → copies entries into a new plan with a new `start_date` (`source_plan_id` set), optionally re-optimizing unlocked meals against the current pantry.
- Saved plans are copies: editing a recipe later changes how the plan shows it (recipe is referenced, not snapshotted). If a recipe is disabled, its entries show a warning and a "Aizstāt" action.

---

## Shopping list (`src/lib/shopping`)
- Aggregate all non-skipped plan entries × entry `servings` × plan `persons`, converting via `ingredient_units` to base units; use `quantity` (or midpoint of range — setting).
- Use the planner's purchase simulation so the list shows **packages to buy** ("Mocarella — 2 iepak. (izmanto 190 g no 250 g)") plus the leftover estimate.
- **Food at home**: pantry stock is subtracted before packages are counted ("Biezpiens — mājās 180 g, jāpērk 1 iepak."). Per-plan "jau ir mājās" toggle (`have_at_home`) removes an item from the list without editing the pantry.
- **Manual extras** (`shopping_list_extras`): free-text items added to the list, shown in their category (or "Citi").
- Group by `ingredient_category` (store aisle order); pantry staples in a collapsed "Pārbaudi, vai mājās ir" section.
- Checkboxes persisted in `shopping_list_checks`; "Copy as text" and print-friendly view.
- Recompute on every plan change (it is derived, never stored).

### Keeping the list in sync after edits
- `diff(before, after) → ShoppingDiff[]` in `shopping/diff.ts`. After each plan edit the UI shows a toast: "Iepirkumu sarakstā: +1 avokado, −1 iepak. mocarellas".
- **Ticked items that change**: when an item was ticked with `checked_packages = 1` and now needs 2, it is shown as ticked but with a badge "+1 iepak. vēl" (not silently unticked). If the item is no longer needed, it's moved to a "Vairs nav vajadzīgs" section so already-bought food is visible (and can be added to the pantry in one click).
- **After shopping**: "Pabeigt iepirkšanos" adds all ticked items to `pantry_items`, so later re-planning knows what's at home.

---

## Seeding the recipes from `Uztura_plans.txt`
Done by an agent once, output reviewed by the user:
1. Parse the txt into `seed/recipes.json` (title, slots, instructions, notes, ingredients with quantity/range/unit/optional/alt_group). Mapping rules:
   - BROKASTIS → `['breakfast']`; PUSDIENAS and VAKARIŅAS → `['lunch','dinner']` (text says they can be swapped); UZKODAS → `['snack']`.
   - "Biešu zupa" exists in both lunch and dinner with slightly different amounts → merge into one recipe (keep lunch version, note range).
   - "X VAI Y" → same `alt_group`. "pēc izvēles" / "ja vēlas" → `is_optional`.
   - Vague items ("paprika", "sīpols", "gurķis", "burkāns") → `1 gab.` default; salad greens → estimate `30 g`; "ķirbis" → 200 g. Mark estimates with `"estimated": true` so the user can review.
   - "1 tējk.", "ēdamk.", "šķēle" → keep as units; conversion table in `ingredients.json`.
   - Normalize ingredient names to one catalog entry (e.g. "lasis", "laša fileja", "mazsālīts lasis" → separate entries only if bought separately; "bezpiedevu jogurts" and "grieķu jogurts" → one).
2. Build `seed/ingredients.json` with realistic Latvian store package sizes (biezpiens 180 g, jogurts 400 g, mocarella 125 g, olu baltums 500 g, tuncis 160 g bundža, avokado 1 gab., pilngraudu maize 400 g ≈ 12 šķēles, tortiljas 6 gab., konservēti tomāti 400 g, kukurūza 340 g, konservētas pupiņas/turku zirņi 400 g …) and `shelf_life_days_opened`.
3. `seed/build-seed.ts` validates both JSON files with Zod and emits `supabase/seed.sql`.
4. Note gaps in source numbering (lunch #11, snacks #10–11, dinners #9–10 missing) — not an error, just don't invent recipes.

---

## UI pages
- **/recipes**: list with slot filter + search by ingredient; active toggle.
- **/recipes/new, /recipes/[id]**: form — title, slots (multi-select), instructions, notes, flags, ingredient rows (ingredient combobox with "create new", quantity, max, unit select from ingredient's units, optional checkbox, alt group). Zod-validated Server Action.
- **/ingredients**: edit package size, shelf life, category, units (needed so waste scoring is accurate).
- **/plans/new**: start date, days (1–31), persons, waste↔variety slider, exclude recipes → "Ģenerēt".
- **/plans/[id]**: grid (rows = days, cols = slots). Each cell: recipe title, alt choice chips, servings stepper, lock icon, menu (Mainīt / Izlaist / Notīrīt), constraint warnings. "Mainīt" → side sheet with ranked alternatives (score delta shown as "+120 g atkritumu" / "−1 produkts"). Drag-and-drop between compatible cells. Day row menu: remove day; "+ Pievienot dienu" at the bottom. Header: waste summary, undo, "Saglabāt plānu", "Pārģenerēt neslēgtos", "Iepirkumu saraksts". On wide screens the shopping list is shown as a side panel that updates live.
- **/plans/[id]/shopping**: grouped checklist as described above, with "+ Pievienot produktu", "jau ir mājās" toggles, and "Pabeigt iepirkšanos".
- **/plans/saved**: Saved plans section as described above.
- **/pantry**: list of food at home with quantity, opened flag, expiry; quick add from catalog; items expiring soon highlighted.
- Mobile-first (shopping list is used in the store).

---

## Work breakdown for agents
Each phase is one agent task. Phases 3 and 4 can run in parallel after phase 2; phase 5 after 3; phase 6 after 3+4; phase 7 after 5; phases 8 and 9 after 6+7; phase 10 last.

| # | Phase | Output | Acceptance criteria |
|---|-------|--------|---------------------|
| 1 | Scaffold | Next.js app, Tailwind, shadcn, Supabase clients, auth (magic link), Vitest, lint (`@typescript-eslint/no-explicit-any: error`) | `pnpm dev` runs, login works locally against `supabase start` |
| 2 | Schema + RLS | migrations, generated types, `clone_seed_for_user()` | `supabase db reset` succeeds; RLS test: user A can't read user B's plan |
| 3 | Seed data | `recipes.json`, `ingredients.json`, `build-seed.ts`, `seed.sql` | All recipes from txt present; Zod validation passes; every recipe_ingredient resolves to a catalog ingredient with a unit conversion |
| 4 | Recipe & ingredient CRUD | pages + Server Actions | Create/edit/disable recipe; ingredient units editable; changes reflected immediately |
| 5 | Planner (pure TS) | `src/lib/planner/*` + tests | Tests: constraints hold for 1, 7, 14, 31 days across 100 seeds; locked and skipped entries preserved; servings and pantry affect waste; deterministic with same seed; waste of generated plan ≤ random valid plan on average; unsatisfiable case returns typed error; `validatePlan` reports violations for hand-made plans |
| 6 | Plan UI + editing | `/plans/new`, `/plans/[id]`, actions, alternatives sheet, lock, skip, servings, add/remove day, undo, re-optimize | Generate 7-day plan, swap/skip/change portions, add and remove a day, lock, re-optimize — locked meals stay, constraint warnings shown for manual violations |
| 7 | Shopping list | `src/lib/shopping/*` (aggregate, diff) + page + tests | Totals match hand-computed fixture incl. servings/skipped; package counts correct; diff toast after edit; ticked item shows "+N vēl" when quantity grows; extras and "jau ir mājās" work; copy-as-text works |
| 8 | Pantry | `/pantry` page, `pantry_items` CRUD, "Pabeigt iepirkšanos", planner/shopping integration | Item at home reduces shopping list; finishing shopping fills pantry; expiring opened item is preferred by planner |
| 9 | Saved plans | `/plans/saved`, statuses, save/duplicate/archive/template, "No saglabāta plāna" in `/plans/new` | Save plan → appears in section; create new plan from template with new date; editing a saved plan offers "save changes" vs "save as new" |
| 10 | Polish | Mobile layout, print view, empty/error states, Playwright smoke test | E2E: login → generate → edit → shopping list updated → save plan → reuse as template passes |

### Agent instructions (prepend to each phase prompt)
- Read this plan file first; do not change the data model without updating this file.
- TypeScript strict, no `any`; validate all external input with Zod.
- Keep planner/shopping logic pure and unit-tested; UI only calls it.
- UI strings in `src/messages/lv.ts`.
- Run `pnpm lint && pnpm typecheck && pnpm test` before finishing.

---

## Verification (end-to-end)
1. `supabase start && supabase db reset` → seed loads, `select count(*) from recipes` matches recipe count in txt.
2. `pnpm test` → planner + shopping unit tests green.
3. Manual: log in, generate 7-day plan; confirm no recipe appears > 3× and no 4-day streak; open shopping list and check avocado/mocarella/jogurts leftovers are low; swap a dinner via the side sheet and see the shopping list update.
4. Edit the plan: skip a lunch, set a dinner to 2 servings, add a day → shopping list toast shows the diff and quantities match.
5. Tick an item, then make an edit that needs more of it → "+1 iepak. vēl" badge shown.
6. Add biezpiens to pantry → shopping list needs less; "Pabeigt iepirkšanos" moves ticked items to pantry.
7. Save the plan → it appears in "Saglabātie plāni"; create a new plan from it for next week.
8. Add a new recipe with a new ingredient, regenerate, confirm it can be selected.
9. `pnpm exec playwright test` smoke test passes.
