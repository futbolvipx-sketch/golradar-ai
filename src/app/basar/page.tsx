import Link from "next/link";

import {
  COUPON_KIND_LABEL,
  getCouponBoards,
  getCouponStats,
  getModelReport,
  SELECTION_LABEL,
  SELECTION_TYPES,
  type Coupon,
} from "@/lib/coupons";
import { dbStatus, getDbReport } from "@/lib/db";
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
  const model = getModelReport("month");
  const database = await dbStatus();
  const dbReport = database.connected ? await getDbReport() : null;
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
            <h2 className="section-title">Model karnesi</h2>
            <span className="section-note">{model.label} · {model.settled} sonuçlanmış seçim</span>
          </div>

          <div className="mini-duo is-triple">
            <div className="mini-card">
              <span>Ortalama olasılık</span>
              <b>{model.predictedAverage === null ? "—" : `%${Math.round(model.predictedAverage * 100)}`}</b>
              <em>modelin dediği</em>
            </div>
            <div className="mini-card">
              <span>Gerçekleşen</span>
              <b>{model.actualRate === null ? "—" : `%${Math.round(model.actualRate * 100)}`}</b>
              <em>{model.hits}/{model.settled} tuttu</em>
            </div>
            <div className="mini-card">
              <span>Brier skoru</span>
              <b>{model.brier === null ? "—" : model.brier.toFixed(3)}</b>
              <em>küçük = iyi kalibrasyon</em>
            </div>
          </div>

          <p className="model-caveat">
            Bu oran yalnızca {model.settled} sonuçlanmış seçimin geçmişini özetler; örnek sayısını
            dikkate al ve bunu geleceğe dönük garanti olarak yorumlama.
          </p>

          <h3 className="sub-title">Kalibrasyon (olasılık dilimleri)</h3>
          <table className="cal-table">
            <thead>
              <tr>
                <th>Dilim</th>
                <th>Seçim</th>
                <th>Dediği</th>
                <th>Gerçekleşen</th>
                <th>Fark</th>
              </tr>
            </thead>
            <tbody>
              {model.buckets.map((bucket) => {
                const diff =
                  bucket.predicted !== null && bucket.actual !== null
                    ? Math.round((bucket.actual - bucket.predicted) * 100)
                    : null;
                return (
                  <tr key={bucket.label}>
                    <td>{bucket.label}</td>
                    <td>{bucket.picks}</td>
                    <td>{bucket.predicted === null ? "—" : `%${Math.round(bucket.predicted * 100)}`}</td>
                    <td>{bucket.actual === null ? "—" : `%${Math.round(bucket.actual * 100)}`}</td>
                    <td className={diff === null ? "" : diff >= 0 ? "is-upside" : "is-downside"}>
                      {diff === null ? "—" : `${diff > 0 ? "+" : ""}${diff}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <h3 className="sub-title">Değer karnesi (model − piyasa)</h3>
          <ul className="type-rates">
            {model.edgeGroups.map((group) => (
              <li key={group.label}>
                <span className="tr-label">{group.label}</span>
                <span className="tr-track">
                  <i style={{ width: `${Math.min(100, Math.max(2, (group.rate ?? 0) * 100))}%` }} />
                </span>
                <span className="tr-value">
                  {group.rate === null ? "—" : `%${Math.round(group.rate * 100)}`}{" "}
                  <em>{group.hits}/{group.picks}</em>
                </span>
              </li>
            ))}
          </ul>
        </section>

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
            <h2 className="section-title">Kapanış çizgisi (CLV)</h2>
            <span className="section-note">uzun vadeli avantajın ölçüsü</span>
          </div>
          {!database.configured ? (
            <p className="tabs-note">
              Veritabanı bağlı değil (DATABASE_URL yok). Kuponlar ve tahminler yalnız dosyada tutuluyor;
              sunucu yeniden başlarsa geçmiş sıfırlanır. PostgreSQL bağlandığında CLV ölçümü otomatik başlar.
            </p>
          ) : !database.connected ? (
            <p className="tabs-note">
              PostgreSQL yapılandırılmış ama bağlantı kurulamadı{database.error ? `: ${database.error}` : ""}.
              Uygulama dosya deposuyla çalışıyor.
            </p>
          ) : dbReport && dbReport.clvSample > 0 ? (
            <div className="mini-duo is-triple">
              <div className="mini-card">
                <span>Ortalama CLV</span>
                <b>
                  {dbReport.clvAverage === null
                    ? "—"
                    : `${dbReport.clvAverage >= 0 ? "+" : ""}${(dbReport.clvAverage * 100).toFixed(1)} pt`}
                </b>
                <em>kapanış − açılış piyasa</em>
              </div>
              <div className="mini-card">
                <span>Lehimize kapanan</span>
                <b>%{Math.round((dbReport.clvPositive / dbReport.clvSample) * 100)}</b>
                <em>{dbReport.clvPositive}/{dbReport.clvSample} seçim</em>
              </div>
              <div className="mini-card">
                <span>Kayıtlı tahmin</span>
                <b>{dbReport.totalPicks}</b>
                <em>{dbReport.settledPicks} sonuçlandı</em>
              </div>
            </div>
          ) : (
            <p className="tabs-note">
              Veritabanı bağlı. CLV için seçimlerin kapanış oranları birikiyor; ilk ölçüm maç saatine 45
              dakika kala alınan oranla oluşur. Şu an kayıtlı tahmin: {dbReport?.totalPicks ?? 0}.
            </p>
          )}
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
          toplamından (7.5 üst korner) hesaplanır.
        </p>
      </main>
    </div>
  );
}
