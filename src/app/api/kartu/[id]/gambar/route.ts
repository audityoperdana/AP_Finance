import { createClient } from "@/lib/supabase/server";

/** Foto kartu milik keluarga. RLS yang menentukan siapa boleh melihat; alamatnya berganti setiap fotonya diganti. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const { data } = await (await createClient()).from("card_images").select("image").eq("account_id", id).maybeSingle();
  const m = /^data:(image\/(?:webp|jpeg));base64,(.+)$/.exec(data?.image ?? "");
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(m[2], "base64")), { headers: { "content-type": m[1], "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
