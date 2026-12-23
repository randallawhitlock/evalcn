// Throwaway: counts Firefox content-process crashes per scenario and pref set.
import { firefox } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
const base = "http://localhost:3000/examples/";
const N = Number(process.env.N ?? 12);
const prefs = {
  base: {},
  nojit: { "javascript.options.ion": false, "javascript.options.baselinejit": false, "javascript.options.blinterp": false, "javascript.options.native_regexp": false },
  noion: { "javascript.options.ion": false },
  nogengc: { "javascript.options.mem.gc_generational": false, "javascript.options.mem.nursery.max_kb": 0 },
  nofission: { "fission.autostart": false },
}[process.env.PREFS ?? "base"];
const ready = (p) => p.locator('[data-testid="example-container"][data-hydrated="true"]').waitFor();
const scan = (p) => new AxeBuilder({ page: p }).include('[data-testid="example"]').analyze();
const scenarios = {
  // Crashed on every attempt in December's probes.
  regionEvaluateAll: async (p) => { await p.goto(base + "review-queue"); await ready(p); await p.getByRole("region", { name: /Item \d+ of \d+$/ }).getByRole("radio").evaluateAll((all) => all.length); },
  pairwiseList: async (p) => { await p.goto(base + "pairwise-compare-list"); await ready(p); await scan(p); },
  pairwiseListThenRole: async (p) => { await p.goto(base + "pairwise-compare-list"); await ready(p); await scan(p); await p.getByRole("radio").first().check(); },
  rubricScorer: async (p) => { await p.goto(base + "rubric-scorer"); await ready(p); await p.getByRole("radio").first().check(); await scan(p); },
  rubricBuilder: async (p) => { await p.goto(base + "rubric-builder?start=existing"); await ready(p); await scan(p); },
};
const only = process.env.ONLY?.split(",");
const browser = await firefox.launch({ firefoxUserPrefs: prefs, env: { ...process.env } });
console.log("version", browser.version(), "prefs", process.env.PREFS);
for (const [name, run] of Object.entries(scenarios)) {
  if (only && !only.includes(name)) continue;
  let crashes = 0, other = 0;
  for (let i = 0; i < N; i++) {
    const ctx = await browser.newContext(); const p = await ctx.newPage(); let crashed = false;
    p.on("crash", () => { crashed = true; });
    try { await run(p); } catch (e) { if (!crashed && !/crash/i.test(e.message)) { other++; if (other < 3) console.log(name, e.message.split("\n")[0]); } else crashed = true; }
    if (crashed) crashes++;
    await ctx.close().catch(() => {});
  }
  console.log(`RESULT ${process.env.PREFS} ${name}: ${crashes}/${N} crashed, ${other} other errors`);
}
await browser.close();
