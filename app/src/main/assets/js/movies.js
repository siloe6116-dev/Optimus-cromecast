/* =========================================================
   Módulo aislado: Películas (Optimus IPTV)
   Editar solo este archivo y css/movies.css para cambios en Películas
   ========================================================= */

let allVodCatalog = null;
let allVodCatalogPromise = null;
let allVodCatalogKey = '';

function getProfileVodKey() {
  if (!activeProfile) return '';
  return normalizeServer(activeProfile.server) + '|' + (activeProfile.username || '');
}

async function ensureAllVodCatalog() {
  if (!activeProfile) return [];
  const key = getProfileVodKey();
  if (allVodCatalog && allVodCatalogKey === key) return allVodCatalog;
  if (allVodCatalogPromise && allVodCatalogKey === key) return allVodCatalogPromise;

  allVodCatalogKey = key;
  allVodCatalogPromise = fetchJson(apiUrl(activeProfile, { action: 'get_vod_streams' }))
    .then(data => {
      if (Array.isArray(data)) {
        allVodCatalog = data;
        vodCache.set(key + '|all', data);
        return data;
      }
      return [];
    })
    .catch(() => [])
    .finally(() => {
      allVodCatalogPromise = null;
    });

  return allVodCatalogPromise;
}

async function loadMovieCategories() {
  if (!activeProfile) return;

  message('catalogMessage','Cargando...','info');

  try {
    const data = await fetchJson(apiUrl(activeProfile,{
      action:'get_vod_categories'
    }));

    if (!Array.isArray(data)) throw new Error('Respuesta no válida.');

    renderCategories(data);
    const firstCat = Array.isArray(data) && data.length
      ? String(data[0].category_id ?? data[0].id ?? '')
      : '';
    if (firstCat) {
      await loadMovies(firstCat);
    } else {
      $('movieGrid').replaceChildren();
      message('catalogMessage', 'Selecciona una categoría.', 'info');
    }
    // Precargar en segundo plano todo el catálogo VOD para búsqueda global instantánea
    ensureAllVodCatalog();
  } catch (error) {
    $('categoryList').replaceChildren();
    message('catalogMessage','No se pudieron cargar categorías: ' + error.message,'error');
  }
}

function renderCategories(categories) {
  $('categoryList').replaceChildren();

  categories.forEach((category, idx) => {
    const id = String(category.category_id ?? category.id ?? '');
    const name = category.category_name || category.name || 'Categoría';
    if (id) addCategoryButton(name, id, idx === 0);
  });
}

function addCategoryButton(label, id, isFirst = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'category-chip' + (isFirst ? ' active' : '');
  button.textContent = label;
  button.dataset.categoryId = id;
  button.addEventListener('click', () => {
    document.querySelectorAll('#categoryList .category-chip').forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');
    loadMovies(id);
  });

  $('categoryList').appendChild(button);
}

const vodCache = new Map();
async function loadMovies(categoryId) {
  if (!activeProfile) return;

  const cacheKey = normalizeServer(activeProfile.server) + '|' + (activeProfile.username||'') + '|' + String(categoryId);
  visibleMovies = Infinity;
  $('loadMoreButton').style.display = 'none';

  if (vodCache.has(cacheKey)) {
    allMovies = vodCache.get(cacheKey);
    applyMovieSearch();
    message('catalogMessage', allMovies.length ? 'Películas listas.' : 'Sin películas.', allMovies.length ? 'success' : 'info');
    return;
  }

  $('movieGrid').replaceChildren();
  message('catalogMessage','Cargando películas...','info');

  try {
    const extra = {action:'get_vod_streams'};
    if (categoryId && categoryId !== 'all') extra.category_id = categoryId;

    const data = await fetchJson(apiUrl(activeProfile,extra));
    if (!Array.isArray(data)) throw new Error('Respuesta no válida.');

    vodCache.set(cacheKey, data);
    allMovies = data;
    applyMovieSearch();

    message('catalogMessage',data.length ? 'Películas cargadas.' : 'Sin películas.',data.length ? 'success' : 'info');

  } catch(error) {
    message('catalogMessage','Error al cargar películas: ' + error.message,'error');
  }
}

