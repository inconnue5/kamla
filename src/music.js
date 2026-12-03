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

export function createMusic({ host }) {
  let player = null;
  let loading = null;

  function fallback() {
    host.innerHTML = '';
    const link = document.createElement('a');
    link.href = VIDEO_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Watch “All of Me” on YouTube ↗';
    link.style.cssText = 'display:block;padding:18px;color:#ffd9e4;font:13px Georgia,serif;text-decoration:underline';
    host.appendChild(link);
    host.classList.add('active');
  }

  async function play() {
    host.classList.add('active');
    if (player) {
      player.playVideo();
      return;
    }
    try {
      loading = loading || loadYouTubeAPI();
      const YT = await loading;
      const mount = document.createElement('div');
      host.innerHTML = '';
      host.appendChild(mount);
      player = new YT.Player(mount, {
        videoId: VIDEO_ID,
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => player.playVideo(),
          onError: () => fallback(),
        },
      });
    } catch (error) {
      fallback();
    }
  }

  function pause() {
    if (player && typeof player.pauseVideo === 'function') player.pauseVideo();
  }

  return { play, pause };
}
