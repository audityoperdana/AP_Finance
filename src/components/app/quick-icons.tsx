/**
 * Empat ikon tombol cepat di Beranda. Digambar sendiri di kotak 48x48: bentuk putih berlapis, satu aksen kuning,
 * dan bayangan dari warna tombolnya (--h-deep), jadi tetap cocok kalau warnanya diganti.
 */
const svg = { viewBox: "0 0 48 48", width: 42, height: 42, fill: "none", "aria-hidden": true, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const shade = "var(--h-deep)";

function Coin({ x, y, r = 8, children }: { x: number; y: number; r?: number; children?: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r + 1.8} fill="var(--h-fill)" />
      <circle r={r} fill="#ffb81f" />
      <circle r={r - 2} fill="#ffd866" />
      {children}
    </g>
  );
}

/** Struk belanja, uang keluar */
export function SpendIcon() {
  return (
    <svg {...svg}>
      <g transform="rotate(-7 21 24)">
        <path d="M9 8.5A3.5 3.5 0 0 1 12.5 5h17A3.5 3.5 0 0 1 33 8.5V41l-4-3-4 3-4-3-4 3-4-3-4 3Z" fill="#fff" />
        <path d="M9 8.5A3.5 3.5 0 0 1 12.5 5H17v33l-4 0-4 3Z" fill={shade} opacity=".14" />
        <path d="M15 13h12M15 19.5h12M15 26h6" stroke={shade} strokeWidth="2.8" />
      </g>
      <Coin x={35} y={33} r={9}><path d="M-3.2 3.2 3.2-3.2M-1.8-3.2h5v5" stroke="#6b3d00" strokeWidth="2.6" /></Coin>
    </svg>
  );
}

/** Koin jatuh ke dompet, uang masuk */
export function IncomeIcon() {
  return (
    <svg {...svg}>
      <Coin x={22} y={12} r={9}><path d="M0-4v8M-3.4.8 0 4.2 3.4.8" stroke="#6b3d00" strokeWidth="2.6" /></Coin>
      <path d="M5 23.5A4.5 4.5 0 0 1 9.5 19h27a4.5 4.5 0 0 1 4.5 4.5V39a4.5 4.5 0 0 1-4.5 4.5h-27A4.5 4.5 0 0 1 5 39Z" fill="#fff" />
      <path d="M5 23.5A4.5 4.5 0 0 1 9.5 19h27a4.5 4.5 0 0 1 4.5 4.5v1.5H5Z" fill={shade} opacity=".2" />
      <path d="M30 27.5h11.5a2 2 0 0 1 2 2V34a2 2 0 0 1-2 2H30a4.25 4.25 0 0 1 0-8.5Z" fill={shade} />
      <circle cx="31.5" cy="31.75" r="1.9" fill="#ffd866" />
    </svg>
  );
}

/** Dua kartu bertukar tempat */
export function TransferIcon() {
  return (
    <svg {...svg}>
      <g transform="rotate(-8 18 17)">
        <rect x="4" y="7" width="29" height="20" rx="4" fill="#fff" opacity=".62" />
        <path d="M4 12.5h29v4H4Z" fill={shade} opacity=".45" />
      </g>
      <g transform="rotate(-8 30 31)">
        <rect x="13.2" y="19.2" width="32.6" height="23.6" rx="5.6" fill="var(--h-fill)" />
        <rect x="15" y="21" width="29" height="20" rx="4" fill="#fff" />
        <rect x="19" y="25" width="6.5" height="5" rx="1.5" fill="#ffb81f" />
        <path d="M30 28h9M36.3 25.2 39.2 28l-2.9 2.8M29 35.3h-9M22.7 32.5 19.8 35.3l2.9 2.8" stroke={shade} strokeWidth="2.4" />
      </g>
    </svg>
  );
}

/** Mikrofon dengan gelombang suara */
export function VoiceIcon() {
  return (
    <svg {...svg}>
      <path d="M5 20v8M43 20v8" stroke="#ffd866" strokeWidth="3.4" />
      <path d="M11.5 22v3.5a12.5 12.5 0 0 0 25 0V22M24 38v5M17.5 43.5h13" stroke="#fff" strokeWidth="3.4" />
      <rect x="16.5" y="4" width="15" height="28" rx="7.5" fill="#fff" />
      <path d="M16.5 11.5A7.5 7.5 0 0 1 22 4.27V31.7A7.5 7.5 0 0 1 16.5 24.5Z" fill={shade} opacity=".16" />
      <path d="M24.5 12.5h7M24.5 18h7M24.5 23.5h7" stroke={shade} strokeWidth="2.4" />
    </svg>
  );
}
