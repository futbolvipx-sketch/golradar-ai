interface CrestProps {
  logo: string;
  abbreviation: string;
  name?: string;
  size?: "sm" | "lg";
}

/**
 * Takım arması: ESPN logosu yüklenemezse (ör. çevrimdışı önizleme) arkasındaki
 * kısaltma görünür kalır — kırık görsel ikonu oluşmaz.
 */
export function Crest({ logo, abbreviation, name, size = "sm" }: CrestProps) {
  const initials = abbreviation.slice(0, 3).toUpperCase();
  return (
    <span className={`crest ${size === "lg" ? "crest-lg" : ""}`} title={name ?? abbreviation}>
      <span className="crest-initials" aria-hidden="true">
        {initials}
      </span>
      {logo ? <img src={logo} alt="" loading="lazy" decoding="async" /> : null}
    </span>
  );
}
