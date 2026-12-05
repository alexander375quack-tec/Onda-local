// =====================================================
// Mejoras para navegadores móviles (Android / iOS)
// =====================================================
(function () {
  const audio = document.getElementById("audio-element");
  const playerTitle = document.getElementById("player-title");
  const playerSubtitle = document.getElementById("player-subtitle");
  const playPauseBtn = document.getElementById("play-pause-btn");
  const prevBtn = document.getElementById("prev-btn");
  const nextBtn = document.getElementById("next-btn");
  const dropZone = document.getElementById("drop-zone");
  const localFilesInput = document.getElementById("local-files-input");

  // 1. Permitir tocar la zona de carga en pantallas táctiles
  if (dropZone && localFilesInput) {
    dropZone.style.cursor = "pointer";
    dropZone.setAttribute("role", "button");
    dropZone.setAttribute("tabindex", "0");

    dropZone.addEventListener("click", () => {
      localFilesInput.click();
    });

    dropZone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        localFilesInput.click();
      }
    });
  }

  // 2. Controles en pantalla de bloqueo y notificaciones (Media Session API)
  function updateMediaSession() {
    if (!("mediaSession" in navigator)) return;

    const title = playerTitle?.textContent?.trim() || "OndaLocal";
    const artist = playerSubtitle?.textContent?.trim() || "Radio y Música";

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: "OndaLocal",
        artwork: [
          {
            src: "icon.svg",
            sizes: "128x128",
            type: "image/svg+xml"
          }
        ]
      });
    } catch {
      // Algunos navegadores móviles antiguos no soportan artwork SVG
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album: "OndaLocal"
        });
      } catch {
        // Ignorar si no es compatible
      }
    }
  }

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (audio && audio.paused && audio.src) {
          audio.play().catch(() => playPauseBtn?.click());
        } else {
          playPauseBtn?.click();
        }
      });

      navigator.mediaSession.setActionHandler("pause", () => {
        if (audio && !audio.paused) {
          audio.pause();
        } else {
          playPauseBtn?.click();
        }
      });

      navigator.mediaSession.setActionHandler("previoustrack", () => {
        prevBtn?.click();
      });

      navigator.mediaSession.setActionHandler("nexttrack", () => {
        nextBtn?.click();
      });
    } catch {
      // Ignorar acciones no soportadas
    }

    if (playerTitle && playerSubtitle) {
      const observer = new MutationObserver(updateMediaSession);
      observer.observe(playerTitle, { childList: true, characterData: true, subtree: true });
      observer.observe(playerSubtitle, { childList: true, characterData: true, subtree: true });
    }

    if (audio) {
      audio.addEventListener("playing", () => {
        navigator.mediaSession.playbackState = "playing";
        updateMediaSession();
      });
      audio.addEventListener("pause", () => {
        navigator.mediaSession.playbackState = "paused";
      });
    }
  }

  // 3. Registrar Service Worker para modo app móvil (HTTPS o localhost)
  const isSecureOrLocal =
    window.location.protocol === "https:" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  if ("serviceWorker" in navigator && isSecureOrLocal) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
