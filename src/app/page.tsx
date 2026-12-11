import Link from "next/link";

import { Footer, Header } from "@/components/Header";
import { MatchCard } from "@/components/MatchCard";
import { ProbBar } from "@/components/ProbBar";
import { RadarChart } from "@/components/RadarChart";
import { leaguePulse, listMatches, nextMatch } from "@/lib/data";
import { formatKickoff, num, pct, radarSeriesColors, untilKickoff } from "@/lib/format";
import { MODEL_VERSION } from "@/lib/model";
import type { MatchView } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const feed = await listMatches();
  const pulse = leaguePulse(feed.matches);
  const spotlight = nextMatch(feed.matches) ?? feed.matches[0] ?? null;

  const upcoming = feed.matches.filter((m) => m.status === "scheduled");
  const inPlay = feed.matches.filter((m) => m.status === "live");
  const finished = feed.matches.filter((m) => m.status === "finished");

  return (
    <div className="page-shell">
      <Header source={feed.source} modelVersion={MODEL_VERSION} />

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="kicker">
              <i aria-hidden="true" />
              Poisson + Dixon-Coles · canlı olasılık motoru
            </span>
            <h1>
              Sahadaki olasılıkları
              <span className="hero-grad"> radara al.</span>
            </h1>
            <p className="hero-lead">
              GOL RADAR AI, takımların hücum ve savunma katsayılarından beklenen gol (xG)
              dağılımını üretir; 1X2, 2.5 üst/alt, karşılıklı gol ve en olası skorları tek
              ekranda toplar. Her tahminin yanında modelin ne kadar emin olduğunu gösteren
              bir güven skoru vardır.
            </p>

            <div className="hero-stats">
              <Stat label="Analizdeki maç" value={String(pulse.matchCount)} hint="fikstürde" />
              <Stat label="Ortalama xG" value={num(pulse.avgGoals, 2)} hint="maç başına" />
              <Stat label="Ort. güven" value={String(pulse.avgConfidence)} hint="/100" />
              <Stat
                label="Yüksek güven"
                value={String(pulse.highConfidenceCount)}
                hint="70+ skor"
              />
            </div>

            {spotlight ? (
              <div className="hero-actions">
                <Link className="btn btn-primary" href={`/mac/${spotlight.slug}`}>
                  Radar spotlight
                  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                    <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
                <a className="btn btn-ghost" href="/api/matches" target="_blank" rel="noreferrer">
                  JSON API
                </a>
                <span className="hero-source">
                  Kaynak: {feed.source === "db" ? "PostgreSQL" : "gömülü demo veri seti"}
                </span>
              </div>
            ) : null}
          </div>

          {spotlight ? <SpotlightCard match={spotlight} /> : null}
        </section>

        <section className="pulse" aria-label="Lig nabzı">
          <div className="pulse-item">
            <h3>En yüksek güven</h3>
            <p>
              {pulse.topPick ? (
                <>
                  <b>{pulse.topPick.label}</b> · {pulse.topPick.match} ·{" "}
                  <em>{pct(pulse.topPick.prob)}</em>
                </>
              ) : (
                "Veri yok"
              )}
            </p>
          </div>
          <div className="pulse-item">
            <h3>Motor mantığı</h3>
            <p>
              xG = lig ortalaması × hücum gücü × rakip savunması; sonra Poisson matrisi ve
              düşük skor düzeltmesi.
            </p>
          </div>
          <div className="pulse-item">
            <h3>Kapsam</h3>
            <p>{feed.matches.length} maç · 1X2, 2.5 üst/alt, KG, ilk yarı profili, skor ızgarası.</p>
          </div>
        </section>

        <section id="fikstür" className="board">
          <div className="section-head">
            <div>
              <span className="kicker kicker-muted">Fikstür radarı</span>
              <h2>Maç bazlı olasılıklar</h2>
            </div>
            <p className="section-note">
              Kartlar modelin anlık çıktısıdır. Detayda skor ızgarası ve takım karşılaştırması
              açılır.
            </p>
          </div>

          {inPlay.length > 0 ? <Group title="Canlı" matches={inPlay} /> : null}
          <Group title="Yaklaşan" matches={upcoming} />
          {finished.length > 0 ? <Group title="Tamamlanan" matches={finished} muted /> : null}
        </section>

        <section id="motor" className="method">
          <div className="section-head">
            <div>
              <span className="kicker kicker-muted">Motor</span>
              <h2>Skorlar nasıl hesaplanıyor?</h2>
            </div>
          </div>

          <div className="method-grid">
            <Method
              step="01"
              title="Güç katsayıları"
              body="Her takım için hücum (gol atma) ve savunma (gol yeme) katsayısı ile tempo, duran top ve disiplin endeksleri tutulur. Bunlar PostgreSQL'deki teams tablosunda yaşar."
            />
            <Method
              step="02"
              title="Beklenen gol (xG)"
              body="Ev sahibi xG = 1.34 × ev hücumu × deplasman savunması × ev avantajı. Deplasman tarafı simetrik hesaplanır; böylece her maç için iki λ değeri elde edilir."
            />
            <Method
              step="03"
              title="Poisson matrisi"
              body="0-8 gol aralığında 9×9 olasılık matrisi kurulur. 0-0, 1-0, 0-1 ve 1-1 hücreleri Dixon-Coles ρ düzeltmesiyle yeniden ağırlıklandırılır ki beraberlikler gerçekçi kalsın."
            />
            <Method
              step="04"
              title="Piyasalar & güven"
              body="Matris toplanarak 1X2, 2.5 üst/alt, KG ve en olası skorlar üretilir. Güven skoru, en güçlü sonuç ile ikinci sonuç arasındaki farktan türetilir."
            />
          </div>

          <div className="disclaimer">
            <strong>Uyarı.</strong> GOL RADAR AI bir olasılık motorudur; kesin sonuç, garanti
            veya bahis tavsiyesi sunmaz. Demo veri setindeki katsayılar örnek amaçlıdır, gerçek
            maç verisiyle değiştirilmelidir.
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      <span className="stat-hint">{hint}</span>
    </div>
  );
}

