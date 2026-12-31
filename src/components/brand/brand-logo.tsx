/* eslint-disable @next/next/no-img-element -- SVG kecil dari public/logos atau gambar milik keluarga; next/image tidak menambah apa-apa di sini */
import clsx from "clsx";
import { CARD_NETWORKS, type Brand, type CardNetwork } from "@/lib/brands";

/**
 * Satu-satunya cara menampilkan logo. Alasnya selalu putih, juga di mode gelap, karena logo resmi dirancang
 * untuk latar putih dan tidak boleh diwarnai ulang. Ukuran dan sudutnya seragam.
 */
export function BrandLogo({ brand, name, size = 40, className }: { brand: Brand | undefined; name?: string; size?: number; className?: string }) {
  const label = brand?.name ?? name ?? "";
  return (
    <span
      aria-hidden
      className={clsx("grid shrink-0 place-items-center overflow-hidden ring-1 ring-black/10", className)}
      style={{ width: size, height: size, borderRadius: size * 0.24, background: "#fff", padding: brand?.logo && brand.fill ? 0 : size * 0.13 }}
    >
      {brand?.logo ? (
        <img src={brand.logo} alt="" loading="lazy" decoding="async" draggable={false} className={clsx("size-full", brand.fill ? "object-cover" : "object-contain")} />
      ) : (
        <span className="font-display font-bold leading-none text-[#121216]" style={{ fontSize: size * 0.4 }}>{label.trim().charAt(0).toUpperCase() || "?"}</span>
      )}
    </span>
  );
}

/** Logo mendatar di atas pelat putih, untuk muka kartu. */
export function LogoPlate({ src, name, height = 34, maxWidth = 96 }: { src: string | null; name: string; height?: number; maxWidth?: number }) {
  return (
    <span className="inline-flex items-center rounded-[9px] px-2" style={{ height, background: "#fff" }}>
      {src ? (
        <img src={src} alt="" decoding="async" draggable={false} className="w-auto object-contain" style={{ height: height - 12, maxWidth }} />
      ) : (
        <span className="font-display text-sm font-bold text-[#121216]">{name}</span>
      )}
    </span>
  );
}

export function NetworkPlate({ network }: { network: CardNetwork }) {
  return (
    <>
      <LogoPlate src={`/logos/${network}.svg`} name={CARD_NETWORKS[network]} height={28} maxWidth={44} />
      <span className="sr-only">{CARD_NETWORKS[network]}</span>
    </>
  );
}
