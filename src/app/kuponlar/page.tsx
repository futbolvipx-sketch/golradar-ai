import type { Metadata } from "next";

import { BottomNav } from "@/components/BottomNav";
import { CouponTabs } from "@/components/CouponTabs";
import { TopBar } from "@/components/TopBar";
import { getCouponBoards } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kuponlar",
  description: "3 saatlik dönemlere göre hazırlanan kuponlar: yeni, başlamış ve tamamlanmış.",
};

export default async function CouponsPage() {
  const feed = await getTodayFeed();
  const boards = await getCouponBoards();
  const total = boards.fresh.length + boards.started.length + boards.completed.length;

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Kuponlar</h1>
          <p className="page-sub">
            Türkiye saatiyle 3 saatlik dönemler · {total} kupon · her dönemde ayrı gol ve korner
            kuponu, karışık yok
          </p>
        </div>
      </div>

      <main className="screen">
        <CouponTabs boards={boards} />
      </main>

      <p className="disclaimer">
        <b>Nasıl seçiliyor?</b> Her 3 saatlik dönemde o dönemin maçları taranır. Her maç için tek bir
        yalnız o tür için en güçlü maçlar seçilir: <b>Gol Kuponu</b> sadece 2.5 üst gol (model +
        DraftKings piyasası + son 5 maçın gerçek gol ortalaması), <b>Korner Kuponu</b> sadece 8.5 üst
        korner (sezon korner kazanma-verme ortalamaları + maç başına şut hacmi) içerir. Türler
        karıştırılmaz; riski yüksek (düşük olasılıklı) maçlar kupona alınmaz. İlk yarı 0.5 üst gol
        yalnız kendi ekranında listelenir. Yeterli güvenilirlikte 2 maç yoksa kupon üretilmez.
        Yüzdeler olasılıktır; kesin sonuç garantisi yoktur.
        <br />
        <b>Veri kaynakları:</b> ESPN skorboard + maç özeti (korner, şut, ilk yarı golleri) + takım
        sezon istatistikleri + DraftKings toplam gol oranları. Sofascore, FotMob, Flashscore,
        WhoScored vb. kaynaklar bu sunucudan erişilebilir olmadığı için kullanılmıyor; kullanılmış gibi
        de gösterilmiyor.
      </p>

      <BottomNav />
    </div>
  );
}
