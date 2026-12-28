const VIDEO_ID = '450p7goxZqg';
const VIDEO_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;
const VOLUME = 70;

function loadYouTubeAPI() {
  return new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) {
      resolve(window.YT);
      return;
    }
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('YouTube API could not load'));
    document.head.appendChild(script);
  });
}

/**
 * The song starts immediately but muted (the only way a browser permits
 * background playback) and is unmuted on the visitor's first gesture.
 * From then on it is never allowed to stop: it resumes after the OS pauses it,
 * retries once if YouTube refuses, and loops forever.
 */
export function createMusic(onChange = () => {}) {
  let player = null;
  let loading = null;
  let soundOn = false;
  let failed = false;
  let wantsSound = false;
  let retried = false;
  let watchdog = null;

  const mount = document.createElement('div');
  mount.setAttribute('aria-hidden', 'true');
  mount.style.cssText =
    'position:fixed;left:-20px;top:-20px;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(mount);

  function fadeIn() {
    try {
      let step = 0;
      const timer = setInterval(() => {
        step += 1;
        if (!player || !soundOn) {
          clearInterval(timer);
          return;
        }
        player.setVolume(Math.round((VOLUME * step) / 8));
        if (step >= 8) clearInterval(timer);
      }, 220);
    } catch (error) {
      /* the song keeps playing at whatever volume it had */
    }
  }

  function keepPlaying() {
    if (!player || !soundOn || failed) return;
    try {
      if (player.getPlayerState && player.getPlayerState() !== 1) player.playVideo();
    } catch (error) {
      /* try again on the next tick */
    }
  }

  function start() {
    if (failed || player) return;
    loading = loading || loadYouTubeAPI();
    loading
      .then((YT) => {
        player = new YT.Player(mount, {
          videoId: VIDEO_ID,
          playerVars: {
            autoplay: 1,
            mute: 1,
            loop: 1,
            playlist: VIDEO_ID,
            controls: 0,
            disablekb: 1,
            playsinline: 1,
            modestbranding: 1,
            rel: 0,
          },
          events: {
            onReady: (event) => {
              event.target.mute();
              event.target.setVolume(0);
              event.target.playVideo();
              if (wantsSound) enableSound();
              onChange();
            },
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.ENDED) event.target.playVideo();
            },
            onError: () => {
              if (retried) {
                failed = true;
                onChange();
                return;
              }
              retried = true;
              try {
                player.destroy();
              } catch (error) {
                /* nothing to destroy */
              }
              player = null;
              setTimeout(start, 1500);
            },
          },
        });
      })
      .catch(() => {
        failed = true;
        onChange();
      });
  }

  function enableSound() {
    wantsSound = true;
    if (!player) return false;
    try {
      player.unMute();
      if (player.getPlayerState && player.getPlayerState() !== 1) player.playVideo();
      soundOn = true;
      fadeIn();
      return true;
    } catch (error) {
      return false;
    }
  }

  function toggleSound() {
    if (!player) return enableSound();
    try {
      if (soundOn) {
        player.mute();
        soundOn = false;
      } else {
        player.unMute();
        player.setVolume(VOLUME);
        player.playVideo();
        soundOn = true;
      }
      return soundOn;
    } catch (error) {
      return soundOn;
    }
  }

  function onVisible() {
    if (!document.hidden) keepPlaying();
  }

  start();
  watchdog = setInterval(keepPlaying, 4000);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pagehide', () => clearInterval(watchdog), { once: true });

  return {
    enableSound,
    toggleSound,
    isOn: () => soundOn,
    hasFailed: () => failed,
    fallbackUrl: VIDEO_URL,
  };
}
