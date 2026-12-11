import { NextResponse } from "next/server";

import { databaseStatus } from "@/lib/data";
import { MODEL_VERSION } from "@/lib/model";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Render health check endpoint.
 * Servis ayakta olduğu sürece 200 döner; DB durumu gövdede raporlanır
 * (DB yoksa uygulama demo verisiyle çalışmaya devam eder).
 */
export async function GET() {
  const db = await databaseStatus();

  return NextResponse.json(
    {
      status: "ok",
      mode: db.reachable ? "database" : "demo",
      model: MODEL_VERSION,
      uptimeSeconds: Math.round(process.uptime()),
      database: db,
      timestamp: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
