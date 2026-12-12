import { BottomNav } from "@/components/BottomNav";
import { MarketPills } from "@/components/MarketPills";
import { MarketTabs } from "@/components/MarketTabs";
import { PickRow } from "@/components/PickRow";
import { SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import { cornerTopBoard, getTodayFeed, goalBoard } from "@/lib/feed";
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

  const upcoming = feed.matches.filter((match) => match.state === "pre");
  const goals = goalBoard(feed.matches, 3);
  const corners = cornerTopBoard(feed.matches, 3, goals.map((match) => match.id));
  const active = m === "guvenilir" || m === "1.5" || m === "2.5" || m === "korner" ? m : "tumu";

  let filtered: AnalyzedMatch[] = [];
  if (active === "guvenilir") {
    filtered = [...upcoming].sort((a, b) => b.pick.probability - a.pick.probability);
  } else if (active === "1.5" || active === "2.5") {
    const label = `${active} Üst`;
    filtered = [...upcoming]
      .filter((match) => probOf(match, label) > 0)
      .sort((a, b) => probOf(b, label) - probOf(a, label));
  } else if (active === "korner") {
    filtered = cornerTopBoard(feed.matches, 20).filter((match) => match.cornerPick !== null);
  }

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <main className="screen">
        {feed.degraded ? (
          <p className="banner">ESPN akışına şu an ulaşılamıyor. Bağlantı gelince liste otomatik dolar.</p>
        ) : null}

        <div className="conf-band">
          <span>
            {feed.dateLabel} · <b>{feed.stats.upcoming}</b> maç önü · gol ve korner önerileri 3
            maçla sınırlı
          </span>
        </div>

        <MarketTabs
          id="home-tabs"
          goalPane={
            <div className="stack">
              {goals.length === 0 ? (
                <div className="empty">
                  <h3>Maç önü analiz yok</h3>
                  <p>Bugünün fikstüründe başlamamış maç görünmüyor.</p>
                </div>
              ) : (
                goals.map((match, index) => (
                  <TopPickCard key={match.id} match={match} rank={index + 1} mode="gol" />
                ))
              )}
            </div>
          }
          cornerPane={
            <div className="stack">
              {corners.length === 0 ? (
                <div className="empty">
                  <h3>Korner analizi yok</h3>
                  <p>Bugünün fikstüründe başlamamış maç görünmüyor.</p>
                </div>
              ) : (
                corners.map((match, index) => (
                  <TopPickCard key={match.id} match={match} rank={index + 1} mode="korner" />
                ))
              )}
            </div>
          }
        />

        <p className="tabs-note">
          En güvenilir <b>3 maç</b>: gol için <b>1.5 / 2.5 üst</b>, korner için <b>korner üst</b>.
          İki liste aynı maçı tekrarlamaz; canlı maçlar listelenmez.
        </p>

        <MarketPills active={active} />

        <section className="section" style={{ marginTop: 6 }}>
          <SectionHeader
            title={
              active === "tumu"
                ? "Bugünün maç önü fikstürü"
                : active === "korner"
                  ? "Korner üst önerileri"
                  : active === "guvenilir"
                    ? "En güvenilir öneriler"
                    : `${active} üst önerileri`
            }
            note={`${active === "tumu" ? Math.min(upcoming.length, 40) : filtered.length} maç`}
          />
          <div className="stack">
            {active === "tumu"
              ? upcoming.slice(0, 40).map((match) => <SignalRow key={match.id} match={match} />)
              : filtered.map((match, index) => {
                  if (active === "korner") {
                    return (
                      <PickRow
                        key={match.id}
                        match={match}
                        rank={index + 1}
                        label={match.cornerPick?.label ?? "Korner"}
                        probability={match.cornerPick?.probability ?? 0}
                        note={`${match.cornerPick?.label} · ${formatKickoffShort(match.kickoff)} · ${match.league.flag} ${match.league.shortName}`}
                      />
                    );
                  }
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
        </section>
      </main>

      <p className="disclaimer">
        <b>Nasıl seçiliyor?</b> Gol üstü puanı: 1.5 üst (%44), 2.5 üst (%26), model güveni (%18),
        sezon örneklemi (%7), DraftKings oranıyla uzlaşma (%5). Korner puanı: en iyi üst hat
        olasılığı (%46), beklenen korner hacmi (%26), gerçek takım korner verisi (%14), model güveni
        (%14). Kesin sonuç garantisi değildir.
      </p>

      <BottomNav />
    </div>
  );
}
