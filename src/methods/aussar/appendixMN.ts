/**
 * DIGITIZE APPENDIX M / N / O — National SAR Manual (AusSAR, AMSA, AL1/04-07).
 *
 * Semua tabel tambahan di luar Appendix I/J yang terdapat pada
 * Combined_SAR_Manual.pdf dan belum ter-digitize sebelumnya. Ini bersifat
 * data referensi/lookup (bukan perhitungan worksheet), untuk melengkapi
 * cakupan digitize manual pada profil AusSAR:
 *
 *   - Table M-1  : Tiering Search and Rescue Units (SRU) — hal. M-1.
 *   - Appendix N : RAAF SAR Equipment holdings per base — hal. N-1.
 *                  + Aircraft drop capabilities — hal. N-1..N-2.
 *   - Appendix O : RAN response (steaming time → action) — hal. O-1.
 *
 * Figure M-1/M-2/M-3 (peta lokasi SRU) adalah gambar peta, bukan data lookup,
 * sehingga TIDAK didigitalkan — dirujuk via MANUAL_DOCS/R2.
 */

export const APPENDIX_MN_SOURCE =
  'National SAR Manual (AMSA) — Combined_SAR_Manual.pdf, Appendix M (hal. M-1), N (hal. N-1..N-2), O (hal. O-1)';

// === APPENDIX M — Table M-1: SRU capability tiers ===

export interface SruTier {
  /** Nomor tier / label (mis. "1", "Supplementary SRU 2"). */
  tier: string;
  capability: string;
}

export const TABLE_M1_SRU_TIERS: SruTier[] = [
  {
    tier: '1',
    capability:
      'Dedicated aircraft and crew for supply dropping, homing to beacons and visual search.',
  },
  {
    tier: '2',
    capability:
      'Medium helicopter and crew on an opportunity basis for rescue, homing to beacons and visual search in coastal regions.',
  },
  {
    tier: '3',
    capability:
      'Light helicopter and crew on an opportunity basis for rescue, homing to beacons and visual search in inland regions.',
  },
  {
    tier: '4',
    capability:
      'Fixed wing aircraft and crew on an opportunity basis for homing to beacons and visual search in coastal and inland regions.',
  },
  {
    tier: 'Supplementary SRU',
    capability:
      'Fixed wing and rotary wing aircraft and crew on an opportunity basis for visual search in coastal and inland regions.',
  },
];

/** Catatan kaki Table M-1. */
export const TABLE_M1_NOTES = [
  'A SAR Authority should coordinate the use of Tier 1 assets through RCC Australia as these aircraft are on contract to the Commonwealth to be on standby for SAR at all times.',
  'Supplementary SRUs were formally known as Tier 6 SRUs.',
];

// === APPENDIX N — RAAF SAR Equipment (holdings per base) ===
// Kolom: ASRK, Storpedo, Rafts, SDB (SAR Datum Buoy sets), Heli-boxes, Salcom radios.

export interface RaafSarEquipmentRow {
  base: string;
  asrk: number;
  storpedo: number;
  rafts: number;
  sdbSets: number;
  heliBoxes: number;
  salcomRadios: number;
}

export const TABLE_N1_RAAF_EQUIPMENT: RaafSarEquipmentRow[] = [
  { base: 'Amberley', asrk: 4, storpedo: 12, rafts: 0, sdbSets: 3, heliBoxes: 6, salcomRadios: 0 },
  { base: 'Darwin (SAR store disestablished)', asrk: 0, storpedo: 0, rafts: 0, sdbSets: 0, heliBoxes: 0, salcomRadios: 0 },
  { base: 'East Sale', asrk: 0, storpedo: 0, rafts: 2, sdbSets: 1, heliBoxes: 0, salcomRadios: 0 },
  { base: 'Edinburgh', asrk: 8, storpedo: 6, rafts: 0, sdbSets: 4, heliBoxes: 6, salcomRadios: 16 },
  { base: 'Pearce', asrk: 3, storpedo: 6, rafts: 2, sdbSets: 3, heliBoxes: 6, salcomRadios: 2 },
  { base: 'Richmond', asrk: 8, storpedo: 6, rafts: 0, sdbSets: 6, heliBoxes: 6, salcomRadios: 16 },
  { base: 'Tindal', asrk: 0, storpedo: 0, rafts: 2, sdbSets: 1, heliBoxes: 0, salcomRadios: 0 },
  { base: 'Townsville', asrk: 2, storpedo: 6, rafts: 0, sdbSets: 3, heliBoxes: 6, salcomRadios: 2 },
  { base: 'Williamtown', asrk: 0, storpedo: 0, rafts: 2, sdbSets: 1, heliBoxes: 0, salcomRadios: 0 },
];

export const TABLE_N1_NOTES = [
  'Except for the ASRK kept at Edinburgh, all are to be rigged for C130 Drop.',
  'At each base, two Storpedoes are to be rigged for blood plasma, the rest for supply dropping.',
  'The droppable rafts are to be 10 man rafts rigged for air dropping from Helicopters.',
  'Each set of SAR Datum Buoys consists of 4 buoys, which transmit on different frequency pairs.',
  'In addition to the radios specified, each ASRK is to contain two radios per raft.',
  'Darwin SAR Store has been disestablished with the redeployment of the Caribou detachment.',
];

// === APPENDIX N — Aircraft drop capabilities ===

