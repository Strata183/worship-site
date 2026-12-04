// Utility helpers for the standalone /songlyrics experience.

export function slugifyFolderName(name) {
  const cleaned = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return cleaned || "ministry";
}

export function buildUniqueSlug(name, existingSlugs = []) {
  const base = slugifyFolderName(name);
  const taken = new Set(existingSlugs.map((slug) => String(slug).toLowerCase()));

  if (!taken.has(base)) {
    return base;
  }

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function getTodayLocalIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseIsoDateLocal(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return null;
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((num) => Number.isNaN(num))) return null;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}

export function formatServiceDate(isoDate, options = {}) {
  const date = parseIsoDateLocal(isoDate);
  if (!date) return isoDate || "";

  return date.toLocaleDateString("en-US", {
    month: options.shortMonth ? "short" : "long",
    day: "numeric",
    year: "numeric",
    ...(options.includeWeekday ? { weekday: "long" } : {}),
  });
}

export function getFolderShareUrl(slug) {
  if (typeof window === "undefined" || !slug) return "";
  return `${window.location.origin}/songlyrics/${slug}`;
}

export function getQrImageUrl(url, size = 512) {
  if (!url) return "";
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=16&data=${encodeURIComponent(
    url
  )}`;
}

export function renderFormattedLyrics(lyrics) {
  return String(lyrics || "")
    .split(/\r?\n/)
    .map((line, index) => {
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        return <div aria-hidden="true" className="sl-lyrics-spacer" key={`line-${index}`} />;
      }
      if (/^\[[^\]]+\]$/.test(trimmedLine)) {
        return (
          <p className="sl-lyrics-section-label" key={`line-${index}`}>
            {trimmedLine}
          </p>
        );
      }
      return (
        <p className="sl-lyrics-line" key={`line-${index}`}>
          {line}
        </p>
      );
    });
}