async function applyMovieSearch() {
  const term = $('movieSearch').value.trim().toLowerCase();

  if (!term) {
    // Sin texto de búsqueda: mostrar únicamente las películas de la categoría activa
    filteredMovies = allMovies;
    visibleMovies = Infinity;
    renderMovies();
    return;
  }

  // Con texto de búsqueda: buscar globalmente en TODAS las películas del servidor
  const key = getProfileVodKey();
  let source = (allVodCatalog && allVodCatalogKey === key) ? allVodCatalog : null;

  if (!source) {
    message('catalogMessage', 'Buscando en todo el catálogo...', 'info');
    source = await ensureAllVodCatalog();
    // Verificar que el término no haya cambiado mientras se descargaba el catálogo
    const currentTerm = $('movieSearch').value.trim().toLowerCase();
    if (currentTerm !== term) return;
    if (!source || !source.length) {
      source = allMovies;
    }
    message('catalogMessage', 'Búsqueda global lista.', 'success');
  }

  filteredMovies = source.filter(movie =>
    String(movie.name || '').toLowerCase().includes(term)
  );

  visibleMovies = Infinity;
  renderMovies();
}

let searchDebounceTimer = null;
$('movieSearch').addEventListener('input', () => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(applyMovieSearch, 180);
});

// Carga diferida real con IntersectionObserver para no saturar el servidor ni la memoria
let posterObserver = null;
function getPosterObserver() {
  if (posterObserver) return posterObserver;
  if (!('IntersectionObserver' in window)) return null;
  posterObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const img = entry.target;
      const src = img.dataset.src;
      if (src) {
        img.src = src;
        delete img.dataset.src;
      }
      obs.unobserve(img);
    });
  }, { root: null, rootMargin: '250px 0px', threshold: 0.01 });
  return posterObserver;
}

function renderMovies() {
  const grid = $('movieGrid');
  if (posterObserver) posterObserver.disconnect();
  grid.replaceChildren();

  const items = filteredMovies;
  $('movieCount').textContent = filteredMovies.length + ' películas';

  const obs = getPosterObserver();
  const frag = document.createDocumentFragment();

  items.forEach((movie, idx) => {
    const card = document.createElement('div');
    card.className = 'movie-card';
    card.tabIndex = 0;

    const posterUrl = movie.stream_icon || movie.cover || movie.poster || '';
    if (posterUrl) {
      const img = document.createElement('img');
      img.className = 'poster';
      img.alt = movie.name || 'Película';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';

      // Los primeros 18 pósters (visibles en pantalla) cargan de inmediato con prioridad alta;
      // el resto carga solo al acercarse en el scroll para no saturar el servidor
      if (idx < 18 || !obs) {
        img.fetchPriority = idx < 18 ? 'high' : 'low';
        img.src = posterUrl;
      } else {
        img.dataset.src = posterUrl;
        obs.observe(img);
      }

      img.onerror = () => {
        const placeholder = document.createElement('div');
        placeholder.className = 'poster-placeholder';
        placeholder.textContent = '🎬';
        img.replaceWith(placeholder);
      };

      card.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'poster-placeholder';
      placeholder.textContent = '🎬';
      card.appendChild(placeholder);
    }

    const title = document.createElement('div');
    title.className = 'movie-name';
    title.textContent = movie.name || 'Película';

    card.append(title);
    card.addEventListener('click',() => showMovieDetail(movie));

    // Póster limpio sin corazón superpuesto (el botón de favorito vive ahora en el detalle)
    frag.appendChild(card);
  });

  grid.appendChild(frag);

  $('loadMoreButton').style.display =
    visibleMovies < filteredMovies.length ? 'block' : 'none';

  if (!filteredMovies.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'Sin resultados';
    grid.appendChild(empty);
  }
}

$('loadMoreButton').addEventListener('click',() => {
  visibleMovies = Infinity;
  renderMovies();
});

