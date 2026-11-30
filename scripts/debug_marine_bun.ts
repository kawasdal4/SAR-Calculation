/** Debug: marine fetch dari runtime bun + walk reason (BMKG 429 vs tidak tercakup). */
async function main() {
  // 1) marine API dari bun
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(
        'https://marine-api.open-meteo.com/v1/marine?latitude=-6.9&longitude=112.6&hourly=ocean_current_velocity,ocean_current_direction&timezone=UTC&past_days=1&forecast_days=2',
        {
          headers: { 'User-Agent': 'sar-workbench/1.0 (mc env)' },
          signal: AbortSignal.timeout(15_000),
          cache: 'no-store' as RequestCache,
        },
      );
      console.log(`marine try ${i}: HTTP ${res.status}`);
      const j: any = await res.json();
      console.log('  hourly.time len:', j.hourly?.time?.length);
    } catch (err: any) {
      console.log(`marine try ${i}: ERROR ${err?.message} | cause: ${err?.cause ?? '-'}`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}
main();
