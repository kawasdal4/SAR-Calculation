/**
 * 6I — Uji ekspor form & checklist IAMSAR Vol III.
 *
 * VERIFIED: renderer memformat BuiltForm dari engine 6H (volIIIFormsN.ts,
 * semua field dari teks tercetak Vol III 2022) — label edisi pada setiap
 * lembar, penanda wajib kosong, checklist App. F, dan label edisi pada
 * keluaran App. L-23 yang disahkan (renderSearchActionPlanText).
 */
import { describe, expect, test } from 'bun:test';
import {
  IAMSAR_OUTPUT_EDITION,
  MISSING_VALUE_MARK,
  editionHeaderLine,
  renderActionPlanMessageText,
  renderBriefingText,
  renderDebriefingText,
  renderMultipleAircraftChecklistText,
  renderSitrepText,
  renderVolIIIFormsPack,
  renderWorksheetAttachmentsText,
} from '../src/lib/sar/iamsarVolIIIExport';
import { renderSearchActionPlanText, buildSearchActionPlanData } from '../src/lib/sar/searchActionPlan';
import { VOLIII_FORMS_EDITION } from '../src/methods/iamsar/volIIIFormsN';

const SITREP_OK = {
  priority: 'DISTRESS',
  dateTime: '212130Z NOV 2026',
  from: 'RCC JAKARTA',
  to: 'OSC KRI NALA',
  sitrepNumber: 'SAR SITREP (1)',
  casualtyIdentity: 'KM SINKA (YD-2211, IDN)',
  position: '03 21.5N 127 24.8E',
  situation: 'sinking 211900Z NOV 2026',
  personsAtRisk: '12',
  assistanceRequired: 'SRU udara & laut',
  coordinatingRCC: 'RCC JAKARTA',
};

describe('Label edisi (6I)', () => {
  test('IAMSAR_OUTPUT_EDITION + header per lembar', () => {
    expect(IAMSAR_OUTPUT_EDITION).toBe('IAMSAR Manual 2022 (Vol I–III)');
    const header = editionHeaderLine('SITREP SHORT FORM (App. D)');
    expect(header).toContain('SITREP SHORT FORM');
    expect(header).toContain(VOLIII_FORMS_EDITION);
    expect(header).toContain(IAMSAR_OUTPUT_EDITION);
  });

  test('keluaran App. L-23 yang disahkan membawa label edisi', () => {
    const lkp = { lat: 3.2, lng: 127.3 };
    const data = buildSearchActionPlanData({
      caseTitle: 'LATISAR 1',
      fromRcc: 'RCC JAKARTA',
      emergencyPhase: 'DISTRESS',
      searchObjectId: 'KM SINKA',
      flagState: 'IDN',
      causeDescription: 'sinking',
      generalLocation: 'Laut Maluku',
      personsOnBoard: 12,
      lkp,
      datumLeft: { lat: 3.25, lng: 127.35 },
      datumRight: { lat: 3.15, lng: 127.25 },
      driftDistanceNm: 4.2,
      divergenceDistanceNm: 6.0,
      E_nm: 3.8,
      Zta_nm2: 560,
      Ro_nm: 4.1,
      Ao_nm2: 52.8,
      coverageFactor: 1.0,
      POD_pct: 85,
      trackSpacing_nm: 2.4,
      searchAreaLength_nm: 30,
      searchAreaWidth_nm: 12,
      searchAreaCenter: lkp,
      searchAreaOrientationDeg: 45,
      aswDirFrom: 90,
      aswSpeedKts: 10,
      awaDirFrom: 90,
      awaSpeedKts: 10,
      twcDir: 45,
      twcSpeed: 0.5,
      lwLeftDir: 170,
      lwRightDir: 10,
      lwSpeed: 1.2,
      facilities: [{ name: 'B-1712', speed: 140 }],
    });
    const text = renderSearchActionPlanText(data);
    expect(text.split('\n')[0]).toContain('EDISI:');
    expect(text).toContain(IAMSAR_OUTPUT_EDITION);
    expect(text).toContain('FROM: RCC JAKARTA');
    expect(text).toContain('KM SINKA');
    expect(text).toContain('MSG DTG:');
  });
});

