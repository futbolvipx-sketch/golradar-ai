import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BottomNav } from "@/components/BottomNav";
import { Crest } from "@/components/Crest";
import { FollowTeamButton } from "@/components/FollowTeamButton";
import { Gauge } from "@/components/Gauge";
import { RadarChart } from "@/components/RadarChart";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { getMatchById, getTodayFeed } from "@/lib/feed";
import { formatKickoffFull, num, pct, radarSeriesColors } from "@/lib/format";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { match } = await getMatchById(id);
  if (!match) return { title: "Maç bulunamadı" };
  return {
    title: `${match.home.name} - ${match.away.name} analizi`,
    description: `${match.home.name} - ${match.away.name}: xG ${match.prediction.xgHome}-${match.prediction.xgAway}, 1X2 ${pct(
      match.prediction.homeWin,
    )}/${pct(match.prediction.draw)}/${pct(match.prediction.awayWin)}, güven ${match.prediction.confidence}.`,
  };
}

export default async function MatchPage({ params }: PageProps) {
  const { id } = await params;
  const { match, feed } = await getMatchById(id);
  if (!match) notFound();

  const [homeColor, awayColor] = radarSeriesColors(match.home.color, match.away.color);
  const prediction = match.prediction;
  const live = match.live;

  const markets = match.markets.map((market) => ({ label: market.label, value: market.probability }));
  const quickPicks = [
    { key: "en-guvenilir", title: "En Güvenilir", label: match.pick.label, value: match.pick.probability },
    ...(match.cornerPick
      ? [{ key: "korner", title: "Korner Üst", label: match.cornerPick.label, value: match.cornerPick.probability }]
      : []),
    ...["1.5 Üst", "2.5 Üst"].map((label) => {
      const found = match.markets.find((market) => market.label === label);
      return { key: label.replace(".", "-").replace(" ", "-"), title: label, label, value: found?.probability ?? 0 };
    }),
  ].filter((item) => item.value > 0);

  const grid = prediction.grid.slice(0, 6).map((row) => row.slice(0, 6));
  const maxCell = Math.max(...grid.flat(), 0.0001);

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <main className="screen">
        <div className="tabs-pills">
          <Link className="pill-link" href="/">
            ← Tüm maçlar
          </Link>
          <Link className="pill-link" href="/canli">
            Canlı radar
          </Link>
          <Link className="pill-link is-active" href={`/mac/${match.id}`}>
            {match.league.shortName}
          </Link>
          <Link className="pill-link" href={`/mac/${match.id}#korner`}>
            Korner üst
          </Link>
          <Link className="pill-link" href={`/mac/${match.id}#piyasalar`}>
            Piyasalar
          </Link>
        </div>

        <section className="detail-hero">
          <div className="live-card-head">
            <span className={match.state === "in" ? "live-tag" : "league-label"}>
              {match.state === "in" ? <i aria-hidden="true" /> : null}
              {match.state === "in" ? `Canlı · ${match.minute}'` : match.state === "post" ? "Maç sonu" : formatKickoffFull(match.kickoff)}
            </span>
            <span className="league-label">
              {match.league.flag} {match.league.name}
              {match.venue ? ` · ${match.venue}` : ""}
            </span>
          </div>

          <div className="detail-teams">
            <div className="detail-team">
              <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} size="lg" />
              <b>{match.home.name}</b>
              <span className="form-strip">
                {match.home.form.split("").slice(0, 5).map((c, i) => (
                  <i key={`h-${i}`} className={`form-dot form-${c === "W" ? "G" : c === "D" ? "B" : "M"}`}>
                    {c === "W" ? "G" : c === "D" ? "B" : "M"}
                  </i>
                ))}
              </span>
            </div>

            <div className="detail-center">
              <span className="detail-score">
                {match.state === "pre" ? "vs" : `${match.home.score} - ${match.away.score}`}
              </span>
              <span className={`detail-status ${match.state === "in" ? "is-live" : ""}`}>
                {match.state === "pre" ? formatKickoffFull(match.kickoff) : match.statusDetail}
              </span>
            </div>

            <div className="detail-team">
              <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} name={match.away.name} size="lg" />
              <b>{match.away.name}</b>
              <span className="form-strip">
                {match.away.form.split("").slice(0, 5).map((c, i) => (
                  <i key={`a-${i}`} className={`form-dot form-${c === "W" ? "G" : c === "D" ? "B" : "M"}`}>
                    {c === "W" ? "G" : c === "D" ? "B" : "M"}
                  </i>
                ))}
              </span>
            </div>
          </div>

          <div className="market-grid">
            <div className="market-box">
              <span>Model önerisi</span>
              <b>
                {match.pick.label}
                <em>{pct(match.pick.probability)}</em>
              </b>
            </div>
            <div className="market-box" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Gauge value={match.prediction.confidence} size={34} stroke={3} />
              <span>
                Güven
                <b style={{ display: "block" }}>{match.prediction.confidence}/100</b>
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 10 }}>
            <FollowTeamButton teamId={match.home.id} name={match.home.shortName} />
            <FollowTeamButton teamId={match.away.id} name={match.away.shortName} />
          </div>
        </section>

        <div className="quick-grid" id="en-guvenilir">
          {quickPicks.map((item) => (
            <a
              className="quick-btn"
              key={item.key}
              href={item.key === "korner" ? "#korner" : item.key === "en-guvenilir" ? "#en-guvenilir" : "#piyasalar"}
            >
              <span>{item.title}</span>
              <b>{Math.round(item.value * 100)}%</b>
              <em>{item.label}</em>
            </a>
          ))}
        </div>

        <section className="panel" id="korner">
          <h2 className="panel-title">Korner üst hatları</h2>
          <p className="panel-note">
            Beklenen korner {match.cornerEstimate.toFixed(1)}
            {match.state === "in" && match.corners.home !== null
              ? ` · şu an ${match.corners.home}-${match.corners.away}`
              : ""}
          </p>
          <ul className="mkt-list">
            {(match.cornerLines ?? []).map((line) => (
              <li key={line.line} className={line.line === match.cornerPick?.line ? "is-best" : ""}>
                <span>{line.label}</span>
                <b>{pct(line.probability)}</b>
                <span className="mkt-bar">
                  <i style={{ width: `${line.probability * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2 className="panel-title">Takım radarları (sezon verisi)</h2>
          <div className="radar-wrap">
            <RadarChart
              axes={match.home.radar}
              series={[
                { label: match.home.abbreviation, accent: homeColor, values: match.home.radar.map((a) => a.value) },
                { label: match.away.abbreviation, accent: awayColor, values: match.away.radar.map((a) => a.value) },
              ]}
              size={250}
            />
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">1X2 olasılığı {live ? "(canlı)" : ""}</h2>
          <div className="prob-track">
            {[
              { key: "1", value: live?.homeWin ?? prediction.homeWin, cls: "prob-home" },
              { key: "X", value: live?.draw ?? prediction.draw, cls: "prob-draw" },
              { key: "2", value: live?.awayWin ?? prediction.awayWin, cls: "prob-away" },
            ].map((seg) => (
              <span
                key={seg.key}
                className={`prob-seg ${seg.cls}`}
                style={{ width: `${Math.max(seg.value * 100, 3)}%` }}
              >
                {seg.value >= 0.14 ? pct(seg.value) : ""}
              </span>
            ))}
          </div>
          <div className="prob-legend">
            <span className="prob-key">
              <b>1</b> {match.home.abbreviation}
              <em>{pct(live?.homeWin ?? prediction.homeWin)}</em>
            </span>
            <span className="prob-key">
              <b>X</b> Beraberlik
              <em>{pct(live?.draw ?? prediction.draw)}</em>
            </span>
            <span className="prob-key">
              <b>2</b> {match.away.abbreviation}
              <em>{pct(live?.awayWin ?? prediction.awayWin)}</em>
            </span>
          </div>
          <div className="fact-grid">
            <div className="fact">
              <span>Ev xG</span>
              <b>{num(prediction.xgHome)}</b>
            </div>
            <div className="fact">
              <span>Dep. xG</span>
              <b>{num(prediction.xgAway)}</b>
            </div>
            <div className="fact">
              <span>Kalan xG {live ? "(canlı)" : ""}</span>
              <b>{num(live?.remainingXg ?? prediction.xgHome + prediction.xgAway)}</b>
            </div>
            <div className="fact">
              <span>En olası skor</span>
              <b>
                {prediction.topScoreline.home}-{prediction.topScoreline.away}
              </b>
            </div>
          </div>
        </section>

        <section className="panel" id="piyasalar">
          <h2 className="panel-title">Piyasalar (yüzdeye göre)</h2>
          <ul className="mkt-list">
            {markets.map((market) => (
              <li key={market.label}>
                <span>{market.label}</span>
                <b>{pct(market.value)}</b>
                <span className="mkt-bar">
                  <i style={{ width: `${market.value * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2 className="panel-title">Skor ızgarası</h2>
          <p className="panel-note">Satır ev, sütun deplasman golleri. Koyu kutu = daha olası skor.</p>
          <table className="heat">
            <thead>
              <tr>
                <th aria-label="Ev / Deplasman" />
                {grid.map((_, awayGoals) => (
                  <th key={`c-${awayGoals}`} scope="col">
                    {awayGoals}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.map((row, homeGoals) => (
                <tr key={`r-${homeGoals}`}>
                  <th scope="row">{homeGoals}</th>
                  {row.map((prob, awayGoals) => {
                    const intensity = Math.min(prob / maxCell, 1);
                    const isTop =
                      prediction.topScoreline.home === homeGoals &&
                      prediction.topScoreline.away === awayGoals;
                    return (
                      <td
                        key={`cell-${homeGoals}-${awayGoals}`}
                        className={`heat-cell ${isTop ? "is-top" : ""}`}
                        style={{
                          background: `rgba(53, 224, 122, ${(0.05 + intensity * 0.7).toFixed(3)})`,
                          color: intensity > 0.55 ? "#04150c" : "var(--ink)",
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
        </section>

        {match.state === "in" ? (
          <section className="panel">
            <h2 className="panel-title">Canlı istatistikler</h2>
            <div className="market-grid">
              <div className="market-box">
                <span>Şut (isabet)</span>
                <b>
                  {match.home.stats?.shots ?? "—"} / {match.away.stats?.shots ?? "—"}
                  <em>
                    {(match.home.stats?.shotsOnTarget ?? 0) + (match.away.stats?.shotsOnTarget ?? 0)} isabet
                  </em>
                </b>
              </div>
              <div className="market-box">
                <span>Korner</span>
                <b>
                  {match.corners.home ?? "—"} - {match.corners.away ?? "—"}
                  <em>~{match.cornerEstimate.toFixed(1)} beklenti</em>
                </b>
              </div>
            </div>
            {match.events.length > 0 ? (
              <div style={{ marginTop: 8 }}>
                {match.events.slice(-5).map((event, index) => (
                  <p className="event-line" key={`${event.clock}-${index}`}>
                    <em>{event.clock}</em>
                    {event.text.replace(/\s+at\s+\d+'?$/, "")}
                  </p>
                ))}
              </div>
            ) : (
              <p className="panel-note" style={{ marginBottom: 0 }}>
                Bu maç için olay akışı henüz gelmedi.
              </p>
            )}
          </section>
        ) : null}

        <section className="panel">
          <h2 className="panel-title">Radar yorumu</h2>
          <p className="insight">{prediction.insight}</p>
          <div className="fact-grid">
            <div className="fact">
              <span>Model</span>
              <b>{prediction.modelVersion}</b>
            </div>
            <div className="fact">
              <span>Sinyal gücü</span>
              <b>{match.signal.score}/100</b>
            </div>
            <div className="fact">
              <span>Kaynak</span>
              <b>ESPN akışı</b>
            </div>
            <div className="fact">
              <span>Yayın</span>
              <b>{match.broadcast || "—"}</b>
            </div>
          </div>
        </section>

        <SectionHeader title="Bugünün diğer sinyalleri" href="/canli" linkLabel="Canlı radar" />
      </main>

      <p className="disclaimer">
        <b>Uyarı.</b> Olasılıklar istatistiksel model çıktısıdır; kesin sonuç garantisi veya bahis
        tavsiyesi değildir.
      </p>

      <BottomNav />
    </div>
  );
}
