// =====================================================
// Funciones PWA y mejoras móviles (Android / iOS / Desktop)
// =====================================================
(function () {
  const audio = document.getElementById("audio-element");
  const playerTitle = document.getElementById("player-title");
  const playerSubtitle = document.getElementById("player-subtitle");
  const playPauseBtn = document.getElementById("play-pause-btn");
  const prevBtn = document.getElementById("prev-btn");
  const nextBtn = document.getElementById("next-btn");
  const installBtn = document.getElementById("install-pwa-btn");
  const iosHint = document.getElementById("ios-install-hint");
  const closeIosHint = document.getElementById("close-ios-hint");
  const offlineBanner = document.getElementById("offline-banner");

  let deferredInstallPrompt = null;

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const isIOS =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  // 1. Instalación PWA (Android / Chrome / Edge) y guía para iOS Safari
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installBtn && !isStandalone) {
      installBtn.classList.remove("hidden");
    }
  });

  if (installBtn) {
    if (isIOS && !isStandalone) {
      installBtn.classList.remove("hidden");
    }

    installBtn.addEventListener("click", async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice.catch(() => null);
        if (choice?.outcome === "accepted") {
          installBtn.classList.add("hidden");
        }
        deferredInstallPrompt = null;
      } else if (isIOS && iosHint) {
        iosHint.classList.toggle("hidden");
      }
    });
  }

  if (closeIosHint && iosHint) {
    closeIosHint.addEventListener("click", () => {
      iosHint.classList.add("hidden");
    });
  }

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    installBtn?.classList.add("hidden");
    iosHint?.classList.add("hidden");
  });

  // 2. Indicador de modo sin conexión (Offline)
  function updateOnlineStatus() {
    if (!offlineBanner) return;
    offlineBanner.classList.toggle("hidden", navigator.onLine);
  }

  window.addEventListener("online", updateOnlineStatus);
  window.addEventListener("offline", updateOnlineStatus);
  updateOnlineStatus();

  // 3. Soporte de atajos de la PWA (#radio, #favorites, #relax-section)
  function applyHashShortcut() {
    const hash = window.location.hash.replace("#", "").trim();
    if (!hash) return;

    if (hash === "relax-section") {
      const radioBtn = document.querySelector('.nav-item[data-view="radio"]');
      if (radioBtn) radioBtn.click();
      setTimeout(() => {
        document.getElementById("relax-section")?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return;
    }

    const navBtn = document.querySelector(`.nav-item[data-view="${hash}"]`);
    if (navBtn) navBtn.click();
  }

  window.addEventListener("hashchange", applyHashShortcut);
  applyHashShortcut();

  // 4. Controles en pantalla de bloqueo y notificaciones (Media Session API)
  function updateMediaSession() {
    if (!("mediaSession" in navigator)) return;

    const title = playerTitle?.textContent?.trim() || "OndaLocal";
    const artist = playerSubtitle?.textContent?.trim() || "Radio y Sonidos Relajantes";

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: "OndaLocal",
        artwork: [
          {
            src: "icon-maskable.svg",
            sizes: "512x512",
            type: "image/svg+xml"
          }
        ]
      });
    } catch {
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

  // 5. Registrar Service Worker para modo PWA (HTTPS o localhost)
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
