import Link from "next/link";

import { TopBar } from "@/components/TopBar";

export default function NotFound() {
  return (
    <div className="app">
      <TopBar preCount={0} />
      <main className="screen">
        <div className="empty" style={{ marginTop: 40 }}>
          <h3>Sayfa bulunamadı</h3>
          <p>PolatTips&apos;te yalnızca günün iki kuponu var. Aşağıdan kuponlara dönebilirsin.</p>
          <Link className="cta" href="/">
            Günün kuponları
          </Link>
        </div>
      </main>
    </div>
  );
}
