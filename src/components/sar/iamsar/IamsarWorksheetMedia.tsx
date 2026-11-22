'use client';

/**
 * IamsarWorksheetMedia — seksi MEDIA PLOT per worksheet profil IAMSAR.
 *
 * Memasang fitur Peta Darat, Peta ONC, dan UPS (copy fitur dari profil
 * AusSAR — komponen fork mandiri di folder iamsar/, TANPA wiring ke
 * AusSAR) ke worksheet IAMSAR yang menggunakannya, mengikuti spesifikasi
 * "Worksheet yang Memerlukan Plotting Peta, Chart, UPS & MB" (IAMSAR
 * 2022) bagian A/§B + aturan MAP-16/17/18:
 *  - Media utama mengikuti LOKASI LKP (laut → Peta Laut — sudah ada panel
 *    geometri IAMSAR; darat → Peta Darat), bukan jenis SRU.
 *  - Peta Darat + ONC bersama bila LKP darat & SRU udara (ONC hanya
 *    referensi navigasi udara — tidak menggantikan Peta Darat).
 *  - UPS = lembar plotting vektor/posisi lokal (AWA, Marine Datum).
 *
 * Keputusan provenance: 'Planner decision' (aturan plotMediaDomain.ts —
 * bukan nilai engine; tanpa silent default).
 */

import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Map as MapIcon, Plane, Mountain, Info } from 'lucide-react';
import { IAMSAR_PLOT_MEDIA_PROVENANCE } from '@/methods/iamsar/plotMediaDomain';

// Leaflet butuh window → semua media didaftarkan dynamic ssr:false
// (pola yang sama dengan pemakaian fitur peta di profil AusSAR).
const IamsarLandMap = dynamic(() => import('./IamsarLandMap'), { ssr: false });
const IamsarOncMap = dynamic(() => import('./IamsarOncMap'), { ssr: false });
const IamsarUpsSheet = dynamic(() => import('./IamsarUpsSheet'), { ssr: false });

type MediaKind = 'darat' | 'onc' | 'ups';

interface MediaSpec {
  media: MediaKind[];
  /** Dasar penempatan menurut spesifikasi (ditampilkan ke operator). */
  alasan: string;
}

/** Matriks media per tab IAMSAR — turunan langsung spesifikasi §B. */
export const WORKSHEET_MEDIA: Record<string, MediaSpec> = {
  awa: {
    media: ['ups'],
    alasan:
      'AWA (K-10): Manoeuvring Board atau UPS untuk plot vektor kontribusi angin per interval — chart/calculator juga diperbolehkan instruksi (spesifikasi §B baris AWA; K-10–K-11).',
  },
  ws1: {
    media: ['ups'],
    alasan:
      'Marine Datum (K-13/K-14): UPS atau chart untuk memplot starting position, drift, datum kiri/kanan dan mengukur jarak DD (spesifikasi §B Marine Datum; K-12–K-18).',
  },
  aero: {
    media: ['darat', 'onc'],
    alasan:
      'Aeronautical Drift (K-6/K-7): media mengikuti domain LKP — Peta Darat bila LKP darat; bila SRU udara dikerahkan, ONC menjadi referensi tambahan BERSAMA Peta Darat (MAP-17); LKP laut tetap Peta Laut (MAP-16).',
  },
  land: {
    media: ['darat', 'onc'],
    alasan:
      'Pencarian darat: Peta Darat/topografi adalah peta utama (Vol III §12 — fasilitas darat dibekali peta skala besar dengan area ditandai); ONC hanya referensi navigasi udara, bukan pengganti (MAP-18).',
  },
  ea: {
    media: ['darat', 'onc'],
    alasan:
      'Effort Allocation (L-7/L-8): plot circle/adjusted search area/corner points pada suitable chart — Peta Darat untuk area darat; ONC referensi udara bila SRU udara; UPS hanya alat plot manual lokal.',
  },
  'ea-gen': {
    media: ['darat', 'onc'],
    alasan:
      'Generalized EA (L-18/L-19): tiga trial area digambar di probability map sesuai domain — Peta Darat untuk probability area darat; ONC referensi udara tambahan.',
  },
  mpm: {
    media: ['darat', 'onc'],
    alasan:
      'Peta Awal App. M: probability grid digambar pada chart/map overlay — Peta Darat bila LKP/domain darat; ONC mendampingi untuk gambaran navigasi udara (bukan media detail).',
  },
  sap: {
    media: ['darat', 'onc'],
    alasan:
      'Search Action Plan (L-23/24): boundary, corner points, CSP, creep pada media sesuai LKP — Peta Darat bila LKP darat; bila SRU udara, Peta Darat BERSAMA ONC.',
  },
  'search-pattern': {
    media: ['darat', 'onc'],
    alasan:
      'Pola & Rute (Vol II §5.5 / Vol III §12): CSP, leg, turn points, track spacing digambar pada media sesuai tugas yang dinavigasi — Peta Darat untuk operasi darat, ONC perspektif udara.',
  },
  eval: {
    media: ['darat', 'onc'],
    alasan:
      'Search Evaluation (L-28): sub-area diplot pada probability map media yang sama dengan awal — Peta Darat bila domain darat; ONC hanya konteks/rute udara (evaluasi tetap Peta Darat).',
  },
};

const MEDIA_LABEL: Record<MediaKind, string> = {
  darat: 'Peta Darat — media utama area pencarian (LKP darat)',
  onc: 'Peta ONC — referensi navigasi udara (bersama Peta Darat)',
  ups: 'UPS — lembar plotting vektor & posisi (alat bantu lokal)',
};

export default function IamsarWorksheetMedia({ worksheet }: { worksheet: string }) {
  const spec = WORKSHEET_MEDIA[worksheet];
  if (!spec) return null; // tab tanpa media per matriks (Zta, ASW, TWC, …) — tidak dipasang

  const has = (k: MediaKind) => spec.media.includes(k);
  const pairGrid = has('darat') && has('onc');

  return (
    <Card data-sar-component="iamsar-worksheet-media">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <MapIcon className="h-4 w-4 text-slate-500" /> Media Plot Worksheet
          <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
            {IAMSAR_PLOT_MEDIA_PROVENANCE} · spesifikasi plotting IAMSAR 2022
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            {spec.alasan}{' '}
            <span className="text-sky-700">
              Fitur media dicopy dari profil AusSAR sebagai instance mandiri IAMSAR — tanpa wiring
              state/worksheet antar-profil.
            </span>
          </p>
        </div>

        {pairGrid ? (
          <div className="grid gap-3 xl:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <Mountain className="h-3.5 w-3.5 text-amber-600" /> {MEDIA_LABEL.darat}
              </div>
              <IamsarLandMap center={{ lat: -2.5, lng: 118 }} zoom={6} height="420px" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <Plane className="h-3.5 w-3.5 text-sky-600" /> {MEDIA_LABEL.onc}
              </div>
              <IamsarOncMap height="420px" />
            </div>
          </div>
        ) : null}

        {has('ups') ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <MapIcon className="h-3.5 w-3.5 text-slate-500" /> {MEDIA_LABEL.ups}
            </div>
            <IamsarUpsSheet />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
