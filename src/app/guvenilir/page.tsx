import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { MarketPills } from "@/components/MarketPills";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import { getTodayFeed, mostReliableUpcoming } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "En Güvenilir Maçlar",
  description: "Maç önü en güvenilir üç maç: gol ve korner önerileri, model güveni ve piyasa karşılaştırması.",
};

export default async function TrustedPage() {
  const feed = await getTodayFeed();
  const top = mostReliableUpcoming(feed.matches, 3);
  const rest = mostReliableUpcoming(feed.matches, 40).slice(3);

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <div className="page-head">
        <div>
          <h1 className="page-title">En Güvenilir Maçlar</h1>
          <p className="page-sub">Maç önü · gol ve korner önerisi ayrı sekmelerde</p>
        </div>
      </div>

      <main className="screen">
        {top.length === 0 ? (
          <div className="empty">
            <h3>Maç önü analiz yok</h3>
            <p>Bugünün fikstüründe başlamamış maç görünmüyor.</p>
            <Link className="cta cta-ghost" href="/">
              Ana sayfaya dön
            </Link>
          </div>
        ) : (
          <div className="stack">
            {top.map((match, index) => (
              <TopPickCard key={match.id} match={match} rank={index + 1} />
            ))}
          </div>
        )}

        {rest.length > 0 ? (
          <section className="section">
            <SectionHeader title="Sıradaki güvenilir maçlar" note={`${rest.length} maç`} />
            <div className="stack">
              {rest.map((match, index) => (
                <Link className="result-row" key={match.id} href={`/mac/${match.id}`}>
                  <span className="result-tag is-pending">{index + 4}</span>
                  <span className="pick-main">
                    <span className="pick-title">
                      {match.home.shortName} - {match.away.shortName}
                    </span>
                    <span className="pick-sub">
                      {formatKickoffShort(match.kickoff)} · {match.league.flag} {match.league.shortName} ·{" "}
                      {match.goalRec?.label ?? "Gol"} {Math.round((match.goalRec?.probability ?? 0) * 100)}%
                    </span>
                  </span>
                  <span className="pick-right">
                    <span className="pick-prob">{match.reliability}</span>
                    <span className="pick-conf">
                      {match.cornerPick ? `${match.cornerPick.label} ${Math.round(match.cornerPick.probability * 100)}%` : "Güven"}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <div style={{ marginTop: 18 }}>
          <MarketPills active="guvenilir" />
        </div>
      </main>

      <p className="disclaimer">
        <b>Güven skoru nedir?</b> 0-100 arası puan; gol önerisi yüzdesi (%42 ağırlık), korner
        yüzdesi (%18), model güveni (%26), sezon örneklemi (%8) ve bahis piyasası ile uzlaşma (%6)
        toplanarak hesaplanır. Yüksek puan kesin sonuç değildir.
      </p>

      <BottomNav />
    </div>
  );
}
