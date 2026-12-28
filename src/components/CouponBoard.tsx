"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { LiveStatsPayload } from "@/lib/live";
import type { MixedCoupon } from "@/lib/mixed-coupon";
import {
  COUPON_KINDS,
  COUPON_KIND_LABEL,
  COUPON_KIND_SHORT,
  COUPON_SIZE,
  type ActiveCouponKind,
  type Coupon,
  type CouponSelection,
} from "@/lib/coupon-types";

interface LiveStats {
  state: "pre" | "in" | "post";
  minute: number | null;
  homeScore: number | null;
  awayScore: number | null;
  statusDetail: string;
  home: { corners: number | null; shots: number | null; shotsOnTarget: number | null; possession: number | null };
  away: { corners: number | null; shots: number | null; shotsOnTarget: number | null; possession: number | null };
  goals: number;
  firstHalfGoals: number;
}

const RESULT_TEXT: Record<Coupon["result"], { text: string; cls: string }> = {
  pending: { text: "Bekliyor", cls: "is-pending" },
  won: { text: "Başarılı", cls: "is-hit" },
  lost: { text: "Başarısız", cls: "is-miss" },
  void: { text: "İptal", cls: "is-pending" },
};

const RISK_CLS: Record<string, string> = { Düşük: "is-low", Orta: "is-mid", Yüksek: "is-high" };

function kickoffShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      timeZone: "Europe/Istanbul",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

function num(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : String(value);
}