export type DropCapability = 'YES' | '' | 'note-2';

export interface AircraftDropRow {
  acftType: string;
  bases: string[];
  /** ASRK 5-unit (C130H/C130J/DHC4) atau ASRK 4-unit (P3C, see note 2). */
  asrk: 'YES' | 'YES(4)';
  storpedos: boolean;
  heliBoxes: boolean;
  sdb: boolean;
}

export const TABLE_N2_DROP_CAPABILITIES: AircraftDropRow[] = [
  { acftType: 'C130H', bases: ['Richmond'], asrk: 'YES', storpedos: true, heliBoxes: true, sdb: true },
  { acftType: 'C130J', bases: ['Richmond'], asrk: 'YES', storpedos: true, heliBoxes: true, sdb: true },
  { acftType: 'DHC4', bases: ['Amberley', 'Townsville', 'Pearce'], asrk: 'YES', storpedos: true, heliBoxes: true, sdb: true },
  { acftType: 'P3C', bases: ['Edinburgh'], asrk: 'YES(4)', storpedos: true, heliBoxes: true, sdb: true },
];

export const TABLE_N2_NOTES = [
  'C130H dan C130J deliver a standard five unit ASRK: two x 10 man rafts in separate valises joined by waxed rope to three marine supply containers (rafts diganti 8-man Switlik).',
  'ASRK delivered 50m upwind of the target, covering 500m with a raft at each end and equidistant supply containers between.',
  'P3C uses a similar ASRK with four units (two 8-man Switlik rafts + two marine supply containers + 500m rope), delivered via bomb bay; P3C juga deliver storpedoes, heliboxes, SAR datum buoys dan sonobuoys; tidak cleared untuk single unit deliveries.',
];

// === APPENDIX O — RAN response: steaming time → action ===

export interface RanResponseRule {
  messageType: 'ALERTING' | 'DISTRESS';
  steamingTime: '< 6 jam' | '>= 6 jam' | '< 12 jam' | '>= 12 jam';
  action: string;
  adviseTo: string[];
}

export const TABLE_O1_RAN_RESPONSE: RanResponseRule[] = [
  {
    messageType: 'ALERTING',
    steamingTime: '< 6 jam',
    action: 'Acknowledge the call. Prepare to proceed with dispatch to standby to give assistance.',
    adviseTo: ['HQJOC', 'OPCON AUTHORITY', 'MHQAUST', 'HQAC', 'HQADF OPS', 'NACOC', 'RCC AUSTRALIA'],
  },
  {
    messageType: 'ALERTING',
    steamingTime: '>= 6 jam',
    action: 'Acknowledge the call. Advise details of incident, position and intended movement (PM) and fuel state. Await further instructions.',
    adviseTo: ['OPCON AUTHORITY', 'HQJOC', 'MHQAUST', 'HQADF OPS', 'NACOC', 'RCC AUSTRALIA'],
  },
  {
    messageType: 'DISTRESS',
    steamingTime: '< 12 jam',
    action: 'Acknowledge the call. Proceed with dispatch to give assistance. Advise details of incident and intentions.',
    adviseTo: ['OPCON AUTHORITY', 'HQJOC', 'MHQAUST', 'HQADF OPS', 'NACOC', 'RCC AUSTRALIA', 'HQAC'],
  },
  {
    messageType: 'DISTRESS',
    steamingTime: '>= 12 jam',
    action: 'Acknowledge the call. Advise details of incident, position and intended movement and fuel state. Await further instructions.',
    adviseTo: ['OPCON AUTHORITY', 'HQJOC', 'MHQAUST', 'HQADF OPS', 'NACOC', 'RCC AUSTRALIA'],
  },
];

export const TABLE_O1_NOTES = [
  'Jika posisi vessel tidak diterima: acknowledge, advise details, attempt to get a position from vessel.',
  'Jika posisi kemudian diketahui: act in accordance with ALERT or DISTRESS instructions.',
  'Jika posisi tidak dapat ditentukan: await further instructions.',
  'Semua signals IMMEDIATE UNCLASSIFIED, semua addressees ACTION.',
];

/**
 * Lookup respons RAN per jenis pesan dan steaming time (jam).
 * Batas: ALERTING 6 jam, DISTRESS 12 jam — sesuai Appendix O.
 */
export function lookupRanResponse(
  messageType: 'ALERTING' | 'DISTRESS',
  steamingHours: number,
): RanResponseRule {
  const threshold = messageType === 'ALERTING' ? 6 : 12;
  const bucket = steamingHours < threshold
    ? ('<' + ' ' + threshold + ' jam') as RanResponseRule['steamingTime']
    : (('>=' + ' ' + threshold + ' jam') as RanResponseRule['steamingTime']);
  const rule = TABLE_O1_RAN_RESPONSE.find((r) => r.messageType === messageType && r.steamingTime === bucket);
  if (!rule) throw new Error(`RAN response tidak ditemukan: ${messageType} ${steamingHours} jam`);
  return rule;
}

/** Lookup tier SRU (Table M-1) per nomor tier. */
export function lookupSruTier(tier: string): SruTier | undefined {
  const t = tier.trim().toLowerCase();
  return TABLE_M1_SRU_TIERS.find(
    (x) => x.tier.toLowerCase() === t || (t === 'supplementary' && x.tier.toLowerCase().startsWith('supplementary')),
  );
}
