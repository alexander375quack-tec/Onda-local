// =====================================================
// OndaLocal — Música y Estaciones de Radio Regionales
// =====================================================

const RADIO_API_MIRRORS = [
  "https://de1.api.radio-browser.info/json",
  "https://fr1.api.radio-browser.info/json",
  "https://at1.api.radio-browser.info/json"
];

const COUNTRY_NAMES = {
  MX: "México",
  ES: "España",
  AR: "Argentina",
  CO: "Colombia",
  CL: "Chile",
  PE: "Perú",
  VE: "Venezuela",
  EC: "Ecuador",
  UY: "Uruguay",
  CR: "Costa Rica",
  DO: "Rep. Dominicana",
  US: "Estados Unidos",
  BR: "Brasil",
  FR: "Francia",
  GB: "Reino Unido",
  JP: "Japón",
  GLOBAL: "Todo el mundo"
};

// Emisoras de respaldo si la API no está disponible o sin conexión parcial
const FALLBACK_STATIONS = [
  {
    id: "fb-somafm-groovesalad",
    type: "radio",
    name: "SomaFM Groove Salad",
    country: "Estados Unidos",
    countrycode: "US",
    state: "San Francisco",
    tags: "ambient,chillout,electronic",
    url: "https://ice2.somafm.com/groovesalad-128-mp3",
    favicon: ""
  },
  {
    id: "fb-somafm-lush",
    type: "radio",
    name: "SomaFM Lush",
    country: "Estados Unidos",
    countrycode: "US",
    state: "San Francisco",
    tags: "chillout,electronic,vocal",
    url: "https://ice2.somafm.com/lush-128-mp3",
    favicon: ""
  },
  {
    id: "fb-somafm-dronezone",
    type: "radio",
    name: "SomaFM Drone Zone",
    country: "Estados Unidos",
    countrycode: "US",
    state: "California",
    tags: "ambient,space,chillout",
    url: "https://ice2.somafm.com/dronezone-128-mp3",
    favicon: ""
  },
  {
    id: "fb-fip",
    type: "radio",
    name: "FIP Radio France",
    country: "Francia",
    countrycode: "FR",
    state: "París",
    tags: "eclectic,jazz,world,rock",
    url: "https://icecast.radiofrance.fr/fip-midfi.mp3",
    favicon: ""
  },
  {
    id: "fb-fip-jazz",
    type: "radio",
    name: "FIP Jazz",
    country: "Francia",
    countrycode: "FR",
    state: "París",
    tags: "jazz,soul",
    url: "https://icecast.radiofrance.fr/fipjazz-midfi.mp3",
    favicon: ""
  },
  {
    id: "fb-francemusique",
    type: "radio",
    name: "France Musique",
    country: "Francia",
    countrycode: "FR",
    state: "París",
    tags: "classical",
    url: "https://icecast.radiofrance.fr/francemusique-midfi.mp3",
    favicon: ""
  }
];

// Canales musicales generados en tiempo real con Web Audio API
const SYNTH_CHANNELS = [
  {
    id: "synth-lofi",
    type: "synth",
    name: "Lo-Fi Nocturno",
    subtitle: "Acordes cálidos y melodía suave",
    emoji: "🌙",
    tags: ["lo-fi", "estudio", "relajante"],
    bpm: 72,
    wave: "triangle",
    cutoff: 820,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 349.23], // Fmaj7
      [196.0, 246.94, 293.66, 349.23]  // G7
    ]
  },
  {
    id: "synth-space",
    type: "synth",
    name: "Ambient Espacial",
    subtitle: "Atmósferas profundas y envolventes",
    emoji: "🪐",
    tags: ["ambient", "espacial", "concentración"],
    bpm: 52,
    wave: "sine",
    cutoff: 600,
    chords: [
      [146.83, 220.0, 293.66, 369.99], // Dmaj
      [164.81, 246.94, 329.63, 392.0], // Em
      [123.47, 185.0, 246.94, 293.66], // Bm
      [196.0, 293.66, 392.0, 440.0]    // Gsus2
    ]
  },
  {
    id: "synth-breeze",
    type: "synth",
    name: "Brisa Acústica",
    subtitle: "Armonías luminosas de tarde",
    emoji: "🍃",
    tags: ["chill", "acústico", "calma"],
    bpm: 84,
    wave: "sine",
    cutoff: 1100,
    chords: [
      [293.66, 369.99, 440.0, 554.37], // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 392.0]   // A7
    ]
  },
  {
    id: "synth-retro",
    type: "synth",
    name: "Synthwave Suave",
    subtitle: "Pulsos retro de neón",
    emoji: "🌆",
    tags: ["synthwave", "retro", "electrónica"],
    bpm: 96,
    wave: "sawtooth",
    cutoff: 720,
    chords: [
      [130.81, 196.0, 261.63, 311.13], // Cm
      [103.83, 155.56, 207.65, 261.63], // Ab
      [116.54, 174.61, 233.08, 293.66], // Bb
      [98.0, 146.83, 196.0, 233.08]    // Gm
    ]
  }
];

