import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls, inputCls } from "@/components/ui";
import { SLOT_VALUES } from "@/lib/schemas";
import { setRecipeActive } from "./actions";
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
    .select("id, title, slots, is_active, recipe_ingredients(ingredients(name))")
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

      <form method="get" className="flex flex-wrap items-center gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder={lv.recipes.searchPlaceholder}
          className={`${inputCls} flex-1 sm:max-w-sm`}
        />
        <select name="slot" defaultValue={slot} className={`${inputCls} sm:w-auto`}>
          <option value="">{lv.common.all}</option>
          {SLOT_VALUES.map((s) => (
            <option key={s} value={s}>
              {lv.slots[s]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="inactive" value="1" defaultChecked={!!inactive} />
          {lv.recipes.showInactive}
        </label>
        <button type="submit" className={btnCls}>
          {lv.common.search}
        </button>
      </form>

      {shown.length === 0 ? (
        <p className="text-zinc-500">{lv.recipes.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((r) => (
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
      )}
    </>
  );
}
