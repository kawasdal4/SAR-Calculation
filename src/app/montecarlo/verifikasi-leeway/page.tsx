import type { Metadata } from 'next';

import MCLeewayVerify from '@/montecarlo/components/MCLeewayVerify';

export const metadata: Metadata = {
  title: 'Verifikasi Leeway — Profil Monte Carlo',
};

/** Route HANYA BACA: verifikasi data leeway terhadap Figure N-2/N-3 IAMSAR. */
export default function VerifikasiLeewayPage() {
  return <MCLeewayVerify />;
}