// Estado de la aplicación
const state = {
  view: "radio",
  country: localStorage.getItem("ondalocal_country") || "MX",
  stations: [],
  localTracks: [],
  favorites: loadJSON("ondalocal_favorites", []),
  history: loadJSON("ondalocal_history", []),
  currentItem: null,
  currentQueue: [],
  queueIndex: -1,
  isPlaying: false,
  shuffle: false,
  repeat: false,
  volume: Number(localStorage.getItem("ondalocal_volume") || 0.8),
  muted: false,
  searchQuery: "",
  timerEndAt: null,
  timerInterval: null
};

// Motor Web Audio para canales ambientales
const synthEngine = {
  ctx: null,
  masterGain: null,
  filter: null,
  loopId: null,
  step: 0,
  activeChannel: null,

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 850;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = state.muted ? 0 : state.volume * 0.35;

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  },

  start(channel) {
    this.stop();
    this.ensureContext();
    this.activeChannel = channel;
    this.filter.frequency.value = channel.cutoff || 850;
    this.step = 0;

    const beatMs = (60 / channel.bpm) * 1000;
    const playStep = () => {
      if (!this.activeChannel) return;
      const chordIndex = Math.floor(this.step / 4) % channel.chords.length;
      const chord = channel.chords[chordIndex];

      if (this.step % 4 === 0) {
        // Acorde pad
        chord.forEach((freq) => {
          this.playNote(freq, channel.wave, (beatMs * 3.8) / 1000, 0.08);
        });
      }

      // Nota melódica suave
      const melodyFreq = chord[(this.step * 2) % chord.length] * (this.step % 3 === 0 ? 2 : 1);
      this.playNote(melodyFreq, "sine", (beatMs * 0.9) / 1000, 0.06);

      this.step++;
    };

    playStep();
    this.loopId = setInterval(playStep, beatMs);
  },

  playNote(freq, type, duration, peakGain) {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.filter);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  },

  setVolume(vol) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(vol * 0.35, this.ctx.currentTime, 0.05);
    }
  },

  stop() {
    if (this.loopId) {
      clearInterval(this.loopId);
      this.loopId = null;
    }
    this.activeChannel = null;
  }
};

