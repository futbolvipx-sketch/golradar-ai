"use client";

import { useState } from "react";

import type { MixedBoard as Board, MixedPick } from "@/lib/coupon-types";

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

function StatusBadge({ pick }: { pick: MixedPick }) {
  if (pick.outcome === "void") {
    return <span className="mix-badge is-void">İptal</span>;
  }
  if (pick.outcome === "pending") {
    const live = pick.state === "in";
    return (
      <span className={`mix-badge is-pending ${live ? "is-live" : ""}`}>
        {pick.actual ? `${pick.actual} · ` : ""}
        {live ? "Canlı" : "Bekliyor"}
      </span>
    );
  }
  const hit = pick.outcome === "hit";
  return (
    <span className={`mix-badge ${hit ? "is-hit" : "is-miss"}`}>
      {pick.label} {hit ? "✓" : "✗"}
    </span>
  );
}

function Row({ pick }: { pick: MixedPick }) {
  const hit = pick.outcome === "hit";
  const miss = pick.outcome === "miss";
  return (
    <li className={`mix-row ${hit ? "is-hit" : ""} ${miss ? "is-miss" : ""}`}>
      <span className="mix-date">{shortDate(pick.dateKey)}</span>
      <span className="mix-teams">
        <b>{pick.home}</b>
        <i>{pick.actual ?? "–"}</i>
        <b>{pick.away}</b>
      </span>
      <StatusBadge pick={pick} />
    </li>
  );
}

export function MixedBoard({ board }: { board: Board }) {
  const [showAll, setShowAll] = useState(false);
  const { stats } = board;
  const percent = stats.rate === null ? null : Math.round(stats.rate * 100);
  const list = showAll ? board.history : board.history.slice(0, 12);

  return (
    <div className="cboard">
      <section className="mix-hero">
        <div className="mix-hero-top">
          <div className="mix-big">
            {percent === null ? "—" : `%${percent}`}
            <em>{percent === null ? "ilk sonuç bekleniyor" : "isabet"}</em>
          </div>
          <div className="mix-head-copy">
            <b>
              {stats.hits}/{stats.settled} tahmin tuttu
            </b>
            <em>
              {stats.firstDate && stats.lastDate
                ? `${dayLabel(stats.firstDate)} – ${dayLabel(stats.lastDate)}`
                : "gerçek sonuçlardan otomatik hesaplanır"}
            </em>
          </div>
        </div>
        <div className="mix-chips">
          <span className="mix-chip is-hit">✓ Tuttu {stats.hits}</span>
          <span className="mix-chip is-miss">✗ Tutmadı {stats.misses}</span>
          <span className="mix-chip is-dim">Günde 3 maç</span>
        </div>
        <p className="mix-note">
          Her maç için skordan notlanabilen en güvenli pazar seçilir (2.5 üst · KG var · ev/deplasman
          1.5 üst). Yüzdeler yalnız <b>sonuçlanmış</b> tahminlerden gelir; garanti değildir.
        </p>
      </section>

      {board.today.length > 0 ? (
        <>
          <h3 className="sub-title">Bugünün karışık tahminleri</h3>
          <ul className="mix-list">
            {board.today.map((pick) => (
              <li key={pick.id} className="mix-row is-today">
                <span className="mix-date">bugün</span>
                <span className="mix-teams">
                  <b>{pick.home}</b>
                  <i>{pick.actual ?? "–"}</i>
                  <b>{pick.away}</b>
                </span>
                <StatusBadge pick={pick} />
              </li>
            ))}
          </ul>
          <p className="mix-sub">
            {board.today[0]?.league ?? ""} · model olasılıkları %{Math.round((board.today[0]?.probability ?? 0) * 100)}
            {board.today.length > 1 ? ` · ${board.today.length} maç` : ""}
          </p>
        </>
      ) : (
        <p className="mix-sub">Bugün için henüz karışık tahmin kurulmadı.</p>
      )}

      <h3 className="sub-title">
        Son tahminler <em className="sub-title-note">sonuçlar maç bitince otomatik işlenir</em>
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
              <Row key={pick.id} pick={pick} />
            ))}
          </ul>
          {board.history.length > 12 ? (
            <button type="button" className="mix-more" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Daha az göster" : `Tümünü göster (${board.history.length})`}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}
