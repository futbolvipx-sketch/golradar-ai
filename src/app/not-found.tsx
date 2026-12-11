import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { TopBar } from "@/components/TopBar";

export default function NotFound() {
  return (
    <div className="app">
      <TopBar liveCount={0} />
      <main className="screen">
        <div className="empty" style={{ marginTop: 40 }}>
          <h3>Bu maç radarda yok</h3>
          <p>
            Maç bugünün fikstüründe bulunamadı (dün oynanmış ya da henüz yayınlanmamış olabilir).
            Günün tüm maçlarına dönebilirsin.
          </p>
          <Link className="cta" href="/">
            Günün maçları
          </Link>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
