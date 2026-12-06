// =====================================================
// Estabilidad y recuperación automática de estaciones
// =====================================================
(function () {
  const audio = document.getElementById("audio-element");
  const playerSubtitle = document.getElementById("player-subtitle");
  const playPauseBtn = document.getElementById("play-pause-btn");
  const nextBtn = document.getElementById("next-btn");
  const radioStatus = document.getElementById("radio-status");
  const radioGrid = document.getElementById("radio-grid");

  const failedStationIds = new Set();
  const MAX_RETRIES = 2;
  let retryCount = 0;
  let lastAttemptedSrc = "";
  let stallTimer = null;
  let retryTimer = null;
  let expectingRadioPlay = false;
  let droppedOffline = false;

  // Evalúa si un stream es compatible con <audio> del navegador actual
  function getStreamCompatibility(station) {
    const rawUrl = (station.url_resolved || station.url || "").trim();
    const lower = rawUrl.toLowerCase();

    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      return { playable: false, score: -100, reason: "protocolo" };
    }

    // Archivos de lista de reproducción que <audio> no reproduce directamente
    if (/\.(pls|asx|ram|wax|wvx)(\?|$)/i.test(lower)) {
      return { playable: false, score: -100, reason: "playlist" };
    }

    // HLS (.m3u8) solo es nativo en Safari/iOS y algunos navegadores móviles
    const isHls = Number(station.hls) === 1 || /\.m3u8(\?|$)/i.test(lower);
    const supportsNativeHls =
      Boolean(audio?.canPlayType("application/vnd.apple.mpegurl")) ||
      Boolean(audio?.canPlayType("application/x-mpegURL"));

    if (isHls && !supportsNativeHls) {
      return { playable: false, score: -50, reason: "hls-unsupported" };
    }

    const isHttpsPage = window.location.protocol === "https:";
    const isHttpsStream = lower.startsWith("https://");

    let score = 0;
    if (isHttpsPage) {
      score += isHttpsStream ? 40 : -25;
    } else if (isHttpsStream) {
      score += 10;
    }

    const codec = (station.codec || "").toUpperCase();
    if (codec.includes("MP3") || codec.includes("AAC")) score += 15;
    else if (codec.includes("OGG")) score += 8;

    const bitrate = Number(station.bitrate || 0);
    if (bitrate >= 96 && bitrate <= 320) score += 8;
    else if (bitrate > 0 && bitrate < 48) score -= 5;

    if (Number(station.lastcheckok) === 1) score += 15;
    if (failedStationIds.has(station.id || station.stationuuid)) score -= 80;

    return { playable: true, score, isHttpsStream };
  }

  window.OndaStability = {
    getStreamCompatibility,
    isFailed(id) {
      return failedStationIds.has(id);
    },
    markFailed(id) {
      if (id) failedStationIds.add(id);
    }
  };

  function clearWatchdogs() {
    clearTimeout(stallTimer);
    clearTimeout(retryTimer);
    stallTimer = null;
    retryTimer = null;
  }

  function isRadioActive() {
    if (!audio) return false;
    const liveBadge = document.getElementById("live-badge");
    return Boolean(audio.src) && liveBadge && !liveBadge.classList.contains("hidden");
  }

  function showSkipSuggestion(stationName) {
    if (!radioStatus) return;
    radioStatus.classList.remove("hidden");
    radioStatus.classList.add("error");
    radioStatus.innerHTML = "";

    const msg = document.createElement("span");
    msg.textContent = `La emisora "${stationName || "actual"}" no está disponible en este momento. `;

    const skipBtn = document.createElement("button");
    skipBtn.type = "button";
    skipBtn.className = "status-action-btn";
    skipBtn.textContent = "⏭️ Probar otra emisora";
    skipBtn.addEventListener("click", () => {
      nextBtn?.click();
    });

    radioStatus.appendChild(msg);
    radioStatus.appendChild(skipBtn);
  }

  function markActiveCardFailed() {
    const activeCard = radioGrid?.querySelector(".station-card.playing");
    if (activeCard) {
      activeCard.classList.add("stream-failed");
      const id = activeCard.dataset.id;
      if (id) failedStationIds.add(id);
    }
  }

  function attemptReconnect(reasonLabel) {
    if (!audio || !audio.src || !isRadioActive()) return;
    if (retryCount >= MAX_RETRIES) {
      expectingRadioPlay = false;
      markActiveCardFailed();
      const currentTitle = document.getElementById("player-title")?.textContent;
      if (playerSubtitle) {
        playerSubtitle.textContent = "Emisora sin respuesta";
      }
      showSkipSuggestion(currentTitle);
      return;
    }

    retryCount += 1;
    const delayMs = retryCount === 1 ? 1200 : 2600;
    if (playerSubtitle) {
      playerSubtitle.textContent = `${reasonLabel} (reintento ${retryCount}/${MAX_RETRIES})...`;
    }

    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if (!audio || !lastAttemptedSrc || !expectingRadioPlay) return;
      try {
        const cleanUrl = lastAttemptedSrc.split("&_ondaretry=")[0].split("?_ondaretry=")[0];
        const sep = cleanUrl.includes("?") ? "&" : "?";
        audio.src = `${cleanUrl}${sep}_ondaretry=${Date.now()}`;
        audio.load();
        audio.play().catch(() => {});
      } catch {
        audio.load();
        audio.play().catch(() => {});
      }
    }, delayMs);
  }

  function armStallWatchdog() {
    clearTimeout(stallTimer);
    if (!expectingRadioPlay || !isRadioActive()) return;

    stallTimer = setTimeout(() => {
      if (expectingRadioPlay && isRadioActive() && (audio.paused || audio.readyState < 3)) {
        attemptReconnect("Conexión lenta");
      }
    }, 10000);
  }

  if (audio) {
    audio.addEventListener("loadstart", () => {
      if (!isRadioActive()) {
        expectingRadioPlay = false;
        clearWatchdogs();
        return;
      }
      if (audio.src && !audio.src.includes("_ondaretry=")) {
        lastAttemptedSrc = audio.src;
        retryCount = 0;
      }
      expectingRadioPlay = true;
      armStallWatchdog();
    });

    audio.addEventListener("playing", () => {
      clearWatchdogs();
      retryCount = 0;
      droppedOffline = false;
      if (isRadioActive()) {
        expectingRadioPlay = true;
      }
    });

    audio.addEventListener("waiting", () => {
      if (expectingRadioPlay && isRadioActive()) {
        armStallWatchdog();
      }
    });

    audio.addEventListener("stalled", () => {
      if (expectingRadioPlay && isRadioActive()) {
        armStallWatchdog();
      }
    });

    audio.addEventListener("pause", () => {
      // Si el usuario pausó manualmente o perdió internet
      if (!navigator.onLine && expectingRadioPlay && isRadioActive()) {
        droppedOffline = true;
      } else if (!retryTimer) {
        expectingRadioPlay = false;
        clearWatchdogs();
      }
    });

    audio.addEventListener(
      "error",
      (e) => {
        if (!isRadioActive() || !expectingRadioPlay) return;
        if (retryCount < MAX_RETRIES && navigator.onLine) {
          // Evitar que el banner de error definitivo aparezca en el primer micro-corte
          e.stopImmediatePropagation();
          attemptReconnect("Reconectando");
        } else {
          expectingRadioPlay = false;
          clearWatchdogs();
          markActiveCardFailed();
        }
      },
      true // Fase de captura para interceptar antes del listener de app.js durante reintentos
    );
  }

  // Si el usuario detiene manualmente con el botón de pausa
  if (playPauseBtn) {
    playPauseBtn.addEventListener("click", () => {
      if (audio && !audio.paused) {
        expectingRadioPlay = false;
        droppedOffline = false;
        clearWatchdogs();
      }
    });
  }

  // Reanudar automáticamente si el teléfono recupera conexión
  window.addEventListener("online", () => {
    if ((droppedOffline || expectingRadioPlay) && isRadioActive() && lastAttemptedSrc) {
      retryCount = 0;
      droppedOffline = false;
      attemptReconnect("Conexión recuperada, reconectando");
    }
  });
})();
