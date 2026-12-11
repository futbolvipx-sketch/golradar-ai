import { BottomNav } from "@/components/BottomNav";
import { MarketPills } from "@/components/MarketPills";
import { PickRow } from "@/components/PickRow";
import { BoltIcon, SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import { cornerBoard, getTodayFeed, goalSignalMatches, mostReliableUpcoming } from "@/lib/feed";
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
  const top = mostReliableUpcoming(feed.matches, 3);
  const goals = goalSignalMatches(feed.matches);
  const active = m === "guvenilir" || m === "1.5" || m === "2.5" || m === "korner" ? m : "tumu";

  let filtered: AnalyzedMatch[] = [];
  if (active === "guvenilir") {
    filtered = [...feed.matches]
      .filter((match) => match.state !== "post")
      .sort((a, b) => b.pick.probability - a.pick.probability);
  } else if (active === "1.5" || active === "2.5") {
    const label = `${active} Üst`;
    filtered = [...feed.matches]
      .filter((match) => match.state !== "post" && probOf(match, label) > 0)
      .sort((a, b) => probOf(b, label) - probOf(a, label));
  } else if (active === "korner") {
    filtered = cornerBoard(feed.matches).filter((match) => match.cornerPick !== null);
  }

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <main className="screen">
        {feed.degraded ? (
          <p className="banner">
            ESPN akışına şu an ulaşılamıyor. Bağlantı geri geldiğinde liste otomatik dolar.
          </p>
        ) : null}

        <div className="conf-band">
          <span>
            {feed.dateLabel} · <b>{feed.stats.upcoming}</b> maç önü · <b>{feed.stats.live}</b> canlı ·{" "}
            <b>{goals.length}</b> gol sinyali
          </span>
        </div>

        <section className="section" style={{ marginTop: 4 }}>
          <SectionHeader title="En Güvenilir 3 Maç" note="maç önü · gol + korner" href="/guvenilir" linkLabel="Tümü" />
          {top.length === 0 ? (
            <div className="empty">
              <h3>Maç önü analiz yok</h3>
              <p>Bugünün fikstüründe başlamamış maç görünmüyor.</p>
            </div>
          ) : (
            <div className="stack">
              {top.map((match, index) => (
                <TopPickCard key={match.id} match={match} rank={index + 1} />
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Gol Sinyali %75+" icon={BoltIcon} note={`${goals.length} maç`} href="/canli" linkLabel="Canlı" />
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

        <MarketPills active={active} />

        <section className="section" style={{ marginTop: 6 }}>
          <SectionHeader
            title={
              active === "tumu"
                ? "Günün tüm maçları"
                : active === "korner"
                  ? "Korner üst önerileri"
                  : active === "guvenilir"
                    ? "En güvenilir öneriler"
                    : `${active} üst önerileri`
            }
            note={`${active === "tumu" ? feed.matches.length : filtered.length} maç`}
          />
          <div className="stack">
            {active === "tumu"
              ? feed.matches.map((match) => <SignalRow key={match.id} match={match} />)
              : filtered.map((match, index) => {
                  if (active === "korner") {
                    return (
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
        <b>Seçim nasıl yapılıyor?</b> Maç önü maçlar; gol önerisi yüzdesi, korner yüzdesi, model
        güveni, sezon örneklemi (kaç maç oynandı) ve bahis piyasası uzlaşması birlikte
        puanlanarak sıralanır. Veri: ESPN skor akışı · DraftKings oranları · takım sezon
        istatistikleri. Kesin sonuç garantisi değildir.
      </p>

      <BottomNav />
    </div>
  );
}
