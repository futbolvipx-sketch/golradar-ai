import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { FirstHalfCard } from "@/components/FirstHalfCard";
import { MarketSwitcher, type MarketPane } from "@/components/MarketSwitcher";
import { SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import type { BoardPick } from "@/lib/feed";
import { getCouponBoards } from "@/lib/coupons";
import { getLockedBoards, getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

function Empty({ title, note }: { title: string; note: string }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{note}</p>
    </div>
  );
}

function goalPanes(picks: BoardPick[]): React.ReactNode {
  if (picks.length === 0) {
    return <Empty title="2.5 üst seçimi yok" note="Bugünün fikstüründe uygun maç görünmüyor." />;
  }
  return (
    <div className="stack">
      {picks.map((pick, index) => (
        <TopPickCard
          key={pick.match.id}
          match={pick.match}
          rank={index + 1}
          mode="gol"
          line={2.5}
          status={pick.status}
        />
      ))}
    </div>
  );
}

function cornerPanes(picks: BoardPick[], line: 7.5 | 8.5 | 9.5): React.ReactNode {
  if (picks.length === 0) {
    return <Empty title={`${line} korner seçimi yok`} note="Bugünün fikstüründe uygun maç görünmüyor." />;
  }
  return (
    <div className="stack">
      {picks.map((pick, index) => (
        <TopPickCard
          key={pick.match.id}
          match={pick.match}
          rank={index + 1}
          mode="korner"
          cornerLine={line}
          status={pick.status}
        />
      ))}
    </div>
  );
}

export default async function HomePage() {
  const feed = await getTodayFeed();
  const boards = await getLockedBoards();
  const coupons = await getCouponBoards();
  const pre = feed.matches.filter((match) => match.state === "pre");

  const panes: MarketPane[] = [
    {
      key: "over25",
      label: "2.5 ÜST GOL",
      sub: `${boards.over25.length} maç`,
      icon: "⚽",
      content: goalPanes(boards.over25),
    },
    {
      key: "c75",
      label: "7.5 ÜST KORNER",
      sub: `${boards.corner75.length} maç`,
      icon: "🚩",
      content: cornerPanes(boards.corner75, 7.5),
    },
    {
      key: "c85",
      label: "8.5 ÜST KORNER",
      sub: `${boards.corner85.length} maç`,
      icon: "🚩",
      content: cornerPanes(boards.corner85, 8.5),
    },
    {
      key: "c95",
      label: "9.5 ÜST KORNER",
      sub: `${boards.corner95.length} maç`,
      icon: "🚩",
      content: cornerPanes(boards.corner95, 9.5),
    },
    {
      key: "ht15",
      label: "İY 1.5 ÜST GOL",
      sub: `${boards.ht15.length} maç`,
      icon: "⏱",
      content:
        boards.ht15.length === 0 ? (
          <Empty title="İlk yarı 1.5 üst seçimi yok" note="Bugünün fikstüründe uygun maç görünmüyor." />
        ) : (
          <div className="stack">
            {boards.ht15.map((pick, index) => (
              <FirstHalfCard
                key={pick.match.id}
                match={pick.match}
                rank={index + 1}
                probability={pick.match.firstHalf.over15}
                lambda={pick.match.firstHalf.lambda}
                reasons={pick.reasons}
                maxReasons={3}
                status={pick.status}
              />
            ))}
            <Link className="more-link" href="/ilk-yari">
              Tüm ilk yarı 1.5 üst sıralaması →
            </Link>
          </div>
        ),
    },
  ];

  const nextCoupon = coupons.fresh[0] ?? coupons.started[0] ?? null;

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <main className="screen">
        {feed.degraded ? (
          <p className="banner">ESPN akışına şu an ulaşılamıyor. Bağlantı gelince liste otomatik dolar.</p>
        ) : null}

        <div className="conf-band">
          <span>
            {feed.dateLabel} · <b>{feed.stats.upcoming}</b> maç önü · listeler gün içinde kilitli
          </span>
        </div>

        <Link className="fh-cta" href="/kuponlar">
          <span className="fh-cta-icon" aria-hidden="true">
            🎟
          </span>
          <span className="fh-cta-body">
            <b>
              3 saatlik kuponlar · {coupons.fresh.length} yeni / {coupons.started.length} başlamış
            </b>
            <em>
              {nextCoupon
                ? `Sıradaki: ${nextCoupon.periodLabel} · ${nextCoupon.selections.length} maç`
                : "Dönem başlamadan 3 saat önce hazırlanır"}
            </em>
          </span>
          <span className="eh-arrow" aria-hidden="true">
            →
          </span>
        </Link>

        <MarketSwitcher panes={panes} />

        <p className="tabs-note">
          Bütün düğmeler bağımsız: <b>2.5 üst gol</b>, <b>7.5 / 8.5 / 9.5 üst korner</b> ve{" "}
          <b>ilk yarı 1.5 üst gol</b>. Seçilen maçlar ve yüzdeler gün içinde değişmez; maç başlayınca
          kartta durumu yazar.
        </p>

        <section className="section">
          <SectionHeader title="Bugünün programı" note={`${Math.min(pre.length, 12)} / ${pre.length} maç`} />
          <div className="stack">
            {pre.slice(0, 12).map((match) => (
              <SignalRow key={match.id} match={match} />
            ))}
          </div>
          <Link className="more-link" href="/guvenilir">
            Tüm maç önü listesi ve yüzdeler →
          </Link>
        </section>
      </main>

      <p className="disclaimer">
        <b>Nasıl hesaplanıyor?</b> 2.5 üst gol: Poisson modeli + DraftKings toplam gol beklentisi
        (model %68 / piyasa %32) + son 5 maçın gerçek gol ortalaması. Korner: takımların gerçek sezon
        korner kazanma/verme ortalaması, maç başına şut hacmi ve model tabanı. İlk yarı 1.5 üst gol:
        toplam gol beklentisinin %46&apos;lık ilk yarı payı üzerinden Poisson. Yüzdeler olasılıktır,
        kesin sonuç garantisi değildir.
      </p>

      <BottomNav />
    </div>
  );
}
