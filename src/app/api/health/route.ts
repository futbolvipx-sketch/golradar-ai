import { NextResponse } from "next/server";

import { MODEL_VERSION } from "@/lib/model";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Render health check ucu — dış servise (ESPN) bağımlı DEĞİLDİR.
 * Sağlık kontrolü hızlı dönmezse Render deploy'u başarısız sayar.
 */
export async function GET() {
  const memory = process.memoryUsage();
  const mb = (value: number) => Math.round(value / 1024 / 1024);
  return NextResponse.json(
    {
      status: "ok",
      model: MODEL_VERSION,
      source: "espn",
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: {
        rss: mb(memory.rss),
        heapUsed: mb(memory.heapUsed),
        heapTotal: mb(memory.heapTotal),
      },
      timestamp: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
