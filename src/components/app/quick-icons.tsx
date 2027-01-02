/** Empat ikon tombol cepat di Beranda: bentuk padat hitam di atas lingkaran yang menyala. --h-lit = warna lingkarannya, dipakai untuk garis di dalam bentuk. */
const svg = { viewBox: "0 0 24 24", width: 25, height: 25, fill: "currentColor", "aria-hidden": true, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const cut = { stroke: "var(--h-lit)", strokeWidth: 1.9, fill: "none" } as const;

/** Struk belanja */
export const SpendIcon = () => (
  <svg {...svg}>
    <path d="M4.5 4A2 2 0 0 1 6.5 2h11a2 2 0 0 1 2 2v18l-2.5-1.800L14.5 22 12 20.2 9.5 22 7 20.2 4.5 22Z" />
    <path d="M8.3 7h7.400M8.3 11h7.400M8.3 15h3.5" {...cut} />
  </svg>
);

/** Uang masuk ke dompet */
export const IncomeIcon = () => (
  <svg {...svg}>
    <path d="M12 1.800v6M9.3 5.4 12 8.100l2.7-2.7" stroke="currentColor" strokeWidth="2.2" fill="none" />
    <path d="M2.5 12.500a2.5 2.5 0 0 1 2.5-2.500h14a2.5 2.5 0 0 1 2.5 2.500v7A2.5 2.5 0 0 1 19 22H5a2.5 2.5 0 0 1-2.5-2.500Z" />
    <path d="M21.5 14H16.800a2 2 0 0 0 0 4h4.7" {...cut} />
  </svg>
);

/** Dua arah antar rekening */
export const TransferIcon = () => (
  <svg {...svg}>
    <path d="M3.5 5.700h10.700V3.100a.8.8 0 0 1 1.3-.6l5 4.400a.8.8 0 0 1 0 1.200l-5 4.400a.8.8 0 0 1-1.3-.6V9.300H3.500a1.3 1.3 0 0 1-1.3-1.300V7a1.3 1.3 0 0 1 1.3-1.300Z" transform="translate(0 -.8)" />
    <path d="M20.5 14.700H9.800v-2.600a.8.8 0 0 0-1.3-.6l-5 4.400a.8.8 0 0 0 0 1.200l5 4.400a.8.8 0 0 0 1.3-.6v-2.600h10.700a1.3 1.3 0 0 0 1.3-1.300v-1a1.3 1.3 0 0 0-1.3-1.300Z" transform="translate(0 .8)" />
  </svg>
);

/** Mikrofon */
export const VoiceIcon = () => (
  <svg {...svg}>
    <rect x="7.8" y="1.8" width="8.4" height="13.2" rx="4.2" />
    <path d="M4.6 11.200a7.4 7.4 0 0 0 14.8 0M12 18.800v3M8.5 22h7" stroke="currentColor" strokeWidth="2.2" fill="none" />
  </svg>
);
