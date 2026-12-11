import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-shell">
      <main className="empty-state">
        <span className="kicker">
          <i aria-hidden="true" />
          radar boş
        </span>
        <h1>Bu maç radarda yok</h1>
        <p>
          Aradığınız maç fikstürden kalkmış ya da bağlantı hatalı olabilir. Panele dönüp
          güncel maç listesinden devam edebilirsiniz.
        </p>
        <Link className="btn btn-primary" href="/">
          Panele dön
        </Link>
      </main>
    </div>
  );
}
