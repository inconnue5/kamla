const VIDEO_ID = '450p7goxZqg';
const VIDEO_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;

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
 * Starts the song immediately, muted (the only way browsers allow background
 * playback). Sound is enabled on the visitor's first tap via `enableSound()`.
 */
export function createMusic() {
  let player = null;
  let loading = null;
  let soundOn = false;
  let failed = false;
  let wantsSound = false;

  const mount = document.createElement('div');
  mount.setAttribute('aria-hidden', 'true');
  mount.style.cssText = 'position:fixed;left:-20px;top:-20px;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(mount);

  async function start() {
    try {
      loading = loading || loadYouTubeAPI();
      const YT = await loading;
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
            event.target.setVolume(70);
            event.target.playVideo();
            if (wantsSound) enableSound();
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) event.target.playVideo();
          },
          onError: () => { failed = true; },
        },
      });
    } catch (error) {
      failed = true;
    }
  }

  function enableSound() {
    wantsSound = true;
    if (!player) return false;
    try {
      player.unMute();
      player.setVolume(70);
      if (player.getPlayerState && player.getPlayerState() !== 1) player.playVideo();
      soundOn = true;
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
        player.setVolume(70);
        player.playVideo();
        soundOn = true;
      }
      return soundOn;
    } catch (error) {
      return soundOn;
    }
  }

  start();

  return {
    enableSound,
    toggleSound,
    isOn: () => soundOn,
    hasFailed: () => failed,
    fallbackUrl: VIDEO_URL,
  };
}
