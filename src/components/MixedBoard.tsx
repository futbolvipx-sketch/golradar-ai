"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { MIXED_LABEL, type MixedBoard as Board, type MixedPick } from "@/lib/coupon-types";
import type { LiveStatsPayload } from "@/lib/live";

const MONTHS_TR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

function dayLabel(dateKey: string): string {
  const day = Number(dateKey.slice(6, 8));
  const month = MONTHS_TR[Number(dateKey.slice(4, 6)) - 1] ?? "";
  return `${day} ${month}`;
}

function shortDate(dateKey: string): string {
  return `${dateKey.slice(6, 8)}.${dateKey.slice(4, 6)}`;
}

function statNum(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : String(value);
}

function statPct(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${value}%`;
}

interface RowProps {
  pick: MixedPick;
  live?: LiveStatsPayload;
}

function Row({ pick, live }: RowProps) {
  // Bozuk/eski kayıt ekranı çökertmesin.
  if (!pick?.dateKey) return null;
  const hit = pick.outcome === "hit";
  const miss = pick.outcome === "miss";
  const voided = pick.outcome === "void";
  const liveScore =
    live && live.homeScore !== null && live.awayScore !== null
      ? `${live.homeScore}-${live.awayScore}`
      : null;
  const score = pick.actual ?? liveScore;
  const marketLabel = MIXED_LABEL[pick.market] ?? pick.label;
  const inPlay = live?.state === "in" || pick.state === "in";

  // Global .is-hit/.is-miss/.is-void sınıflarıyla çakışmasın diye ayrı adlar.
  const badgeCls = hit
    ? "mix-badge-hit"
    : miss
      ? "mix-badge-miss"
      : voided
        ? "mix-badge-void"
        : inPlay
          ? "mix-badge-live"
          : "mix-badge-wait";

  return (
    <li className={`mix-row ${hit ? "is-hit" : ""} ${miss ? "is-miss" : ""}`}>
      <span className="mix-date">
        {pick.dateKey === todayKey(pick) ? "bugün" : shortDate(pick.dateKey)}
        {pick.kickoffTime ? <em className="mix-time">{pick.kickoffTime}</em> : null}
      </span>
      <b className="mix-team is-home">
        <span className="mix-team-name">{pick.home}</span>
        {pick.homeLogo ? <img className="mix-crest" src={pick.homeLogo} alt="" loading="lazy" /> : null}
      </b>
      <span className="mix-mid">
        <i className={`mix-score ${score ? "" : "is-empty"}`}>{score ?? "–"}</i>
        {inPlay ? <em className="mix-min">{live?.minute ?? 0}'</em> : null}
      </span>
      <b className="mix-team is-away">
        {pick.awayLogo ? <img className="mix-crest" src={pick.awayLogo} alt="" loading="lazy" /> : null}
        <span className="mix-team-name">{pick.away}</span>
      </b>
      <span
        className={`mix-badge ${badgeCls}`}
        aria-label={`Tahmin: ${voided ? "İptal" : marketLabel}`}
        title={`Tahmin: ${voided ? "İptal" : marketLabel}`}
      >
        <small>Tahmin</small>
        <b>{voided ? "İptal" : marketLabel}</b>
        {hit ? " ✓" : miss ? " ✗" : ""}
      </span>
      <span className="mix-league" title="Maçın oynandığı lig">{pick.league || "Lig bilgisi yok"}</span>
      {inPlay ? (
        <div className="mix-live-stats" aria-label={`${pick.home} - ${pick.away} canlı maç istatistikleri`}>
          <div className="mix-live-head">
            <b>CANLI MAÇ İSTATİSTİKLERİ</b>
            <span>Ev sahibi · Deplasman</span>
          </div>
          <span>Şut <b>{statNum(live?.home.shots)} - {statNum(live?.away.shots)}</b></span>
          <span>İsabetli şut <b>{statNum(live?.home.shotsOnTarget)} - {statNum(live?.away.shotsOnTarget)}</b></span>
          <span>Korner <b>{statNum(live?.home.corners)} - {statNum(live?.away.corners)}</b></span>
          <span>Topla oynama <b>{statPct(live?.home.possession)} - {statPct(live?.away.possession)}</b></span>
          <span>Maç golleri <b>{statNum(live?.goals)} · İY {statNum(live?.firstHalfGoals)}</b></span>
          <span>Durum <b>{live?.statusDetail || (live?.minute ? `${live.minute}'` : "Canlı")}</b></span>
        </div>
      ) : null}
    </li>
  );
}

function todayKey(pick: MixedPick): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date())
    .replaceAll("-", "");
}

