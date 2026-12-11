import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { LiveCard } from "@/components/LiveCard";
import { PickRow } from "@/components/PickRow";
import { BoltIcon, SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, goalSignalMatches, liveMatches, strongestSignals, upcomingMatches } from "@/lib/feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Canlı Radar",
  description: "Şu an oynanan maçların canlı sinyalleri: skor, dakika, şut, korner ve güncel olasılıklar.",
};

export default async function LivePage() {
  const feed = await getTodayFeed();
  const live = liveMatches(feed.matches);
  const nextUp = upcomingMatches(feed.matches).slice(0, 6);
  const fallbackSignals = strongestSignals(feed.matches, 5);
  const goals = goalSignalMatches(feed.matches).slice(0, 5);

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Canlı Radar</h1>
          <p className="page-sub">
            {live.length > 0
              ? `${live.length} maç canlı · istatistikler ESPN akışından`
              : "Şu an canlı maç yok · sıradaki maçlar aşağıda"}
          </p>
        </div>
      </div>

      <main className="screen">
        {live.length === 0 ? (
          <div className="empty">
            <h3>Sahada maç yok</h3>
            <p>
              Canlı maç başladığında bu ekran otomatik dolar. Aşağıda en güçlü ön sinyaller var.
            </p>
            <Link className="cta cta-ghost" href="/">
              Ana sayfaya dön
            </Link>
          </div>
        ) : (
          <div className="stack">
            {live.map((match) => (
              <LiveCard key={match.id} match={match} />
            ))}
          </div>
        )}

        {goals.length > 0 ? (
          <section className="section">
            <SectionHeader title="Gol sinyali %75+" icon={BoltIcon} note={`${goals.length} maç`} />
            <div className="stack">
              {goals.map((match, index) => (
                <PickRow
                  key={match.id}
                  match={match}
                  rank={index + 1}
                  label={match.goalSignal?.label ?? "Gol"}
                  probability={match.goalSignal?.probability ?? 0}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section className="section">
          <SectionHeader title="Ön sinyaller" icon={BoltIcon} href="/guvenilir" linkLabel="Güvenilir" />
          <div className="stack">
            {fallbackSignals.map((match) => (
              <SignalRow key={match.id} match={match} />
            ))}
          </div>
        </section>

        {nextUp.length > 0 ? (
          <section className="section">
            <SectionHeader title="Sıradaki maçlar" note="TSİ" />
            <div className="stack">
              {nextUp.map((match) => (
                <SignalRow key={match.id} match={match} />
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <p className="disclaimer">
        <b>Not.</b> Canlı olasılıklar kalan dakikaya göre yeniden hesaplanır (Poisson, kalan süre
        ölçekli). Skor/dakika bilgisi ESPN&apos;den 30 saniye önbellekle gelir.
      </p>

      <BottomNav />
    </div>
  );
}