// Elementos del DOM
const els = {
  audio: document.getElementById("audio-element"),
  navItems: document.querySelectorAll(".nav-item"),
  views: document.querySelectorAll(".view"),
  favCount: document.getElementById("fav-count"),
  quickRegions: document.getElementById("quick-regions"),
  countrySelect: document.getElementById("country-select"),
  stateInput: document.getElementById("state-input"),
  tagSelect: document.getElementById("tag-select"),
  refreshRadioBtn: document.getElementById("refresh-radio-btn"),
  detectRegionBtn: document.getElementById("detect-region-btn"),
  radioSubtitle: document.getElementById("radio-subtitle"),
  radioStatus: document.getElementById("radio-status"),
  radioGrid: document.getElementById("radio-grid"),
  searchInput: document.getElementById("search-input"),
  clearSearch: document.getElementById("clear-search"),
  localFilesInput: document.getElementById("local-files-input"),
  dropZone: document.getElementById("drop-zone"),
  localTracksList: document.getElementById("local-tracks-list"),
  synthTracksGrid: document.getElementById("synth-tracks-grid"),
  favoritesGrid: document.getElementById("favorites-grid"),
  historyGrid: document.getElementById("history-grid"),
  clearHistoryBtn: document.getElementById("clear-history-btn"),
  sleepTimer: document.getElementById("sleep-timer"),
  timerStatus: document.getElementById("timer-status"),

  // Reproductor
  playerCover: document.getElementById("player-cover"),
  playerTitle: document.getElementById("player-title"),
  playerSubtitle: document.getElementById("player-subtitle"),
  liveBadge: document.getElementById("live-badge"),
  playerFavBtn: document.getElementById("player-fav-btn"),
  playPauseBtn: document.getElementById("play-pause-btn"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  shuffleBtn: document.getElementById("shuffle-btn"),
  repeatBtn: document.getElementById("repeat-btn"),
  seekBar: document.getElementById("seek-bar"),
  currentTime: document.getElementById("current-time"),
  durationTime: document.getElementById("duration-time"),
  volumeBar: document.getElementById("volume-bar"),
  muteBtn: document.getElementById("mute-btn"),
  equalizer: document.getElementById("equalizer")
};

// Utilidades
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignorar errores de cuota
  }
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function escapeHTML(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isFavorite(id) {
  return state.favorites.some((item) => item.id === id);
}

function setBanner(message, isError = false) {
  if (!message) {
    els.radioStatus.classList.add("hidden");
    els.radioStatus.textContent = "";
    els.radioStatus.classList.remove("error");
    return;
  }
  els.radioStatus.textContent = message;
  els.radioStatus.classList.toggle("error", isError);
  els.radioStatus.classList.remove("hidden");
}

// Inicialización
function init() {
  els.countrySelect.value = state.country;
  els.volumeBar.value = state.volume;
  els.audio.volume = state.volume;

  bindEvents();
  updateQuickRegionChips();
  renderSynthChannels();
  renderFavorites();
  renderHistory();
  updateFavBadge();
  fetchRegionalStations();
}

function bindEvents() {
  // Navegación
  els.navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // Región rápida
  els.quickRegions.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    state.country = chip.dataset.country;
    els.countrySelect.value = state.country;
    localStorage.setItem("ondalocal_country", state.country);
    updateQuickRegionChips();
    switchView("radio");
    fetchRegionalStations();
  });

  // Filtros de radio
  els.countrySelect.addEventListener("change", () => {
    state.country = els.countrySelect.value;
    localStorage.setItem("ondalocal_country", state.country);
    updateQuickRegionChips();
    fetchRegionalStations();
  });

  els.tagSelect.addEventListener("change", () => fetchRegionalStations());
  els.refreshRadioBtn.addEventListener("click", () => fetchRegionalStations());
  els.stateInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") fetchRegionalStations();
  });

  // Detectar región
  els.detectRegionBtn.addEventListener("click", detectUserRegion);

  // Búsqueda
  els.searchInput.addEventListener("input", () => {
    state.searchQuery = els.searchInput.value.trim();
    els.clearSearch.classList.toggle("hidden", !state.searchQuery);
    applySearchFilter();
  });

  els.searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && state.view === "radio") {
      fetchRegionalStations();
    }
  });

  els.clearSearch.addEventListener("click", () => {
    els.searchInput.value = "";
    state.searchQuery = "";
    els.clearSearch.classList.add("hidden");
    applySearchFilter();
    if (state.view === "radio") fetchRegionalStations();
  });

  // Archivos locales y drag-and-drop
  els.localFilesInput.addEventListener("change", (e) => {
    addLocalFiles(e.target.files);
    e.target.value = "";
  });

  els.dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.dropZone.classList.add("dragover");
  });

  els.dropZone.addEventListener("dragleave", () => {
    els.dropZone.classList.remove("dragover");
  });

  els.dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.dropZone.classList.remove("dragover");
    addLocalFiles(e.dataTransfer.files);
  });

  // Historial
  els.clearHistoryBtn.addEventListener("click", () => {
    state.history = [];
    saveJSON("ondalocal_history", state.history);
    renderHistory();
  });

  // Temporizador
  els.sleepTimer.addEventListener("change", () => {
    const mins = Number(els.sleepTimer.value);
    configureSleepTimer(mins);
  });

  // Controles de reproducción
  els.playPauseBtn.addEventListener("click", togglePlayPause);
  els.prevBtn.addEventListener("click", playPrev);
  els.nextBtn.addEventListener("click", playNext);

  els.shuffleBtn.addEventListener("click", () => {
    state.shuffle = !state.shuffle;
    els.shuffleBtn.classList.toggle("active", state.shuffle);
  });

  els.repeatBtn.addEventListener("click", () => {
    state.repeat = !state.repeat;
    els.repeatBtn.classList.toggle("active", state.repeat);
  });

  els.playerFavBtn.addEventListener("click", () => {
    if (state.currentItem) toggleFavorite(state.currentItem);
  });

  els.seekBar.addEventListener("input", () => {
    if (els.audio.duration && Number.isFinite(els.audio.duration)) {
      const pct = Number(els.seekBar.value) / 100;
      els.audio.currentTime = pct * els.audio.duration;
    }
  });

  els.volumeBar.addEventListener("input", () => {
    state.volume = Number(els.volumeBar.value);
    state.muted = state.volume === 0;
    localStorage.setItem("ondalocal_volume", String(state.volume));
    applyVolume();
  });

  els.muteBtn.addEventListener("click", () => {
    state.muted = !state.muted;
    applyVolume();
  });

  // Eventos del elemento <audio>
  els.audio.addEventListener("playing", () => {
    state.isPlaying = true;
    updatePlayerUI();
    setBanner("");
  });

  els.audio.addEventListener("pause", () => {
    if (state.currentItem?.type !== "synth") {
      state.isPlaying = false;
      updatePlayerUI();
    }
  });

  els.audio.addEventListener("waiting", () => {
    if (state.currentItem?.type === "radio") {
      els.playerSubtitle.textContent = "Conectando con la emisora...";
    }
  });

  els.audio.addEventListener("timeupdate", () => {
    if (state.currentItem?.type === "local" && Number.isFinite(els.audio.duration)) {
      const pct = (els.audio.currentTime / els.audio.duration) * 100;
      els.seekBar.value = String(pct || 0);
      els.currentTime.textContent = formatTime(els.audio.currentTime);
      els.durationTime.textContent = formatTime(els.audio.duration);
    }
  });

  els.audio.addEventListener("ended", () => {
    if (state.repeat) {
      els.audio.currentTime = 0;
      els.audio.play().catch(() => {});
    } else {
      playNext();
    }
  });

  els.audio.addEventListener("error", () => {
    if (!state.currentItem || state.currentItem.type === "synth") return;
    state.isPlaying = false;
    updatePlayerUI();
    els.playerSubtitle.textContent = "No se pudo reproducir esta transmisión";
    setBanner(
      `La emisora "${state.currentItem.name}" no respondió o bloqueó la conexión. Prueba otra estación.`,
      true
    );
  });
}

