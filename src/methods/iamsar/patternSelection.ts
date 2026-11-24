/**
 * PEMILIHAN POLA PENCARIAN BERDASARKAN SITUASI — implementasi spesifikasi
 * klasifikasi §10 (katalog pola + kondisi + guardrail) di atas katalog
 * geometri yang sudah ada di patternsN.ts (Vol II §5.5, Vol III §12).
 *
 * Modul MURNI: rekomendasi + alasan — keputusan akhir tetap pada
 * planner/SMC/OSC (spesifikasi §10 pembuka). Geometri pola dihitung engine
 * searchPatterns.ts / patternsN.ts; modul ini hanya memilih & men-skrining.
 */

export type PatternId =
  | 'VS'
  | 'SS'
  | 'TSR'
  | 'TSN'
  | 'PS'
  | 'CS'
  | 'CSC'
  | 'OS'
  | 'SHORELINE'
  | 'LAND_PS'
  | 'ELECTRONIC_NIGHT';

export type PatternSuitability = 'recommended' | 'possible' | 'not_suitable';

export interface PatternSituation {
  /** Ketepatan posisi datum. */
  datumAccuracy: 'accurate' | 'fair' | 'poor';
  /** Ukuran area relatif. */
  areaSize: 'small' | 'medium' | 'large';
  /** Fasilitas yang tersedia. */
  facilities: Array<'aircraft' | 'helicopter' | 'vessel' | 'small_boat' | 'ground_team'>;
  /** Pencarian sepanjang intended route (hilang en route). */
  lostEnRoute?: boolean;
  /** Gabungan aircraft-vessel dengan OSC + komunikasi. */
  coordinatedAirVessel?: boolean;
  /** Terrain pegunungan/lembah kontur. */
  mountainousTerrain?: boolean;
  /** Pencarian sepanjang pantai. */
  shorelineSearch?: boolean;
  /** Ground team darat. */
  groundTeam?: boolean;
  /** Beacon/sinyal elektronik atau pencarian malam. */
  electronicOrNight?: boolean;
  /** Objek hanyut — arah drift diketahui (untuk orientasi). */
  knownDriftDirection?: boolean;
}

export interface PatternRecommendation {
  patternId: PatternId;
  suitability: PatternSuitability;
  reason: string;
}

/**
 * Rekomendasi pola menurut situasi (spesifikasi klasifikasi §10, ringkasan
 * Vol II §5.5 / Vol III §12). "recommended" memenuhi kondisi utama pola;
 * "possible" masih layak dengan catatan; "not_suitable" diberi alasan.
 */
