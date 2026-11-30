/**
 * MONTE CARLO — Web Worker mesin simulasi (spesifikasi §3).
 *
 * Worker menerima {type:'run', params, env} dan memompa progres; batal via
 * {type:'cancel'}. Semua perhitungan berat (drift, stranding, kontur) di
 * sini supaya UI tetap responsif.
 */

import { runMonteCarlo } from './engine';
import type { WorkerRequest, WorkerResponse } from './types';

let cancelled = false;

const ctx = self as unknown as {
  postMessage: (msg: WorkerResponse) => void;
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
};

ctx.onmessage = (e: MessageEvent<WorkerRequest>): void => {
  const msg = e.data;
  if (msg.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (msg.type === 'run') {
    cancelled = false;
    try {
      const result = runMonteCarlo(msg.params, msg.env ?? null, {
        onProgress: (frac, stage) => {
          ctx.postMessage({ type: 'progress', frac, stage });
        },
        shouldCancel: () => cancelled,
      });
      ctx.postMessage({ type: 'done', result });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Kesalahan tidak diketahui pada simulasi.';
      ctx.postMessage({ type: 'error', message });
    }
  }
};
