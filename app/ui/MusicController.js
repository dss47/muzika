export class MusicController {
  constructor({
    service,
    view,
    debounceMs = 320,
    suggestions = [],
  }) {
    this.service = service;
    this.view = view;
    this.debounceMs = debounceMs;
    this.suggestions = suggestions;
    this.viewMode = "all";
    this.isHome = true;
    this.lastResult = null;
    this.featuredResult = null;
    this.active = new Set(service.providers.map((provider) => provider.id));
    this.debounceId = null;
    this.runId = 0;
  }

  init() {
    this.view.setQuery("");
    this.view.bind({
      onSearch: () => this.searchNow(),
      onQueryInput: () => this.onQueryInput(),
      onToggleProvider: (id) => this.toggleProvider(id),
      onViewChange: (mode) => this.setView(mode),
      onSuggestion: (value) => this.pickSuggestion(value),
      onHome: () => this.goHome(),
    });
    this.view.renderFilters(this.service.providers, this.active);
    this.view.renderNavigation(this.viewMode);
    this.view.renderSuggestions(this.suggestions);
    return this.showFeatured();
  }

  onQueryInput() {
    clearTimeout(this.debounceId);
    this.debounceId = setTimeout(() => this.searchNow(), this.debounceMs);
  }

  pickSuggestion(value) {
    this.view.setQuery(value);
    return this.searchNow();
  }

  toggleProvider(id) {
    const on = this.active.has(id);
    if (on && this.active.size === 1) return;
    if (on) this.active.delete(id);
    else this.active.add(id);
    this.view.renderFilters(this.service.providers, this.active);
    if (this.isHome) {
      this.featuredResult = null;
      return this.showFeatured();
    }
    return this.searchNow();
  }

  goHome() {
    this.viewMode = "all";
    this.view.renderNavigation(this.viewMode);
    this.view.setQuery("");
    clearTimeout(this.debounceId);
    this.featuredResult = null;
    return this.showFeatured();
  }

  setView(mode) {
    if (mode === "all") return this.goHome();
    if (mode === this.viewMode) return;
    this.viewMode = mode;
    this.view.renderNavigation(mode);
    if (this.lastResult) {
      this.view.render(
        this.lastResult,
        this.service.providers,
        this.viewMode,
        this.isHome
      );
      return;
    }
    return this.isHome ? this.showFeatured() : this.searchNow();
  }

  async showFeatured() {
    this.isHome = true;
    const current = ++this.runId;
    clearTimeout(this.debounceId);
    if (this.featuredResult) {
      this.lastResult = this.featuredResult;
      this.view.render(
        this.lastResult,
        this.service.providers,
        this.viewMode,
        true
      );
      return this.lastResult;
    }
    this.view.setLoading();
    const result = await this.service.featured([...this.active]);
    if (current !== this.runId) return;
    this.featuredResult = result;
    this.lastResult = result;
    this.view.render(result, this.service.providers, this.viewMode, true);
    return result;
  }

  async searchNow() {
    const query = this.view.getQuery();
    clearTimeout(this.debounceId);
    if (!query.trim()) return this.showFeatured();
    this.isHome = false;
    const current = ++this.runId;
    this.view.setLoading();
    const result = await this.service.search(query, [...this.active]);
    if (current !== this.runId) return;
    this.lastResult = result;
    this.view.render(result, this.service.providers, this.viewMode, false);
    return result;
  }
}
