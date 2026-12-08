'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Info,
  ShieldCheck,
} from 'lucide-react';
import PortalHeroPanel from '@/components/auth/PortalHeroPanel';

/**
 * Lupa password — dua langkah:
 *   1. Masukkan Email/NIP → kode reset dibuat (berlaku 30 menit).
 *   2. Masukkan kode reset + password baru → password diganti.
 * Karena portal belum terhubung layanan email (SMTP), kode reset
 * ditampilkan langsung di layar. Saat SMTP tersedia, kirim kode ke
 * email akun dan hapus penampilan kode (lihat API forgot-password).
 */
export default function LupaPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');

  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Gagal memproses permintaan.');
        return;
      }
      if (data.resetToken) {
        setCode(data.resetToken);
        setInfo(
          'Kode reset berhasil dibuat. Kode sudah diisi otomatis di langkah berikutnya dan berlaku 30 menit.',
        );
        setStep('reset');
      } else {
        setInfo(
          'Jika Email/NIP terdaftar, kode reset akan dikirim. Periksa dan coba lagi bila tidak menerima kode.',
        );
      }
    } catch {
      setError('Tidak dapat menghubungi server.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Konfirmasi password tidak sama.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: code, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Gagal mengganti password.');
        return;
      }
      setStep('done');
    } catch {
      setError('Tidak dapat menghubungi server.');
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    'w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-11 pr-4 text-sm text-slate-800 placeholder-slate-400 shadow-sm outline-none transition duration-300 focus:border-sar-primary-hover focus:ring-2 focus:ring-sar-primary-light/50 sm:py-3';

  return (
    <div className="flex min-h-dvh flex-col bg-sar-surface-low lg:h-dvh lg:flex-row lg:overflow-hidden">
      {/* Panel hero kiri — sama dengan halaman login (desain Stitch). */}
      <PortalHeroPanel />

      <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className="w-full max-w-md rounded-2xl border-t-4 border-sar-primary bg-white px-6 py-6 shadow-xl ring-1 ring-sar-outline-variant/60 sm:px-10"
      >
        <div className="flex justify-center">
          <motion.div
            initial={{ scale: 0.8, rotate: -8 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-sar-primary-hover to-sar-primary text-white shadow-lg shadow-sar-primary/30"
          >
            <KeyRound className="h-7 w-7" />
          </motion.div>
        </div>
        <h1 className="mt-3 text-center text-[18px] leading-6 font-semibold text-slate-800">
          Lupa Password?
        </h1>
        <p className="mt-1 text-center text-xs text-slate-500">
          Masukkan Email atau NIP akun untuk membuat kode reset, lalu pasang
          password baru.
        </p>

        {/* Info kode (sukses request) */}
        <AnimatePresence>
          {info && (
            <motion.p
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-4 flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-xs font-medium leading-relaxed text-sky-700 ring-1 ring-sky-200"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              {info}
            </motion.p>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {step === 'request' && (
            <motion.form
              key="request"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
              onSubmit={handleRequest}
              className="mt-5 space-y-3"
            >
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 sm:h-5 sm:w-5" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Email / NIP akun"
                  required
                  className={inputCls}
                />
              </div>
              {error && (
                <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600 ring-1 ring-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sar-primary-hover to-sar-primary py-3 text-[13px] font-medium leading-[18px] tracking-[0.1px] text-white shadow-md shadow-sar-primary/30 transition hover:from-sar-primary hover:to-[#00573C] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                {busy ? 'Memproses...' : 'Buat Kode Reset'}
              </motion.button>
            </motion.form>
          )}

          {step === 'reset' && (
            <motion.form
              key="reset"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
              onSubmit={handleReset}
              className="mt-5 space-y-3"
            >
              <div className="relative">
                <ShieldCheck className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 sm:h-5 sm:w-5" />
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Kode reset"
                  required
                  className={`${inputCls} font-mono tracking-wide`}
                />
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 sm:h-5 sm:w-5" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password baru (min. 6 karakter)"
                  autoComplete="new-password"
                  required
                  className={`${inputCls} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPass ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
              <input
                type={showPass ? 'text' : 'password'}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Ulangi password baru"
                autoComplete="new-password"
                required
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-4 text-sm text-slate-800 placeholder-slate-400 shadow-sm outline-none transition duration-300 focus:border-sar-primary-hover focus:ring-2 focus:ring-sar-primary-light/50 sm:py-3"
              />
              {error && (
                <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600 ring-1 ring-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sar-primary-hover to-sar-primary py-3 text-[13px] font-medium leading-[18px] tracking-[0.1px] text-white shadow-md shadow-sar-primary/30 transition hover:from-sar-primary hover:to-[#00573C] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {busy ? 'Menyimpan...' : 'Simpan Password Baru'}
              </motion.button>
            </motion.form>
          )}

          {step === 'done' && (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-5 space-y-4 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 14 }}
              >
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
              </motion.div>
              <p className="text-sm font-semibold text-slate-700">
                Password berhasil diganti. Silakan masuk dengan password baru.
              </p>
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sar-primary-hover to-sar-primary py-3 text-[13px] font-medium leading-[18px] tracking-[0.1px] text-white shadow-md shadow-sar-primary/30 transition hover:from-sar-primary hover:to-[#00573C]"
              >
                <ArrowLeft className="h-4 w-4" /> Kembali ke Login
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-5 border-t border-slate-200 pt-4 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-slate-500 transition hover:text-sar-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke halaman login
          </Link>
        </div>
      </motion.div>
      </div>
    </div>
  );
}