function switchView(viewName) {
  state.view = viewName;
  els.navItems.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });
  els.views.forEach((view) => {
    view.classList.toggle("active", view.id === `view-${viewName}`);
  });
}

function updateQuickRegionChips() {
  els.quickRegions.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.country === state.country);
  });
  const countryLabel = COUNTRY_NAMES[state.country] || state.country;
  els.radioSubtitle.textContent =
    state.country === "GLOBAL"
      ? "Emisoras populares de todo el mundo en vivo"
      : `Emisoras en vivo de ${countryLabel} — filtra por ciudad, estado o género`;
}

function detectUserRegion() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const lang = navigator.language || "";
  const tzMap = {
    "America/Mexico_City": "MX",
    "America/Monterrey": "MX",
    "America/Tijuana": "MX",
    "America/Cancun": "MX",
    "Europe/Madrid": "ES",
    "Atlantic/Canary": "ES",
    "America/Argentina/Buenos_Aires": "AR",
    "America/Bogota": "CO",
    "America/Santiago": "CL",
    "America/Lima": "PE",
    "America/Caracas": "VE",
    "America/Guayaquil": "EC",
    "America/Montevideo": "UY",
    "America/Costa_Rica": "CR",
    "America/Santo_Domingo": "DO",
    "America/Sao_Paulo": "BR",
    "Europe/Paris": "FR",
    "Europe/London": "GB",
    "Asia/Tokyo": "JP"
  };

  let detected = tzMap[tz];
  if (!detected && lang.includes("-")) {
    const code = lang.split("-")[1].toUpperCase();
    if (COUNTRY_NAMES[code]) detected = code;
  }
  if (!detected) detected = "MX";

  state.country = detected;
  els.countrySelect.value = detected;
  localStorage.setItem("ondalocal_country", detected);
  updateQuickRegionChips();
  switchView("radio");
  fetchRegionalStations();
  setBanner(`Región detectada: ${COUNTRY_NAMES[detected] || detected} (${tz || lang})`);
}

