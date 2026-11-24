// Uji cepat parseDegText (regresi format lama + DMS baru)
const { parseDegText } = await import('./src/lib/sar/iamsarWs1State.ts');

const cases = [
  // format lama tetap jalan
  ['37.1667', 37.1667],
  ['37-10', 37 + 10 / 60],
  ["37°10'", 37 + 10 / 60],
  ['37 10', 37 + 10 / 60],
  ['065-45W', -(65 + 45 / 60)],
  ['-6.867', -6.867],
  ['6.867N', 6.867],
  ['37°', 37],
  ['37°10′', 37 + 10 / 60],
  ['6°52.5\'N', 6 + 52.5 / 60],
  // DMS baru
  ['6-52-08', 6 + 52 / 60 + 8 / 3600],
  ['06-52-08S', -(6 + 52 / 60 + 8 / 3600)],
  ['105-30-24', 105 + 30 / 60 + 24 / 3600],
  ['4°59\'00"S', -(4 + 59 / 60)],
  ['-133°53\'48"', -(133 + 53 / 60 + 48 / 3600)],
  ['6 52 08', 6 + 52 / 60 + 8 / 3600],
  // tak valid → null
  ['abc', null],
  ['6-70-08', null],
  ['6-52-90', null],
];

let bad = 0;
for (const [input, expected] of cases) {
  const got = parseDegText(input);
  const ok = expected === null ? got === null : got !== null && Math.abs(got - expected) < 1e-9;
  if (!ok) {
    bad++;
    console.log(`FAIL "${input}" → ${got} (harap ${expected})`);
  }
}
console.log(bad === 0 ? `OK — semua ${cases.length} kasus lulus` : `${bad} kasus GAGAL`);
