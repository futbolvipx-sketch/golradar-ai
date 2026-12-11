import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { PickRow } from "@/components/PickRow";
import { BoltIcon, RadarOrb, SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import {
  getTodayFeed,
  highConfidenceMatches,
  liveMatches,
  strongestSignals,
  upcomingMatches,
} from "@/lib/feed";
import type { AnalyzedMatch } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const feed = await getTodayFeed();
  const live = liveMatches(feed.matches);
  const signals = live.length > 0 ? live.slice(0, 4) : strongestSignals(feed.matches, 4);
  const signalsTitle = live.length > 0 ? "En Güçlü Canlı Sinyaller" : "En Güçlü Ön Sinyaller";
  const highlights = highConfidenceMatches(feed.matches, 60).slice(0, 6);
  const upcoming = upcomingMatches(feed.matches);

  const byLeague = new Map<string, AnalyzedMatch[]>();
  for (const match of feed.matches) {
    const key = `${match.league.flag} ${match.league.country} · ${match.league.shortName}`;
    const bucket = byLeague.get(key);
    if (bucket) bucket.push(match);
    else byLeague.set(key, [match]);
  }

  const hitRateLabel =
    feed.stats.hitRate !== null ? `%${(feed.stats.hitRate * 100).toFixed(1)}` : `%${feed.stats.avgConfidence}`;

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <main className="screen">
        {feed.degraded ? (
          <p className="banner">
            ESPN akışına şu an ulaşılamıyor. Bağlantı geri geldiğinde liste otomatik dolar — sayfayı
            yenilemen yeterli.
          </p>
        ) : null}

        <section className="hero">
          <div className="hero-inner">
            <RadarOrb />
            <div className="hero-copy">
              <span className="stage-chip">
                <i className="live-dot" aria-hidden="true" />
                Aşama 1 · {feed.stats.live > 0 ? "Canlı" : "Analiz hazır"}
              </span>
              <h1 className="hero-title">GOL RADARI AI</h1>
              <p className="hero-sub">
                <b>{feed.stats.live} canlı maç</b> ve <b>{feed.stats.upcoming} yaklaşan maç</b> gerçek
                istatistiklerle analiz ediliyor · {feed.dateLabel}
              </p>
              <Link className="cta" href="/canli">
                Radarı Aç
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                  <path
                    d="M4 10h11M11 5l5 5-5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
          </div>

          <div className="hero-tiles">
            <div className="tile">
              <span className="tile-value">{hitRateLabel}</span>
              <span className="tile-label">
                {feed.stats.hitRate !== null ? "Gerçek isabet" : "Ort. güven"}
              </span>
            </div>
            <div className="tile">
              <span className="tile-value">
                {feed.stats.winners > 0 ? feed.stats.winners : feed.stats.live}
              </span>
              <span className="tile-label">
                {feed.stats.winners > 0 ? "Kazanan" : "Canlı maç"}
              </span>
            </div>
            <div className="tile">
              <span className="tile-value is-amber">{feed.stats.pending}</span>
              <span className="tile-label">Bekleyen</span>
            </div>
          </div>
        </section>
      </main>

      <div className="league-strip" aria-label="Bugünün ligleri">
        {feed.leagues.map((league) => (
          <span className="league-chip" key={league.slug}>
            <span aria-hidden="true">{league.flag}</span>
            <b>{league.shortName ?? league.name}</b>
            <em>{league.matches}</em>
          </span>
        ))}
      </div>

      <div className="screen">
        <section className="section">
          <SectionHeader
            title={signalsTitle}
            icon={BoltIcon}
            href="/canli"
            linkLabel="Tümü"
          />
          {signals.length === 0 ? (
            <div className="empty">
              <h3>Bugün maç yok</h3>
              <p>Seçili liglerde bugün fikstür görünmüyor. Yarın tekrar bak.</p>
            </div>
          ) : (
            <div className="stack">
              {signals.map((match) => (
                <SignalRow key={match.id} match={match} />
              ))}
            </div>
          )}
        </section>

        {highlights.length > 0 ? (
          <section className="section">
            <SectionHeader title="Günün Öne Çıkanları" href="/guvenilir" linkLabel="Güvenilir 3" />
            <div className="stack">
              {highlights.map((match, index) => (
                <PickRow key={match.id} match={match} rank={index + 1} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="section">
          <SectionHeader
            title="Günün tüm maçları"
            note={`${feed.stats.analyzed} maç`}
            href="/guvenilir"
            linkLabel="Güvenilir"
          />
          {[...byLeague.entries()].map(([league, matches]) => (
            <div key={league} style={{ marginBottom: 14 }}>
              <div className="pick-conf" style={{ margin: "6px 2px 7px", fontSize: "0.6rem" }}>
                {league} · {matches.length} maç
              </div>
              <div className="stack">
                {matches.map((match) => (
                  <SignalRow key={match.id} match={match} />
                ))}
              </div>
            </div>
          ))}
        </section>

        {upcoming.length === 0 && live.length === 0 ? null : (
          <p className="pull-hint">↻ Sayfayı yenile · veriler 2 dakikada bir tazelenir</p>
        )}
      </div>

      <p className="disclaimer">
        <b>Uyarı.</b> GOL RADAR AI bir olasılık motorudur: Poisson dağılımı + Dixon-Coles düzeltmesi
        ile çalışır. Çıktılar kesin sonuç garantisi değildir, bahis tavsiyesi değildir. Veri kaynağı:
        ESPN açık skor akışı · Model: poisson-radar-2.0
      </p>

      <BottomNav />
    </div>
  );
}
