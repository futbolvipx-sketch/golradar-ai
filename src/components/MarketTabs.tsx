import type { ReactNode } from "react";

interface MarketTabsProps {
  /** Sayfa içinde tekil olmalı (radio grubu adı) */
  id: string;
  goalPane: ReactNode;
  cornerPane: ReactNode;
}

/**
 * Üst düzey piyasa sekmeleri: Gol üstü (1.5 / 2.5) ve Korner üstü.
 * CSS :has() ile çalışır, JavaScript gerekmez.
 */
export function MarketTabs({ id, goalPane, cornerPane }: MarketTabsProps) {
  return (
    <div className="mt-tabs">
      <input className="tab-in" type="radio" id={`${id}-gol`} name={id} defaultChecked />
      <input className="tab-in" type="radio" id={`${id}-korner`} name={id} />

      <div className="mt-bar">
        <label htmlFor={`${id}-gol`}>
          <span aria-hidden="true">⚽</span> Gol Üstü
          <em>1.5 / 2.5</em>
        </label>
        <label htmlFor={`${id}-korner`}>
          <span aria-hidden="true">🚩</span> Korner Üstü
          <em>7.5 – 10.5</em>
        </label>
      </div>

      <div className="mt-pane mt-pane-gol">{goalPane}</div>
      <div className="mt-pane mt-pane-korner">{cornerPane}</div>
    </div>
  );
}
