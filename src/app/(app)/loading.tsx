/** Kerangka halaman: tampil seketika saat menu diketuk, sementara datanya diambil. */
export default function Loading() {
  return (
    <div role="status" data-skeleton className="space-y-5">
      <span className="sr-only">Memuat…</span>
      <div aria-hidden className="animate-pulse space-y-5">
        <div className="h-44 rounded-[18px] bg-on-canvas/10" />
        <div className="h-5 w-32 rounded-[6px] bg-on-canvas/10" />
        <div className="space-y-px overflow-hidden rounded-[18px]">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[60px] bg-on-canvas/10" />)}
        </div>
      </div>
    </div>
  );
}
