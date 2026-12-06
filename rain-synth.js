// =====================================================
// Canal de sonido: Lluvia Suave (Web Audio, sin conexión)
// =====================================================
(function () {
  // Evitar doble inicialización si el script se recarga o se ejecuta dos veces
  if (window.OndaRainInitialized) return;
  window.OndaRainInitialized = true;

  function waitForDeps() {
    if (typeof SYNTH_CHANNELS === "undefined" || typeof synthEngine === "undefined") {
      setTimeout(waitForDeps, 50);
      return;
    }
    init();
  }

  function init() {
    // 1. Agregar el canal de lluvia solo si no existe
    if (!SYNTH_CHANNELS.some((c) => c.id === "synth-rain")) {
      SYNTH_CHANNELS.push({
        id: "synth-rain",
        type: "rain",
        name: "Lluvia Suave",
        subtitle: "Sonido de lluvia relajante para dormir o estudiar",
        emoji: "🌧️",
        tags: ["lluvia", "naturaleza", "sueño", "relajante"],
        bpm: 60,
        wave: "sine",
        cutoff: 800,
        chords: []
      });
    }

    // 2. Extender synthEngine para soportar tipo "rain"
    const originalStart = synthEngine.start.bind(synthEngine);
    const originalStop = synthEngine.stop.bind(synthEngine);
    const originalSetVolume = synthEngine.setVolume.bind(synthEngine);

    let rainGainNode = null;

    synthEngine.start = function (channel) {
      if (channel && channel.type === "rain") {
        return this.playRain(channel);
      }
      return originalStart(channel);
    };

    synthEngine.setVolume = function (vol) {
      originalSetVolume(vol);
      // Si hay lluvia activa, actualizar su ganancia respetando el volumen general
      if (rainGainNode) {
        const muted = state?.muted ?? false;
        const base = state?.volume ?? 0.8;
        rainGainNode.gain.value = muted ? 0 : base * 0.7;
      }
    };

    function getRainVolume() {
      const muted = state?.muted ?? false;
      if (muted) return 0;
      const base = state?.volume ?? 0.8;
      return base * 0.7;
    }

    synthEngine.playRain = function (channel) {
      this.stop(); // detiene cualquier canal previo (incluida lluvia previa)
      this.ensureContext();
      this.activeChannel = channel;

      // Generar buffer de ruido blanco (2 segundos en bucle)
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.8; // amplitud alta para buen volumen
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 700;
      filter.Q.value = 1;

      rainGainNode = this.ctx.createGain();
      rainGainNode.gain.value = getRainVolume();

      // Modulación muy lenta para variar la intensidad de la lluvia
      const modOsc = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      modOsc.frequency.value = 0.3;
      modGain.gain.value = 0.05;
      modOsc.connect(modGain);
      modGain.connect(rainGainNode.gain);
      modOsc.start();

      // Conectar directo al destino del contexto para evitar la atenuación de masterGain (0.35)
      // y asegurar que la lluvia se escuche con buen volumen
      source.connect(filter);
      filter.connect(rainGainNode);
      rainGainNode.connect(this.ctx.destination);

      source.start();
      this.rainSource = source;
      this.rainModOsc = modOsc;
    };

    synthEngine.stop = function () {
      originalStop();
      if (this.rainSource) {
        try { this.rainSource.stop(); } catch (e) {}
        this.rainSource = null;
      }
      if (this.rainModOsc) {
        try { this.rainModOsc.stop(); } catch (e) {}
        this.rainModOsc = null;
      }
      rainGainNode = null;
    };

    // 3. Función para renderizar/actualizar la tarjeta de lluvia
    function renderRainCard() {
      const grid = document.getElementById("synth-tracks-grid");
      if (!grid) return;

      // Eliminar existente para evitar duplicados al re-renderizar
      const existing = document.getElementById("synth-rain-card");
      if (existing) existing.remove();

      const card = document.createElement("div");
      card.id = "synth-rain-card";
      card.className = "station-card";
      card.dataset.id = "synth-rain";
      card.innerHTML = `
        <div class="card-top">
          <div class="station-logo">🌧️</div>
          <div class="station-info">
            <div class="station-name">Lluvia Suave</div>
            <div class="station-location">Sonido relajante • Sin conexión</div>
          </div>
        </div>
        <div class="card-tags">
          <span class="tag">lluvia</span>
          <span class="tag">naturaleza</span>
          <span class="tag">dormir</span>
        </div>
        <div class="card-actions">
          <span class="play-pill">▶️ Reproducir</span>
          <button class="icon-btn" title="Agregar a favoritos" data-fav="synth-rain">❤️</button>
        </div>
      `;

      card.addEventListener("click", (e) => {
        if (e.target.closest('[data-fav]')) return;

        const cover = document.getElementById("player-cover");
        const title = document.getElementById("player-title");
        const subtitle = document.getElementById("player-subtitle");
        const liveBadge = document.getElementById("live-badge");

        if (cover) cover.innerHTML = "🌧️";
        if (title) title.textContent = "Lluvia Suave";
        if (subtitle) subtitle.textContent = "Sonido relajante sin conexión";
        if (liveBadge) liveBadge.classList.add("hidden");

        document.querySelectorAll(".station-card").forEach((c) => c.classList.remove("playing"));
        card.classList.add("playing");

        const rainChan = SYNTH_CHANNELS.find((c) => c.id === "synth-rain");
        if (rainChan) synthEngine.start(rainChan);

        state.currentItem = { id: "synth-rain", type: "synth", name: "Lluvia Suave" };
        state.isPlaying = true;
        if (typeof updatePlayerUI === "function") updatePlayerUI();
      });

      const favBtn = card.querySelector('[data-fav="synth-rain"]');
      if (favBtn) {
        favBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          e.preventDefault();
          const item = { id: "synth-rain", type: "synth", name: "Lluvia Suave" };
          if (typeof toggleFavorite === "function") {
            toggleFavorite(item);
          } else {
            if (!state.favorites) state.favorites = [];
            const exists = state.favorites.some((f) => f.id === item.id);
            if (exists) {
              state.favorites = state.favorites.filter((f) => f.id !== item.id);
              favBtn.textContent = "🤍";
            } else {
              state.favorites.push(item);
              favBtn.textContent = "❤️";
            }
            if (typeof saveJSON === "function") saveJSON("ondalocal_favorites", state.favorites);
            if (typeof updateFavBadge === "function") updateFavBadge();
          }
        });
      }

      grid.appendChild(card);
    }

    // 4. Asegurar que renderSynthChannels incluya la lluvia
    if (typeof renderSynthChannels === "function") {
      const originalRender = renderSynthChannels;
      renderSynthChannels = function () {
        originalRender();
        renderRainCard();
      };
    }

    // 5. Renderizar inmediatamente y con pequeño delay por si el DOM aún no está listo
    renderRainCard();
    setTimeout(renderRainCard, 100);
  }

  waitForDeps();
})();