function percent(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${value}%`;
}

function OutcomeTag({ selection }: { selection: CouponSelection }) {
  const text =
    selection.outcome === "hit"
      ? "Gerçekleşti"
      : selection.outcome === "miss"
        ? "Gerçekleşmedi"
        : selection.outcome === "void"
          ? "İptal"
          : "Bekliyor";
  const cls =
    selection.outcome === "hit" ? "is-hit" : selection.outcome === "miss" ? "is-miss" : "";
  return (
    <span className={`cp-tag ${cls}`}>
      {selection.actual ? `${text} · ${selection.actual}` : text}
    </span>
  );
}

export function CouponBoard({
  coupons,
  mixedCoupon,
  initialLive = {},
}: {
  coupons: Record<ActiveCouponKind, Coupon | null>;
  mixedCoupon: MixedCoupon;
  initialLive?: Record<string, LiveStatsPayload>;
}) {
  const [tab, setTab] = useState<ActiveCouponKind | "mixed">(
    () => COUPON_KINDS.find((item) => coupons[item] !== null) ?? "corner",
  );
  const kind = tab === "mixed" ? null : tab;
  const [live, setLive] = useState<Record<string, LiveStats>>(initialLive);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const coupon = kind ? coupons[kind] : null;
  const liveKeys = useMemo(() => {
    if (!coupon) return [];
    const started = coupon.selections.filter((selection) => selection.state !== "pre");
    const list = started.length > 0 ? started : coupon.selections;
    return list.map((selection) => `${selection.leagueSlug}:${selection.matchId}`);
  }, [coupon]);

  const refresh = useCallback(async () => {
    if (liveKeys.length === 0) return;
    try {
      const response = await fetch(`/api/live?m=${encodeURIComponent(liveKeys.join(","))}`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as { items?: (LiveStats & { key: string })[] };
      const next: Record<string, LiveStats> = {};
      for (const item of data.items ?? []) next[item.key] = item;
      setLive(next);
      setUpdatedAt(new Date().toLocaleTimeString("tr-TR", { hour12: false }));
    } catch {
      /* ağ hatasında mevcut veri kalır */
    }
  }, [liveKeys]);

  const startedAny = coupon?.selections.some((selection) => {
    const key = `${selection.leagueSlug}:${selection.matchId}`;
    return selection.state !== "pre" || (live[key]?.state ?? "pre") !== "pre";
  }) ?? false;

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, startedAny ? 10_000 : 120_000);
    return () => window.clearInterval(timer);
  }, [coupon?.id, refresh, coupon, startedAny]);

  return (
    <div className="cboard">
      <div className="msw-bar is-dense" role="tablist" aria-label="Kupon türü">
        {COUPON_KINDS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={`msw-btn ${tab === item ? "is-active" : ""}`}
            onClick={() => setTab(item)}
          >
            <span className="msw-label">{COUPON_KIND_SHORT[item]}</span>
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mixed"}
          className={`msw-btn ${tab === "mixed" ? "is-active" : ""}`}
          onClick={() => setTab("mixed")}
        >
          <span className="msw-label">KARIŞIK KUPON</span>
        </button>
      </div>

      {tab === "mixed" ? (
        <MixedCouponCard coupon={mixedCoupon} />
      ) : coupon ? (
        <CouponCard
          coupon={coupon}
          live={live}
          startedAny={startedAny}
          updatedAt={startedAny ? updatedAt : null}
        />
      ) : (
        <section className="coupon daily">
          <header className="cp-head">
            <div className="cp-title">
              <b>{COUPON_KIND_LABEL[kind!]}</b>
              <em>En fazla {COUPON_SIZE} maç · hazırlanıyor</em>
            </div>
            <span className="cp-result is-pending">Kupon yok</span>
          </header>
          <p className="cp-reason">
            {kind === "htCorner35"
              ? `Bugün doğrulanmış ilk yarı korner verisi ve güven eşiğini geçen maç bulunamadı. 1–${COUPON_SIZE} uygun maç olursa bulunanların hepsi kupona eklenir; veri eksikse tahmin yapılmaz ve eşik düşürülmez.`
              : `Bugün bu türde güven eşiğini geçen maç bulunamadı. 1–${COUPON_SIZE} uygun maç olursa bulunanların hepsi kupona eklenir; riskli maçla tamamlanmaz.`}
          </p>
        </section>
      )}
    </div>
  );
}

function MixedCouponCard({ coupon }: { coupon: MixedCoupon }) {
  const missingLabels: Record<string, string> = {
    goals25: "2.5 üst gol",
    corners85: "8.5 üst korner",
    yellowCards35: "3.5 üst sarı kart",
  };
  const names = coupon.missingMarkets.map((market) => missingLabels[market] ?? market);

  return (
    <section className="coupon daily is-goal mixed-coupon">
      <header className="cp-head">
        <div className="cp-title">
          <b>Karışık Kupon</b>
          <em>3 ayrı maç · 3 farklı market</em>
        </div>
        <span className={`cp-result ${coupon.selections.length === 3 ? "is-pending" : "is-miss"}`}>
          {coupon.selections.length === 3 ? "Tahmin" : "Veri bekleniyor"}
        </span>
      </header>
      {coupon.selections.length === 3 ? (
        <>
          <div className="cp-stats">
            <span>Yaklaşık birleşik olasılık %{Math.round(coupon.probability * 100)}</span>
            <span>3 farklı maç</span>
          </div>
          <ul className="cp-sel-list">
            {coupon.selections.map((selection, index) => (
              <li className="cp-sel" key={`${selection.matchId}-${selection.market}`}>
                <div className="cp-sel-head">
                  <span className="cp-sel-match">
                    <i className="cp-no">{index + 1}</i>
                    {selection.home} - {selection.away}
                  </span>
                  <span className="cp-sel-prob">%{Math.round(selection.probability * 100)}</span>
                </div>
                <div className="cp-sel-meta">
                  <span className="cp-sel-type">{selection.label}</span>
                  <span>{selection.league} · {kickoffShort(selection.kickoff)}</span>
                </div>
                <p className="cp-sel-analysis">{selection.evidence}</p>
              </li>
            ))}
          </ul>
          <p className="cp-prob-note">
            Yüzdeler model tahminidir, kesinlik veya garanti değildir. Birleşik yüzde üç seçimin yaklaşık
            olasılık çarpımıdır; maç sonuçları değişkenlik gösterebilir.
          </p>
        </>
      ) : (
        <p className="cp-reason">
          {coupon.reason ?? `Üç ayrı maç için gereken veriler henüz tamamlanmadı${names.length ? `: ${names.join(", ")}` : ""}.`}
          {" "}İstatistik eksikken seçim uydurulmaz.
        </p>
      )}
    </section>
  );
}

function CouponCard({
  coupon,
  live,
  startedAny,
  updatedAt,
}: {
  coupon: Coupon;
  live: Record<string, LiveStats>;
  startedAny: boolean;
  updatedAt: string | null;
}) {
  const result = RESULT_TEXT[coupon.result];
  const settled = coupon.selections.filter(
    (selection) => selection.outcome === "hit" || selection.outcome === "miss",
  ).length;

  return (
    <section className={`coupon daily ${coupon.kind === "corner" || coupon.kind === "htCorner35" ? "is-corner" : "is-goal"}`}>
      <header className="cp-head">
        <div className="cp-title">
          <b>{COUPON_KIND_LABEL[coupon.kind]}</b>
          <em>
            {`${coupon.selections.length}/${COUPON_SIZE} maç`}{" "}
            · tek kupon
          </em>
        </div>
        <span className={`cp-result ${result.cls}`}>{result.text}</span>
      </header>

      <div className="cp-stats">
        <span>
          {coupon.kind === "corner" ? "7.5 üst maç korneri" : "İY 3.5 üst korner"}
        </span>
        <span title="Maç seçimlerinin model olasılıkları çarpılarak hesaplanan yaklaşık değer.">
          Yaklaşık kupon olasılığı %{Math.round(coupon.probability * 100)}
        </span>
        {settled > 0 ? <span>{settled} maç sonuçlandı</span> : null}
        {startedAny && updatedAt ? <span>canlı · {updatedAt}</span> : null}
      </div>
      <p className="cp-prob-note">
        Birleşik olasılık, seçim olasılıklarının çarpımına dayalı yaklaşık model hesabıdır; garanti değildir.
      </p>

      <ul className="cp-sel-list">
        {coupon.selections.map((selection, index) => {
          const key = `${selection.leagueSlug}:${selection.matchId}`;
          const stats = live[key];
          const state = stats?.state ?? selection.state;
          const minute = stats?.minute ?? selection.minute;
          const score =
            stats && stats.homeScore !== null && stats.awayScore !== null
              ? `${stats.homeScore}-${stats.awayScore}`
              : selection.score;
          const liveNow = state === "in";

          return (
            <li className="cp-sel" key={`${selection.matchId}-${selection.type}`}>
              <div className="cp-sel-head">
                <span className="cp-sel-match">
                  <i className="cp-no">{index + 1}</i>
                  {selection.home} - {selection.away}
                </span>
                <span className="cp-sel-prob">%{Math.round(selection.probability * 100)}</span>
              </div>

              <div className="cp-sel-meta">
                <span className="cp-sel-type">{selection.label}</span>
                {selection.edge !== null && selection.edge !== undefined ? (
                  <span className={`cp-edge ${selection.edge >= 0.05 ? "is-hit" : selection.edge < 0 ? "is-miss" : ""}`}>
                    değer {selection.edge >= 0 ? "+" : ""}
                    {(selection.edge * 100).toFixed(1)} pt
                  </span>
                ) : (
                  <span className="cp-edge">piyasa oranı yok</span>
                )}
                <span>
                  {selection.league} · {kickoffShort(selection.kickoff)}
                </span>
                {liveNow ? (
                  <span className="cp-live-min">
                    {minute ? `${minute}'` : "canlı"} · {score}
                  </span>
                ) : null}
                {state === "post" ? <span>{score}</span> : null}
              </div>

              <p className="cp-sel-analysis">{selection.analysis}</p>

              <div className="cp-sel-foot">
                <span>
                  Güven {selection.confidence} ·{" "}
                  <b className={`cp-risk ${RISK_CLS[selection.risk] ?? ""}`}>{selection.risk} risk</b>
                </span>
                <OutcomeTag selection={selection} />
              </div>

              {state !== "pre" && stats ? (
                <div className="live-grid">
                  <div className="live-grid-head">
                    <b>CANLI MAÇ İSTATİSTİKLERİ</b>
                    <span>Ev sahibi · Deplasman</span>
                  </div>
                  <span>
                    Şut <b>{num(stats.home.shots)}</b> - <b>{num(stats.away.shots)}</b>
                  </span>
                  <span>
                    İsabetli şut <b>{num(stats.home.shotsOnTarget)}</b> - <b>{num(stats.away.shotsOnTarget)}</b>
                  </span>
                  <span>
                    Korner <b>{num(stats.home.corners)}</b> - <b>{num(stats.away.corners)}</b>
                  </span>
                  <span>
                    Topla oynama <b>{percent(stats.home.possession)}</b> - <b>{percent(stats.away.possession)}</b>
                  </span>
                  <span>
                    Maç golleri <b>{stats.goals}</b> · İY <b>{stats.firstHalfGoals}</b>
                  </span>
                  <span>
                    Maç durumu <b>{liveNow ? `${minute ?? 0}'` : stats.statusDetail || "—"}</b>
                  </span>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {coupon.reason ? <p className="cp-reason">{coupon.reason}</p> : null}
    </section>
  );
}
