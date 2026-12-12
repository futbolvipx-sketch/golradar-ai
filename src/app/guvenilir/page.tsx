import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { MarketPills } from "@/components/MarketPills";
import { MarketTabs } from "@/components/MarketTabs";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import { cornerTopBoard, getTodayFeed, goalBoard } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maç Önü Analiz",
  description: "Başlamamış maçlar için gol üstü (1.5/2.5) ve korner üstü analizleri ayrı sekmelerde.",
};

export default async function TrustedPage() {
  const feed = await getTodayFeed();
  const goals = goalBoard(feed.matches, 6);
  const corners = cornerTopBoard(feed.matches, 6, goals.slice(0, 3).map((match) => match.id));

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Maç Önü Analiz</h1>
          <p className="page-sub">Başlamamış maçlar · gol üstü ve korner üstü ayrı listelenir</p>
        </div>
      </div>

      <main className="screen">
        <MarketTabs
          id="guvenilir-tabs"
          goalPane={
            <div className="stack">
              {goals.slice(0, 3).map((match, index) => (
                <TopPickCard key={match.id} match={match} rank={index + 1} mode="gol" />
              ))}
            </div>
          }
          cornerPane={
            <div className="stack">
              {corners.slice(0, 3).map((match, index) => (
                <TopPickCard key={match.id} match={match} rank={index + 1} mode="korner" />
              ))}
            </div>
          }
        />

        <section className="section">
          <SectionHeader title="Yedek listede bekleyenler" note={`${Math.max(goals.length - 3, 0) + Math.max(corners.length - 3, 0)} maç`} />
          <div className="stack">
            {goals.slice(3).map((match, index) => (
              <Link className="result-row" key={match.id} href={`/mac/${match.id}`}>
                <span className="result-tag is-hit">⚽</span>
                <span className="pick-main">
                  <span className="pick-title">
                    {match.home.shortName} - {match.away.shortName}
                  </span>
                  <span className="pick-sub">
                    {formatKickoffShort(match.kickoff)} · {match.league.flag} {match.league.shortName} ·{" "}
                    {match.goalRec?.label ?? "Gol"} %{Math.round((match.goalRec?.probability ?? 0) * 100)}
                  </span>
                </span>
                <span className="pick-right">
                  <span className="pick-prob">{match.goalScore}</span>
                  <span className="pick-conf">Gol güveni</span>
                </span>
              </Link>
            ))}
            {corners.slice(3).map((match) => (
              <Link className="result-row" key={match.id} href={`/mac/${match.id}`}>
                <span className="result-tag is-pending">🚩</span>
                <span className="pick-main">
                  <span className="pick-title">
                    {match.home.shortName} - {match.away.shortName}
                  </span>
                  <span className="pick-sub">
                    {formatKickoffShort(match.kickoff)} · {match.league.flag} {match.league.shortName} ·{" "}
                    {match.cornerPick?.label ?? "Korner"} %{Math.round((match.cornerPick?.probability ?? 0) * 100)}
                  </span>
                </span>
                <span className="pick-right">
                  <span className="pick-prob">{match.cornerScore}</span>
                  <span className="pick-conf">Korner güveni</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <div style={{ marginTop: 18 }}>
          <MarketPills active="guvenilir" />
        </div>
      </main>

      <p className="disclaimer">
        <b>Puanlar nasıl hesaplanıyor?</b> Gol üstü: 1.5 üst (%44), 2.5 üst (%26), model güveni
        (%18), sezon örneklemi (%7), piyasa uzlaşması (%5). Korner üstü: hat olasılığı (%46),
        beklenen korner hacmi (%26), takım bazlı gerçek korner verisi (%14), model güveni (%14).
        Yüksek puan kesin sonuç değildir.
      </p>

      <BottomNav />
    </div>
  );
}
