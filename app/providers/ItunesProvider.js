import { ProvideMusic } from "../core/ProvideMusic.js";

const ENDPOINT = "https://itunes.apple.com/search";
const CHARTS = "https://itunes.apple.com/us/rss/topsongs/limit=10/json";
const LOOKUP = "https://itunes.apple.com/lookup";

export class ItunesProvider extends ProvideMusic {
  constructor() {
    super();
    this.id = "itunes";
    this.label = "iTunes";
  }

  async search(query) {
    const term = query.trim();
    if (!term) return { tracks: [], artists: [] };

    const [songs, artists] = await Promise.all([
      this.#query({ term, media: "music", entity: "song", limit: 10 }),
      this.#query({ term, media: "music", entity: "musicArtist", limit: 6 }),
    ]);

    return {
      tracks: songs
        .filter((item) => item.kind === "song" || item.wrapperType === "track")
        .map((item) => this.#toTrack(item)),
      artists: artists
        .filter((item) => item.artistName && item.artistLinkUrl)
        .map((item) => this.#toArtist(item)),
    };
  }

  async featured() {
    const response = await fetch(CHARTS);
    if (!response.ok) throw new Error(`charts failed (${response.status})`);
    const payload = await response.json();
    const entries = payload.feed?.entry ?? [];
    const details = await this.#details(entries);
    const byId = new Map(details.map((item) => [String(item.trackId), item]));

    return {
      tracks: entries.map((entry) => {
        const id = entry.id?.attributes?.["im:id"];
        return this.#fromFeed(entry, byId.get(String(id)) ?? null);
      }),
      artists: this.#artistsFromFeed(entries),
    };
  }

  async #details(entries) {
    const ids = entries
      .map((entry) => entry.id?.attributes?.["im:id"])
      .filter(Boolean);
    if (!ids.length) return [];
    try {
      const url = new URL(LOOKUP);
      url.searchParams.set("id", ids.join(","));
      const response = await fetch(url);
      if (!response.ok) return [];
      const payload = await response.json();
      return payload.results ?? [];
    } catch {
      return [];
    }
  }

  async #query(params) {
    const url = new URL(ENDPOINT);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value));
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error(`live search failed (${response.status})`);
    const payload = await response.json();
    return payload.results ?? [];
  }

  #fromFeed(entry, detail) {
    const images = entry["im:image"] ?? [];
    const artwork = detail?.artworkUrl100 ?? images.at(-1)?.label ?? null;
    return {
      provider: this.id,
      id: String(
        detail?.trackId ??
          entry.id?.attributes?.["im:id"] ??
          entry["im:name"]?.label ??
          ""
      ),
      title: detail?.trackName ?? entry["im:name"]?.label ?? "",
      artist: detail?.artistName ?? entry["im:artist"]?.label ?? "",
      album:
        detail?.collectionName ??
        entry["im:collection"]?.["im:name"]?.label ??
        "",
      artwork: artwork
        ? artwork.replace(/\d+x\d+bb\.(png|jpg)$/i, "600x600bb.jpg")
        : null,
      durationMs: detail?.trackTimeMillis ?? null,
      url:
        detail?.trackViewUrl ??
        entry.link?.[0]?.attributes?.href ??
        null,
      isrc: detail?.isrc ?? null,
    };
  }

  #artistsFromFeed(entries) {
    const seen = new Set();
    const artists = [];
    for (const entry of entries) {
      const name = entry["im:artist"]?.label;
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const url = entry["im:artist"]?.attributes?.href ?? null;
      const id = url?.match(/\/artist\/[^/]+\/(\d+)/)?.[1] ?? name;
      artists.push({
        provider: this.id,
        id: String(id),
        name,
        genre: entry.category?.attributes?.label ?? null,
        country: null,
        note: null,
        url,
        image: null,
      });
      if (artists.length >= 10) break;
    }
    return artists;
  }

  #toTrack(item) {
    return {
      provider: this.id,
      id: String(item.trackId),
      title: item.trackName,
      artist: item.artistName,
      album: item.collectionName ?? "",
      artwork: item.artworkUrl100
        ? item.artworkUrl100.replace("100x100", "600x600")
        : null,
      durationMs: item.trackTimeMillis ?? null,
      url: item.trackViewUrl,
      isrc: item.isrc ?? null,
    };
  }

  #toArtist(item) {
    return {
      provider: this.id,
      id: String(item.artistId),
      name: item.artistName,
      genre: item.primaryGenreName ?? null,
      country: null,
      note: null,
      url: item.artistLinkUrl,
      image: null,
    };
  }
}
