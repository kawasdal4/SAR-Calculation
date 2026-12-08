import Image from 'next/image';

/**
 * Panel hero kiri portal (login & lupa password) — desain Google Stitch
 * "Halaman Login Premium Animasi": foto hero Stitch di bawah scrim navy
 * command (public/images/portal-hero-stitch.jpg), radar animasi,
 * lockup BASARNAS, chip Diklat, tagline + strip info.
 * Mobile: hanya strip ramping berisi lockup (radar & tagline disembunyikan).
 * Animasi murni CSS (globals.css: .sar-radar-sweep dst.) dan mati saat
 * prefers-reduced-motion.
 */
const INFO = [
  { label: 'METODE', value: 'IAMSAR & AusSAR', accent: false },
  { label: 'SIMULASI', value: '2.000 Partikel', accent: true },
  { label: 'KOORDINAT', value: 'DD · DDM · DMS', accent: false },
];

export default function PortalHeroPanel() {
  return (
    <section className="relative flex w-full shrink-0 flex-col justify-between overflow-hidden bg-cmd px-5 py-4 sm:px-8 lg:h-auto lg:w-[54%] lg:p-12">
      {/* Foto hero Stitch (Ken Burns halus) + scrim navy berlapis */}
      <Image
        src="/images/portal-hero-stitch.jpg"
        alt=""
        aria-hidden
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 54vw"
        className="sar-hero-drift object-cover opacity-70"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-cmd/95 via-cmd/50 to-cmd/90"
      />

      {/* Kisi halus + radar */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(#68DBA9 1px, transparent 1px), linear-gradient(90deg, #68DBA9 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 hidden items-center justify-center opacity-50 lg:flex"
      >
        <svg viewBox="0 0 500 500" className="h-[540px] w-[540px] max-w-[90%]">
          <defs>
            <linearGradient id="portalRadarBeam" x1="50%" y1="0%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#68DBA9" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#68DBA9" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle cx="250" cy="250" r="90" fill="none" stroke="#68DBA9" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="250" cy="250" r="165" fill="none" stroke="#68DBA9" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="250" cy="250" r="235" fill="none" stroke="#AFC6FF" strokeWidth="1" strokeOpacity="0.55" />
          <line x1="15" y1="250" x2="485" y2="250" stroke="#68DBA9" strokeWidth="0.75" strokeOpacity="0.45" />
          <line x1="250" y1="15" x2="250" y2="485" stroke="#68DBA9" strokeWidth="0.75" strokeOpacity="0.45" />
          <circle cx="250" cy="250" r="4" fill="#68DBA9" />
          <g className="sar-radar-sweep">
            <path d="M250,250 L250,15 A235,235 0 0,1 453,132 Z" fill="url(#portalRadarBeam)" />
            <line x1="250" y1="250" x2="250" y2="15" stroke="#68DBA9" strokeWidth="2" />
          </g>
        </svg>
      </div>

      {/* Lockup agensi */}
      <header className="sar-fade-up relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 lg:gap-5">
          <div className="relative flex shrink-0 items-center justify-center">
            <span aria-hidden className="sar-pulse-ring absolute -inset-2 hidden rounded-full border-2 border-sar-primary-light lg:block" />
            <span aria-hidden className="sar-orbit absolute -inset-1 hidden rounded-full border border-dashed border-[#AFC6FF] lg:block" />
            <Image
              src="/images/logo-basarnas-emblem.png"
              alt="Logo BASARNAS"
              width={96}
              height={96}
              priority
              className="relative h-12 w-12 rounded-full border-2 border-white/40 object-cover shadow-2xl lg:h-24 lg:w-24"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-bold tracking-[-0.25px] text-cmd-fg lg:text-[28px] lg:leading-[34px]">BASARNAS</span>
            <span className="text-[11px] text-cmd-surface-fg/80 lg:text-sm">
              Badan Nasional Pencarian dan Pertolongan
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-cmd-outline bg-cmd-surface/90 px-3 py-1">
          <span className="h-2 w-2 rounded-full bg-sar-primary-light" />
          <span className="text-[11px] font-medium text-cmd-fg lg:text-[13px] lg:leading-[18px] lg:tracking-[0.1px]">Diklat SAR Planning</span>
        </div>
      </header>

      {/* Tagline + strip info (desktop) */}
      <div className="sar-fade-up relative z-10 hidden max-w-xl flex-col gap-4 [animation-delay:80ms] lg:flex">
        <div className="flex flex-col gap-2">
          <span className="font-mono text-xs leading-4 uppercase tracking-widest text-sar-primary-light">
            IAMSAR 2022 · AusSAR · Monte Carlo
          </span>
          <h1 className="text-[36px] leading-[42px] font-bold tracking-[-0.5px] text-balance text-cmd-fg">
            Presisi Kalkulasi Area Pencarian Maritim &amp; Udara
          </h1>
          <p className="max-w-lg text-sm text-pretty text-cmd-surface-fg/80">
            Hitung Datum, Sweep Width, Alokasi Aset SRU, dan plot langsung ke peta laut operasional
            dalam satu komando terpadu.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
          {INFO.map((it) => (
            <div key={it.label} className="flex flex-col">
              <span className="text-[11px] leading-[14px] font-semibold tracking-[0.4px] text-cmd-surface-fg/70">{it.label}</span>
              <span className={`font-mono text-[13px] leading-[18px] font-medium ${it.accent ? 'text-sar-primary-light' : 'text-cmd-fg'}`}>
                {it.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
