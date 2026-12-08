'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Loader2,
  Camera,
  User,
  Phone,
  Mail,
  BadgeCheck,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Info,
  Save,
  KeyRound,
  LogOut,
} from 'lucide-react';

/**
 * Profil mandiri — setiap akun dapat mengubah sendiri:
 *   - Avatar (PNG/JPG/WebP, maks 2 MB) — tersimpan di database;
 *   - Nama lengkap & nomor WhatsApp — langsung tersimpan;
 *   - Email — penggantian WAJIB verifikasi kode ke email baru sebelum
 *     email berubah (kode tampil di layar karena portal belum terhubung
 *     layanan email/SMTP).
 */

interface ProfileData {
  identifier: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  whatsapp: string | null;
  avatarUrl: string | null;
}

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 outline-none transition duration-300 focus:border-sar-primary-hover focus:ring-2 focus:ring-sar-primary-light/50';

export default function ProfilPage() {
  const [checked, setChecked] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);

  // Form identitas
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [identityNotice, setIdentityNotice] = useState<
    { type: 'ok' | 'err'; text: string } | null
  >(null);

  // Avatar
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Ganti email
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [codeShown, setCodeShown] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<
    { type: 'ok' | 'err' | 'info'; text: string } | null
  >(null);

  const loadProfile = useCallback(async () => {
    const res = await fetch('/api/profile');
    if (res.ok) {
      const data: ProfileData = await res.json();
      setProfile(data);
      setName(data.name ?? '');
      setWhatsapp(data.whatsapp ?? '');
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    (async () => {
      await loadProfile();
      setChecked(true);
    })();
  }, [loadProfile]);

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    setIdentityNotice(null);
    setSavingIdentity(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, whatsapp }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIdentityNotice({ type: 'ok', text: 'Nama & nomor WhatsApp tersimpan.' });
        await loadProfile();
      } else {
        setIdentityNotice({
          type: 'err',
          text: data.error ?? 'Gagal menyimpan profil.',
        });
      }
    } catch {
      setIdentityNotice({ type: 'err', text: 'Tidak dapat menghubungi server.' });
    } finally {
      setSavingIdentity(false);
    }
  }

  async function handleAvatarUpload(file: File) {
    setUploadingAvatar(true);
    setIdentityNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setProfile((p) => (p ? { ...p, avatarUrl: data.avatarUrl } : p));
        setIdentityNotice({ type: 'ok', text: 'Avatar berhasil diperbarui.' });
      } else {
        setIdentityNotice({
          type: 'err',
          text: data.error ?? 'Gagal mengunggah avatar.',
        });
      }
    } catch {
      setIdentityNotice({ type: 'err', text: 'Tidak dapat menghubungi server.' });
    } finally {
      setUploadingAvatar(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleRequestEmailChange(e: React.FormEvent) {
    e.preventDefault();
    setEmailNotice(null);
    setVerifyCode('');
    setCodeShown(null);
    setEmailBusy(true);
    try {
      const res = await fetch('/api/profile/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPendingEmail(data.newEmail);
        setCodeShown(data.verifyCode ?? null);
        setEmailNotice({
          type: data.verifyCode ? 'info' : 'ok',
          text: data.verifyCode
            ? `Kode verifikasi untuk ${data.newEmail} dibuat (berlaku ${Math.round(data.expiresInSeconds / 60)} menit). Masukkan kode di bawah untuk menerapkan email baru.`
            : 'Kode verifikasi telah dikirim ke email baru Anda.',
        });
      } else {
        setEmailNotice({ type: 'err', text: data.error ?? 'Gagal membuat kode verifikasi.' });
      }
    } catch {
      setEmailNotice({ type: 'err', text: 'Tidak dapat menghubungi server.' });
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleVerifyEmail(e: React.FormEvent) {
    e.preventDefault();
    setEmailNotice(null);
    setEmailBusy(true);
    try {
      const res = await fetch('/api/profile/email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: verifyCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEmailOpen(false);
        setCodeShown(null);
        setPendingEmail(null);
        setNewEmail('');
        setEmailNotice({ type: 'ok', text: `Email berhasil diganti menjadi ${data.email} dan terverifikasi.` });
        await loadProfile();
      } else {
        setEmailNotice({ type: 'err', text: data.error ?? 'Verifikasi gagal.' });
      }
    } catch {
      setEmailNotice({ type: 'err', text: 'Tidak dapat menghubungi server.' });
    } finally {
      setEmailBusy(false);
    }
  }

  if (!checked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-lg ring-1 ring-slate-900/5">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-lg font-bold text-slate-800">Profil Tidak Tersedia</h1>
          <p className="mt-2 text-sm text-slate-500">
            Akun Anda belum terdaftar di database (mis. akun fallback .env).
            Minta developer mendaftarkan akun Anda, atau gunakan akun database.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke aplikasi
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-800">Profil Saya</h1>
            <p className="text-sm text-slate-500">
              Kelola avatar, nama, nomor WhatsApp, dan email akun Anda.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali
          </Link>
        </div>

        {/* Kartu identitas + avatar */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-900/5"
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            {/* Avatar dengan tombol kamera */}
            <div className="relative shrink-0">
              <motion.div
                whileHover={{ scale: 1.04 }}
                className="relative h-24 w-24 overflow-hidden rounded-full bg-slate-100 shadow-md ring-2 ring-sar-primary-light/50"
              >
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={`Avatar ${profile.name ?? profile.identifier}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <User className="h-10 w-10 text-slate-300" />
                  </div>
                )}
                {uploadingAvatar && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50">
                    <Loader2 className="h-6 w-6 animate-spin text-white" />
                  </div>
                )}
              </motion.div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                title="Ganti avatar"
                className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-b from-sar-primary-hover to-sar-primary text-white shadow-md ring-2 ring-white transition hover:from-sar-primary hover:to-[#00573C]"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleAvatarUpload(f);
                }}
              />
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h2 className="truncate text-lg font-bold text-slate-800">
                {profile.name || profile.identifier}
              </h2>
              <p className="text-xs text-slate-400">
                Login: <span className="font-mono">{profile.identifier}</span>
              </p>
              <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-slate-500 sm:justify-start">
                <Mail className="h-3.5 w-3.5" />
                {profile.email ?? 'Email belum diatur'}
                {profile.email &&
                  (profile.emailVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600 ring-1 ring-emerald-200">
                      <BadgeCheck className="h-3 w-3" /> Terverifikasi
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-600 ring-1 ring-amber-200">
                      <ShieldAlert className="h-3 w-3" /> Belum verifikasi
                    </span>
                  ))}
              </p>
              <p className="mt-0.5 flex items-center justify-center gap-1.5 text-xs text-slate-500 sm:justify-start">
                <Phone className="h-3.5 w-3.5" />
                {profile.whatsapp ?? 'WhatsApp belum diatur'}
              </p>
            </div>
          </div>

          {/* Form nama + WhatsApp */}
          <form onSubmit={handleSaveIdentity} className="mt-6 space-y-4 border-t border-slate-100 pt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap"
                  className={inputCls}
                />
              </div>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="No. WhatsApp (mis. 081234567890)"
                  className={inputCls}
                />
              </div>
            </div>

            <AnimatePresence>
              {identityNotice && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ring-1 ${
                    identityNotice.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-red-50 text-red-600 ring-red-200'
                  }`}
                >
                  {identityNotice.type === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  {identityNotice.text}
                </motion.p>
              )}
            </AnimatePresence>

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={savingIdentity}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sar-primary-hover to-sar-primary py-2.5 text-sm font-bold text-white shadow-md shadow-sar-primary/30 transition hover:from-sar-primary hover:to-[#00573C] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto sm:px-8"
            >
              {savingIdentity ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {savingIdentity ? 'Menyimpan...' : 'Simpan Profil'}
            </motion.button>
          </form>
        </motion.div>

        {/* Kartu ganti email (verifikasi wajib) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-900/5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
                <Mail className="h-5 w-5 text-sar-primary-hover" /> Email Akun
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Penggantian email wajib verifikasi: kode dikirim ke email baru,
                email lama berubah hanya setelah kode diverifikasi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmailOpen((v) => !v);
                setEmailNotice(null);
                setCodeShown(null);
                setVerifyCode('');
              }}
              className="shrink-0 rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
            >
              {emailOpen ? 'Tutup' : 'Ganti Email'}
            </button>
          </div>

          <AnimatePresence>
            {emailOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                  {/* Langkah 1: minta kode */}
                  <form onSubmit={handleRequestEmailChange} className="space-y-3">
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder="Email baru"
                        required
                        className={inputCls}
                      />
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="submit"
                      disabled={emailBusy}
                      className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {emailBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <KeyRound className="h-4 w-4" />
                      )}
                      {emailBusy ? 'Memproses...' : 'Minta Kode Verifikasi'}
                    </motion.button>
                  </form>

                  {/* Kode tampil (mode tanpa SMTP) */}
                  {codeShown && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="rounded-xl bg-sky-50 px-4 py-3 ring-1 ring-sky-200"
                    >
                      <p className="flex items-start gap-2 text-xs font-medium leading-relaxed text-sky-700">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        Portal belum terhubung layanan email, jadi kode
                        verifikasi untuk <b>{pendingEmail}</b> ditampilkan di
                        sini (berlaku 30 menit):
                      </p>
                      <p className="mt-2 select-all text-center font-mono text-2xl font-bold tracking-[0.3em] text-sky-800">
                        {codeShown}
                      </p>
                    </motion.div>
                  )}

                  {/* Langkah 2: verifikasi kode */}
                  {codeShown && (
                    <form onSubmit={handleVerifyEmail} className="space-y-3">
                      <input
                        type="text"
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value)}
                        placeholder="Kode verifikasi (6 digit)"
                        required
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-4 text-center font-mono text-lg tracking-[0.3em] text-slate-800 outline-none transition focus:border-sar-primary-hover focus:ring-2 focus:ring-sar-primary-light/50"
                      />
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        type="submit"
                        disabled={emailBusy}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sar-primary-hover to-sar-primary py-2.5 text-sm font-bold text-white shadow-md shadow-sar-primary/30 transition hover:from-sar-primary hover:to-[#00573C] disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {emailBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <BadgeCheck className="h-4 w-4" />
                        )}
                        {emailBusy ? 'Memverifikasi...' : 'Verifikasi & Ganti Email'}
                      </motion.button>
                    </form>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {emailNotice && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`mt-4 flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ring-1 ${
                  emailNotice.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : emailNotice.type === 'info'
                      ? 'bg-sky-50 text-sky-700 ring-sky-200'
                      : 'bg-red-50 text-red-600 ring-red-200'
                }`}
              >
                {emailNotice.type === 'err' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                {emailNotice.text}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Keluar */}
        <div className="text-center">
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/auth/logout', { method: 'POST' });
              window.location.href = '/login';
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-4 w-4" /> Keluar dari portal
          </button>
        </div>
      </div>
    </div>
  );
}
