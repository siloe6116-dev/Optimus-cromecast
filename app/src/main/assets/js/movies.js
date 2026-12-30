function getVideoErrorMessage(video) {
  const err = video && video.error;
  if (!err) return 'No se pudo reproducir el video en este dispositivo.';
  const map = {
    1: 'Carga cancelada (código 1).',
    2: 'Error de red o conexión con el servidor (código 2).',
    3: 'Códec no compatible con el celular (código 3).',
    4: 'Formato o URL no soportado por el navegador/WebView (código 4).'
  };
  return map[err.code] || `Error de reproducción (código ${err.code}).`;
}

function buildExternalPlayerUrl(url) {
  const clean = String(url || '').replace(/^https?:\/\//i, '');
  return `intent://${clean}#Intent;scheme=http;package=org.videolan.vlc;type=video/*;end`;
}

function ensureExternalPlayerLink() {
  const msgEl = $('moviePlayerMessage');
  if (!msgEl) return null;
  let link = document.getElementById('openExternalPlayerLink');
  if (link) return link;

  link = document.createElement('a');
  link.id = 'openExternalPlayerLink';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Abrir en VLC / reproductor externo';
  link.style.cssText = 'display:inline-block;margin-top:8px;padding:6px 10px;border-radius:6px;background:#27A36A;color:#07150E;font-weight:bold;text-decoration:none;';
  msgEl.appendChild(document.createElement('br'));
  msgEl.appendChild(link);
  return link;
}

function bindMovieVideoErrors() {
  const video = $('movieVideo');
  if (!video || video.dataset.errBound) return;
  video.dataset.errBound = '1';

  video.addEventListener('error', () => {
    const baseMsg = getVideoErrorMessage(video);
    showPlayerMessage(`${baseMsg} Si en PC funciona, prueba abrirla en reproductor externo.`);
    const link = ensureExternalPlayerLink();
    if (link && currentMovieUrl) {
      link.href = buildExternalPlayerUrl(currentMovieUrl);
    }
  });
}

async function openMoviePlayer(movie) {
  const screen = $('moviePlayerScreen');
  const video = $('movieVideo');
  bindMovieVideoErrors();
  $('moviePlayerTitle').textContent = movie.name || 'PERCIA IPTV';
  showMovieControls();
  $('movieDetail').style.display = 'none';
  clearPlayerMessage();
  stopMoviePlayback();

  try {
    currentMovieUrl = buildMovieUrl(movie);
  } catch (error) {
    screen.classList.add('active');
    showPlayerMessage(error.message);
    return;
  }

  screen.classList.add('active');

  let fullscreenPromise = null;
  if (screen.requestFullscreen) {
    try { fullscreenPromise = screen.requestFullscreen({ navigationUI: 'hide' }); }
    catch (_) { fullscreenPromise = null; }
  }

  const isHls = /\.m3u8($|\?)/i.test(currentMovieUrl);
  if (isHls && window.Hls && Hls.isSupported()) {
    movieHls = new Hls({ enableWorker: true });
    movieHls.loadSource(currentMovieUrl);
    movieHls.attachMedia(video);
    movieHls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        showPlayerMessage('No se pudo reproducir HLS. Comprueba el acceso al servidor o abre en reproductor externo.');
        const link = ensureExternalPlayerLink();
        if (link) link.href = buildExternalPlayerUrl(currentMovieUrl);
      }
    });
  } else {
    video.src = currentMovieUrl;
  }

  if (fullscreenPromise && typeof fullscreenPromise.catch === 'function') {
    fullscreenPromise.catch(() => {});
  }

  video.play().catch(() => {
    showPlayerMessage('Pulsa ▶ para iniciar. Si sigue en 0:00, el códec del archivo no es compatible con el celular.');
    const link = ensureExternalPlayerLink();
    if (link) link.href = buildExternalPlayerUrl(currentMovieUrl);
  });
}