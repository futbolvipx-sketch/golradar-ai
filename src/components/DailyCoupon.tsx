import { formatKickoffShort } from "@/lib/format";
import { COUPON_KIND_LABEL, type Coupon } from "@/lib/coupons";

const RESULT_TEXT: Record<Coupon["result"], { text: string; cls: string }> = {
  pending: { text: "Bekliyor", cls: "is-pending" },
  won: { text: "Başarılı", cls: "is-hit" },
  lost: { text: "Başarısız", cls: "is-miss" },
  void: { text: "İptal", cls: "is-pending" },
};

const OUTCOME_TEXT: Record<string, string> = {
  pending: "Bekliyor",
  hit: "Gerçekleşti",
  miss: "Gerçekleşmedi",
  void: "İptal",
};

const RISK_CLS: Record<string, string> = {
  Düşük: "is-low",
  Orta: "is-mid",
  Yüksek: "is-high",
};

interface DailyCouponProps {
  coupon: Coupon;
  /** Kupon henüz kurulmadıysa gösterilecek not */
  pendingNote?: string;
}

/**
 * Günün tek kuponu: 3 maç, tek bahis türü.
 * Skor/durum bilgisi gerçek ESPN verisinden gelir; yüzdeler modelin olasılığıdır.
 */
export function DailyCoupon({ coupon, pendingNote }: DailyCouponProps) {
  const result = RESULT_TEXT[coupon.result];
  const settled = coupon.selections.filter(
    (selection) => selection.outcome === "hit" || selection.outcome === "miss",
  ).length;
  const isGoal = coupon.kind === "goal";

  return (
    <section className={`coupon daily ${isGoal ? "is-goal" : "is-corner"}`}>
      <header className="cp-head">
        <div className="cp-title">
          <b>{COUPON_KIND_LABEL[coupon.kind]}</b>
          <em>3 maç · tek kupon</em>
        </div>
        <span className={`cp-result ${result.cls}`}>{result.text}</span>
      </header>

      <div className="cp-stats">
        <span>{isGoal ? "2.5 üst gol" : "8.5 üst korner"}</span>
        <span>Kupon olasılığı %{Math.round(coupon.probability * 100)}</span>
        {settled > 0 ? <span>{settled} maç sonuçlandı</span> : null}
      </div>

      <ul className="cp-sel-list">
        {coupon.selections.map((selection, index) => {
          const outcome = OUTCOME_TEXT[selection.outcome] ?? "Bekliyor";
          const outcomeCls =
            selection.outcome === "hit" ? "is-hit" : selection.outcome === "miss" ? "is-miss" : "";
          return (
            <li className="cp-sel" key={`${selection.matchId}-${selection.type}`}>
              <div className="cp-sel-head">
                <span className="cp-sel-match">
                  <i className="cp-no">{index + 1}</i>
                  {selection.home} - {selection.away}
                </span>
                <span className="cp-sel-prob">%{Math.round(selection.probability * 100)}</span>
              </div>

              <div className="cp-sel-meta">
                <span className="cp-sel-type">{selection.label}</span>
                <span>
                  {selection.league} · {formatKickoffShort(selection.kickoff)}
                </span>
                {selection.state === "in" ? (
                  <span className="cp-live-min">
                    {selection.minute ? `${selection.minute}'` : "canlı"} · {selection.score}
                  </span>
                ) : null}
                {selection.state === "post" ? <span>{selection.score}</span> : null}
              </div>

              <p className="cp-sel-analysis">{selection.analysis}</p>

              <div className="cp-sel-foot">
                <span>
                  Güven {selection.confidence} ·{" "}
                  <b className={`cp-risk ${RISK_CLS[selection.risk] ?? ""}`}>{selection.risk} risk</b>
                </span>
                <span className={`cp-tag ${outcomeCls}`}>
                  {selection.actual ? `${outcome} · ${selection.actual}` : outcome}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {coupon.reason ? <p className="cp-reason">{coupon.reason}</p> : null}
      {coupon.selections.length === 0 && pendingNote ? <p className="cp-reason">{pendingNote}</p> : null}
    </section>
  );
}
