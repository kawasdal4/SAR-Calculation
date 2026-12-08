'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  GraduationCap,
  KeyRound,
} from 'lucide-react';
import CopyrightFooter from '@/components/sar/CopyrightFooter';
import PortalHeroPanel from '@/components/auth/PortalHeroPanel';
import { clearIamsarWorkspaceData } from '@/lib/sar/iamsarFormState';

/**
 * Portal login — desain Google Stitch "Login Premium Animasi":
 * panel hero kiri navy + radar animasi (PortalHeroPanel) + kartu putih kanan.
 * Animasi kartu (framer-motion): entrance stagger, shimmer saat memproses,
 * shake saat error. Layout compact: satu viewport tanpa scroll di desktop.
 */

const item: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: 'easeOut' } },
};

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      if (res.ok) {
        // PERMINTAAN OPERATOR: setelah login, semua worksheet profil IAMSAR
        // dalam keadaan BERSIH (angka '0', teks '-', tanpa lingkaran default).
        // Hapus seluruh data instansi IAMSAR dari sesi browser ini supaya
        // sisa isian sesi/akun sebelumnya tidak terbawa ke worksheet.
        clearIamsarWorkspaceData();
        router.replace('/');
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Gagal masuk. Coba lagi.');
    } catch {
      setError('Tidak dapat menghubungi server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100 lg:h-dvh lg:flex-row lg:overflow-hidden">
      {/* Panel hero kiri — desain Stitch: navy + radar animasi + lockup BASARNAS. */}
      <PortalHeroPanel />

      {/* Panel kanan — kartu login + copyright, scroll internal hanya cadangan */}
      <div className="relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto px-4 py-3 sm:px-8 sm:py-4">
        {/* Latar terang polos ala Stitch (light surface) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-sar-surface-low" />

        <div className="relative z-20 my-auto flex w-full flex-col items-center">
          {/* Kartu login — entrance naik + judul stagger */}
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15, ease: 'easeOut' }}
            className="w-full max-w-md rounded-2xl border-t-4 border-sar-primary bg-white px-6 py-4 shadow-xl ring-1 ring-sar-outline-variant/60 sm:px-10 sm:py-6"
          >
            {/* Logo + judul */}
            <motion.div
              variants={item}
              initial="hidden"
              animate="show"
              className="flex justify-center"
            >
              <Image
                src="/images/sar-calculator-logo.png"
                alt="SAR Calculator"
                width={330}
                height={122}
                priority
                className="h-auto w-44 sm:w-60"
              />
            </motion.div>
            <motion.p
              variants={item}
              initial="hidden"
              animate="show"
              className="mt-2 text-center text-xs font-semibold leading-snug text-slate-700 sm:text-sm"
            >
              Portal Aplikasi Penghitungan
              <br />
              Operasi Pencarian dan Pertolongan
            </motion.p>

            {/* Form */}
            <motion.form
              variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.3 } } }}
              initial="hidden"
              animate="show"
              onSubmit={handleSubmit}
              className="mt-3.5 space-y-2.5 sm:mt-4 sm:space-y-3"
            >
              <motion.div variants={item}>
                <label htmlFor="login-identifier" className="mb-1 block text-[13px] font-medium leading-[18px] tracking-[0.1px] text-slate-800">
                  Username / Email
                </label>
                <div className="group relative">
                <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-sar-primary-hover sm:h-5 sm:w-5" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  id="login-identifier"
                  placeholder="Username / Email"
                  autoComplete="username"
                  // Ekstensi browser (mis. Microsoft Editor) menyuntikkan
                  // spellcheck/data-ms-editor sebelum hydrate — aman diabaikan.
                  suppressHydrationWarning
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-11 pr-4 text-sm text-slate-800 placeholder-slate-400 shadow-sm outline-none transition duration-300 focus:border-sar-primary-hover focus:shadow-[0_0_0_4px_rgba(0,133,93,0.12)] focus:ring-2 focus:ring-sar-primary-light/50 "
                />
                </div>
              </motion.div>

              <motion.div variants={item}>
                <label htmlFor="login-password" className="mb-1 block text-[13px] font-medium leading-[18px] tracking-[0.1px] text-slate-800">
                  Password
                </label>
                <div className="group relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-sar-primary-hover sm:h-5 sm:w-5" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  id="login-password"
                  placeholder="Password"
                  autoComplete="current-password"
                  // Sama seperti input di atas: atribut ekstensi browser.
                  suppressHydrationWarning
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-11 pr-11 text-sm text-slate-800 placeholder-slate-400 shadow-sm outline-none transition duration-300 focus:border-sar-primary-hover focus:shadow-[0_0_0_4px_rgba(0,133,93,0.12)] focus:ring-2 focus:ring-sar-primary-light/50"
                />
                <motion.button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  whileTap={{ scale: 0.85 }}
                  aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 sm:p-1.5"
                >
                  {showPass ? (
                    <Eye className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : (
                    <EyeOff className="h-4 w-4 sm:h-5 sm:w-5" />
                  )}
                </motion.button>
                </div>
              </motion.div>

              {/* Tautan lupa password */}
              <motion.div variants={item} className="flex justify-end">
                <Link
                  href="/lupa-password"
                  className="inline-flex items-center gap-1 text-[13px] font-medium leading-[18px] text-sar-primary transition hover:text-[#00573C] hover:underline"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Lupa password?
                </Link>
              </motion.div>

              {/* Pesan error — animasi shake saat muncul */}
              <AnimatePresence>
                {error && (
                  <motion.p
                    key="err"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0, x: [0, -7, 7, -4, 4, 0] }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.45 }}
                    className="rounded-lg bg-red-50 px-3 py-2 text-center text-xs font-medium text-red-600 ring-1 ring-red-200"
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              <motion.button
                variants={item}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                type="submit"
                disabled={loading}
                className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-b from-sar-primary-hover to-sar-primary py-3 text-[13px] font-medium leading-[18px] tracking-[0.1px] text-white shadow-md shadow-sar-primary/30 transition hover:from-sar-primary hover:to-[#00573C] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {/* Shimmer berjalan saat memproses */}
                {loading && (
                  <motion.span
                    aria-hidden
                    className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                    initial={{ x: '-150%' }}
                    animate={{ x: '450%' }}
                    transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
                <LogIn className="relative h-4 w-4" />
                <span className="relative">{loading ? 'Memproses...' : 'Masuk'}</span>
              </motion.button>
            </motion.form>

            {/* Pembatas bertuliskan Diklat */}
            <motion.div
              variants={item}
              initial="hidden"
              animate="show"
              className="mt-3.5 flex items-center gap-2.5 sm:mt-4 sm:gap-3"
            >
              <span className="h-1 w-8 rounded-full bg-gradient-to-r from-transparent to-sar-primary-hover sm:w-12" />
              <span className="whitespace-nowrap text-[15px] font-semibold leading-5 text-slate-800">
                Diklat SAR Planning
              </span>
              <span className="h-1 flex-1 rounded-full bg-gradient-to-l from-transparent to-sar-primary-hover" />
            </motion.div>

            {/* Footer kartu */}
            <motion.div
              variants={item}
              initial="hidden"
              animate="show"
              className="mt-3.5 flex items-center justify-center gap-2.5 border-t border-slate-200 pt-2.5 text-left sm:mt-4 sm:gap-3 sm:pt-3"
            >
              <GraduationCap className="h-5 w-5 shrink-0 text-slate-700 sm:h-6 sm:w-6" strokeWidth={1.75} />
              <p className="text-xs leading-4 text-slate-600">
                Media Pembelajaran &amp; Alat Bantu Penghitungan
                <br />
                SAR Planning
              </p>
            </motion.div>
          </motion.div>

          {/* Copyright di bawah kartu login */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.9 }}
            className="mt-1"
          >
            <CopyrightFooter align="center" />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