// Consulta a Radio Browser API
async function fetchRegionalStations() {
  const country = els.countrySelect.value;
  const stateFilter = els.stateInput.value.trim();
  const tagFilter = els.tagSelect.value;
  const nameFilter = state.searchQuery;

  setBanner("Buscando estaciones de radio de tu región...");
  els.radioGrid.innerHTML = `<div class="empty-state">Cargando emisoras...</div>`;

  const params = new URLSearchParams({
    hidebroken: "true",
    order: "clickcount",
    reverse: "true",
    limit: "48"
  });

  if (country && country !== "GLOBAL") params.set("countrycode", country);
  if (stateFilter) params.set("state", stateFilter);
  if (tagFilter) params.set("tag", tagFilter);
  if (nameFilter) params.set("name", nameFilter);

  let fetched = null;

  for (const baseUrl of RADIO_API_MIRRORS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`${baseUrl}/stations/search?${params.toString()}`, {
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data)) {
        fetched = data;
        break;
      }
    } catch {
      // Probar siguiente espejo
    }
  }

  if (fetched && fetched.length > 0) {
    const mapped = fetched
      .filter((s) => s.url_resolved || s.url)
      .map((s) => ({
        id: s.stationuuid,
        type: "radio",
        name: s.name?.trim() || "Emisora sin nombre",
        country: s.country || COUNTRY_NAMES[s.countrycode] || "",
        countrycode: s.countrycode || country,
        state: s.state || "",
        tags: s.tags || "",
        bitrate: s.bitrate || 0,
        url: s.url_resolved || s.url,
        favicon: s.favicon || ""
      }));

    // Priorizar transmisiones HTTPS para máxima compatibilidad en navegadores
    mapped.sort((a, b) => {
      const aHttps = a.url.startsWith("https://") ? 1 : 0;
      const bHttps = b.url.startsWith("https://") ? 1 : 0;
      return bHttps - aHttps;
    });

    state.stations = mapped;
    setBanner("");
    renderRadioGrid(mapped);
  } else if (fetched && fetched.length === 0) {
    state.stations = [];
    setBanner("No se encontraron emisoras con esos filtros. Intenta ampliar tu búsqueda.");
    els.radioGrid.innerHTML = `<div class="empty-state">Sin resultados para esta combinación de región y filtros.</div>`;
  } else {
    state.stations = FALLBACK_STATIONS;
    setBanner(
      "No se pudo conectar con el directorio global de radios. Mostrando emisoras de respaldo.",
      true
    );
    renderRadioGrid(FALLBACK_STATIONS);
  }
}

