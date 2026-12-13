"use client";

import { useState } from "react";

import { formatKickoffShort } from "@/lib/format";
import type { Coupon, CouponBoards } from "@/lib/coupons";

const TABS = [
  { key: "fresh", label: "Yeni Kupon", hint: "henüz başlamadı" },
  { key: "started", label: "Başlamış", hint: "devam ediyor" },
  { key: "completed", label: "Tamamlanan", hint: "sonuçlandı" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const RESULT_LABEL: Record<Coupon["result"], { text: string; cls: string }> = {
  won: { text: "Başarılı", cls: "is-hit" },
  lost: { text: "Başarısız", cls: "is-miss" },
  pending: { text: "Beklemede", cls: "is-pending" },
  void: { text: "İptal", cls: "is-void" },
};

function SelectionRow({ selection }: { selection: Coupon["selections"][number] }) {
  const outcome =
    selection.outcome === "hit"
      ? { text: "Tuttu", cls: "is-hit" }
      : selection.outcome === "miss"
        ? { text: "Tutmadı", cls: "is-miss" }
        : selection.outcome === "void"
          ? { text: "Değerlendirilemedi", cls: "is-void" }
          : { text: "Bekliyor", cls: "is-pending" };

  return (
    <li className="cp-sel">
      <div className="cp-sel-head">
        <span className="cp-sel-match">
          {selection.home} - {selection.away}
        </span>
        <span className="cp-sel-prob">{Math.round(selection.probability * 100)}%</span>
      </div>
      <div className="cp-sel-meta">
        <span className="cp-sel-type">{selection.label}</span>
        <span className="sep">·</span>
        <span>{selection.league}</span>
        <span className="sep">·</span>
        <span>{formatKickoffShort(selection.kickoff)}</span>
        <span className={`cp-tag ${outcome.cls}`}>{outcome.text}</span>
        {selection.actual ? <span className="cp-actual">{selection.actual}</span> : null}
      </div>
      <p className="cp-sel-analysis">{selection.analysis}</p>
      <div className="cp-sel-foot">
        <span>Güven {selection.confidence}</span>
        <span className={`cp-risk ${selection.risk === "Düşük" ? "is-low" : selection.risk === "Orta" ? "is-mid" : "is-high"}`}>
          Risk: {selection.risk}
        </span>
      </div>
    </li>
  );
}

function CouponCard({ coupon }: { coupon: Coupon }) {
  const result = RESULT_LABEL[coupon.result];
  const pendingCount = coupon.selections.filter((selection) => selection.outcome === "pending").length;
  const hitCount = coupon.selections.filter((selection) => selection.outcome === "hit").length;

  return (
    <article className="coupon">
      <header className="cp-head">
        <div className="cp-title">
          <b>
            {coupon.kind === "corner" ? "Korner Kuponu" : "Gol Kuponu"} #{coupon.number}
          </b>
          <em>{coupon.periodLabel} · {coupon.dateKey.slice(6, 8)}.{coupon.dateKey.slice(4, 6)}</em>
        </div>
        <span className={`cp-result ${result.cls}`}>{result.text}</span>
      </header>

      <div className="cp-stats">
        <span>{coupon.selections.length} maç</span>
        <span>Kupon olasılığı %{Math.round(coupon.probability * 100)}</span>
        {coupon.status === "started" ? (
          <>
            <span>{pendingCount} bekleyen</span>
            <span>{hitCount} gerçekleşen</span>
          </>
        ) : null}
      </div>

      <ul className="cp-sel-list">
        {coupon.selections.map((selection) => (
          <SelectionRow key={`${selection.matchId}-${selection.type}`} selection={selection} />
        ))}
      </ul>

      {coupon.status === "started" ? (
        <div className="cp-live">
          {coupon.selections.map((selection) => (
            <span key={`live-${selection.matchId}`}>
              {selection.home}-{selection.away}{" "}
              <b>
                {selection.state === "pre"
                  ? formatKickoffShort(selection.kickoff)
                  : selection.state === "in"
                    ? `${selection.minute ?? 0}' ${selection.score ?? ""}`
                    : `${selection.score ?? ""} (bitti)`}
              </b>
            </span>
          ))}
        </div>
      ) : null}

      {coupon.reason ? <p className="cp-reason">{coupon.reason}</p> : null}

      {coupon.status === "new" ? (
        <form action={`/kuponlar/baslat/${coupon.id}`} method="post">
          <button type="submit" className="cp-start">
            Kuponu başlat
          </button>
        </form>
      ) : null}
    </article>
  );
}

export function CouponTabs({ boards }: { boards: CouponBoards }) {
  const [tab, setTab] = useState<TabKey>("fresh");
  const counts: Record<TabKey, number> = {
    fresh: boards.fresh.length,
    started: boards.started.length,
    completed: boards.completed.length,
  };
  const list: Coupon[] = boards[tab];

  return (
    <div className="cptabs">
      <div className="msw-bar is-dense" role="tablist" aria-label="Kupon durumu">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={`msw-btn ${tab === item.key ? "is-active" : ""}`}
            onClick={() => setTab(item.key)}
          >
            <span className="msw-label">
              {item.label} · {counts[item.key]}
            </span>
            <span className="msw-sub">{item.hint}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="empty">
          <h3>Bu bölümde kupon yok</h3>
          <p>
            {tab === "fresh"
              ? "Yeni dönem kuponu, dönem başlamadan 3 saat önce hazırlanır. Yeterli güvenilirlikte 2 maç bulunmazsa kupon oluşturulmaz."
              : tab === "started"
                ? "Kuponlardaki ilk maç başladığında buraya otomatik taşınır."
                : "Bütün maçları biten kuponlar otomatik olarak buraya ve başarı takibine aktarılır."}
          </p>
        </div>
      ) : (
        <div className="stack">
          {list.map((coupon) => (
            <CouponCard key={coupon.id} coupon={coupon} />
          ))}
        </div>
      )}
    </div>
  );
}