function Group({
  title,
  matches,
  muted = false,
}: {
  title: string;
  matches: MatchView[];
  muted?: boolean;
}) {
  if (matches.length === 0) return null;
  return (
    <div className={muted ? "board-group is-muted" : "board-group"}>
      <h3 className="group-title">
        {title}
        <span>{matches.length}</span>
      </h3>
      <div className="card-grid">
        {matches.map((match) => (
          <MatchCard key={match.slug} match={match} />
        ))}
      </div>
    </div>
  );
}

function Method({ step, title, body }: { step: string; title: string; body: string }) {
  return (
    <article className="method-card">
      <span className="method-step">{step}</span>
      <h3>{title}</h3>
      <p>{body}</p>
    </article>
  );
}

function SpotlightCard({ match }: { match: MatchView }) {
  const topScorelines = match.prediction.topScorelines.slice(0, 3);
  const [homeColor, awayColor] = radarSeriesColors(match.home.accent, match.away.accent);

  return (
    <aside className="spotlight" aria-label="Radar spotlight">
      <div className="spotlight-head">
        <span className="kicker kicker-tight">Radar spotlight</span>
        <span className="spotlight-when">{formatKickoff(match.kickoff)}</span>
      </div>

      <div className="spotlight-teams">
        <div>
          <b style={{ color: match.home.accent }}>{match.home.shortName}</b>
          <span>{match.home.name}</span>
        </div>
        <span className="spotlight-vs">vs</span>
        <div className="is-right">
          <b style={{ color: match.away.accent }}>{match.away.shortName}</b>
          <span>{match.away.name}</span>
        </div>
      </div>

      <RadarChart
        axes={match.home.radar}
        series={[
          {
            label: match.home.shortName,
            accent: homeColor,
            values: match.home.radar.map((axe) => axe.value),
          },
          {
            label: match.away.shortName,
            accent: awayColor,
            values: match.away.radar.map((axe) => axe.value),
          },
        ]}
        size={230}
        caption={untilKickoff(match.kickoff) || "Maç başladı"}
      />

      <ProbBar
        homeWin={match.prediction.homeWin}
        draw={match.prediction.draw}
        awayWin={match.prediction.awayWin}
        homeLabel={match.home.shortName}
        awayLabel={match.away.shortName}
      />

      <div className="spotlight-foot">
        <div className="spotlight-verdict">
          <span>Model önerisi</span>
          <b>{match.prediction.verdict}</b>
          <em>güven {match.prediction.confidence}/100</em>
        </div>
        <ul className="scoreline-list">
          {topScorelines.map((line) => (
            <li key={`${line.home}-${line.away}`}>
              <b>
                {line.home}-{line.away}
              </b>
              <span>{pct(line.probability)}</span>
            </li>
          ))}
        </ul>
      </div>

      <Link className="spotlight-link" href={`/mac/${match.slug}`}>
        Maç detayına git
      </Link>
    </aside>
  );
}
