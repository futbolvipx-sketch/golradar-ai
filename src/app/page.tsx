import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { MarketSwitcher, type MarketPane } from "@/components/MarketSwitcher";
import { SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import { cornerTopBoard, getTodayFeed, goalLineBoard } from "@/lib/feed";

export const dynamic = "force-dynamic";

function EmptyBlock({ title, note }: { title: string; note: string }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{note}</p>
    </div>
  );
}

export default async function HomePage() {
  const feed = await getTodayFeed();
  const pre = feed.matches.filter((match) => match.state === "pre");

  const over15 = goalLineBoard(pre, 1.5, 3);
  const over25 = goalLineBoard(pre, 2.5, 3);
  const corners = cornerTopBoard(pre, 3, [...over15, ...over25].map((match) => match.id));

  const panes: MarketPane[] = [
    {
      key: "15",
      label: "1.5 ÜST",
      sub: `${over15.length} maç · en yüksek %`,
      icon: "⚽",
      content: (
        <div className="stack">
          {over15.length === 0 ? (
            <EmptyBlock title="1.5 üst analizi yok" note="Bugünün fikstüründe başlamamış maç görünmüyor." />
          ) : (
            over15.map((match, index) => (
              <TopPickCard key={match.id} match={match} rank={index + 1} mode="gol" line={1.5} />
            ))
          )}
        </div>
      ),
    },
    {
      key: "25",
      label: "2.5 ÜST",
      sub: `${over25.length} maç · en yüksek %`,
      icon: "⚽",
      content: (
        <div className="stack">
          {over25.length === 0 ? (
            <EmptyBlock title="2.5 üst analizi yok" note="Bugünün fikstüründe başlamamış maç görünmüyor." />
          ) : (
            over25.map((match, index) => (
              <TopPickCard key={match.id} match={match} rank={index + 1} mode="gol" line={2.5} />
            ))
          )}
        </div>
      ),
    },
    {
      key: "korner",
      label: "KORNER ÜST",
      sub: `${corners.length} maç · sadece üst`,
      icon: "🚩",
      content: (
        <div className="stack">
          {corners.length === 0 ? (
            <EmptyBlock title="Korner analizi yok" note="Bugünün fikstüründe başlamamış maç görünmüyor." />
          ) : (
            corners.map((match, index) => (
              <TopPickCard key={match.id} match={match} rank={index + 1} mode="korner" />
            ))
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <main className="screen">
        {feed.degraded ? (
          <p className="banner">ESPN akışına şu an ulaşılamıyor. Bağlantı gelince liste otomatik dolar.</p>
        ) : null}

        <div className="conf-band">
          <span>
            {feed.dateLabel} · <b>{feed.stats.upcoming}</b> maç önü · her listede en güvenilir 3 maç
          </span>
        </div>

        <MarketSwitcher panes={panes} />

        <Link className="fh-cta" href="/ilk-yari">
          <span className="fh-cta-icon" aria-hidden="true">
            ⏱
          </span>
          <span className="fh-cta-body">
            <b>İlk yarıda gol olma ihtimali</b>
            <em>En yüksek yüzdeli maçlar · gerekçeleriyle</em>
          </span>
          <span className="eh-arrow" aria-hidden="true">
            →
          </span>
        </Link>

        <p className="tabs-note">
          Her düğme ayrı hesap: <b>1.5 üst</b>, <b>2.5 üst</b> ve <b>korner üst</b>. Korner listesi,
          gol listelerindeki maçları tekrarlamaz. Yalnızca bugünün, henüz başlamamış maçları
          listelenir.
        </p>

        <section className="section">
          <SectionHeader title="Bugünün programı" note={`${Math.min(pre.length, 16)} / ${pre.length} maç`} />
          <div className="stack">
            {pre.slice(0, 16).map((match) => (
              <SignalRow key={match.id} match={match} />
            ))}
          </div>
          <Link className="more-link" href="/guvenilir">
            Tüm maç önü listesi ve yüzdeler →
          </Link>
        </section>
      </main>

      <p className="disclaimer">
        <b>Nasıl hesaplanıyor?</b> Gol olasılığı Poisson modelinden gelir; DraftKings toplam gol
        beklentisi varsa model %68 / piyasa %32 oranında harmanlanır. Form (son maçlar), sezon
        örneklemi ve puan durumu katsayıları modele girer. Korner beklentisi = takımların gerçek
        sezon korner kazanma/verme ortalaması + şut hacmi düzeltmesi + model tabanı; hat olarak
        yüzdesi %80'e en yakın üst hattı seçilir. Yüzdeler olasılıktır, kesin sonuç garantisi
        değildir.
      </p>

      <BottomNav />
    </div>
  );
}
