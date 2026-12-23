import { baseTitle, primaryArtist, slug } from "../utils/format.js";

export class MusicService {
  constructor(providers) {
    this.providers = providers;
  }

  getProvider(id) {
    return this.providers.find((provider) => provider.id === id) ?? null;
  }

  async search(query, providerIds = this.providers.map((provider) => provider.id)) {
    const selected = this.providers.filter((provider) =>
      providerIds.includes(provider.id)
    );
    const settled = await Promise.allSettled(
      selected.map((provider) => provider.search(query))
    );
    return this.#result(query, selected, settled);
  }

  async featured(providerIds = this.providers.map((provider) => provider.id)) {
    const selected = this.providers.filter((provider) =>
      providerIds.includes(provider.id)
    );
    const settled = await Promise.allSettled(
      selected.map((provider) => provider.featured())
    );
    return this.#result("", selected, settled);
  }

  #result(query, selected, settled) {
    const tracks = [];
    const artists = [];
    const errors = [];

    settled.forEach((outcome, index) => {
      const provider = selected[index];
      if (outcome.status === "fulfilled") {
        tracks.push(...outcome.value.tracks);
        artists.push(...outcome.value.artists);
      } else {
        errors.push({
          provider: provider.label,
          message: outcome.reason?.message ?? "unknown error",
        });
      }
    });

    return {
      query,
      providerCount: selected.length,
      trackGroups: this.#group(tracks, (track) => this.#trackKey(track)),
      artistGroups: this.#group(artists, (artist) => slug(artist.name)),
      errors,
    };
  }

  #trackKey(track) {
    return `meta:${slug(baseTitle(track.title))}|${slug(primaryArtist(track.artist))}`;
  }

  #group(items, keyFor) {
    const groups = new Map();
    for (const item of items) {
      const key = keyFor(item);
      if (!groups.has(key)) groups.set(key, { primary: item, items: [] });
      const group = groups.get(key);
      if (!group.items.some((entry) => entry.provider === item.provider)) {
        group.items.push(item);
      }
    }
    return [...groups.values()].sort(
      (a, b) =>
        b.items.length - a.items.length ||
        this.#name(a).localeCompare(this.#name(b))
    );
  }

  #name(group) {
    return group.primary.title ?? group.primary.name ?? "";
  }
}
