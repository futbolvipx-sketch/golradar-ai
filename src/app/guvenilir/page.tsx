import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { Crest } from "@/components/Crest";
import { Gauge } from "@/components/Gauge";
import { PickRow } from "@/components/PickRow";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, highConfidenceMatches } from "@/lib/feed";
import { formatKickoffShort, num, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "3 Güvenilir",
  description: "Günün en yüksek güven skorlu üç sinyali ve gerekçeleri.",
};

export default async function TrustedPage() {
  const feed = await getTodayFeed();
  const trusted = highConfidenceMatches(feed.matches, 52, 0.5);
  const top3 = trusted.slice(0, 3);
  const rest = trusted.slice(3);

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <div className="page-head">
        <div>
          <h1 className="page-title">3 Güvenilir</h1>
          <p className="page-sub">
            Günün en yüksek güven skorlu sinyalleri · ortalama güven {feed.stats.avgConfidence}
          </p>
        </div>
      </div>

      <main className="screen">
        {top3.length === 0 ? (
          <div className="empty">
            <h3>Eşiği geçen sinyal yok</h3>
            <p>
              Bugün güven skoru 52 üzerinde ve olasılığı %50'nin üstünde sinyal oluşmadı. Bu, modelin belirsiz gördüğü bir gün —
              zorlama tahmin üretmiyoruz.
            </p>
            <Link className="cta cta-ghost" href="/">
              Tüm maçlara dön
            </Link>
          </div>
        ) : (
          <div className="stack">
            {top3.map((match, index) => (
              <Link className="live-card" key={match.id} href={`/mac/${match.id}`}>
                <div className="live-card-head">
                  <span className="stage-chip" style={{ marginBottom: 0 }}>
                    #{index + 1} · {match.pick.market}
                  </span>
                  <span className="league-label">
                    {match.league.flag} {match.league.shortName}
                  </span>
                </div>

                <div className="live-scoreline">
                  <span className="live-team">
                    <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} size="lg" />
                    <b>{match.home.shortName}</b>
                  </span>
                  <Gauge value={match.prediction.confidence} size={44} />
                  <span className="live-team is-away">
                    <b>{match.away.shortName}</b>
                    <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} size="lg" />
                  </span>
                </div>

                <div className="market-grid">
                  <div className="market-box">
                    <span>Öneri</span>
                    <b>
                      {match.pick.label}
                      <em>{pct(match.pick.probability)}</em>
                    </b>
                  </div>
                  <div className="market-box">
                    <span>Başlama</span>
                    <b>{formatKickoffShort(match.kickoff)}</b>
                  </div>
                  <div className="market-box">
                    <span>xG</span>
                    <b>
                      {num(match.prediction.xgHome, 1)} – {num(match.prediction.xgAway, 1)}
                    </b>
                  </div>
                  <div className="market-box">
                    <span>2.5 Üst / KG</span>
                    <b>
                      {pct(match.prediction.over25)}
                      <em>{pct(match.prediction.btts)}</em>
                    </b>
                  </div>
                </div>

                <p className="event-line" style={{ borderTop: "1px dashed var(--line)", paddingTop: 8 }}>
                  {match.prediction.insight}
                </p>
              </Link>
            ))}
          </div>
        )}

        {rest.length > 0 ? (
          <section className="section">
            <SectionHeader title="Diğer güvenilir sinyaller" note={`${rest.length} maç`} />
            <div className="stack">
              {rest.map((match, index) => (
                <PickRow key={match.id} match={match} rank={index + 4} />
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <p className="disclaimer">
        <b>Nasıl seçiliyor?</b> Güven skoru; en güçlü sonuç ile ikinci sonuç arasındaki olasılık farkı
        ve en olası skorun ağırlığından üretilir. Yüksek güven, kesin sonuç anlamına gelmez.
      </p>

      <BottomNav />
    </div>
  );
}
