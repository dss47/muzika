import { ProvideMusic } from "../core/ProvideMusic.js";

const ENDPOINT = "https://api.deezer.com";

export class DeezerProvider extends ProvideMusic {
  #callbackId = 0;

  constructor() {
    super();
    this.id = "deezer";
    this.label = "Deezer";
  }

  async search(query) {
    const term = query.trim();
    if (!term) return { tracks: [], artists: [] };

    const [tracks, artists] = await Promise.all([
      this.#jsonp("/search", { q: term, limit: 10 }),
      this.#jsonp("/search/artist", { q: term, limit: 6 }),
    ]);

    return {
      tracks: (tracks.data ?? []).map((item) => this.#toTrack(item)),
      artists: (artists.data ?? []).map((item) => this.#toArtist(item)),
    };
  }

  async featured() {
    const [tracks, artists] = await Promise.all([
      this.#jsonp("/chart/0/tracks", { limit: 10 }),
      this.#jsonp("/chart/0/artists", { limit: 10 }),
    ]);

    return {
      tracks: (tracks.data ?? []).map((item) => this.#toTrack(item)),
      artists: (artists.data ?? []).map((item) => this.#toArtist(item)),
    };
  }

  #jsonp(path, params) {
    const url = new URL(`${ENDPOINT}${path}`);
    url.searchParams.set("output", "jsonp");
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value));
    }
    const callback = `__deezer_cb_${this.#callbackId++}`;
    url.searchParams.set("callback", callback);

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const cleanup = () => {
        delete window[callback];
        script.remove();
      };
      window[callback] = (payload) => {
        cleanup();
        if (payload?.error) reject(new Error(payload.error.message ?? "Deezer error"));
        else resolve(payload);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error("Deezer request failed"));
      };
      script.src = url;
      document.head.append(script);
    });
  }

  #toTrack(item) {
    return {
      provider: this.id,
      id: String(item.id),
      title: item.title,
      artist: item.artist?.name ?? "",
      album: item.album?.title ?? "",
      artwork:
        item.album?.cover_big ?? item.album?.cover_medium ?? item.album?.cover ?? null,
      durationMs: item.duration ? item.duration * 1000 : null,
      url: item.link,
      isrc: item.isrc ?? null,
    };
  }

  #toArtist(item) {
    const stats = [
      item.nb_album ? `${item.nb_album} albums` : null,
      item.nb_fan ? `${this.#compact(item.nb_fan)} fans` : null,
    ].filter(Boolean);
    return {
      provider: this.id,
      id: String(item.id),
      name: item.name,
      genre: null,
      country: null,
      note: stats.join(" · ") || null,
      url: item.link,
      image: item.picture_xl ?? item.picture_big ?? item.picture_medium ?? item.picture ?? null,
    };
  }

  #compact(value) {
    return new Intl.NumberFormat("en", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
}
