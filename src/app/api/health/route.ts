import { NextResponse } from "next/server";

import { MODEL_VERSION } from "@/lib/model";
import { sportmonksConfigured } from "@/lib/sportmonks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Render health check ucu — dış servise (ESPN) bağımlı DEĞİLDİR.
 * Sağlık kontrolü hızlı dönmezse Render deploy'u başarısız sayar.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      model: MODEL_VERSION,
      source: sportmonksConfigured() ? "sportmonks" : "espn",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
