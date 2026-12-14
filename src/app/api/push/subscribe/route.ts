import { NextResponse } from "next/server";

import { removeSubscription, saveSubscription } from "@/lib/push";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface Body {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}

/** Cihazı bildirim listesine ekler */
export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: "geçersiz istek" }, { status: 400 });
  }
  const endpoint = (body.endpoint ?? "").trim();
  const p256dh = (body.keys?.p256dh ?? "").trim();
  const auth = (body.keys?.auth ?? "").trim();
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ ok: false, error: "eksik abonelik bilgisi" }, { status: 400 });
  }
  await saveSubscription({
    endpoint,
    keys: { p256dh, auth },
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
}

/** Cihazı listeden çıkarır */
export async function DELETE(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: "geçersiz istek" }, { status: 400 });
  }
  const endpoint = (body.endpoint ?? "").trim();
  if (!endpoint) return NextResponse.json({ ok: false, error: "endpoint yok" }, { status: 400 });
  await removeSubscription(endpoint);
  return NextResponse.json({ ok: true });
}
