import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { Crest } from "@/components/Crest";
import { Gauge } from "@/components/Gauge";
import { MarketPills } from "@/components/MarketPills";
import { PickRow } from "@/components/PickRow";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, topByProbability } from "@/lib/feed";
import { formatKickoffShort, num, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "3 Güvenilir",
  description: "Günün yüzdesi en yüksek üç önerisi ve gerekçeleri.",
};

export default async function TrustedPage() {
  const feed = await getTodayFeed();
  const ranked = topByProbability(feed.matches, 40);
  const top3 = ranked.slice(0, 3);
  const rest = ranked.slice(3);

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <div className="page-head">
        <div>
          <h1 className="page-title">3 Güvenilir</h1>
          <p className="page-sub">Yüzdesi en yüksek öneriler · 1. sıra en yüksek yüzde</p>
        </div>
      </div>

      <main className="screen">
        <MarketPills active="guvenilir" />

        {top3.length === 0 ? (
          <div className="empty">
            <h3>Bugün sinyal yok</h3>
            <p>Seçili liglerde bugün fikstür görünmüyor.</p>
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
                    <span>{match.state === "pre" ? "Başlama" : "Durum"}</span>
                    <b>
                      {match.state === "pre" ? formatKickoffShort(match.kickoff) : `${match.minute}'`}
                    </b>
                  </div>
                  <div className="market-box">
                    <span>xG</span>
                    <b>
                      {num(match.prediction.xgHome, 1)} – {num(match.prediction.xgAway, 1)}
                    </b>
                  </div>
                  <div className="market-box">
                    <span>Gol sinyali</span>
                    <b>
                      {match.goalSignal ? match.goalSignal.label : "—"}
                      <em>{match.goalSignal ? `%${Math.round(match.goalSignal.probability * 100)}` : ""}</em>
                    </b>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {rest.length > 0 ? (
          <section className="section">
            <SectionHeader title="Diğer yüksek yüzdeler" note={`${rest.length} maç`} />
            <div className="stack">
              {rest.map((match, index) => (
                <PickRow key={match.id} match={match} rank={index + 4} />
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <p className="disclaimer">
        <b>Nasıl seçiliyor?</b> Öneriler yüzdesine göre sıralanır; güven skoru model ayrışmasını
        gösterir. Yüksek yüzde kesin sonuç değildir.
      </p>

      <BottomNav />
    </div>
  );
}