function showMovieDetail(movie) {
  selectedMovie = movie;
  $('detailTitle').textContent = movie.name || 'Película';
  $('detailDescription').textContent = movie.plot || movie.description || '';
  const detailPosterUrl = movie.stream_icon || movie.cover || movie.poster || '';
  $('detailPoster').src = detailPosterUrl;
  $('detailPoster').style.display = detailPosterUrl ? 'block' : 'none';

  // Agregar / actualizar el botón de Favorito dentro del modal junto a Reproducir y Cerrar
  const detailBox = $('movieDetail').querySelector(':scope > div');
  if (detailBox && typeof PerciaFavorites !== 'undefined' && PerciaFavorites.button) {
    const oldFav = detailBox.querySelector('.detail-fav-btn');
    if (oldFav) oldFav.remove();
    const favBtn = PerciaFavorites.button('movie', movie);
    favBtn.classList.add('detail-fav-btn');
    detailBox.appendChild(favBtn);
  }

  $('movieDetail').style.display = 'flex';
}

$('closeDetail').addEventListener('click',() => {
  $('movieDetail').style.display = 'none';
});

$('movieDetail').addEventListener('click',event => {
  if (event.target === $('movieDetail')) {
    $('movieDetail').style.display = 'none';
  }
});


function buildMovieUrl(movie, forcedExtension = null) {
  if (movie.direct_source && !forcedExtension) return movie.direct_source;
  if (movie.stream_url && !forcedExtension) return movie.stream_url;
  if (!activeProfile || !movie.stream_id) {
    throw new Error('No se encontró el identificador de reproducción de esta película.');
  }
  const rawExt = forcedExtension || movie.container_extension || 'mp4';
  const extension = String(rawExt).replace(/[^a-z0-9]/gi,'').toLowerCase() || 'mp4';
  return activeProfile.server.replace(/\/+$/,'') + '/movie/' +
    encodeURIComponent(activeProfile.username) + '/' +
    encodeURIComponent(activeProfile.password) + '/' +
    encodeURIComponent(movie.stream_id) + '.' + extension;
}

function buildMovieCandidates(movie) {
  const candidates = [];
  const seen = new Set();
  const add = (url, label) => {
    if (url && !seen.has(url)) {
      seen.add(url);
      candidates.push({ url, label });
    }
  };

  // 1. URL directa o principal reportada por el servidor
  try {
    const primaryExt = String(movie.container_extension || 'mp4').replace(/[^a-z0-9]/gi,'').toLowerCase() || 'mp4';
    add(buildMovieUrl(movie), primaryExt.toUpperCase());
  } catch (_) {}

  // 2. Fallbacks automáticos por contenedor/formato para Xtream Codes
  if (activeProfile && movie.stream_id) {
    const fallbackExts = ['mp4', 'm3u8', 'mkv', 'ts', 'webm', 'mov', 'avi', 'flv'];
    for (const ext of fallbackExts) {
      try {
        add(buildMovieUrl(movie, ext), ext.toUpperCase());
      } catch (_) {}
    }
  }

  return candidates;
}

function getMediaErrorText(video) {
  const err = video && video.error;
  if (!err) return '';
  switch (err.code) {
    case 1: return 'Reproducción cancelada.';
    case 2: return 'Error de red al cargar el video (revisa conexión/servidor).';
    case 3: return 'Error al decodificar el video en este Chromecast.';
    case 4: return 'Formato o códec no compatible con este Chromecast.';
    default: return 'No se pudo reproducir el video.';
  }
}

function showPlayerMessage(text) {
  $('moviePlayerMessage').textContent = text;
  $('moviePlayerMessage').classList.add('show');
}
function clearPlayerMessage() {
  $('moviePlayerMessage').textContent = '';
  $('moviePlayerMessage').classList.remove('show');
}

let activeMovieSession = 0;
let movieCandidates = [];
let movieCandidateIndex = 0;

function cleanupVideoElement(video) {
  if (movieHls) {
    movieHls.destroy();
    movieHls = null;
  }
  video.onplaying = null;
  video.onerror = null;
  video.pause();
  video.removeAttribute('src');
  video.removeAttribute('poster');
  video.load();
}

