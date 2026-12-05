// =====================================================
// Sistema mejorado de búsqueda de estaciones de radio
// =====================================================
(function () {
  const RECENT_KEY = "ondalocal_recent_searches";
  const MAX_RECENT = 6;

  const searchInput = document.getElementById("search-input");
  const stateInput = document.getElementById("state-input");
  const countrySelect = document.getElementById("country-select");
  const tagSelect = document.getElementById("tag-select");
  const sortSelect = document.getElementById("sort-select");
  const refreshBtn = document.getElementById("refresh-radio-btn");
  const globalToggle = document.getElementById("global-search-toggle");
  const quickChipsWrap = document.getElementById("quick-search-chips");
  const recentWrap = document.getElementById("recent-searches-wrap");
  const recentList = document.getElementById("recent-searches-list");
  const clearRecentBtn = document.getElementById("clear-recent-searches");
  const metaBar = document.getElementById("search-meta-bar");
  const metaText = document.getElementById("search-meta-text");
  const resetFiltersBtn = document.getElementById("reset-filters-btn");

  const origFetch = window.fetch.bind(window);
  let debounceTimer = null;
  let activeSearchAbort = null;

  function normalizeText(str = "") {
    return String(str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function loadRecentSearches() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveRecentSearch(term) {
    const clean = term.trim();
    if (clean.length < 2) return;
    const current = loadRecentSearches().filter(
      (item) => normalizeText(item) !== normalizeText(clean)
    );
    current.unshift(clean);
    const trimmed = current.slice(0, MAX_RECENT);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignorar errores de almacenamiento
    }
    renderRecentSearches();
  }

  function renderRecentSearches() {
    if (!recentWrap || !recentList) return;
    const items = loadRecentSearches();
    if (!items.length) {
      recentWrap.classList.add("hidden");
      recentList.innerHTML = "";
      return;
    }

    recentWrap.classList.remove("hidden");
    recentList.innerHTML = "";
    items.forEach((term) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip recent-chip";
      btn.textContent = `🕒 ${term}`;
      btn.addEventListener("click", () => {
        if (!searchInput) return;
        searchInput.value = term;
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
        triggerRadioRefresh();
      });
      recentList.appendChild(btn);
    });
  }

  function syncQuickChips() {
    if (!quickChipsWrap || !tagSelect) return;
    const activeTag = tagSelect.value;
    quickChipsWrap.querySelectorAll(".quick-term").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.tag === activeTag && activeTag !== "");
    });
  }

  function triggerRadioRefresh() {
    if (typeof window.fetchRegionalStations === "function") {
      window.fetchRegionalStations();
    } else if (refreshBtn) {
      refreshBtn.click();
    }
  }

  function scheduleRadioSearch(delay = 450) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const radioView = document.getElementById("view-radio");
      if (radioView && radioView.classList.contains("active")) {
        triggerRadioRefresh();
      }
    }, delay);
  }

  function updateMetaBar(count, infoText) {
    if (!metaBar || !metaText) return;
    const hasFilters = Boolean(
      searchInput?.value.trim() ||
        stateInput?.value.trim() ||
        tagSelect?.value ||
        globalToggle?.checked
    );

    if (count === null) {
      metaBar.classList.add("hidden");
      return;
    }

    metaBar.classList.remove("hidden");
    metaText.textContent = infoText || `${count} emisoras encontradas`;
    if (resetFiltersBtn) {
      resetFiltersBtn.classList.toggle("hidden", !hasFilters);
    }
  }

  // Puntuación de relevancia para ordenar resultados de búsqueda
  function scoreStation(station, queryNorm) {
    const isHttpsPage = window.location.protocol === "https:";
    const streamUrl = (station.url_resolved || station.url || "").toLowerCase();
    const httpsBonus = isHttpsPage && streamUrl.startsWith("https://") ? 18 : 0;
    const clicks = Number(station.clickcount || 0);
    const popularity = Math.log10(clicks + 1) * 6;

    if (!queryNorm) {
      return httpsBonus + popularity;
    }

    const name = normalizeText(station.name);
    const state = normalizeText(station.state);
    const tags = normalizeText(station.tags);
    const country = normalizeText(station.country);

    let relevance = 0;
    if (name === queryNorm) relevance += 120;
    else if (name.startsWith(queryNorm)) relevance += 85;
    else if (name.includes(queryNorm)) relevance += 60;

    if (state.includes(queryNorm)) relevance += 42;
    if (tags.includes(queryNorm)) relevance += 32;
    if (country.includes(queryNorm)) relevance += 15;

    // Coincidencia por palabras individuales
    const words = queryNorm.split(/\s+/).filter((w) => w.length > 1);
    if (words.length > 1) {
      const haystack = `${name} ${state} ${tags}`;
      const matched = words.filter((w) => haystack.includes(w)).length;
      relevance += (matched / words.length) * 35;
    }

    return relevance + httpsBonus + popularity;
  }

  function sortStations(stations, queryNorm) {
    const sortBy = sortSelect?.value || "clickcount";
    return [...stations].sort((a, b) => {
      if (sortBy === "name") {
        return (a.name || "").localeCompare(b.name || "", "es");
      }
      if (sortBy === "votes") {
        return Number(b.votes || 0) - Number(a.votes || 0);
      }
      if (sortBy === "bitrate") {
        return Number(b.bitrate || 0) - Number(a.bitrate || 0);
      }
      // Por defecto: relevancia + popularidad
      return scoreStation(b, queryNorm) - scoreStation(a, queryNorm);
    });
  }

  function deduplicateStations(list) {
    const seenIds = new Set();
    const seenUrls = new Set();
    const seenNames = new Set();
    const out = [];

    for (const s of list) {
      const streamUrl = (s.url_resolved || s.url || "").trim();
      if (!streamUrl) continue;

      const id = s.stationuuid || streamUrl;
      const urlKey = streamUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
      const nameKey = `${normalizeText(s.name)}|${(s.countrycode || "").toUpperCase()}`;

      if (seenIds.has(id) || seenUrls.has(urlKey) || (nameKey !== "|" && seenNames.has(nameKey))) {
        continue;
      }

      seenIds.add(id);
      seenUrls.add(urlKey);
      seenNames.add(nameKey);
      out.push(s);
    }

    return out;
  }

  async function queryMirror(baseUrl, searchParams, signal) {
    const res = await origFetch(`${baseUrl}/stations/search?${searchParams.toString()}`, {
      signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Respuesta inválida");
    return data;
  }

  async function runSmartSearch(baseUrl, incomingParams, externalSignal) {
    if (activeSearchAbort) {
      activeSearchAbort.abort();
    }
    activeSearchAbort = new AbortController();

    const combinedController = new AbortController();
    const abortHandler = () => combinedController.abort();
    activeSearchAbort.signal.addEventListener("abort", abortHandler);
    if (externalSignal) {
      if (externalSignal.aborted) combinedController.abort();
      else externalSignal.addEventListener("abort", abortHandler);
    }

    const params = new URLSearchParams(incomingParams.toString());
    const forceGlobal = Boolean(globalToggle?.checked);
    if (forceGlobal) {
      params.delete("countrycode");
    }

    const sortMode = sortSelect?.value || "clickcount";
    if (sortMode === "votes" || sortMode === "bitrate" || sortMode === "clickcount") {
      params.set("order", sortMode);
      params.set("reverse", "true");
    }

    const queryRaw = (params.get("name") || "").trim();
    const queryNorm = normalizeText(queryRaw);
    const hasCountry = params.has("countrycode");
    const hasExplicitState = Boolean((params.get("state") || "").trim());
    const hasExplicitTag = Boolean((params.get("tag") || "").trim());

    if (queryRaw) {
      saveRecentSearch(queryRaw);
    }

    const queries = [new URLSearchParams(params.toString())];

    // Búsqueda multicampo cuando hay texto en la barra principal
    if (queryRaw) {
      if (!hasExplicitState) {
        const stateParams = new URLSearchParams(params.toString());
        stateParams.delete("name");
        stateParams.set("state", queryRaw);
        stateParams.set("limit", "25");
        queries.push(stateParams);
      }

      if (!hasExplicitTag && queryRaw.split(/\s+/).length <= 2) {
        const tagParams = new URLSearchParams(params.toString());
        tagParams.delete("name");
        tagParams.set("tag", queryNorm);
        tagParams.set("limit", "25");
        queries.push(tagParams);
      }
    }

    const settled = await Promise.allSettled(
      queries.map((q) => queryMirror(baseUrl, q, combinedController.signal))
    );

    const fulfilled = settled.filter((r) => r.status === "fulfilled");
    if (!fulfilled.length) {
      throw new Error("No se pudo conectar con el servidor de radio");
    }

    let combined = fulfilled.flatMap((r) => r.value);
    let usedGlobalFallback = false;

    // Respaldo automático global si no hubo coincidencias en el país seleccionado
    if (combined.length === 0 && hasCountry && (queryRaw || hasExplicitState || hasExplicitTag)) {
      const globalParams = new URLSearchParams(params.toString());
      globalParams.delete("countrycode");
      const globalResults = await queryMirror(baseUrl, globalParams, combinedController.signal);
      if (globalResults.length > 0) {
        combined = globalResults;
        usedGlobalFallback = true;
      }
    }

    const unique = deduplicateStations(combined);
    const sorted = sortStations(unique, queryNorm).slice(0, 60);

    const scopeLabel = forceGlobal || usedGlobalFallback
      ? "todo el mundo"
      : countrySelect?.options[countrySelect.selectedIndex]?.textContent || "tu región";

    let summary = `${sorted.length} emisoras en ${scopeLabel}`;
    if (usedGlobalFallback) {
      summary = `Sin coincidencias locales — mostrando ${sorted.length} emisoras globales`;
    } else if (queryRaw) {
      summary = `${sorted.length} resultados para "${queryRaw}" (${scopeLabel})`;
    }
    updateMetaBar(sorted.length, summary);

    return sorted;
  }

  // Interceptar las peticiones de búsqueda a Radio Browser API
  window.fetch = async function (input, init) {
    const urlStr = typeof input === "string" ? input : input?.url || "";
    if (!urlStr.includes("api.radio-browser.info/json/stations/search")) {
      return origFetch(input, init);
    }

    try {
      const parsedUrl = new URL(urlStr);
      const baseUrl = `${parsedUrl.origin}/json`;
      const results = await runSmartSearch(baseUrl, parsedUrl.searchParams, init?.signal);
      return new Response(JSON.stringify(results), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw err;
      }
      // Permitir que app.js pruebe el siguiente espejo o use las emisoras de respaldo
      return new Response("[]", { status: 503 });
    }
  };

  // Eventos de búsqueda mejorados
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      scheduleRadioSearch(450);
    });
  }

  if (stateInput) {
    stateInput.addEventListener("input", () => {
      scheduleRadioSearch(450);
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener("change", () => {
      triggerRadioRefresh();
    });
  }

  if (globalToggle) {
    globalToggle.addEventListener("change", () => {
      triggerRadioRefresh();
    });
  }

  if (tagSelect) {
    tagSelect.addEventListener("change", syncQuickChips);
  }

  if (quickChipsWrap) {
    quickChipsWrap.addEventListener("click", (e) => {
      const btn = e.target.closest(".quick-term");
      if (!btn || !tagSelect) return;
      const clickedTag = btn.dataset.tag || "";
      tagSelect.value = tagSelect.value === clickedTag ? "" : clickedTag;
      syncQuickChips();
      triggerRadioRefresh();
    });
  }

  if (clearRecentBtn) {
    clearRecentBtn.addEventListener("click", () => {
      localStorage.removeItem(RECENT_KEY);
      renderRecentSearches();
    });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener("click", () => {
      if (searchInput) {
        searchInput.value = "";
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (stateInput) stateInput.value = "";
      if (tagSelect) tagSelect.value = "";
      if (sortSelect) sortSelect.value = "clickcount";
      if (globalToggle) globalToggle.checked = false;
      syncQuickChips();
      triggerRadioRefresh();
    });
  }

  syncQuickChips();
  renderRecentSearches();
})();
