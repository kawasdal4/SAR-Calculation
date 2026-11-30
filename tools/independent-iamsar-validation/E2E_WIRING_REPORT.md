# E2E WORKSHEET WIRING REPORT — IAMSAR multi-SRU

Tanggal: 2026-01 (post koreksi geodesi WGS-84)
Baseline kerja: commit `ee78bfd`
Status ringkas: **PASS (software wiring)** · Planner approval: **NOT_VALIDATED** · Operasional: **OPERATIONAL_VALIDATION_PENDING**

## 1. Tujuan

Membuktikan rantai data lengkap

```
Datum → Zta → Effort Allocation → Search Sub-area → Multi-Unit Pattern
  → CSP / Exit Point → Air/Sea Asset Allocation → Search Action Plan
```

tetap konsisten — identifier tidak berubah/tertukar/terduplikasi, setiap SRU
terisolasi, Final S diperbarui dengan benar, dan audit history tersimpan —
dengan **mekanisme persistensi aktual aplikasi**, bukan helper terpisah.

## 2. Bukti test (`tests/e2eIamsarWiring.test.ts` — 5 test, 55 assertion, semua PASS)

### 13.1 Rantai lengkap: simpan → muat ulang → konsisten

Mekanisme persist yang dipakai (aktual, bukan stub):

| Lapisan | Mekanisme | Peran |
|---|---|---|
| Server | `POST /api/sar-cases` + `GET /api/sar-cases/[id]` (NextRequest sesungguhnya, cookie sesi HMAC, Prisma **SQLite** temp) | Save/Load Case profil IAMSAR |
| Browser | `iamsarAssetAllocStore` (`sar.iamsar.assetAlloc.<domain>` localStorage) + `IAMSAR_OPERATION_GROUP_KEY` | State planner alokasi aset & operation group |

Skenario: SRU-01 (CS aircraft, sub-area A-1), SRU-02 (PS aircraft, sub-area A-2),
SRU-03 (vessel). Sub-area diambil dari **canonical overall search area**
(100×40 NM, 1 subdivisi, shared boundary tercatat 40 NM).

Hasil verifikasi setelah POST → GET → baca ulang persist:

- `groupReloaded.caseId === caseId` (Case ID dari server), `operationId`,
  `datumId`, `searchPlanId` identik.
- `plan01Reloaded.assetId / plan02Reloaded.assetId / plan03Reloaded.assetId`
  identik dengan sebelum simpan; 3 ID unik (tidak ada tertukar/duplikat).
- Geometri recompute dari data hasil reload **identik bitwise**
  (JSON.stringify waypoint sama).
- Audit history ikut terpersist (`history` length 1 dengan `sNm` final &
  `prevSnm` preliminary).
- `validateIamsarSubAreas(..., canonical)` → check `canonical-topology` PASS.
- `validateIamsarCsc` pada unit nyata: 10 midpoint crossings, `baselineStatus`
  = `THEORETICAL_BASELINE_PASS`, `initialPhase.aligned` = true.

### 13.2 Per-SRU isolation

Ubah S pada SRU-01 (2 → 4 NM):

- CSP SRU-01 **berubah** (bergantung S). ✔
- Transit SRU-01 **diperbarui** mengikuti CSP baru (jarak Go berubah > 0.1 NM). ✔
- Geometri SRU-02 dan SRU-03 hasil recompute **identik bitwise** dengan
  sebelum perubahan (tidak ada data global yang menimpa). ✔
- Allocation SRU-02 (`calculateIamsarSruAsset`) identik bitwise. ✔

### 13.3 Search Action Plan consistency

Baris SAP dibangun dari **sumber yang sama** dengan tampilan SAP (plan +
`resolveEffectiveTrackSpacing` + `computeAssetPatternGeometry` +
`effectivePlanPoints`):

- Setiap SRU membawa: Search Area (subAreaId), Pattern (code), CSP, Track
  Spacing, Search Altitude, Commence Time, Call Sign, Exit Point.
- Sumber berubah (S 2 → 3) → SAP baris menunjukkan S=3 dan CSP baru; nilai
  lama tidak mungkin tertinggal karena tidak ada snapshot terpisah. ✔

### 13.4 Audit history

`recordChainIteration` bersifat **append-only**:

- Iterasi ke-1 (preliminary) → iterasi ke-2 (ea-final, S 2 → 4, `prevSnm=2`).
- Entri pertama tidak pernah berubah (`history[0]` sama persis sebelum/sesudah).
- Field audit lengkap: `n`, `at` (timestamp ISO), `sNm`, `prevSnm`, `sSource`,
  `csp`, `exit`, `transitGo/Back`, `oseMinutes`, `ztaNm2`, `trigger`.
- `countTrackSpacingChanges(plan) === 1`. ✔

### Multi-unit validation

`validateIamsarMultiUnit` dan `validateZoneIntersections` berjalan tanpa
melempar pada konfigurasi multi-SRU (warnings bersifat actionable, bukan
kegagalan).

## 3. Lingkungan & infrastruktur test

- `bunfig.toml` → `[test] preload = tests/testPreload.ts`: menjamin
  `DATABASE_URL` (sqlite temp `/tmp/sar-e2e-test.db`) dan `SAR_AUTH_SECRET`
  terpasang **sebelum** modul test mana pun dimuat, dan menyiapkan skema
  sqlite (push) bila file belum ada — sehingga singleton PrismaClient selalu
  benar terlepas dari urutan impor file test.
- Perbaikan kebal yang menyertai (bug nyata yang ditemukan E2E):
  handler `POST /api/sar-cases` dan `PUT /api/sar-cases/[id]` kini membaca
  body **sekali sebagai teks** sebelum `withSchemaHeal` — retry attempt kedua
  tidak lagi gagal dengan "Body already used".

## 4. Batas

- Test ini membuktikan **konsistensi perangkat lunak** lintas worksheet dan
  persistensi. Ia BUKAN validasi operasional dan BUKAN persetujuan planner.
- Full UI (DOM) tidak direplay; lapisan yang diuji adalah store/persist yang
  sama dengan yang dipakai komponen UI.
- Skema sqlite temp dibuat khusus test; tidak ada data operasi pengguna yang
  disentuh atau dimigrasi.

## 5. Cara menjalankan

```bash
bun test tests/e2eIamsarWiring.test.ts   # E2E wiring saja
bun test                                  # seluruh suite (termasuk E2E)
```
