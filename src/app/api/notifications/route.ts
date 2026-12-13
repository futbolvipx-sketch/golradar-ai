import { NextResponse } from "next/server";

import { getNotifications, runCouponTick } from "@/lib/coupons";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Kupon bildirimleri (yeni kupon, başlayan kupon, sonuç) */
export async function GET() {
  await runCouponTick().catch(() => undefined);
  const items = await getNotifications();
  return NextResponse.json({ ok: true, count: items.length, items });
}