function renderRadioGrid(list) {
  if (!list.length) {
    els.radioGrid.innerHTML = `<div class="empty-state">No hay emisoras para mostrar.</div>`;
    return;
  }

  els.radioGrid.innerHTML = list
    .map((station) => createCardHTML(station))
    .join("");

  bindCardEvents(els.radioGrid, list);
}

function createCardHTML(item) {
  const isCurrent = state.currentItem?.id === item.id;
  const playingClass = isCurrent && state.isPlaying ? "playing" : "";
  const fav = isFavorite(item.id);
  const locationParts = [item.state, item.country].filter(Boolean).join(" • ") || item.subtitle || "En vivo";
  const tagsList = Array.isArray(item.tags)
    ? item.tags.slice(0, 3)
    : String(item.tags || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 3);

  const logoHTML = item.favicon
    ? `<img src="${escapeHTML(item.favicon)}" alt="" loading="lazy" onerror="this.remove()" />`
    : `<span>${item.emoji || (item.type === "synth" ? "🎹" : "📻")}</span>`;

  return `
    <article class="station-card ${playingClass}" data-id="${escapeHTML(item.id)}">
      <div class="card-top">
        <div class="station-logo">${logoHTML}</div>
        <div class="station-info">
          <div class="station-name" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</div>
          <div class="station-location" title="${escapeHTML(locationParts)}">${escapeHTML(locationParts)}</div>
        </div>
      </div>

      <div class="card-tags">
        ${tagsList.map((t) => `<span class="tag">${escapeHTML(t)}</span>`).join("")}
        ${item.bitrate ? `<span class="tag">${item.bitrate} kbps</span>` : ""}
      </div>

      <div class="card-actions">
        <span class="play-pill">${isCurrent && state.isPlaying ? "⏸ Sonando" : "▶ Escuchar"}</span>
        <button class="icon-btn fav-card-btn" data-fav-id="${escapeHTML(item.id)}" title="Favorito">
          ${fav ? "❤️" : "🤍"}
        </button>
      </div>
    </article>
  `;
}

function bindCardEvents(container, list) {
  container.querySelectorAll(".station-card").forEach((card) => {
    card.addEventListener("click", (e) => {
      const favBtn = e.target.closest(".fav-card-btn");
      const id = card.dataset.id;
      const item = list.find((x) => x.id === id);
      if (!item) return;

      if (favBtn) {
        e.stopPropagation();
        toggleFavorite(item);
        return;
      }

      if (state.currentItem?.id === item.id) {
        togglePlayPause();
      } else {
        playItem(item, list);
      }
    });
  });
}

