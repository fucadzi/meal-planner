import { generatePlan } from "./index";
import { loadSeedPlannerData } from "./test-utils";

const { recipes, ingredients } = loadSeedPlannerData();
for (const days of [7, 14, 31]) {
  for (const iterations of [0, 3000]) {
    const t = performance.now();
    const r = generatePlan({ days, persons: 1, recipes, ingredients, locked: [], pantry: [], seed: 3, iterations });
    console.log(days, "days", iterations, "iters", Math.round(performance.now() - t), "ms", r.ok ? r.report.total.toFixed(1) : "ERR");
  }
}
