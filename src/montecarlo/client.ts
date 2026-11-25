/**
 * MONTE CARLO — fasad klien worker (UI-side): jalankan/batal dengan Promise.
 * Fallback: bila Web Worker tidak tersedia (lingkungan uji), jalankan engine
 * langsung di thread utama (tetap deterministik).
 */

import { runMonteCarlo } from './engine';
import type { EnvSeries, McParams, McResult } from './types';

export interface McRunner {
  run(params: McParams, env: EnvSeries | null, onProgress: (frac: number, stage: string) => void): Promise<McResult>;
  cancel(): void;
  dispose(): void;
}

export function createRunner(): McRunner {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url));
  } catch {
    worker = null; // fallback sinkron di bawah
  }
  if (!worker) {
    let cancelFlag = false;
    return {
      run: async (params, env, onProgress) => {
        cancelFlag = false;
        return runMonteCarlo(params, env, {
          onProgress,
          shouldCancel: () => cancelFlag,
        });
      },
      cancel: () => {
        cancelFlag = true;
      },
      dispose: () => undefined,
    };
  }
  let pendingReject: ((err: Error) => void) | null = null;
  return {
    run: (params, env, onProgress) =>
      new Promise<McResult>((resolve, reject) => {
        const w = worker as Worker;
        pendingReject = reject;
        const onMsg = (ev: MessageEvent): void => {
          const msg = ev.data as
            | { type: 'progress'; frac: number; stage: string }
            | { type: 'done'; result: McResult }
            | { type: 'error'; message: string };
          if (msg.type === 'progress') onProgress(msg.frac, msg.stage);
          else if (msg.type === 'done') {
            w.removeEventListener('message', onMsg);
            resolve(msg.result);
          } else {
            w.removeEventListener('message', onMsg);
            reject(new Error(msg.message));
          }
        };
        w.addEventListener('message', onMsg);
        w.postMessage({ type: 'run', params, env });
      }),
    cancel: () => {
      worker?.postMessage({ type: 'cancel' });
      pendingReject?.(new Error('DIBATALKAN'));
    },
    dispose: () => {
      worker?.terminate();
      worker = null;
    },
  };
}
