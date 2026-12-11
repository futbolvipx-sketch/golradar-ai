/** Saf biçimlendirme yardımcıları — DB/ağ bağımlılığı yok. */

const TIME_FMT = new Intl.DateTimeFormat("tr-TR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

const DAY_FMT = new Intl.DateTimeFormat("tr-TR", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  timeZone: "Europe/Istanbul",
});

/** "17:30" */
export function formatKickoffShort(iso: string): string {
  return TIME_FMT.format(new Date(iso));
}

/** "Cum 12 Ara · 17:30" */
export function formatKickoffFull(iso: string): string {
  return `${DAY_FMT.format(new Date(iso))} · ${TIME_FMT.format(new Date(iso))}`;
}

/** Yakın gelecek/geçmiş için kısa ifade */
export function relativeKickoff(iso: string, now: number = Date.now()): string {
  const diffMinutes = Math.round((Date.parse(iso) - now) / 60000);
  if (Math.abs(diffMinutes) < 2) return "şimdi";
  const abs = Math.abs(diffMinutes);
  const prefix = diffMinutes > 0 ? "" : "";
  if (abs < 60) return `${prefix}${abs} dk ${diffMinutes > 0 ? "sonra" : "önce"}`;
  const hours = Math.round(abs / 60);
  if (hours < 24) return `${prefix}${hours} sa ${diffMinutes > 0 ? "sonra" : "önce"}`;
  return `${prefix}${Math.round(hours / 24)} gün ${diffMinutes > 0 ? "sonra" : "önce"}`;
}

export function pct(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function num(value: number, digits = 2): string {
  return value.toFixed(digits).replace(".", ",");
}

export function stateLabel(state: "pre" | "in" | "post"): string {
  return state === "in" ? "Canlı" : state === "pre" ? "Başlamadı" : "Bitti";
}

/** Renk uzaklığı — radar serilerini ayırt etmek için */
function hexDistance(a: string, b: string): number {
  const parse = (hex: string): [number, number, number] => {
    const clean = hex.replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const int = Number.parseInt(full, 16);
    if (!Number.isFinite(int)) return [128, 128, 128];
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

export function radarSeriesColors(homeAccent: string, awayAccent: string): [string, string] {
  if (hexDistance(homeAccent, awayAccent) < 110) return [homeAccent, "#4dd8ff"];
  return [homeAccent, awayAccent];
}
