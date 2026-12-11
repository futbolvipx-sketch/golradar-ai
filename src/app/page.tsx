import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { MarketPills } from "@/components/MarketPills";
import { PickRow } from "@/components/PickRow";
import { BoltIcon, RadarOrb, SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import {
  cornerBoard,
  getTodayFeed,
  goalSignalMatches,
  liveMatches,
  topByProbability,
} from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";
import type { AnalyzedMatch } from "@/lib/types";

export const dynamic = "force-dynamic";

interface HomeProps {
  searchParams: Promise<{ m?: string }>;
}

function probOf(match: AnalyzedMatch, label: string): number {
  return match.markets.find((market) => market.label === label)?.probability ?? 0;
}

export default async function HomePage({ searchParams }: HomeProps) {
  const { m } = await searchParams;
  const feed = await getTodayFeed();
  const live = liveMatches(feed.matches);
  const goals = goalSignalMatches(feed.matches);
  const ranked = topByProbability(feed.matches, 6);

  const active = m === "guvenilir" || m === "1.5" || m === "2.5" || m === "korner" ? m : "tumu";

  let filtered: AnalyzedMatch[] = [];
  let filterTitle = "";
  let filterNote = "";

  if (active === "guvenilir") {
    filtered = [...feed.matches]
      .filter((match) => match.state !== "post")
      .sort((a, b) => b.pick.probability - a.pick.probability || b.prediction.confidence - a.prediction.confidence);
    filterTitle = "En Güvenilir";
    filterNote = `${filtered.length} maç · yüzdesi yüksekten aza`;
  } else if (active === "1.5" || active === "2.5") {
    const label = `${active} Üst`;
    filtered = [...feed.matches]
      .filter((match) => match.state !== "post" && probOf(match, label) > 0)
      .sort((a, b) => probOf(b, label) - probOf(a, label));
    filterTitle = `${label} · En yüksek yüzde`;
    filterNote = `${filtered.length} maç`;
  } else if (active === "korner") {
    filtered = cornerBoard(feed.matches).filter((match) => match.cornerPick !== null);
    filterTitle = "Korner Üst";
    filterNote = `${filtered.length} maç · sadece üst hatlar`;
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

        <section className="hero hero-compact">
          <div className="hero-inner">
            <RadarOrb />
            <div className="hero-copy">
              <span className="stage-chip">
                <i className="live-dot" aria-hidden="true" />
                {feed.stats.live > 0 ? `${feed.stats.live} canlı` : "Analiz hazır"}
              </span>
              <h1 className="hero-title">Günün Radarı</h1>
              <p className="hero-sub">
                {feed.stats.analyzed} maç analiz edildi · {goals.length} gol sinyali %75+
              </p>
              <Link className="cta" href="/canli">
                Canlı radar
              </Link>
            </div>
          </div>

          <div className="hero-tiles">
            <Link className="tile" href="/basar">
              <span className="tile-value">{hitRateLabel}</span>
              <span className="tile-label">{feed.stats.hitRate !== null ? "İsabet" : "Ort. güven"}</span>
            </Link>
            <div className="tile">
              <span className="tile-value">{goals.length}</span>
              <span className="tile-label">Gol sinyali</span>
            </div>
            <div className="tile">
              <span className="tile-value is-amber">{feed.stats.pending}</span>
              <span className="tile-label">Bekleyen</span>
            </div>
          </div>
        </section>

        <MarketPills active={active} />

        {active !== "tumu" ? (
          <section className="section">
            <SectionHeader title={filterTitle} note={filterNote} href="/" linkLabel="Temizle" />
            {filtered.length === 0 ? (
              <div className="empty">
                <h3>Bu filtrede maç yok</h3>
                <p>Bugünün fikstüründe bu piyasa için sinyal oluşmadı.</p>
              </div>
            ) : (
              <div className="stack">
                {active === "korner"
                  ? filtered.map((match, index) => (
                      <PickRow
                        key={match.id}
                        match={match}
                        rank={index + 1}
                        label={match.cornerPick?.label ?? "Korner"}
                        probability={match.cornerPick?.probability ?? 0}
                        note={`${match.cornerPick?.label} · ${
                          match.state === "pre" ? formatKickoffShort(match.kickoff) : `${match.minute}'`
                        } · ${match.league.flag} ${match.league.shortName}`}
                      />
                    ))
                  : filtered.map((match, index) => {
                      const label = active === "guvenilir" ? match.pick.label : `${active} Üst`;
                      return (
                        <PickRow
                          key={match.id}
                          match={match}
                          rank={index + 1}
                          label={label}
                          probability={active === "guvenilir" ? match.pick.probability : probOf(match, label)}
                        />
                      );
                    })}
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="section">
              <SectionHeader title="Gol Sinyali %75+" icon={BoltIcon} note={`${goals.length} maç`} />
              {goals.length === 0 ? (
                <div className="empty">
                  <h3>%75 üzeri gol sinyali yok</h3>
                  <p>Eşiği geçen maç çıktığında burada listelenir.</p>
                </div>
              ) : (
                <div className="stack">
                  {goals.slice(0, 5).map((match, index) => (
                    <PickRow
                      key={match.id}
                      match={match}
                      rank={index + 1}
                      label={match.goalSignal?.label ?? "Gol"}
                      probability={match.goalSignal?.probability ?? 0}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="section">
              <SectionHeader title="En Yüksek Yüzdeli Öneriler" href="/guvenilir" linkLabel="Güvenilir" />
              <div className="stack">
                {ranked.map((match, index) => (
                  <PickRow key={match.id} match={match} rank={index + 1} />
                ))}
              </div>
            </section>

            <section className="section">
              <SectionHeader
                title={live.length > 0 ? "Canlı ve sıradaki maçlar" : "Günün tüm maçları"}
                note={`${feed.stats.analyzed} maç`}
                href="/canli"
                linkLabel="Canlı"
              />
              <div className="stack">
                {feed.matches.map((match) => (
                  <SignalRow key={match.id} match={match} />
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <p className="disclaimer">
        <b>Uyarı.</b> Olasılıklar Poisson + Dixon-Coles modelinin çıktısıdır; kesin sonuç garantisi
        değildir. Veri: ESPN açık skor akışı · Model: poisson-radar-2.0
      </p>

      <BottomNav />
    </div>
  );
}
