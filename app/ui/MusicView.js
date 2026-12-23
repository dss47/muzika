import { formatDuration, initials, paletteFor } from "../utils/format.js";

const VIEW_MODES = ["all", "tracks", "artists"];

export class MusicView {
  constructor(root) {
    this.form = root.querySelector("#search-form");
    this.input = root.querySelector("#search");
    this.filters = root.querySelector("#filters");
    this.suggestionsEl = root.querySelector("#suggestions");
    this.navItems = [...root.querySelectorAll(".nav-item")];
    this.brand = root.querySelector("#brand-home");
    this.results = root.querySelector("#results");
    this.artistsEl = root.querySelector("#artists");
    this.tracksGroup = root.querySelector("#tracks-group");
    this.artistsGroup = root.querySelector("#artists-group");
    this.tracksTitle = root.querySelector("#tracks-title");
    this.artistsTitle = root.querySelector("#artists-title");
    this.statusEl = root.querySelector("#status");
    this.content = root.querySelector(".content");
    this.loader = root.querySelector("#loader");
    this.cardTemplate = root.querySelector("#card-template");
    this.artistTemplate = root.querySelector("#artist-template");
    this.handlers = {};
  }

  bind(handlers) {
    this.handlers = handlers;
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.handlers.onSearch?.();
    });
    this.input.addEventListener("input", () => {
      this.handlers.onQueryInput?.();
    });
    for (const item of this.navItems) {
      item.addEventListener("click", () => {
        this.handlers.onViewChange?.(item.dataset.view);
      });
    }
    this.brand.addEventListener("click", () => {
      this.handlers.onHome?.();
    });
  }

  getQuery() {
    return this.input.value;
  }

  setQuery(value) {
    this.input.value = value;
  }

  renderNavigation(mode) {
    for (const item of this.navItems) {
      const on = item.dataset.view === mode;
      item.classList.toggle("is-active", on);
      item.setAttribute("aria-current", on ? "page" : "false");
    }
  }

  renderFilters(providers, active) {
    this.filters.replaceChildren();
    for (const provider of providers) {
      const on = active.has(provider.id);
      const button = document.createElement("button");
      button.type = "button";
      button.className = on ? "chip is-on" : "chip";
      button.dataset.provider = provider.id;
      button.textContent = provider.label;
      button.setAttribute("aria-pressed", String(on));
      button.addEventListener("click", () => {
        this.handlers.onToggleProvider?.(provider.id);
      });
      this.filters.append(button);
    }
  }

  renderSuggestions(suggestions) {
    this.suggestionsEl.replaceChildren();
    for (const suggestion of suggestions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "suggestion";
      button.textContent = suggestion;
      button.addEventListener("click", () => {
        this.handlers.onSuggestion?.(suggestion);
      });
      this.suggestionsEl.append(button);
    }
  }

  setLoading() {
    this.statusEl.replaceChildren();
    this.loader.hidden = false;
    this.content.classList.add("is-loading");
  }

  #clearLoading() {
    this.loader.hidden = true;
    this.content.classList.remove("is-loading");
  }

  setStatus(text, errors = []) {
    this.statusEl.replaceChildren(document.createTextNode(text));
    if (!errors.length) return;
    const error = document.createElement("span");
    error.className = "err";
    error.textContent = ` · failed: ${errors
      .map((entry) => `${entry.provider} (${entry.message})`)
      .join("; ")}`;
    this.statusEl.append(error);
  }

  render(
    { query, providerCount, trackGroups, artistGroups, errors },
    providers,
    viewMode = "all",
    featured = false
  ) {
    const mode = VIEW_MODES.includes(viewMode) ? viewMode : "all";
    const trimmed = query.trim();

    this.#clearLoading();
    const byId = new Map(providers.map((provider) => [provider.id, provider]));

    this.tracksTitle.textContent = featured ? "Featured Tracks" : "Tracks";
    this.artistsTitle.textContent = featured ? "Featured Artists" : "Artists";

    this.results.replaceChildren();
    this.artistsEl.replaceChildren();
    this.tracksGroup.hidden = mode === "artists";
    this.artistsGroup.hidden = mode === "tracks";

    const emptyText = featured
      ? "No featured tracks available right now."
      : trimmed
        ? `No tracks found for “${trimmed}” on the selected providers.`
        : "Type a song or artist above to search live catalogues.";
    const emptyArtistsText = featured
      ? "No featured artists available right now."
      : trimmed
        ? `No artists found for “${trimmed}” on the selected providers.`
        : "Type a song or artist above to search live catalogues.";

    if (mode !== "artists") {
      if (trackGroups.length) {
        const fragment = document.createDocumentFragment();
        for (const group of trackGroups) {
          fragment.append(this.#trackNode(group, byId));
        }
        this.results.append(fragment);
      } else {
        this.results.append(this.#empty(emptyText));
      }
    }

    if (mode !== "tracks") {
      if (artistGroups.length) {
        const fragment = document.createDocumentFragment();
        for (const group of artistGroups) {
          fragment.append(this.#artistNode(group, byId));
        }
        this.artistsEl.append(fragment);
      } else {
        this.artistsEl.append(this.#empty(emptyArtistsText));
      }
    }

    const summary = [
      featured ? "Featured" : null,
      featured || trimmed
        ? `${trackGroups.length} ${trackGroups.length === 1 ? "track" : "tracks"}`
        : null,
      featured || trimmed
        ? `${artistGroups.length} ${artistGroups.length === 1 ? "artist" : "artists"}`
        : null,
      featured || trimmed
        ? `from ${providerCount} ${providerCount === 1 ? "provider" : "providers"}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
    this.setStatus(summary || "Ready", errors);
  }

  #empty(text) {
    const node = document.createElement("p");
    node.className = "empty";
    node.textContent = text;
    return node;
  }

  #trackNode(group, byId) {
    const node = this.cardTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector(".art-slot").replaceWith(this.#artworkNode(group, byId));
    node.querySelector(".title").textContent = group.primary.title;
    node.querySelector(".artist").textContent = group.primary.artist;
    node.querySelector(".album").textContent = group.primary.album || "";
    node.querySelector(".duration").textContent = formatDuration(
      group.primary.durationMs
    );
    this.#fillProviders(node.querySelector(".providers"), group.items, byId);
    return node;
  }

  #artistNode(group, byId) {
    const node = this.artistTemplate.content.firstElementChild.cloneNode(true);
    node
      .querySelector(".avatar-slot")
      .replaceWith(this.#avatarNode(group));
    node.querySelector(".artist-name").textContent = group.primary.name;
    const genre = group.items.map((item) => item.genre).find(Boolean);
    const country = group.items.map((item) => item.country).find(Boolean);
    const note = group.items.map((item) => item.note).find(Boolean);
    node.querySelector(".artist-meta").textContent = [genre, country, note]
      .filter(Boolean)
      .join(" · ");
    this.#fillProviders(node.querySelector(".providers"), group.items, byId);
    return node;
  }

  #artworkNode(group, byId) {
    const art = this.#gradientNode("art", group.primary.title);
    const covers = group.items.filter((item) => item.artwork);
    if (covers.length) art.append(this.#imageNode(covers[0].artwork));
    if (covers.length > 1) {
      const stack = document.createElement("div");
      stack.className = "art-stack";
      for (const item of covers.slice(1)) {
        const thumb = this.#imageNode(item.artwork);
        thumb.classList.add("art-thumb");
        thumb.title = byId.get(item.provider)?.label ?? item.provider;
        stack.append(thumb);
      }
      art.append(stack);
    }
    return art;
  }

  #avatarNode(group) {
    const avatar = this.#gradientNode("avatar", group.primary.name);
    const source = group.items.find((item) => item.image)?.image;
    if (source) avatar.append(this.#imageNode(source));
    return avatar;
  }

  #imageNode(source) {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.src = source;
    img.addEventListener("error", () => img.remove());
    return img;
  }

  #gradientNode(className, text) {
    const node = document.createElement("div");
    node.className = className;
    const [from, to] = paletteFor(text);
    node.style.setProperty("--from", from);
    node.style.setProperty("--to", to);
    const span = document.createElement("span");
    span.className = "art-initials";
    span.textContent = initials(text);
    node.append(span);
    return node;
  }

  #fillProviders(container, items, byId) {
    container.replaceChildren();
    for (const item of items) {
      const provider = byId.get(item.provider);
      if (!provider) continue;
      const link = document.createElement("a");
      link.className = "provider";
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = provider.label;
      container.append(link);
    }
  }
}
