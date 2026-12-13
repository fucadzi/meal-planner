import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls } from "@/components/ui";
import { DISH_TYPES, SLOT_VALUES } from "@/lib/schemas";
import { setRecipeActive } from "./actions";
import { RecipeFilters } from "./RecipeFilters";
import { RecipePreviewButton } from "./RecipePreview";

export const instant = false;

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; slot?: string; inactive?: string }>;
}) {
  const { q = "", slot = "", inactive } = await searchParams;
  const { supabase, user } = await requireUser();

  const { data: recipes, error } = await supabase
    .from("recipes")
    .select("id, title, slots, dish_type, is_active, recipe_ingredients(ingredients(name))")
    .eq("user_id", user.id)
    .order("title");
  if (error) throw new Error(error.message);

  const needle = q.trim().toLocaleLowerCase("lv");
  const shown = recipes.filter((r) => {
    if (!inactive && !r.is_active) return false;
    if (slot && !(r.slots as string[]).includes(slot)) return false;
    if (!needle) return true;
    const hay = [r.title, ...r.recipe_ingredients.map((ri) => ri.ingredients?.name ?? "")]
      .join(" ")
      .toLocaleLowerCase("lv");
    return hay.includes(needle);
  });

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{lv.recipes.title}</h1>
        <Link href="/recipes/new" className={btnPrimaryCls}>
          {lv.recipes.new}
        </Link>
      </div>

      <RecipeFilters
        q={q}
        slot={slot}
        inactive={!!inactive}
        slots={SLOT_VALUES.map((s) => ({ value: s, label: lv.slots[s] }))}
      />

      {shown.length === 0 ? (
        <p className="text-zinc-500">{lv.recipes.empty}</p>
      ) : (
        <div className="flex flex-col gap-5">
          {DISH_TYPES.map((d) => {
            const items = shown.filter((r) => r.dish_type === d);
            if (items.length === 0) return null;
            return (
              <section key={d} className="flex flex-col gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-600">
                  {lv.dishGroups[d]} ({items.length})
                </h2>
                <ul className="flex flex-col gap-2">
                  {items.map((r) => (
            <li
              key={r.id}
              className={`flex flex-wrap items-center gap-3 rounded border p-3 ${r.is_active ? "" : "opacity-60"}`}
            >
              <div className="min-w-0 flex-1">
                <Link href={`/recipes/${r.id}`} className="font-medium hover:underline">
                  {r.title}
                </Link>
                <div className="mt-1 flex flex-wrap gap-1 text-xs text-zinc-600">
                  {r.slots.map((s) => (
                    <span key={s} className="rounded bg-zinc-100 px-2 py-0.5">
                      {lv.slots[s]}
                    </span>
                  ))}
                  {!r.is_active && <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">{lv.recipes.inactive}</span>}
                </div>
              </div>
              <RecipePreviewButton recipeId={r.id} />
              <Link href={`/recipes/${r.id}`} className={btnCls}>
                {lv.common.edit}
              </Link>
              <form action={setRecipeActive}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="active" value={String(!r.is_active)} />
                <button type="submit" className={btnCls}>
                  {r.is_active ? lv.recipes.disable : lv.recipes.enable}
                </button>
              </form>
            </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
