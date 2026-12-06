// =====================================================
// Canal de sonido: Lluvia Suave (Web Audio, sin conexión)
// =====================================================
(function () {
  function initRain() {
    if (typeof SYNTH_CHANNELS === "undefined" || typeof synthEngine === "undefined") {
      setTimeout(initRain, 50);
      return;
    }

    // 1. Registrar el canal de lluvia en la lista de canales sintéticos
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

    // 2. Extender synthEngine para soportar tipo "rain" (ruido blanco filtrado)
    const originalStart = synthEngine.start.bind(synthEngine);
    const originalStop = synthEngine.stop.bind(synthEngine);

    synthEngine.start = function (channel) {
      if (channel && channel.type === "rain") {
        this.playRain(channel);
        return;
      }
      originalStart(channel);
    };

    synthEngine.playRain = function (channel) {
      this.stop();
      this.ensureContext();
      this.activeChannel = channel;

      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 700;
      filter.Q.value = 1;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.14;

      // Modulación muy lenta para variar la intensidad de la lluvia
      const modOsc = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      modOsc.frequency.value = 0.25;
      modGain.gain.value = 0.04;
      modOsc.connect(modGain);
      modGain.connect(gain.gain);
      modOsc.start();

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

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
    };

    // 3. Insertar tarjeta visual en la sección de sonidos relajantes
    function renderRainCard() {
      const grid = document.getElementById("synth-tracks-grid");
      if (!grid || document.getElementById("synth-rain-card")) return;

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
        // Si se hizo clic en el botón de favorito, no reproducir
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
        synthEngine.start(rainChan);

        state.currentItem = { id: "synth-rain", type: "synth", name: "Lluvia Suave" };
        state.isPlaying = true;
        if (typeof updatePlayerUI === "function") updatePlayerUI();
      });

      // Botón favorito de la tarjeta de lluvia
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

    // 4. Asegurar que renderSynthChannels incluya la tarjeta de lluvia en futuras llamadas
    if (typeof renderSynthChannels === "function") {
      const originalRender = renderSynthChannels;
      renderSynthChannels = function () {
        originalRender();
        renderRainCard();
      };
    }

    // 5. Renderizar la tarjeta inmediatamente (cubre el caso si init() ya se ejecutó antes de este script)
    setTimeout(renderRainCard, 0);
  }

  initRain();
})();
