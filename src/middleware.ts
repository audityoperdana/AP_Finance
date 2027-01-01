import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/masuk", "/daftar", "/auth", "/privasi"];

function setupErrorPage() {
  const html = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Konfigurasi belum lengkap</title>
<body style="font-family:system-ui,sans-serif;background:#f6f7f9;color:#0f1b33;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px">
<main style="max-width:520px;background:#fff;border:1px solid #e3e7ee;border-radius:20px;padding:24px">
<h1 style="font-size:20px;margin:0 0 8px">Konfigurasi belum lengkap</h1>
<p style="color:#475569">Variabel lingkungan Supabase belum diatur. Di Vercel buka <b>Project &rarr; Settings &rarr; Environment Variables</b>, tambahkan:</p>
<ul><li><code>NEXT_PUBLIC_SUPABASE_URL</code></li><li><code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code></li><li><code>NEXT_PUBLIC_SITE_URL</code></li></ul>
<p style="color:#475569">Lalu buka <b>Deployments</b>, pilih deployment terbaru, dan klik <b>Redeploy</b>.</p></main></body></html>`;
  return new NextResponse(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function middleware(request: NextRequest) {
  // Webhook WhatsApp dipanggil server Meta tanpa sesi login; keasliannya dicek lewat tanda tangan di rute itu.
  // Penerima notifikasi dipanggil HP tanpa sesi login; rute itu memeriksa kunci pribadi anggota.
  // Pengingat harian dipanggil Vercel Cron, juga tanpa sesi.
  if (["/api/whatsapp", "/api/pengingat", "/api/notifikasi"].includes(request.nextUrl.pathname)) return NextResponse.next();
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return setupErrorPage();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/masuk";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