describe('Renderer SITREP / briefing / debriefing / action plan', () => {
  test('SITREP short terisi: semua label + tanpa penanda kosong', () => {
    const text = renderSitrepText('short', SITREP_OK);
    expect(text).toContain('[SITREP SHORT FORM (App. D)]');
    expect(text).toContain('Transmission priority (distress/urgency, etc.): DISTRESS');
    expect(text).toContain('Coordinating RCC: RCC JAKARTA');
    expect(text).not.toContain(MISSING_VALUE_MARK);
    expect(text).toContain('Note 5'); // 6 catatan App. D terlampir
  });

  test('SITREP kosong: penanda BELUM DIISI + daftar wajib', () => {
    const text = renderSitrepText('short', {});
    expect(text).toContain(MISSING_VALUE_MARK);
    expect(text).toContain('WAJIB BELUM DIISI (11)');
  });

  test('SITREP final memakai full form + Status of case (§9)', () => {
    const text = renderSitrepText('short', SITREP_OK, { final: true, onScene: true });
    expect(text).toContain('SITREP FINAL (App. D note 6)');
    expect(text).toContain('Status of case');
    expect(text).toContain('Future plans');
  });

  test('briefing / debriefing terisi & kosong', () => {
    const b = renderBriefingText({ sar: 'SAR 2/2026', date: '21 NOV 2026', searchCraftNumber: 'B-1712', natureOfDistress: 'ditching', objectType: 'AC500', objectNumber: 'PK-TAL', objectPob: '8', area: 'A-1', typeOfSearch: 'PS', commenceSearch: '03 20N 127 30E', coordinatingAgency: 'RCC JAKARTA', progressTo: 'OSC', progressEveryH: '1' });
    expect(b).toContain('[SAR BRIEFING FORM (App. E)]');
    expect(b).toContain('Commence search at (position) and track (N-S) (E-W): 03 20N 127 30E');
    expect(b).not.toContain('WAJIB BELUM DIISI'); // semua wajib terisi; opsional boleh kosong
    const d = renderDebriefingText({ sar: 'SAR 2/2026', searchCraft: 'B-1712', date: '21 NOV 2026', areaActuallySearched: 'A-1', typeOfSearch: 'PS', dateName: '21 NOV 2026 — Bhaskara' });
    expect(d).toContain('[SAR DEBRIEFING FORM (App. E)]');
    expect(d).toContain('Area actually searched: A-1');
    expect(renderBriefingText({}).length).toBeGreaterThan(400);
  });

  test('action plan message: 7 bagian berurutan di teks', () => {
    const text = renderActionPlanMessageText({});
    const order = ['== Situation ==', '== Action ==', '== Search area(s) ==', '== Execution ==', '== Coordination required ==', '== Communications ==', '== Reports =='];
    let pos = -1;
    for (const sec of order) {
      const at = text.indexOf(sec);
      expect(at).toBeGreaterThan(pos);
      pos = at;
    }
    expect(text).toContain('WAJIB BELUM DIISI (10)');
  });
});

describe('Checklist App. F & lampiran lembar kerja', () => {
  test('matriks 17 baris dengan penanda X per peran', () => {
    const text = renderMultipleAircraftChecklistText();
    expect(text).toContain('[CHECKLIST MULTIPLE AIRCRAFT SAR OPERATIONS (App. F)]');
    expect(text).toContain('01  Declare emergency phase');
    expect(text.split('\n').filter((l) => /^1[0-7]\s|^\d2\s|^\d\d\s/.test(l)).length).toBe(17);
    expect(text).toContain('ACO=. SMC=X ATS=. SRU=.'); // baris 1: hanya SMC
    expect(text).toContain('ACO=. SMC=. ATS=. SRU=X'); // baris 10/11: hanya SRU
  });

  test('lampiran lembar kerja workbook (T=85% + action plan + notes)', () => {
    const text = renderWorksheetAttachmentsText();
    expect(text).toContain('[LEMBAR KERJA — WORKBOOK OPTIMAL SEARCH PLANNING');
    expect(text).toContain('T = 85%');
    expect(text).toContain('P1-P4');
    expect(text).toContain('Note 1:');
  });
});

describe('Paket gabungan', () => {
  test('renderVolIIIFormsPack memuat semua blok berlabel edisi', () => {
    const pack = renderVolIIIFormsPack({
      sitrep: SITREP_OK,
      briefing: { sar: 'SAR 2/2026' },
      debriefing: { sar: 'SAR 2/2026' },
      actionPlan: { pob: '12' },
    }, { sitrepKind: 'short' });
    expect(pack).toContain('PAKET FORM & CHECKLIST IAMSAR VOL III');
    expect(pack).toContain('[SITREP SHORT FORM (App. D)]');
    expect(pack).toContain('[SAR BRIEFING FORM (App. E)]');
    expect(pack).toContain('[SAR DEBRIEFING FORM (App. E)]');
    expect(pack).toContain('[SEARCH ACTION PLAN MESSAGE (§12, tujuh bagian)]');
    expect(pack).toContain('[CHECKLIST MULTIPLE AIRCRAFT SAR OPERATIONS (App. F)]');
    expect(pack).toContain('[LEMBAR KERJA — WORKBOOK OPTIMAL SEARCH PLANNING');
    expect(pack.split(IAMSAR_OUTPUT_EDITION).length).toBeGreaterThan(5);
  });
});
