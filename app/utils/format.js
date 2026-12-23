export function slug(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function baseTitle(title) {
  return title
    .replace(/\s*[([].*?[)\]]/g, "")
    .replace(/\s+-\s+.*$/, "")
    .trim();
}

export function primaryArtist(artist) {
  return artist
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b)\s*/i)[0]
    .trim();
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms)) return "";
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

const PALETTES = [
  ["#1f1f28", "#323240"],
  ["#1c222b", "#2e3a48"],
  ["#231f2b", "#39324a"],
  ["#1c2624", "#2f3d39"],
  ["#26211d", "#3d332b"],
  ["#202027", "#33333e"],
];

export function paletteFor(text) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return PALETTES[hash % PALETTES.length];
}

export function initials(title) {
  return title
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}
