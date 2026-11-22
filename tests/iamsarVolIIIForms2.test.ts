/**
 * Test form Vol III App. F-2…F-6 (spesifikasi klasifikasi §2/audit kekurangan
 * Vol III): radio communications plan, ACO procedure form, ACO briefing
 * checklist, SAR aircraft entry/exit reports, Pilot Information File.
 * Konten field VERIFIED dari halaman asli IAMSAR Vol III (2022) yang
 * dilampirkan pada panduan (F-2 s.d. F-6).
 */
import { describe, expect, test } from 'bun:test';
import {
  ACO_SAFETY_BRIEF_VERBATIM,
  buildAcoBriefingForm,
  buildAcoProcedureForm,
  buildAircraftEntryReport,
  buildAircraftExitReport,
  buildPilotInformationFile,
  buildRadioCommsPlan,
  PIF_REPORTING_ITEMS,
} from '../src/methods/iamsar/volIIIFormsN';
import {
  renderAcoBriefingText,
  renderAircraftEntryReportText,
  renderPilotInformationFileText,
  renderRadioCommsPlanText,
  renderVolIIIFormsPack,
} from '../src/lib/sar/iamsarVolIIIExport';

describe('Form Vol III App. F-2 — radio communications plan', () => {
  test('tautan diagram tercetak + frekuensi wajib terisi', () => {
    const f = buildRadioCommsPlan({ airToAirFreq: '123.1 MHz', sarAircraftFreq: 'VHF AM Ch 16' });
    const sections = f.sections.map((s) => s.section);
    expect(sections.some((s) => s.includes('SMC/RCC ↔ ACO'))).toBe(true);
    expect(sections.some((s) => s.includes('AIR TO AIR'))).toBe(true);
    expect(sections.some((s) => s.includes('PLATFORMS/VESSELS IN DISTRESS'))).toBe(true);
    // smcRccAcoFreq wajib & belum diisi → missing.
    expect(f.missingRequired.some((m) => m.includes('SMC/RCC'))).toBe(true);
    expect(f.notes[0]).toContain('CONTOH');
  });

  test('renderer teks menyertakan edisi', () => {
    const t = renderRadioCommsPlanText({ airToAirFreq: '123.1' });
    expect(t).toContain('RADIO COMMUNICATIONS PLAN (App. F-2)');
    expect(t).toContain('IAMSAR Vol III (2022');
  });
});

describe('Form Vol III App. F-3/F-4 — ACO procedure & briefing', () => {
  test('F-3: safety brief verbatim + waypoints entry/exit wajib', () => {
    const f = buildAcoProcedureForm({
      operation: 'OP-1', emergencyLocation: '3.4N 127.5E', identification: 'v1',
      timeZone: 'Z', acoCallSign: 'ACO-1', acoFrequency: '123.100',
      entryPoint: '3.0N 127.0E', exitPoint: '3.2N 127.3E',
      distressNature: 'aircraft down', safetyBrief: ACO_SAFETY_BRIEF_VERBATIM,
    });
    expect(f.missingRequired).toEqual([]);
    expect(f.sections.some((s) => s.section === 'Safety brief (tercetak verbatim)')).toBe(true);
  });

  test('F-4: briefing berisi QNH, organisasi, frequency plan, search mission', () => {
    const f = buildAcoBriefingForm({});
    const labels = f.sections.flatMap((s) => s.fields.map((x) => x.label)).join(' ');
    expect(labels).toContain('common altimeter setting');
    expect(labels).toContain('aircraft coordinator');
    expect(labels).toContain('hoist frequency');
    expect(labels).toContain('track spacing');
    const t = renderAcoBriefingText({});
    expect(t).toContain('ACO BRIEFING CHECKLIST (App. F-4)');
    expect(t).toContain('WAJIB BELUM DIISI');
  });
});

describe('Form Vol III App. F-5 — entry & exit reports', () => {
  test('entry report 9 item wajib; contoh pesan tercetak', () => {
    const f = buildAircraftEntryReport({});
    expect(f.sections[0].fields.length).toBe(9);
    expect(f.notes.some((n) => n.includes('20 NM / 10 menit'))).toBe(true);
    expect(f.notes.some((n) => n.includes('Lifeguard 901'))).toBe(true);
    const t = renderAircraftEntryReportText({});
    expect(t).toContain('SAR AIRCRAFT ENTRY REPORT (App. F-5)');
  });

  test('exit report 6 item (POB rescued, kebutuhan destinasi)', () => {
    const f = buildAircraftExitReport({});
    expect(f.sections[0].fields.length).toBe(6);
    expect(f.sections[0].fields.some((x) => x.label.includes('rescued'))).toBe(true);
  });
});

describe('Form Vol III App. F-6 — Pilot Information File', () => {
  test('identitas 9 item + daftar reporting + catatan advisory', () => {
    const f = buildPilotInformationFile({});
    expect(f.sections[0].fields.length).toBe(9);
    expect(PIF_REPORTING_ITEMS.some((x) => x.includes('10 minutes to completing hoist'))).toBe(true);
    expect(f.notes.some((n) => n.includes('ADVISORY'))).toBe(true);
    const t = renderPilotInformationFileText({ callSign: 'LG-901' });
    expect(t).toContain('PILOT INFORMATION FILE (App. F-6)');
    expect(t).toContain('LG-901');
  });
});

describe('Paket Vol III — form baru opsional & kompatibel', () => {
  test('paket tanpa form baru tetap render (pemanggil lama)', () => {
    const t = renderVolIIIFormsPack({
      sitrep: { priority: 'DISTRESS', dateTime: '2026-11-22 0300Z', from: 'RCC A', to: 'RCC B', sitrepNumber: '1', casualtyIdentity: 'MV X', position: '3S 127E', situation: ' distress', personsAtRisk: '12', assistanceRequired: 'SAR', coordinatingRCC: 'RCC A' },
      briefing: {}, debriefing: {}, actionPlan: {},
    });
    expect(t).toContain('PAKET FORM & CHECKLIST IAMSAR VOL III');
    expect(t).not.toContain('RADIO COMMUNICATIONS PLAN');
  });

  test('paket dengan form F-2…F-6 menyertakan semuanya', () => {
    const t = renderVolIIIFormsPack({
      sitrep: {}, briefing: {}, debriefing: {}, actionPlan: {},
      commsPlan: {}, acoProcedure: {}, acoBriefing: {}, entryReport: {}, exitReport: {}, pif: {},
    });
    for (const marker of ['RADIO COMMUNICATIONS PLAN (App. F-2)', 'ACO PROCEDURE FORM (App. F-3)', 'ACO BRIEFING CHECKLIST (App. F-4)', 'SAR AIRCRAFT ENTRY REPORT (App. F-5)', 'SAR AIRCRAFT EXIT REPORT (App. F-5)', 'PILOT INFORMATION FILE (App. F-6)']) {
      expect(t).toContain(marker);
    }
  });
});