// Música local y canales ambientales
function addLocalFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name));
  if (!files.length) return;

  files.forEach((file) => {
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, "");
    state.localTracks.push({
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: "local",
      name: cleanName,
      subtitle: `Archivo local • ${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      url,
      emoji: "🎵"
    });
  });

  renderLocalTracks();
}

function renderLocalTracks() {
  const q = state.searchQuery.toLowerCase();
  const tracks = q
    ? state.localTracks.filter((t) => t.name.toLowerCase().includes(q))
    : state.localTracks;

  if (!tracks.length) {
    els.localTracksList.innerHTML = `<div class="empty-state">Aún no has agregado archivos de audio locales.</div>`;
    return;
  }

  els.localTracksList.innerHTML = tracks
    .map((track, idx) => {
      const active = state.currentItem?.id === track.id && state.isPlaying ? "playing" : "";
      return `
        <div class="track-row ${active}" data-id="${escapeHTML(track.id)}">
          <div class="track-index">${active ? "🔊" : idx + 1}</div>
          <div class="track-row-info">
            <div class="track-row-title">${escapeHTML(track.name)}</div>
            <div class="track-row-sub">${escapeHTML(track.subtitle)}</div>
          </div>
          <span class="play-pill">${active ? "Sonando" : "Reproducir"}</span>
        </div>
      `;
    })
    .join("");

  els.localTracksList.querySelectorAll(".track-row").forEach((row) => {
    row.addEventListener("click", () => {
      const track = state.localTracks.find((t) => t.id === row.dataset.id);
      if (!track) return;
      if (state.currentItem?.id === track.id) {
        togglePlayPause();
      } else {
        playItem(track, state.localTracks);
      }
    });
  });
}

function renderSynthChannels() {
  const q = state.searchQuery.toLowerCase();
  const list = q
    ? SYNTH_CHANNELS.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.subtitle.toLowerCase().includes(q) ||
          c.tags.some((t) => t.includes(q))
      )
    : SYNTH_CHANNELS;

  els.synthTracksGrid.innerHTML = list.map((c) => createCardHTML(c)).join("");
  bindCardEvents(els.synthTracksGrid, list);
}

// Reproducción central
function playItem(item, queue = []) {
  // Detener motores previos
  synthEngine.stop();
  els.audio.pause();

  state.currentItem = item;
  state.currentQueue = queue.length ? queue : [item];
  state.queueIndex = state.currentQueue.findIndex((x) => x.id === item.id);

  if (item.type === "synth") {
    els.audio.removeAttribute("src");
    els.seekBar.disabled = true;
    els.seekBar.value = "0";
    els.currentTime.textContent = "∞";
    els.durationTime.textContent = "EN VIVO";
    synthEngine.start(item);
    synthEngine.setVolume(state.muted ? 0 : state.volume);
    state.isPlaying = true;
    setBanner("");
  } else if (item.type === "local") {
    els.seekBar.disabled = false;
    els.currentTime.textContent = "0:00";
    els.durationTime.textContent = "--:--";
    els.audio.src = item.url;
    els.audio.play().catch(() => {});
    state.isPlaying = true;
  } else {
    // Radio en vivo
    els.seekBar.disabled = true;
    els.seekBar.value = "0";
    els.currentTime.textContent = "EN VIVO";
    els.durationTime.textContent = "∞";
    els.audio.src = item.url;
    els.audio.play().catch(() => {});
    state.isPlaying = true;
  }

  addToHistory(item);
  updatePlayerUI();
  refreshAllGrids();
}

function togglePlayPause() {
  if (!state.currentItem) return;

  if (state.currentItem.type === "synth") {
    if (state.isPlaying) {
      synthEngine.stop();
      state.isPlaying = false;
    } else {
      synthEngine.start(state.currentItem);
      synthEngine.setVolume(state.muted ? 0 : state.volume);
      state.isPlaying = true;
    }
    updatePlayerUI();
    refreshAllGrids();
    return;
  }

  if (els.audio.paused) {
    els.audio.play().catch(() => {});
    state.isPlaying = true;
  } else {
    els.audio.pause();
    state.isPlaying = false;
  }
  updatePlayerUI();
  refreshAllGrids();
}

function playNext() {
  if (!state.currentQueue.length) return;
  let nextIdx;
  if (state.shuffle && state.currentQueue.length > 1) {
    do {
      nextIdx = Math.floor(Math.random() * state.currentQueue.length);
    } while (nextIdx === state.queueIndex);
  } else {
    nextIdx = (state.queueIndex + 1) % state.currentQueue.length;
  }
  playItem(state.currentQueue[nextIdx], state.currentQueue);
}

function playPrev() {
  if (!state.currentQueue.length) return;
  const prevIdx =
    (state.queueIndex - 1 + state.currentQueue.length) % state.currentQueue.length;
  playItem(state.currentQueue[prevIdx], state.currentQueue);
}

function applyVolume() {
  const effectiveVol = state.muted ? 0 : state.volume;
  els.audio.volume = effectiveVol;
  synthEngine.setVolume(effectiveVol);
  els.muteBtn.textContent = effectiveVol === 0 ? "🔇" : effectiveVol < 0.45 ? "🔉" : "🔊";
}

function updatePlayerUI() {
  const item = state.currentItem;
  if (!item) return;

  els.playerTitle.textContent = item.name;
  els.playerSubtitle.textContent =
    item.type === "radio"
      ? [item.state, item.country].filter(Boolean).join(" • ") || "Radio en vivo"
      : item.subtitle || "Música";

  els.liveBadge.classList.toggle("hidden", item.type === "local");
  els.playPauseBtn.textContent = state.isPlaying ? "⏸️" : "▶️";
  els.equalizer.classList.toggle("active", state.isPlaying);

  if (item.favicon) {
    els.playerCover.innerHTML = `<img src="${escapeHTML(item.favicon)}" alt="" onerror="this.parentElement.innerHTML='<span>📻</span>'" />`;
  } else {
    els.playerCover.innerHTML = `<span>${item.emoji || (item.type === "synth" ? "🎹" : item.type === "local" ? "🎵" : "📻")}</span>`;
  }

  // Favoritos (no persistir archivos locales temporales)
  if (item.type === "local") {
    els.playerFavBtn.disabled = true;
    els.playerFavBtn.textContent = "🤍";
  } else {
    els.playerFavBtn.disabled = false;
    els.playerFavBtn.textContent = isFavorite(item.id) ? "❤️" : "🤍";
  }
}

// Favoritos e historial
function toggleFavorite(item) {
  if (item.type === "local") return;
  const idx = state.favorites.findIndex((f) => f.id === item.id);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
  } else {
    state.favorites.unshift(item);
  }
  saveJSON("ondalocal_favorites", state.favorites);
  updateFavBadge();
  updatePlayerUI();
  refreshAllGrids();
}

function updateFavBadge() {
  els.favCount.textContent = String(state.favorites.length);
}

function renderFavorites() {
  const q = state.searchQuery.toLowerCase();
  const list = q
    ? state.favorites.filter((f) => f.name.toLowerCase().includes(q))
    : state.favorites;

  if (!list.length) {
    els.favoritesGrid.innerHTML = `<div class="empty-state">No tienes favoritos guardados aún. Pulsa ❤️ en cualquier emisora o canal musical.</div>`;
    return;
  }
  els.favoritesGrid.innerHTML = list.map((item) => createCardHTML(item)).join("");
  bindCardEvents(els.favoritesGrid, list);
}

function addToHistory(item) {
  if (item.type === "local") return;
  state.history = [item, ...state.history.filter((h) => h.id !== item.id)].slice(0, 24);
  saveJSON("ondalocal_history", state.history);
  renderHistory();
}

function renderHistory() {
  const q = state.searchQuery.toLowerCase();
  const list = q
    ? state.history.filter((h) => h.name.toLowerCase().includes(q))
    : state.history;

  if (!list.length) {
    els.historyGrid.innerHTML = `<div class="empty-state">Tu historial de reproducción está vacío.</div>`;
    return;
  }
  els.historyGrid.innerHTML = list.map((item) => createCardHTML(item)).join("");
  bindCardEvents(els.historyGrid, list);
}

function applySearchFilter() {
  const q = state.searchQuery.toLowerCase();
  if (state.view === "radio") {
    const filtered = q
      ? state.stations.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            (s.state || "").toLowerCase().includes(q) ||
            (s.tags || "").toLowerCase().includes(q)
        )
      : state.stations;
    renderRadioGrid(filtered);
  }
  renderLocalTracks();
  renderSynthChannels();
  renderFavorites();
  renderHistory();
}

function refreshAllGrids() {
  applySearchFilter();
}

// Temporizador de apagado
function configureSleepTimer(minutes) {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }

  if (!minutes) {
    state.timerEndAt = null;
    els.timerStatus.textContent = "";
    return;
  }

  state.timerEndAt = Date.now() + minutes * 60 * 1000;
  const tick = () => {
    const remaining = Math.max(0, state.timerEndAt - Date.now());
    if (remaining <= 0) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
      els.sleepTimer.value = "0";
      els.timerStatus.textContent = "Reproducción detenida por temporizador";
      if (state.isPlaying) togglePlayPause();
      return;
    }
    const totalSec = Math.ceil(remaining / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    els.timerStatus.textContent = `Se apagará en ${m}:${s < 10 ? "0" : ""}${s}`;
  };

  tick();
  state.timerInterval = setInterval(tick, 1000);
}

// Iniciar app
init();
