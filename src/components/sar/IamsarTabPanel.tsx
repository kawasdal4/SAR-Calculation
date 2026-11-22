'use client';

/**
 * WIRING UI IAMSAR — dispatcher per-tab profil IAMSAR.
 *
 * Tab yang sudah dipasang panelnya dirender langsung; tab lain tetap
 * halaman kerangka. Batch 1: AWA (K-10), Aero Drift (K-6/K-7), ASW (K-19)
 * punya tab sendiri (satu form asli = satu tab); WS 1 memuat rantai datum
 * (K-13/K-14 + TWC + WC + LW + E). Konten IAMSAR mandiri (pemisahan state
 * §5b) — hanya identitas profil + tab aktif yang diterima dari page.tsx.
 */

import type { JSX } from 'react';
import ProfileSkeletonPage from './ProfileSkeletonPage';
import IamsarWs1FormTab from './iamsarForm/IamsarWs1FormTab';
import IamsarAwaFormTab from './iamsarForm/IamsarAwaFormTab';
import IamsarAdwFormTab from './iamsarForm/IamsarAdwFormTab';
import IamsarAswFormTab from './iamsarForm/IamsarAswFormTab';
import IamsarSweepWidthWorksheet from './IamsarSweepWidthWorksheet';
import IamsarPatternWorksheet from './IamsarPatternWorksheet';
import IamsarFormsWorksheet from './IamsarFormsWorksheet';
import IamsarChainSummary from './IamsarChainSummary';
import { TabsContent } from '@/components/ui/tabs';
import { iamsarProfile } from '@/methods/iamsar';

const PANELS: Record<string, () => JSX.Element> = {
  // Batch 1: form asli App. K penuh — AWA (K-10), ADW (K-6/K-7), ASW (K-19)
  // masing-masing satu tab; WS 1 = rantai datum (K-13/K-14 + TWC + WC + LW + E).
  awa: IamsarAwaFormTab,
  aero: IamsarAdwFormTab,
  asw: IamsarAswFormTab,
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
