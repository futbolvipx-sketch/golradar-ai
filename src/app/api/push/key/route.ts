import { NextResponse } from "next/server";

import { pushConfigured, subscriptionCount, vapidPublicKey } from "@/lib/push";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** İstemci abone olurken gereken VAPID açık anahtarı + kayıtlı cihaz sayısı */
export async function GET() {
  return NextResponse.json({
    ok: true,
    configured: pushConfigured(),
    publicKey: vapidPublicKey(),
    subscribers: await subscriptionCount(),
  });
}
