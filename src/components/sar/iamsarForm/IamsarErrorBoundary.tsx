'use client';

/**
 * PENGAMAN RENDER PUSAT KEPUTUSAN IAMSAR (laporan operator produksi):
 * klik "tombol notifikasi keputusan" memicu "Application error: a client-side
 * exception has occurred" yang menjatuhkan SELURUH halaman. Error boundary ini
 * MEMBATASI ledakan render pada komponen keputusan saja — aplikasi tetap
 * berjalan, bell keputusan tetap tersedia, dan kesalahan ditampilkan sebagai
 * panel ringkas yang bisa dicoba lagi / ditutup (bukan layar mati Next.js).
 */

import { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface IamsarErrorBoundaryProps {
  /** Label komponen pada pesan kesalahan (mis. "Pusat Keputusan IAMSAR"). */
  label: string;
  children: ReactNode;
}

interface IamsarErrorBoundaryState {
  error: unknown | null;
}

export default class IamsarErrorBoundary extends Component<IamsarErrorBoundaryProps, IamsarErrorBoundaryState> {
  state: IamsarErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): IamsarErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: unknown, info: { componentStack: string }): void {
    console.error(`[IamsarErrorBoundary] ${this.props.label} gagal render:`, error, info?.componentStack);
  }

  render(): ReactNode {
    if (this.state.error === null) return this.props.children;
    const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error);
    return (
      <div className="flex flex-col items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3">
        <span className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          {this.props.label} tidak dapat ditampilkan dengan data saat ini — aplikasi tetap berjalan.
        </span>
        <p className="text-[11px] leading-relaxed text-rose-800">
          Penyebab: {message}. Periksa konsol browser untuk detail lengkap. Bila data lokal lama/korup, gunakan
          tombol &quot;Bersihkan Semua&quot; lalu muat ulang kasus. Tekan &quot;Coba lagi&quot; setelah diperbaiki.
        </p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-600"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Coba lagi
        </button>
      </div>
    );
  }
}