export function MixedBoard({ board }: { board: Board }) {
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [live, setLive] = useState<Record<string, LiveStatsPayload>>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const trackedRef = useRef<MixedPick[]>([]);
  const lastBoardRefresh = useRef(0);

  const tracked = [...(board?.today ?? []), ...(board?.history ?? [])].filter(
    (pick) => pick.outcome === "pending" || pick.state !== "post",
  );
  trackedRef.current = tracked;
  const keys = Array.from(
    new Set(tracked.map((pick) => `${pick.leagueSlug}:${pick.matchId}`)),
  ).slice(0, 12);

  // Anlık skor: kupon kartındaki ile aynı uç nokta (10 sn).
  const refresh = useCallback(async () => {
    if (keys.length === 0) return;
    try {
      const response = await fetch(`/api/live?m=${encodeURIComponent(keys.join(","))}`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as { items?: LiveStatsPayload[] };
      const next: Record<string, LiveStatsPayload> = {};
      for (const item of data.items ?? []) next[item.key] = item;
      setLive(next);
      setUpdatedAt(new Date().toLocaleTimeString("tr-TR", { hour12: false }));
      // Maç bitmişse sunucu verisi (sonuç notu) tazelensin — en fazla 30 sn'de bir.
      const finished = trackedRef.current.some(
        (pick) =>
          pick.outcome === "pending" &&
          next[`${pick.leagueSlug}:${pick.matchId}`]?.state === "post",
      );
      if (finished && Date.now() - lastBoardRefresh.current > 30_000) {
        lastBoardRefresh.current = Date.now();
        router.refresh();
      }
    } catch {
      /* ağ hatasında mevcut veri kalır */
    }
  }, [keys.join(","), router]);

  useEffect(() => {
    void refresh();
    if (keys.length === 0) return;
    const timer = window.setInterval(refresh, 10_000);
    return () => window.clearInterval(timer);
  }, [refresh, keys.length]);

  const stats = board?.stats ?? { settled: 0, hits: 0, misses: 0, rate: null, firstDate: null, lastDate: null };
  const history = board?.history ?? [];
  const todayList = board?.today ?? [];
  const percent = stats.rate === null ? null : Math.round(stats.rate * 100);
  const list = showAll ? history : history.slice(0, 14);

  return (
    <div className="cboard">
      <section className="mix-hero">
        <div className="mix-hero-top">
          <div className={`mix-big ${percent === null ? "is-empty" : ""}`}>
            {percent === null ? "0/0" : `%${percent}`}
            <em>{percent === null ? "sonuç bekleniyor" : "isabet"}</em>
          </div>
          <div className="mix-head-copy">
            <b>
              {stats.settled === 0 ? "Henüz sonuçlanmış tahmin yok" : `${stats.hits}/${stats.settled} tahmin tuttu`}
            </b>
            <em>
              {stats.firstDate && stats.lastDate
                ? `${dayLabel(stats.firstDate)} – ${dayLabel(stats.lastDate)}`
                : "ilk maçlar bitince otomatik dolacak"}
            </em>
          </div>
        </div>
        <div className="mix-chips">
          <span className="mix-chip is-hit">✓ Tuttu {stats.hits}</span>
          <span className="mix-chip is-miss">✗ Tutmadı {stats.misses}</span>
          <span className="mix-chip is-dim">Günde 4 tahmin</span>
        </div>
        <p className="mix-note">
          En güvenli maçlar maç toplamı 2.5 üst veya ev/deplasman takım golü 1.5 üst pazarlarından seçilir; maç toplamı 1.5 üst ve KG Var seçilmez.
          Maç başlayınca skor ve şut, isabetli şut, korner ile topla oynama istatistikleri <b>10 saniyede bir</b> güncellenir;
          sağdaki tahmin etiketi tutunca yeşil, tutmayınca kırmızı olur. Yüzdeler yalnız <b>sonuçlanmış</b> tahminlerden gelir; garanti değildir.
        </p>
      </section>

      <h3 className="sub-title">
        Bugünün tahminleri{" "}
        <em className="sub-title-note">
          4 farklı maç · skorlar canlı{updatedAt ? ` · 10 sn'de bir · ${updatedAt}` : ""}
        </em>
      </h3>
      {todayList.length === 0 ? (
        <p className="mix-empty">Bugün için henüz karışık tahmin kurulmadı.</p>
      ) : (
        <ul className="mix-list">
          {todayList.map((pick) => (
            <Row key={pick.id} pick={pick} live={live[`${pick.leagueSlug}:${pick.matchId}`]} />
          ))}
        </ul>
      )}

      <h3 className="sub-title">
        Son tahminler <em className="sub-title-note">maç bitince otomatik işlenir</em>
      </h3>
      {list.length === 0 ? (
        <p className="mix-empty">
          Henüz sonuçlanmış karışık tahmin yok. Maçlar bitince burada tuttu/tutmadı olarak
          listelenecek — rakam uydurulmaz.
        </p>
      ) : (
        <>
          <ul className="mix-list">
            {list.map((pick) => (
              <Row key={pick.id} pick={pick} live={live[`${pick.leagueSlug}:${pick.matchId}`]} />
            ))}
          </ul>
          {history.length > 14 ? (
            <button type="button" className="mix-more" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Daha az göster" : `Tümünü göster (${history.length})`}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}
