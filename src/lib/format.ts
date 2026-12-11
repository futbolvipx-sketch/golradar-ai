/** Saf biçimlendirme yardımcıları — DB/ağ bağımlılığı yok. */

const DATE_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

const SHORT_DATE = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "short",
  timeZone: "Europe/Istanbul",
});

export function formatKickoff(iso: string): string {
  return DATE_FORMATTER.format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return SHORT_DATE.format(new Date(iso));
}

/** "3 sa sonra" / "2 gün sonra" / geçmiş maçlarda boş */
export function untilKickoff(iso: string, now: number = Date.now()): string {
  const diff = Date.parse(iso) - now;
  if (diff <= 0) return "";
  const minutes = Math.round(diff / 60000);
  if (minutes < 90) return `${minutes} dk sonra`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} sa sonra`;
  return `${Math.round(hours / 24)} gün sonra`;
}

export function pct(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function num(value: number, digits = 2): string {
  return value.toFixed(digits).replace(".", ",");
}

export function statusLabel(status: "scheduled" | "live" | "finished"): string {
  if (status === "live") return "Canlı";
  if (status === "finished") return "Bitti";
  return "Yaklaşan";
}

export function venueOrDash(venue: string): string {
  return venue.trim().length > 0 ? venue : "Stadyum bilgisi yok";
}

/** Renk uzaklığı (basit RGB Öklid) — radar serilerini ayırt etmek için */
function hexDistance(a: string, b: string): number {
  const parse = (hex: string): [number, number, number] => {
    const clean = hex.replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const int = Number.parseInt(full, 16);
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

/**
 * Radar gibi üst üste binen grafiklerde iki takım rengi ayırt edilemiyorsa
 * deplasman için okunabilir bir kontrast renk döner.
 */
export function radarSeriesColors(homeAccent: string, awayAccent: string): [string, string] {
  if (hexDistance(homeAccent, awayAccent) < 110) return [homeAccent, "#22d3ee"];
  return [homeAccent, awayAccent];
}