export function recommendPatterns(s: PatternSituation): PatternRecommendation[] {
  const out: PatternRecommendation[] = [];
  const hasAir = s.facilities.includes('aircraft') || s.facilities.includes('helicopter');
  const hasVessel = s.facilities.includes('vessel') || s.facilities.includes('small_boat');

  // Sector search (VS) — posisi akurat, area kecil, intensif dekat datum.
  out.push({
    patternId: 'VS',
    suitability: s.datumAccuracy === 'accurate' && s.areaSize === 'small' ? 'recommended' : 'possible',
    reason:
      s.datumAccuracy === 'accurate' && s.areaSize === 'small'
        ? 'Posisi objek diketahui akurat & area kecil — pencarian intensif mengelilingi datum.'
        : 'Sector membutuhkan posisi akurat + area kecil; bila dipakai di luar itu, bukan optimal.',
  });
  if (s.knownDriftDirection && s.datumAccuracy === 'accurate') {
    out.push({
      patternId: 'VS',
      suitability: 'possible',
      reason: 'Vol II §5.5.2: leg pertama Sector Search biasanya DOWN-DRIFT ketika marker digunakan di laut (into-wind adalah aturan Expanding Square, bukan VS).',
    });
  }

  // Expanding square (SS) — posisi cukup akurat, area kecil sekitar datum.
  out.push({
    patternId: 'SS',
    suitability: s.datumAccuracy === 'accurate' || s.datumAccuracy === 'fair' ? (s.areaSize === 'small' ? 'recommended' : 'possible') : 'possible',
    reason:
      s.areaSize === 'small'
        ? 'CSP selalu datum; area kecil sekitar datum — first leg biasanya INTO WIND untuk mengurangi navigational error (Vol III §12-10).'
        : 'Expanding square cocok untuk area kecil; area besar → parallel sweep.',
  });
  if (hasAir && s.areaSize === 'small' && s.facilities.filter((f) => f === 'aircraft').length > 1) {
    out.push({
      patternId: 'SS',
      suitability: 'not_suitable',
      reason: 'Vol III: expanding square TIDAK cocok untuk beberapa aircraft pada altitude sama/mirip atau beberapa vessel bersamaan di area kecil.',
    });
  }

  // Track line (TSR/TSN) — hilang en route.
  out.push({
    patternId: s.lostEnRoute ? 'TSR' : 'TSR',
    suitability: s.lostEnRoute ? 'recommended' : 'possible',
    reason: s.lostEnRoute
      ? 'Aircraft/vessel hilang en route — konsentrasikan effort sepanjang intended route (initial rapid search); TSR satu sisi lalu kembali sisi lain.'
      : 'Track line hanya relevan bila rute intended diketahui (hilang en route).',
  });
  if (!s.lostEnRoute) {
    out.push({
      patternId: 'TSN',
      suitability: 'possible',
      reason: 'TSN (non-return) bila pencarian lanjutan tanpa return — pilihan planner setelah TSR gagal.',
    });
  }

  // Parallel sweep (PS) — uncertainty besar / area luas / multi fasilitas.
  out.push({
    patternId: 'PS',
    suitability:
      s.datumAccuracy === 'poor' || s.areaSize === 'large' || s.facilities.length > 1
        ? 'recommended'
        : 'possible',
    reason:
      s.datumAccuracy === 'poor' || s.areaSize === 'large'
        ? 'Uncertainty lokasi besar / area luas — coverage uniform dengan sub-area per fasilitas.'
        : 'PS layak untuk area medium; untuk datum akurat kecil, sector/expanding square lebih intensif.',
  });

  // Creeping line (CS) — rectangle berprogres sepanjang sumbu creep.
  out.push({
    patternId: 'CS',
    suitability: s.areaSize !== 'small' ? 'possible' : 'possible',
    reason: 'Area rectangular dengan pencarian berprogres sepanjang sumbu creep — untuk alokasi effort berbentuk rectangle; direction of creep/CSP dinyatakan di search action plan.',
  });

  // Coordinated creeping line (CSC) — aircraft-vessel dengan OSC.
  out.push({
    patternId: 'CSC',
    suitability: s.coordinatedAirVessel && hasAir && hasVessel ? 'recommended' : 'possible',
    reason: s.coordinatedAirVessel && hasAir && hasVessel
      ? 'Pencarian gabungan aircraft-vessel dengan OSC + komunikasi; kapal menjadi checkpoint — Vs = (S × Va)/(L + S).'
      : 'CSC membutuhkan koordinasi OSC, komunikasi, dan konsistensi speed/leg/spacing aircraft-vessel.',
  });

  // Contour search (OS) — pegunungan.
  out.push({
    patternId: 'OS',
    suitability: s.mountainousTerrain && hasAir ? 'recommended' : 'possible',
    reason: s.mountainousTerrain && hasAir
      ? 'Pegunungan/lembah dengan perubahan elevasi tajam — kontur atas ke bawah; high risk: pilot berpengalaman, terrain charts, cuaca baik; satu aircraft per area contour.'
      : 'Contour search hanya untuk terrain yang dapat dikelilingi kontur.',
  });

  // Shoreline search.
  out.push({
    patternId: 'SHORELINE',
    suitability: s.shorelineSearch ? 'recommended' : 'possible',
    reason: s.shorelineSearch
      ? 'Pencarian sepanjang pantai — marine equivalent to contour; small vessels/aircraft mampu low altitude/speed; perhatikan navigational constraints dan sea state.'
      : 'Shoreline hanya relevan untuk operasi sepanjang pantai.',
  });

  // Land parallel sweep (ground team).
  out.push({
    patternId: 'LAND_PS',
    suitability: s.groundTeam ? 'recommended' : 'not_suitable',
    reason: s.groundTeam
      ? 'Ground team line-abreast: team leader + dua flankers, boundary landmarks, pivot successive sweeps — spacing lost persons biasanya 5-8 m, final ditentukan leader menurut object/colour/weather/terrain.'
      : 'Land parallel sweep untuk search party darat — bukan pola udara/laut.',
  });

  // Electronic / night patterns.
  out.push({
    patternId: 'ELECTRONIC_NIGHT',
    suitability: s.electronicOrNight ? 'recommended' : 'not_suitable',
    reason: s.electronicOrNight
      ? 'Objek punya beacon/sinyal elektronik atau pencarian malam — pattern/track plan mengikuti jenis sinyal/sensor dan prosedur IAMSAR terkait; BUKAN daylight visual W/POD otomatis.'
      : 'Pola elektronik/malam hanya bila ada beacon/sinyal atau operasi malam dengan alat sesuai.',
  });

  return out;
}

/**
 * Guardrail orientasi (spesifikasi §10 kotak khusus): SS into-wind vs VS
 * down-drift — dua aturan BERBEDA, jangan dipindahkan antar pola.
 */
export function orientationGuardrail(patternId: PatternId, markerInUse: boolean): string | null {
  if (patternId === 'VS' && markerInUse) {
    return 'Sector Search di laut dengan marker: leg pertama biasanya DOWN-DRIFT (Vol II §5.5.2) — bukan into-wind.';
  }
  if (patternId === 'SS') {
    return 'Expanding Square: first leg biasanya INTO WIND (Vol III §12-10) — aturan ini milik SS, jangan diterapkan ke VS.';
  }
  return null;
}
