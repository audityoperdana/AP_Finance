/** Perkecil tangkapan layar di perangkat sebelum dikirim: lebih cepat di jaringan seluler, dan muat di batas kiriman server. */
export async function shrinkImage(file: File, maxSide = 2200): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("canvas"))), "image/jpeg", 0.88));
  } finally {
    URL.revokeObjectURL(url);
  }
}
