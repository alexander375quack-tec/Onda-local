// =====================================================
// Sistema perfeccionado de búsqueda y filtrado de radio
// =====================================================
(function () {
  const RECENT_KEY = "ondalocal_recent_searches";
  const MAX_RECENT = 6;
  const CACHE_TTL_MS = 3 * 60 * 1000;
  const MIRROR_TIMEOUT_MS = 5000;

  const FALLBACK_MIRRORS = [
    "https://de1.api.radio-browser.info/json",
    "https://fr1.api.radio-browser.info/json",
    "https://at1.api.radio-browser.info/json",
    "https://nl1.api.radio-browser.info/json"
  ];

  // Expansión de sinónimos español <-> etiquetas internacionales de Radio Browser
  const TAG_SYNONYMS = {
    noticias: "news",
    deportes: "sports",
    clasica: "classical",
    electronica: "electronic",
    romantica: "romantic",
    romanticas: "romantic",
    baladas: "ballad",
    relajante: "chillout",
    lofi: "lo-fi",
    infantil: "children",
    cristiana: "christian",
    regional: "regional mexican",
    ranchera: "ranchera",
    banda: "banda",
    salsa: "salsa",
    cumbia: "cumbia",
    latina: "latin",
    musica: "music"
  };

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
  const searchCache = new Map();
  let preferredMirror = FALLBACK_MIRRORS[0];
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
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(current.slice(0, MAX_RECENT)));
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

  function scheduleRadioSearch(delay = 420) {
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
        globalToggle?.checked ||
        (sortSelect && sortSelect.value !== "clickcount")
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

  function getCompatibility(station) {
    if (window.OndaStability?.getStreamCompatibility) {
      return window.OndaStability.getStreamCompatibility(station);
    }
    const url = (station.url_resolved || station.url || "").trim();
    return { playable: Boolean(url), score: 0, isHttpsStream: url.startsWith("https://") };
  }

  function scoreStation(station, queryNorm) {
    const compat = getCompatibility(station);
    const clicks = Number(station.clickcount || 0);
    const votes = Number(station.votes || 0);
    const popularity = Math.log10(clicks + 1) * 7 + Math.log10(votes + 1) * 3;

    if (!queryNorm) {
      return compat.score + popularity;
    }

    const name = normalizeText(station.name);
    const state = normalizeText(station.state);
    const tags = normalizeText(station.tags);
    const country = normalizeText(station.country);
    const mappedSynonym = TAG_SYNONYMS[queryNorm] || "";

    let relevance = 0;
    if (name === queryNorm) relevance += 130;
    else if (name.startsWith(queryNorm)) relevance += 90;
    else if (name.includes(queryNorm)) relevance += 65;

    if (state.includes(queryNorm)) relevance += 45;
    if (tags.includes(queryNorm) || (mappedSynonym && tags.includes(mappedSynonym))) {
      relevance += 36;
    }
    if (country.includes(queryNorm)) relevance += 18;

    const words = queryNorm.split(/\s+/).filter((w) => w.length > 1);
    if (words.length > 1) {
      const haystack = `${name} ${state} ${tags}`;
      const matched = words.filter((w) => haystack.includes(w)).length;
      relevance += (matched / words.length) * 38;
    }

    return relevance + compat.score + popularity;
  }

  function filterAndSortStations(stations, queryNorm) {
    const isHttpsPage = window.location.protocol === "https:";

    // Filtrar streams incompatibles (.pls, .asx, HLS no soportado, fallidos)
    const playable = stations.filter((s) => {
      const compat = getCompatibility(s);
      if (!compat.playable) return false;
      if (window.OndaStability?.isFailed?.(s.stationuuid || s.id)) return false;
      return true;
    });

    // En páginas HTTPS, evitar streams HTTP inseguros si hay suficientes HTTPS estables
    let pool = playable;
    if (isHttpsPage) {
      const httpsOnly = playable.filter((s) => getCompatibility(s).isHttpsStream);
      if (httpsOnly.length >= 6) {
        pool = httpsOnly;
      }
    }

    const sortBy = sortSelect?.value || "clickcount";
    return [...pool].sort((a, b) => {
      const compatDiff = getCompatibility(b).score - getCompatibility(a).score;

      if (sortBy === "name") {
        return (a.name || "").localeCompare(b.name || "", "es");
      }
      if (sortBy === "votes") {
        const diff = Number(b.votes || 0) - Number(a.votes || 0);
        return diff !== 0 ? diff : compatDiff;
      }
      if (sortBy === "bitrate") {
        const diff = Number(b.bitrate || 0) - Number(a.bitrate || 0);
        return diff !== 0 ? diff : compatDiff;
      }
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

  async function querySingleMirror(baseUrl, searchParams, externalSignal) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MIRROR_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();

    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        throw new DOMException("Aborted", "AbortError");
      }
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }

    try {
      const res = await origFetch(`${baseUrl}/stations/search?${searchParams.toString()}`, {
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Respuesta inválida");
      return data;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  }

  async function queryWithFailover(searchParams, signal, initialBaseUrl) {
    const mirrors = [
      preferredMirror,
      initialBaseUrl,
      ...FALLBACK_MIRRORS
    ].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

    let lastErr = null;
    for (const mirror of mirrors) {
      try {
        const data = await querySingleMirror(mirror, searchParams, signal);
        preferredMirror = mirror;
        return data;
      } catch (err) {
        if (err?.name === "AbortError" && signal?.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error("Todos los servidores de radio fallaron");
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
    params.set("hidebroken", "true");
    params.set("lastcheckok", "1");

    const forceGlobal = Boolean(globalToggle?.checked);
    if (forceGlobal) {
      params.delete("countrycode");
    }

    const sortMode = sortSelect?.value || "clickcount";
    if (sortMode === "votes" || sortMode === "bitrate" || sortMode === "clickcount") {
      params.set("order", sortMode);
      params.set("reverse", "true");
    }

    const cacheKey = `${params.toString()}|sort=${sortMode}|https=${window.location.protocol}`;
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      const freshFiltered = filterAndSortStations(cached.raw, cached.queryNorm).slice(0, 60);
      updateMetaBar(freshFiltered.length, cached.summary);
      return freshFiltered;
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
        tagParams.set("tag", TAG_SYNONYMS[queryNorm] || queryNorm);
        tagParams.set("limit", "25");
        queries.push(tagParams);
      }
    }

    const settled = await Promise.allSettled(
      queries.map((q) => queryWithFailover(q, combinedController.signal, baseUrl))
    );

    const fulfilled = settled.filter((r) => r.status === "fulfilled");
    if (!fulfilled.length) {
      throw new Error("No se pudo conectar con los servidores de radio");
    }

    let combined = fulfilled.flatMap((r) => r.value);
    let usedGlobalFallback = false;

    // Respaldo automático global si no hubo coincidencias verificadas en el país
    if (combined.length === 0 && hasCountry && (queryRaw || hasExplicitState || hasExplicitTag)) {
      const globalParams = new URLSearchParams(params.toString());
      globalParams.delete("countrycode");
      const globalResults = await queryWithFailover(globalParams, combinedController.signal, baseUrl);
      if (globalResults.length > 0) {
        combined = globalResults;
        usedGlobalFallback = true;
      }
    }

    const unique = deduplicateStations(combined);
    const sorted = filterAndSortStations(unique, queryNorm).slice(0, 60);

    const scopeLabel = forceGlobal || usedGlobalFallback
      ? "todo el mundo"
      : countrySelect?.options[countrySelect.selectedIndex]?.textContent || "tu región";

    let summary = `${sorted.length} emisoras verificadas en ${scopeLabel}`;
    if (usedGlobalFallback) {
      summary = `Sin coincidencias locales — mostrando ${sorted.length} emisoras globales verificadas`;
    } else if (queryRaw) {
      summary = `${sorted.length} resultados verificados para "${queryRaw}" (${scopeLabel})`;
    }

    searchCache.set(cacheKey, {
      ts: Date.now(),
      raw: unique,
      queryNorm,
      summary
    });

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
      return new Response("[]", { status: 503 });
    }
  };

  if (searchInput) {
    searchInput.addEventListener("input", () => scheduleRadioSearch(420));
  }

  if (stateInput) {
    stateInput.addEventListener("input", () => scheduleRadioSearch(420));
  }

  if (sortSelect) {
    sortSelect.addEventListener("change", () => triggerRadioRefresh());
  }

  if (globalToggle) {
    globalToggle.addEventListener("change", () => triggerRadioRefresh());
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