function stopMoviePlayback() {
  activeMovieSession++;
  movieCandidates = [];
  movieCandidateIndex = 0;
  cleanupVideoElement($('movieVideo'));
  currentMovieUrl = '';
}
let movieControlsTimer = null;
function showMovieControls() {
  const screen = $('moviePlayerScreen');
  screen.classList.remove('controls-hidden');
  if (movieControlsTimer) clearTimeout(movieControlsTimer);
  movieControlsTimer = setTimeout(() => {
    if (screen.classList.contains('active')) screen.classList.add('controls-hidden');
  }, 5000);
}
function hideMovieControls() {
  if (movieControlsTimer) clearTimeout(movieControlsTimer);
  movieControlsTimer = null;
  $('moviePlayerScreen').classList.add('controls-hidden');
}

function tryMovieCandidate(sessionId, index) {
  if (sessionId !== activeMovieSession) return;

  const video = $('movieVideo');
  if (index >= movieCandidates.length) {
    showPlayerMessage('Formato o códec no compatible con este Chromecast (se probaron todos los formatos disponibles).');
    return;
  }

  movieCandidateIndex = index;
  const candidate = movieCandidates[index];
  currentMovieUrl = candidate.url;

  cleanupVideoElement(video);

  if (index > 0) {
    showPlayerMessage('Probando formato ' + candidate.label + '...');
  } else {
    clearPlayerMessage();
  }

  let handledFailure = false;
  const handleFailure = () => {
    if (sessionId !== activeMovieSession || handledFailure) return;
    handledFailure = true;
    if (index + 1 < movieCandidates.length) {
      tryMovieCandidate(sessionId, index + 1);
    } else {
      const msg = getMediaErrorText(video) || 'Formato o códec no compatible con este Chromecast.';
      showPlayerMessage(msg + ' (se probaron todos los formatos).');
    }
  };

  video.onplaying = () => {
    if (sessionId !== activeMovieSession) return;
    clearPlayerMessage();
  };
  video.onerror = handleFailure;

  const isHls = /\.m3u8($|\?)/i.test(currentMovieUrl);
  if (isHls && window.Hls && Hls.isSupported()) {
    movieHls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30
    });
    movieHls.loadSource(currentMovieUrl);
    movieHls.attachMedia(video);
    movieHls.on(Hls.Events.ERROR, (_, data) => {
      if (sessionId !== activeMovieSession) return;
      if (data.fatal) handleFailure();
    });
  } else {
    video.src = currentMovieUrl;
    video.load();
  }

  const playPromise = video.play();
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise.then(() => {
      if (sessionId !== activeMovieSession) return;
      clearPlayerMessage();
    }).catch(() => {
      if (sessionId !== activeMovieSession || handledFailure) return;
      if (video.error) {
        handleFailure();
      } else if (index === 0) {
        showPlayerMessage('Pulsa ▶ en los controles para iniciar la película.');
      }
    });
  }
}

async function openMoviePlayer(movie) {
  const screen = $('moviePlayerScreen');
  $('moviePlayerTitle').textContent = movie.name || 'PERCIA IPTV';
  showMovieControls();
  $('movieDetail').style.display = 'none';
  clearPlayerMessage();
  stopMoviePlayback();

  movieCandidates = buildMovieCandidates(movie);
  if (!movieCandidates.length) {
    screen.classList.add('active');
    showPlayerMessage('No se encontró el identificador de reproducción de esta película.');
    return;
  }

  screen.classList.add('active');

  let fullscreenPromise = null;
  if (screen.requestFullscreen) {
    try { fullscreenPromise = screen.requestFullscreen({ navigationUI: 'hide' }); }
    catch (_) { fullscreenPromise = null; }
  }

  if (fullscreenPromise && typeof fullscreenPromise.catch === 'function') {
    fullscreenPromise.catch(() => {
      // El reproductor permanece en pantalla completa visual aunque el navegador
      // no permita el modo fullscreen nativo.
    });
  }

  const sessionId = activeMovieSession;
  tryMovieCandidate(sessionId, 0);
}

