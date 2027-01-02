/** Matriks titik: satu kolom per hari, makin besar nilainya makin banyak titik yang menyala. Nilai null = belum terjadi. */
export function DotChart({ values, label, rows = 8 }: { values: (number | null)[]; label: string; rows?: number }) {
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  return (
    <svg viewBox={`0 0 ${values.length * 10} ${rows * 10}`} className="w-full" role="img" aria-label={label} fill="currentColor">
      {values.map((v, x) => {
        const lit = v ? Math.max(1, Math.round((v / max) * rows)) : 0;
        return (
          <g key={x} style={{ animation: "rise .5s cubic-bezier(.22,1,.36,1) both", animationDelay: `${x * 14}ms` }}>
            {Array.from({ length: rows }, (_, y) => {
              const on = rows - y <= lit;
              return <circle key={y} cx={x * 10 + 5} cy={y * 10 + 5} r={on ? 3.6 : 2.4} opacity={on ? 1 : v === null ? 0.14 : 0.32} />;
            })}
          </g>
        );
      })}
    </svg>
  );
}
