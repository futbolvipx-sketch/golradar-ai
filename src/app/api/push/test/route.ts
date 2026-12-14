import { NextResponse } from "next/server";

import { pushStatus, sendPushToAll } from "@/lib/push";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Ayar kontrolü: tüm kayıtlı cihazlara deneme bildirimi gönderir */
export async function POST() {
  const result = await sendPushToAll({
    title: "PolatTips · bildirim testi",
    body: "Bildirimler çalışıyor. Yeni kupon hazır olunca buradan haber vereceğim.",
    url: "/",
    tag: "test",
  });
  return NextResponse.json({ ok: result.error === null, ...result, status: await pushStatus() });
}
