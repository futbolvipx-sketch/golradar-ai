import { startCouponManually } from "@/lib/coupons";

/** Kullanıcı kuponu elle başlatır (form POST) */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  startCouponManually(decodeURIComponent(id));
  return new Response(null, { status: 303, headers: { Location: "/kuponlar" } });
}
