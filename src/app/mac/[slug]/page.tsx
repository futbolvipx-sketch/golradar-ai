import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { Footer, Header } from "@/components/Header";
import { FormStrip } from "@/components/MatchCard";
import { ConfidenceMeter, ProbBar } from "@/components/ProbBar";
import { RadarChart } from "@/components/RadarChart";
import { getMatchBySlug, listMatches } from "@/lib/data";
import {
  formatKickoff,
  num,
  pct,
  radarSeriesColors,
  statusLabel,
  untilKickoff,
  venueOrDash,
} from "@/lib/format";
import { MODEL_VERSION } from "@/lib/model";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const { match } = await getMatchBySlug(slug);
  if (!match) return { title: "Maç bulunamadı" };

  return {
    title: `${match.home.name} - ${match.away.name} tahmini`,
    description: `${match.home.name} - ${match.away.name} için xG, 1X2 olasılıkları, 2.5 üst/alt ve güven skoru. ${match.prediction.insight.slice(0, 120)}`,
  };
}

export default async function MatchPage({ params }: PageProps) {
  const { slug } = await params;
  const { match, source } = await getMatchBySlug(slug);
  if (!match) notFound();

  const feed = await listMatches();
  const others = feed.matches.filter((item) => item.slug !== match.slug && item.status === "scheduled").slice(0, 3);

  const { prediction, home, away } = match;
  const [homeColor, awayColor] = radarSeriesColors(home.accent, away.accent);
  const grid = prediction.grid.slice(0, 6).map((row) => row.slice(0, 6));
  const maxCell = Math.max(...grid.flat(), 0.0001);

  const markets = [
    { label: "2.5 Üst", value: prediction.over25 },
    { label: "2.5 Alt", value: 1 - prediction.over25 },
    { label: "1.5 Üst", value: prediction.over15 },
    { label: "3.5 Üst", value: prediction.over35 },
    { label: "Karşılıklı gol", value: prediction.btts },
    { label: "KG yok", value: 1 - prediction.btts },
  ];

  const comparison: { label: string; home: string; away: string }[] = [
    { label: "Hücum katsayısı", home: num(home.attack), away: num(away.attack) },
    { label: "Savunma katsayısı", home: num(home.defense), away: num(away.defense) },
    { label: "Tempo", home: String(home.tempo), away: String(away.tempo) },
    { label: "Duran top", home: String(home.setPiece), away: String(away.setPiece) },
    { label: "Disiplin", home: String(home.discipline), away: String(away.discipline) },
    { label: "Beklenen gol (xG)", home: num(prediction.xgHome), away: num(prediction.xgAway) },
    { label: "Kazanma olasılığı", home: pct(prediction.homeWin), away: pct(prediction.awayWin) },
  ];

  return (
    <div className="page-shell">
      <Header source={source} modelVersion={MODEL_VERSION} />

      <main>
        <nav className="crumbs" aria-label="Konum">
          <Link href="/">Panel</Link>
          <span aria-hidden="true">/</span>
          <span>
            {home.shortName} - {away.shortName}
          </span>
        </nav>

        <section className="match-hero">
          <div className="match-hero-main">
            <span className={`status-pill status-${match.status}`}>{statusLabel(match.status)}</span>
            <h1>
              <span style={{ color: home.accent }}>{home.name}</span>
              <em>vs</em>
              <span style={{ color: away.accent }}>{away.name}</span>
            </h1>
            <p className="match-hero-meta">
              {formatKickoff(match.kickoff)} · {match.league} · {match.week}. hafta ·{" "}
              {venueOrDash(match.venue)}
            </p>

            {match.status !== "scheduled" ? (
              <div className="live-score">
                <span>{match.homeScore ?? 0}</span>
                <em>:</em>
                <span>{match.awayScore ?? 0}</span>
                {match.status === "live" ? <b>CANLI</b> : null}
              </div>
            ) : (
              <div className="countdown">{untilKickoff(match.kickoff) || "Maç saati"}</div>
            )}

            <div className="verdict-box">
              <div>
                <span>Model önerisi</span>
                <b>{prediction.verdict}</b>
              </div>
              <ConfidenceMeter value={prediction.confidence} />
            </div>
          </div>

          <div className="match-hero-radar">
            <RadarChart
              axes={home.radar}
              series={[
                { label: home.shortName, accent: homeColor, values: home.radar.map((a) => a.value) },
                { label: away.shortName, accent: awayColor, values: away.radar.map((a) => a.value) },
              ]}
              size={272}
              caption={`${home.shortName} vs ${away.shortName}`}
            />
          </div>
        </section>

        <div className="detail-grid">
          <section className="panel panel-probs">
            <h2>1X2 olasılığı</h2>
            <ProbBar
              homeWin={prediction.homeWin}
              draw={prediction.draw}
              awayWin={prediction.awayWin}
              homeLabel={home.shortName}
              awayLabel={away.shortName}
            />
            <div className="xg-row">
              <div>
                <span>Ev xG</span>
                <b>{num(prediction.xgHome)}</b>
              </div>
              <div>
                <span>Toplam xG</span>
                <b>{num(prediction.xgHome + prediction.xgAway)}</b>
              </div>
              <div>
                <span>Dep. xG</span>
                <b>{num(prediction.xgAway)}</b>
              </div>
            </div>
          </section>

          <section className="panel panel-markets">
            <h2>Piyasalar</h2>
            <ul className="market-list">
              {markets.map((market) => (
                <li key={market.label}>
                  <span>{market.label}</span>
                  <span className="market-bar" aria-hidden="true">
                    <i style={{ width: `${market.value * 100}%` }} />
                  </span>
                  <b>{pct(market.value)}</b>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel panel-heatmap">
            <h2>Skor ızgarası</h2>
            <p className="panel-note">
              Satırlar ev sahibi, sütunlar deplasman golleri. Koyu kutu = daha olası skor.
            </p>
            <table className="heatmap">
              <thead>
                <tr>
                  <th scope="col" aria-label="Ev / Deplasman" />
                  {grid.map((_, awayGoals) => (
                    <th key={`col-${awayGoals}`} scope="col">
                      {awayGoals}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.map((row, homeGoals) => (
                  <tr key={`row-${homeGoals}`}>
                    <th scope="row">{homeGoals}</th>
                    {row.map((prob, awayGoals) => {
                      const intensity = Math.min(prob / maxCell, 1);
                      const isTop =
                        prediction.topScoreline.home === homeGoals &&
                        prediction.topScoreline.away === awayGoals;
                      return (
                        <td
                          key={`cell-${homeGoals}-${awayGoals}`}
                          className={isTop ? "heat-cell is-top" : "heat-cell"}
                          style={{
                            background: `rgba(52, 211, 153, ${(0.06 + intensity * 0.72).toFixed(3)})`,
                            color: intensity > 0.55 ? "#04120a" : "#dbe6f5",
                          }}
                        >
                          {(prob * 100).toFixed(1)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="scoreline-list scoreline-list-wide">
              {prediction.topScorelines.map((line) => (
                <li key={`top-${line.home}-${line.away}`}>
                  <b>
                    {line.home}-{line.away}
                  </b>
                  <span>{pct(line.probability)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel panel-insight">
            <h2>Radar yorumu</h2>
            <p className="insight-text">{prediction.insight}</p>
            <dl className="model-facts">
              <div>
                <dt>Model</dt>
                <dd>{prediction.modelVersion}</dd>
              </div>
              <div>
                <dt>Tempo endeksi</dt>
                <dd>{prediction.tempoIndex}/100</dd>
              </div>
              <div>
                <dt>En olası skor</dt>
                <dd>
                  {prediction.topScoreline.home}-{prediction.topScoreline.away} (
                  {pct(prediction.topScoreline.probability)})
                </dd>
              </div>
              <div>
                <dt>Güven</dt>
                <dd>{prediction.confidence}/100</dd>
              </div>
            </dl>
          </section>

          <section className="panel panel-table">
            <h2>Takım karşılaştırması</h2>
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col">{home.shortName}</th>
                  <th scope="col">Metrik</th>
                  <th scope="col">{away.shortName}</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((row) => (
                  <tr key={row.label}>
                    <td className="is-home">{row.home}</td>
                    <th scope="row">{row.label}</th>
                    <td className="is-away">{row.away}</td>
                  </tr>
                ))}
                <tr>
                  <td className="is-home">
                    <FormStrip form={home.form} accent={home.accent} />
                  </td>
                  <th scope="row">Son 5 maç</th>
                  <td className="is-away">
                    <FormStrip form={away.form} accent={away.accent} />
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>

        {others.length > 0 ? (
          <section className="other-matches">
            <h2>Fikstürden diğer maçlar</h2>
            <ul>
              {others.map((item) => (
                <li key={item.slug}>
                  <Link href={`/mac/${item.slug}`}>
                    <b>
                      {item.home.shortName} - {item.away.shortName}
                    </b>
                    <span>{formatKickoff(item.kickoff)}</span>
                    <em>{item.prediction.verdict}</em>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>

      <Footer />
    </div>
  );
}
