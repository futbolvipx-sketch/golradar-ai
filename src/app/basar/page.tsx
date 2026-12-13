import Link from "next/link";

import { COUPON_KIND_LABEL, getCouponBoards, getCouponStats, SELECTION_LABEL, SELECTION_TYPES, type Coupon } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

const RESULT_TEXT: Record<Coupon["result"], { text: string; cls: string }> = {
  pending: { text: "Bekliyor", cls: "is-pending" },
  won: { text: "Başarılı", cls: "is-hit" },
  lost: { text: "Başarısız", cls: "is-miss" },
  void: { text: "İptal", cls: "is-pending" },
};

const RANGES = [
  { key: "day", label: "Bugün" },
  { key: "week", label: "Son 7 gün" },
  { key: "month", label: "Son 30 gün" },
] as const;

function pct(rate: number | null): string {
  return rate === null ? "—" : `%${Math.round(rate * 100)}`;
}

export default async function SuccessPage() {
  const feed = await getTodayFeed();
  const boards = await getCouponBoards(); // notlamayı da tetikler (maç bitişleri işlenir)
  const stats = RANGES.map((range) => ({ ...range, data: getCouponStats(range.key) }));
  const all = [...boards.fresh, ...boards.started, ...boards.completed].sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : -1,
  );
  const month = stats[stats.length - 1]?.data;

  return (
    <div className="app">
      <div className="page-head">
        <div>
          <h1 className="page-title">Kupon Başarı Takibi</h1>
          <p className="page-sub">
            {feed.dateLabel} · kuponlar gerçek skor ve korner verisiyle otomatik notlanır ·{" "}
            {all.length} kupon kayıtlı
          </p>
        </div>
      </div>

      <main className="screen">
        <Link className="back-link" href="/">
          ← Günün kuponları
        </Link>

        <div className="mini-duo is-triple">
          {stats.map(({ key, label, data }) => (
            <div className="mini-card" key={key}>
              <span>{label}</span>
              <b>{pct(data.rate)}</b>
              <em>
                {data.won} başarılı · {data.lost} başarısız · {data.pending} beklemede
              </em>
            </div>
          ))}
        </div>

        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Bahis türü isabet oranı</h2>
            <span className="section-note">son 30 gün</span>
          </div>
          <ul className="type-rates">
            {SELECTION_TYPES.map((type) => {
              const row = month?.perType.find((item) => item.type === type);
              const picks = row?.picks ?? 0;
              const hits = row?.hits ?? 0;
              const rate = row?.rate ?? null;
              return (
                <li key={type}>
                  <span className="tr-label">{SELECTION_LABEL[type]}</span>
                  <span className="tr-track">
                    <i style={{ width: `${Math.min(100, Math.max(2, (rate ?? 0) * 100))}%` }} />
                  </span>
                  <span className="tr-value">
                    {pct(rate)} <em>{hits}/{picks}</em>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Kupon geçmişi</h2>
            <span className="section-note">{all.length} kupon</span>
          </div>

          {all.length === 0 ? (
            <div className="empty">
              <h3>Henüz kupon yok</h3>
              <p>Günün kuponları oluştuğunda ve maçlar bitince sonuçlar buraya işlenir.</p>
            </div>
          ) : (
            <div className="stack">
              {all.slice(0, 14).map((coupon) => {
                const result = RESULT_TEXT[coupon.result];
                return (
                  <article className="result-card" key={coupon.id}>
                    <div className="rc-head">
                      <b>
                        {COUPON_KIND_LABEL[coupon.kind]} ·{" "}
                        {coupon.dateKey.slice(6, 8)}.{coupon.dateKey.slice(4, 6)}.
                        {coupon.dateKey.slice(0, 4)}
                      </b>
                      <span className={`cp-result ${result.cls}`}>{result.text}</span>
                    </div>
                    <p className="rc-meta">
                      kupon olasılığı %{Math.round(coupon.probability * 100)} ·{" "}
                      {coupon.selections.length} maç
                    </p>
                    <ul className="rc-list">
                      {coupon.selections.map((selection) => {
                        const outcome =
                          selection.outcome === "hit"
                            ? "Gerçekleşti"
                            : selection.outcome === "miss"
                              ? "Gerçekleşmedi"
                              : selection.outcome === "void"
                                ? "İptal"
                                : "Bekliyor";
                        const cls =
                          selection.outcome === "hit"
                            ? "is-hit"
                            : selection.outcome === "miss"
                              ? "is-miss"
                              : "";
                        return (
                          <li key={`${selection.matchId}-${selection.type}`}>
                            <span className="rc-match">
                              {selection.home} - {selection.away}
                            </span>
                            <span className="rc-type">{selection.label}</span>
                            <span className="rc-prob">%{Math.round(selection.probability * 100)}</span>
                            <span className={`rc-outcome ${cls}`}>
                              {selection.actual ? `${outcome} · ${selection.actual}` : outcome}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {coupon.reason ? <p className="rc-reason">{coupon.reason}</p> : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <p className="disclaimer">
          Başarı yüzdesi yalnızca <b>sonuçlanmış</b> kuponları sayar; bekleyen ve iptal olan kuponlar
          yüzdeye dahil edilmez. Sonuçlar gerçek skordan (2.5 üst gol) ve ESPN maç özetindeki korner
          toplamından (8.5 üst korner) hesaplanır.
        </p>
      </main>
    </div>
  );
}
