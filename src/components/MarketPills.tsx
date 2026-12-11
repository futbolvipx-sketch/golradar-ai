import Link from "next/link";

interface MarketPillsProps {
  active?: string;
}

const ITEMS = [
  { key: "tumu", href: "/", label: "Tümü" },
  { key: "guvenilir", href: "/?m=guvenilir", label: "En Güvenilir" },
  { key: "1.5", href: "/?m=1.5", label: "1.5 Üst" },
  { key: "2.5", href: "/?m=2.5", label: "2.5 Üst" },
  { key: "korner", href: "/?m=korner", label: "Korner Üst" },
];

export function MarketPills({ active = "tumu" }: MarketPillsProps) {
  return (
    <div className="market-pills" aria-label="Piyasa filtresi">
      {ITEMS.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className={`mkt-chip ${active === item.key ? "is-active" : ""}`}
          scroll={false}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
