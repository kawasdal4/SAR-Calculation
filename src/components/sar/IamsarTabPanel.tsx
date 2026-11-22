'use client';

/**
 * WIRING UI IAMSAR — dispatcher per-tab profil IAMSAR.
 *
 * Tab yang sudah dipasang panelnya dirender langsung (di atas
 * ProfileSkeletonPage); tab lain tetap halaman kerangka. Konten IAMSAR
 * mandiri (pemisahan state §5b) — hanya identitas profil + tab aktif yang
 * diterima dari page.tsx, tanpa state AusSAR apa pun.
 */

import type { JSX } from 'react';
import ProfileSkeletonPage from './ProfileSkeletonPage';
import IamsarWs1FormTab from './iamsarForm/IamsarWs1FormTab';
import IamsarSweepWidthWorksheet from './IamsarSweepWidthWorksheet';
import IamsarPatternWorksheet from './IamsarPatternWorksheet';
import IamsarFormsWorksheet from './IamsarFormsWorksheet';
import IamsarChainSummary from './IamsarChainSummary';
import { TabsContent } from '@/components/ui/tabs';
import { iamsarProfile } from '@/methods/iamsar';

const PANELS: Record<string, () => JSX.Element> = {
  // R1 pilot: ws1 = FORM ASLI App. K-13/K-14 (latar PDF + overlay) —
  // panel tiruan IamsarDatumWorksheet dinonaktifkan dari render (hapus
  // total menyusul di R4 setelah semua tab beralih ke form asli).
  ws1: IamsarWs1FormTab,
  ws2: IamsarSweepWidthWorksheet,
  'search-pattern': IamsarPatternWorksheet,
  'briefing-debrief': IamsarFormsWorksheet,
  'all-worksheets': IamsarChainSummary,
};

export default function IamsarTabPanel({ activeTab }: { activeTab: string }) {
  const Panel = PANELS[activeTab];
  if (!Panel) {
    return <ProfileSkeletonPage profile={iamsarProfile} activeTab={activeTab} />;
  }
  return (
    <TabsContent value={activeTab} className="mt-0 space-y-4" key={`iamsar-${activeTab}`}>
      <Panel />
    </TabsContent>
  );
}