async function closeMoviePlayer() {
  if (movieControlsTimer) clearTimeout(movieControlsTimer);
  movieControlsTimer = null;
  stopMoviePlayback();
  $('moviePlayerScreen').classList.remove('active','controls-hidden');
  if (document.fullscreenElement && document.exitFullscreen) {
    try { await document.exitFullscreen(); } catch (_) {}
  }
  try {
    if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
  } catch (_) {}
}
$('prepareMovieButton').addEventListener('click',() => {
  if (selectedMovie) openMoviePlayer(selectedMovie);
});
$('closeMoviePlayer').addEventListener('click',closeMoviePlayer);
// Al tocar el reproductor reaparecen el título y el botón de cerrar.
// Se vuelven a ocultar tras cinco segundos sin interacción.
$('moviePlayerScreen').addEventListener('pointerdown', event => {
  if (event.target.closest('#closeMoviePlayer')) return;
  showMovieControls();
});
$('moviePlayerScreen').addEventListener('mousemove', showMovieControls);
$('moviePlayerScreen').addEventListener('keydown', showMovieControls);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && $('moviePlayerScreen').classList.contains('active')) {
    // Si Escape sale del fullscreen, cerrar también el reproductor.
    closeMoviePlayer();
  }
});

/* ================= Teclado virtual D-pad ================= */
(function(){
  const vk = document.getElementById('perciaVirtualKeyboard');
  const keysBox = document.getElementById('perciaVkKeys');
  const preview = document.getElementById('perciaVkPreview');
  const searchInput = document.getElementById('movieSearch');
  if (!vk || !keysBox || !searchInput) return;

  const rows = [
    ['1','2','3','4','5','6','7','8','9','0'],
    ['Q','W','E','R','T','Y','U','I','O','P'],
    ['A','S','D','F','G','H','J','K','L','Ñ'],
    ['Z','X','C','V','B','N','M','⌫','Limpiar'],
    ['Espacio','Listo','Cerrar']
  ];

  const rowEls = [];

  function syncPreview() {
    preview.textContent = searchInput.value || '(vacío)';
  }

  function triggerSearch() {
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    syncPreview();
  }

  function focusVkKey(btn) {
    if (!btn) return;
    keysBox.querySelectorAll('.vk-focused').forEach(el => el.classList.remove('vk-focused'));
    btn.classList.add('vk-focused');
    btn.focus({ preventScroll: true });
  }

  window.openMovieKeyboard = openKeyboard;
  function openKeyboard() {
    syncPreview();
    vk.classList.add('open');
    const firstKey = keysBox.querySelector('.percia-vk-key');
    if (firstKey) {
      setTimeout(() => focusVkKey(firstKey), 0);
    }
  }

  function closeKeyboard(focusSearch = true) {
    keysBox.querySelectorAll('.vk-focused').forEach(el => el.classList.remove('vk-focused'));
    vk.classList.remove('open');
    if (focusSearch) {
      setTimeout(() => searchInput.focus({ preventScroll: true }), 0);
    }
  }

  rows.forEach(row => {
    const rowEl = document.createElement('div');
    rowEl.className = 'percia-vk-row';
    row.forEach(label => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'percia-vk-key' + ((label === 'Espacio' || label === 'Limpiar' || label === 'Listo' || label === 'Cerrar') ? ' wide' : '');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (label === '⌫') {
          searchInput.value = searchInput.value.slice(0, -1);
          triggerSearch();
        } else if (label === 'Limpiar') {
          searchInput.value = '';
          triggerSearch();
        } else if (label === 'Espacio') {
          searchInput.value += ' ';
          triggerSearch();
        } else if (label === 'Listo' || label === 'Cerrar') {
          closeKeyboard(true);
        } else {
          searchInput.value += label.toLowerCase();
          triggerSearch();
        }
      });
      rowEl.appendChild(btn);
    });
    keysBox.appendChild(rowEl);
    rowEls.push(rowEl);
  });

  // Helpers locales de navegación D-pad exclusiva para Películas
  function isMovieDir(e) {
    const k = e.keyCode || e.which;
    if (e.key === 'ArrowLeft'  || e.key === 'Left'  || k === 37 || k === 21) return 'left';
    if (e.key === 'ArrowUp'    || e.key === 'Up'    || k === 38 || k === 19) return 'up';
    if (e.key === 'ArrowRight' || e.key === 'Right' || k === 39 || k === 22) return 'right';
    if (e.key === 'ArrowDown'  || e.key === 'Down'  || k === 40 || k === 20) return 'down';
    return null;
  }

  function isMovieOk(e) {
    const k = e.keyCode || e.which;
    return e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === 'Select' ||
           k === 13 || k === 23 || k === 66;
  }

  function focusMovieEl(el, alignCenter = false) {
    if (!el) return;
    el.focus({ preventScroll: true });
    if (alignCenter) {
      el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });
      return;
    }
    const r = el.getBoundingClientRect();
    let topSafe = 14;
    const nav = document.getElementById('globalFixedNav');
    if (nav) topSafe = Math.max(topSafe, nav.getBoundingClientRect().bottom + 14);
    const hdr = document.querySelector('#catalogScreen .section-sticky-header');
    if (hdr) topSafe = Math.max(topSafe, hdr.getBoundingClientRect().bottom + 14);
    const bottomSafe = window.innerHeight - 18;
    if (r.top < topSafe) {
      window.scrollBy({ top: r.top - topSafe, left: 0, behavior: 'auto' });
    } else if (r.bottom > bottomSafe) {
      window.scrollBy({ top: r.bottom - bottomSafe, left: 0, behavior: 'auto' });
    }
  }

  function getMovieCards() {
    return Array.from(document.querySelectorAll('#movieGrid .movie-card')).filter(el => el.offsetParent !== null);
  }

  function getTopNavMoviesBtn() {
    return document.getElementById('navMoviesButton') || document.querySelector('#globalFixedNav .nav-btn.is-active') || document.querySelector('#globalFixedNav .nav-btn');
  }

  function getGridCols(cards) {
    if (cards.length <= 1) return 1;
    const top0 = cards[0].getBoundingClientRect().top;
    let cols = 0;
    for (let i = 0; i < cards.length; i++) {
      if (Math.abs(cards[i].getBoundingClientRect().top - top0) < 12) cols++;
      else break;
    }
    return Math.max(1, cols);
  }

  // Navegación D-pad estricta para #catalogScreen (window capture = prioridad total sobre index.html)
  window.addEventListener('keydown', (e) => {
    // 0. Si el teclado virtual está abierto, ATRAPAR toda la navegación dentro del teclado
    if (vk.classList.contains('open')) {
      const dirVk = isMovieDir(e);
      const okVk = isMovieOk(e);
      const isBack = (e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 27 || e.keyCode === 4);

      if (dirVk || okVk || isBack) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      } else {
        return;
      }

      if (isBack) {
        closeKeyboard(true);
        return;
      }

      const allKeys = Array.from(keysBox.querySelectorAll('.percia-vk-key'));
      if (!allKeys.length) return;

      let current = document.activeElement;
      if (!current || !vk.contains(current) || !current.classList.contains('percia-vk-key')) {
        current = keysBox.querySelector('.vk-focused') || allKeys[0];
        focusVkKey(current);
        return;
      }

      if (okVk) {
        current.click();
        return;
      }

      const rowEl = current.closest('.percia-vk-row');
      const rIdx = rowEls.indexOf(rowEl);
      const rowKeys = Array.from(rowEl.querySelectorAll('.percia-vk-key'));
      const cIdx = rowKeys.indexOf(current);

      if (dirVk === 'left') {
        const nextIdx = (cIdx - 1 + rowKeys.length) % rowKeys.length;
        focusVkKey(rowKeys[nextIdx]);
      } else if (dirVk === 'right') {
        const nextIdx = (cIdx + 1) % rowKeys.length;
        focusVkKey(rowKeys[nextIdx]);
      } else if (dirVk === 'up' || dirVk === 'down') {
        const targetRowIdx = dirVk === 'up'
          ? (rIdx - 1 + rowEls.length) % rowEls.length
          : (rIdx + 1) % rowEls.length;
        const targetKeys = Array.from(rowEls[targetRowIdx].querySelectorAll('.percia-vk-key'));
        // Seleccionar la tecla más cercana horizontalmente
        const curRect = current.getBoundingClientRect();
        const curCenterX = curRect.left + curRect.width / 2;
        let best = targetKeys[0];
        let bestDist = Infinity;
        for (const k of targetKeys) {
          const kr = k.getBoundingClientRect();
          const dist = Math.abs((kr.left + kr.width / 2) - curCenterX);
          if (dist < bestDist) {
            bestDist = dist;
            best = k;
          }
        }
        focusVkKey(best);
      }
      return;
    }

    const catScreen = document.getElementById('catalogScreen');
    if (!catScreen || getComputedStyle(catScreen).display === 'none') return;

    const detail = document.getElementById('movieDetail');
    if (detail && getComputedStyle(detail).display !== 'none') return;
    const player = document.getElementById('moviePlayerScreen');
    if (player && player.classList.contains('active')) return;

    const active = document.activeElement;
    const dir = isMovieDir(e);

    // OK / Enter en #movieSearch abre el teclado virtual
    if (isMovieOk(e) && active === searchInput) {
      e.preventDefault();
      e.stopPropagation();
      openKeyboard();
      return;
    }

    if (!dir) return;

    const getTargetCategory = () =>
      document.querySelector('#categoryList .category-chip.active') ||
      document.querySelector('#categoryList .category-chip');

    // 1. Desde la barra superior (#globalFixedNav) -> Abajo a búsqueda (#movieSearch)
    if (active && active.closest('#globalFixedNav') && dir === 'down') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      focusMovieEl(searchInput, false);
      return;
    }

    // 2. Desde búsqueda (#movieSearch) -> Arriba a Películas (nav), Abajo a categorías
    if (active === searchInput) {
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusMovieEl(getTopNavMoviesBtn(), true);
        return;
      }
      if (dir === 'down') {
        const targetCat = getTargetCategory();
        if (targetCat) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusMovieEl(targetCat, true);
        }
        return;
      }
    }

    // 3. Desde categorías (#categoryList) -> Izq/Der entre chips, Arriba a búsqueda, Abajo a la 1ª película
    const cats = Array.from(document.querySelectorAll('#categoryList .category-chip'));
    const catIdx = cats.indexOf(active);
    if (catIdx !== -1) {
      if (dir === 'left') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusMovieEl(cats[Math.max(0, catIdx - 1)], true);
        return;
      }
      if (dir === 'right') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusMovieEl(cats[Math.min(cats.length - 1, catIdx + 1)], true);
        return;
      }
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusMovieEl(searchInput, false);
        return;
      }
      if (dir === 'down') {
        const cards = getMovieCards();
        if (cards.length) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusMovieEl(cards[0], false);
        }
        return;
      }
    }

    // 4. Desde películas (#movieGrid .movie-card)
    const cards = getMovieCards();
    const cardIdx = cards.indexOf(active);
    if (cardIdx !== -1) {
      const cols = getGridCols(cards);
      if (dir === 'right') {
        if (cardIdx + 1 < cards.length) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusMovieEl(cards[cardIdx + 1], false);
        }
        return;
      }
      if (dir === 'left') {
        if (cardIdx - 1 >= 0) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusMovieEl(cards[cardIdx - 1], false);
        }
        return;
      }
      if (dir === 'down') {
        const target = Math.min(cards.length - 1, cardIdx + cols);
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusMovieEl(cards[target], false);
        return;
      }
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (cardIdx - cols >= 0) {
          focusMovieEl(cards[cardIdx - cols], false);
        } else {
          // Al llegar a la fila superior de películas, subir siempre a la categoría activa (o la 1ª)
          const targetCat = getTargetCategory();
          if (targetCat) {
            focusMovieEl(targetCat, true);
          }
        }
        return;
      }
    }
  }, true);
})();
