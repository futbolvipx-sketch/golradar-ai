import { NextResponse } from "next/server";

import { runCouponTick } from "@/lib/coupons";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Zamanlama uç noktası: kupon üretimi, durum güncellemesi ve sonuç notlama.
 * Sunucu içi zamanlayıcı (instrumentation) bunu kendiliğinden çağırır; dış bir
 * cron servisi de (cron-job.org, Render Cron Job) bu adrese vurabilir.
 */
export async function GET() {
  const result = await runCouponTick().catch((error) => ({
    ok: false,
    error: error instanceof Error ? error.message : "tick failed",
  }));
  return NextResponse.json(result);
}

export const POST = GET;
