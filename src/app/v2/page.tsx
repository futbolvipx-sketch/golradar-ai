import { V2Dashboard } from "@/components/V2Dashboard";
import { COUPON_KINDS, type Coupon, type CouponKind } from "@/lib/coupon-types";
import { getCouponBoards } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";
import { getMixedBoard } from "@/lib/mixed";

export const dynamic = "force-dynamic";

export default async function RebuildPreviewPage() {
  // Prediction and history logic stay shared during the safe rebuild;
  // only the presentation is being replaced on this isolated /v2 route.
  const feed = await getTodayFeed();
  const boards = await getCouponBoards();
  const today = [...boards.fresh, ...boards.started, ...boards.completed].filter(
    (coupon) => coupon.dateKey === feed.dateKey,
  );
  const coupons = COUPON_KINDS.reduce((result, kind) => {
    const coupon = today.find((item) => item.kind === kind);
    if (coupon) result[kind] = coupon;
    return result;
  }, {} as Partial<Record<CouponKind, Coupon>>);
  const mixed = getMixedBoard(15, feed.dateKey, feed.matches);

  return <V2Dashboard dateLabel={feed.dateLabel} coupons={coupons} mixed={mixed} />;
}
