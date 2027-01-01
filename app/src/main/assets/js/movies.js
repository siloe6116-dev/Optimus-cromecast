/* =========================================================
   Módulo aislado: Películas (Optimus IPTV)
   ========================================================= */

const MOVIE_PROGRESS_KEY = 'optimus_movie_progress_v1';
const CONTINUE_CATEGORY_ID = '__continue_watching__';

let allVodCatalog = null;
let allVodCatalogPromise = null;
let allVodCatalogKey = '';
let activeMovieCategoryId = '';

function getMovieId(movie) {
  if (!movie) return '';
  return String(movie.stream_id ?? movie.id ?? movie.name ?? '').trim();
}

function getMovieProgressMap() {
  try {
    const raw = localStorage.getItem(MOVIE_PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveMovieProgressMap(map) {
  try {
    localStorage.setItem(MOVIE_PROGRESS_KEY, JSON.stringify(map));
  } catch (_) {}
}

function saveMovieProgress(movie, currentTime, duration) {
  const id = getMovieId(movie);
  const cur = Number(currentTime) || 0;
  const dur = Number(duration) || 0;
  if (!id || cur < 10) return;

  const map = getMovieProgressMap();
  if (dur > 0 && cur / dur >= 0.95) {
    delete map[id];
  } else {
    map[id] = {
      currentTime: cur,
      duration: dur,
      updatedAt: Date.now()
    };
  }
  saveMovieProgressMap(map);
}

function getContinueWatchingMovies(catalog) {
  const map = getMovieProgressMap();
  const list = Array.isArray(catalog) ? catalog : [];
  return list
    .map(movie => {
      const entry = map[getMovieId(movie)];
      if (!entry || !entry.currentTime || entry.currentTime < 10) return null;
      const ratio = entry.duration ? entry.currentTime / entry.duration : 0;
      if (ratio >= 0.95) return null;
      return { movie, updatedAt: entry.updatedAt || 0 };
    })
    .filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(item => item.movie);
}

function getProfileVodKey() {
  if (!activeProfile) return '';
  const server = normalizeServer(activeProfile.server || activeProfile.servidor || '');
  const user = String(activeProfile.username || activeProfile.usuario || '').trim();
  return server + '|' + user;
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
        if (activeMovieCategoryId === CONTINUE_CATEGORY_ID) {
          loadContinueWatchingMovies();
        }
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

  message('catalogMessage', 'Cargando...', 'info');

  try {
    const data = await fetchJson(apiUrl(activeProfile, {
      action: 'get_vod_categories'
    }));

    if (!Array.isArray(data)) throw new Error('Respuesta no válida.');

    const vodCatalogPromise = ensureAllVodCatalog();
    const initialCatalog = allVodCatalog || [];
    const continueItems = getContinueWatchingMovies(initialCatalog);

    renderCategories(data, continueItems.length > 0);
    const firstCat = data.length
      ? String(data[0].category_id ?? data[0].id ?? '')
      : '';

    if (firstCat) {
      await loadMovies(firstCat);
    } else {
      $('movieGrid')?.replaceChildren();
      message('catalogMessage', 'Selecciona una categoría.', 'info');
    }

    vodCatalogPromise.then(fullList => {
      const hasContinue = getContinueWatchingMovies(fullList).length > 0;
      const chip = document.querySelector(`#categoryList .category-chip[data-category-id="${CONTINUE_CATEGORY_ID}"]`);
      if (hasContinue && !chip) {
        const activeId = activeMovieCategoryId || firstCat;
        renderCategories(data, true, activeId);
      }
    });
  } catch (error) {
    $('categoryList')?.replaceChildren();
    message('catalogMessage', 'No se pudieron cargar categorías: ' + error.message, 'error');
  }
}
window.loadMovieCategories = loadMovieCategories;

function renderCategories(categories, showContinueChip = false, selectedId = '') {
  const categoryList = $('categoryList');
  if (!categoryList) return;
  categoryList.replaceChildren();

  if (showContinueChip) {
    addCategoryButton(
      'Continuar viendo',
      CONTINUE_CATEGORY_ID,
      selectedId === CONTINUE_CATEGORY_ID
    );
  }

  categories.forEach((category, idx) => {
    const id = String(category.category_id ?? category.id ?? '');
    const name = category.category_name || category.name || 'Categoría';
    if (!id) return;
    const isActive = selectedId ? id === selectedId : (!showContinueChip && idx === 0);
    addCategoryButton(name, id, isActive);
  });
}

function addCategoryButton(label, id, isActive = false) {
  const categoryList = $('categoryList');
  if (!categoryList) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'category-chip' + (isActive ? ' active' : '');
  button.textContent = label;
  button.dataset.categoryId = id;
  button.addEventListener('click', () => {
    document.querySelectorAll('#categoryList .category-chip').forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');
    if (id === CONTINUE_CATEGORY_ID) {
      loadContinueWatchingMovies();
    } else {
      loadMovies(id);
    }
  });

  categoryList.appendChild(button);
}

async function loadContinueWatchingMovies() {
  activeMovieCategoryId = CONTINUE_CATEGORY_ID;
  visibleMovies = Infinity;
  const loadMoreBtn = $('loadMoreButton');
  if (loadMoreBtn) loadMoreBtn.style.display = 'none';
  const movieSearch = $('movieSearch');
  if (movieSearch) movieSearch.value = '';
  if ($('globalSearchInput')) $('globalSearchInput').value = '';

  const source = allVodCatalog || await ensureAllVodCatalog();
  const items = getContinueWatchingMovies(source);
  allMovies = items;
  filteredMovies = items;
  renderMovies();
  message(
    'catalogMessage',
    items.length ? `Continuar viendo (${items.length}).` : 'No hay películas pendientes por continuar.',
    items.length ? 'success' : 'info'
  );
}

const vodCache = new Map();
async function loadMovies(categoryId) {
  if (!activeProfile) return;
  if (categoryId === CONTINUE_CATEGORY_ID) {
    await loadContinueWatchingMovies();
    return;
  }

  activeMovieCategoryId = String(categoryId);
  const cacheKey = getProfileVodKey() + '|' + String(categoryId);
  visibleMovies = Infinity;
  const loadMoreBtn = $('loadMoreButton');
  if (loadMoreBtn) loadMoreBtn.style.display = 'none';

  if (vodCache.has(cacheKey)) {
    allMovies = vodCache.get(cacheKey);
    await applyMovieSearch();
    message('catalogMessage', allMovies.length ? 'Películas listas.' : 'Sin películas.', allMovies.length ? 'success' : 'info');
    return;
  }

  $('movieGrid')?.replaceChildren();
  message('catalogMessage', 'Cargando películas...', 'info');

  try {
    const extra = { action: 'get_vod_streams' };
    if (categoryId && categoryId !== 'all') extra.category_id = categoryId;

    const data = await fetchJson(apiUrl(activeProfile, extra));
    if (!Array.isArray(data)) throw new Error('Respuesta no válida.');

    vodCache.set(cacheKey, data);
    allMovies = data;
    await applyMovieSearch();

    message('catalogMessage', data.length ? 'Películas cargadas.' : 'Sin películas.', data.length ? 'success' : 'info');
  } catch (error) {
    message('catalogMessage', 'Error al cargar películas: ' + error.message, 'error');
  }
}

let searchRequestSeq = 0;
async function applyMovieSearch() {
  const seq = ++searchRequestSeq;
  const term = ($('movieSearch')?.value || '').trim().toLowerCase();

  if (!term) {
    filteredMovies = allMovies;
    visibleMovies = Infinity;
    renderMovies();
    return;
  }

  const key = getProfileVodKey();
  let source = (allVodCatalog && allVodCatalogKey === key) ? allVodCatalog : null;

  if (!source) {
    message('catalogMessage', 'Buscando en todo el catálogo...', 'info');
    source = await ensureAllVodCatalog();
    if (seq !== searchRequestSeq) return;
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
$('movieSearch')?.addEventListener('input', () => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(applyMovieSearch, 180);
});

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
  if (!grid) return;
  if (posterObserver) posterObserver.disconnect();
  grid.replaceChildren();

  const items = filteredMovies;
  const movieCount = $('movieCount');
  if (movieCount) movieCount.textContent = filteredMovies.length + ' películas';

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
    card.addEventListener('click', () => showMovieDetail(movie));

    frag.appendChild(card);
  });

  grid.appendChild(frag);

  const loadMoreBtn = $('loadMoreButton');
  if (loadMoreBtn) {
    loadMoreBtn.style.display = visibleMovies < filteredMovies.length ? 'block' : 'none';
  }

  if (!filteredMovies.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'Sin resultados';
    grid.appendChild(empty);
  }
}

$('loadMoreButton')?.addEventListener('click', () => {
  visibleMovies = Infinity;
  renderMovies();
});

function showMovieDetail(movie) {
  selectedMovie = movie;
  const detailTitle = $('detailTitle');
  const detailDescription = $('detailDescription');
  const detailPoster = $('detailPoster');
  if (detailTitle) detailTitle.textContent = movie.name || 'Película';
  if (detailDescription) detailDescription.textContent = movie.plot || movie.description || '';
  const detailPosterUrl = movie.stream_icon || movie.cover || movie.poster || '';
  if (detailPoster) {
    detailPoster.src = detailPosterUrl;
    detailPoster.style.display = detailPosterUrl ? 'block' : 'none';
  }

  const detail = $('movieDetail');
  if (!detail) return;
  const actionsBox = detail.querySelector('.detail-actions') || detail.querySelector(':scope > div');
  if (actionsBox && typeof PerciaFavorites !== 'undefined' && PerciaFavorites.button) {
    detail.querySelectorAll('.detail-fav-btn').forEach(el => el.remove());
    const favBtn = PerciaFavorites.button('movie', movie);
    favBtn.classList.add('detail-fav-btn', 'secondary', 'full');
    const closeBtn = actionsBox.querySelector('#closeDetail');
    if (closeBtn) actionsBox.insertBefore(favBtn, closeBtn);
    else actionsBox.appendChild(favBtn);
  }

  detail.classList.add('active');
  detail.style.display = 'flex';
  setTimeout(() => $('prepareMovieButton')?.focus(), 40);
}

function hideMovieDetail() {
  const detail = $('movieDetail');
  if (!detail) return;
  detail.classList.remove('active');
  detail.style.display = 'none';
}

$('closeDetail')?.addEventListener('click', hideMovieDetail);
$('movieDetail')?.addEventListener('click', event => {
  if (event.target === $('movieDetail')) hideMovieDetail();
});

function buildMovieCandidates(movie) {
  const candidates = [];
  const pushUnique = u => {
    const s = String(u || '').trim();
    if (s && !candidates.includes(s)) candidates.push(s);
  };

  if (movie.direct_source) pushUnique(movie.direct_source);
  if (movie.stream_url) pushUnique(movie.stream_url);

  const server = normalizeServer(activeProfile?.server || activeProfile?.servidor || '');
  const user = String(activeProfile?.username || activeProfile?.usuario || '').trim();
  const pass = String(activeProfile?.password || activeProfile?.contrasena || '');
  const id = movie.stream_id;

  if (!server || !user || !id) {
    if (!candidates.length) {
      throw new Error('No se encontró el identificador de reproducción de esta película.');
    }
    return candidates;
  }

  const ext = String(movie.container_extension || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const exts = [ext, 'mp4', 'm3u8', 'mkv'].filter((v, i, a) => v && a.indexOf(v) === i);

  exts.forEach(e => {
    pushUnique(
      server + '/movie/' +
      encodeURIComponent(user) + '/' +
      encodeURIComponent(pass) + '/' +
      encodeURIComponent(id) + '.' + e
    );
  });

  return candidates;
}

let movieCandidates = [];
let movieCandidateIdx = 0;
let moviePlaybackToken = 0;
let movieFallbackTimer = null;
let playingMovie = null;

function clearMovieFallbackTimer() {
  if (movieFallbackTimer) {
    clearTimeout(movieFallbackTimer);
    movieFallbackTimer = null;
  }
}

function showPlayerMessage(text) {
  const el = $('moviePlayerMessage');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
}
function clearPlayerMessage() {
  const el = $('moviePlayerMessage');
  if (!el) return;
  el.textContent = '';
  el.classList.remove('show');
}
function stopMoviePlayback() {
  clearMovieFallbackTimer();
  if (movieHls) {
    movieHls.destroy();
    movieHls = null;
  }
  const video = $('movieVideo');
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
  currentMovieUrl = '';
}
let movieControlsTimer = null;
function showMovieControls(focusPlay = false) {
  const screen = $('moviePlayerScreen');
  if (!screen) return;
  screen.classList.remove('controls-hidden');
  if (movieControlsTimer) clearTimeout(movieControlsTimer);
  movieControlsTimer = setTimeout(() => {
    if (screen.classList.contains('active')) screen.classList.add('controls-hidden');
  }, 5000);
  if (focusPlay) {
    setTimeout(() => $('moviePlayPauseBtn')?.focus({ preventScroll: true }), 40);
  }
}

function scheduleNextMovieCandidate(token, index) {
  clearMovieFallbackTimer();
  const nextIdx = index + 1;
  if (nextIdx >= movieCandidates.length) {
    showPlayerMessage('No se pudo reproducir la película. Pulsa REPRODUCIR o comprueba el formato en este dispositivo.');
    return;
  }
  movieFallbackTimer = setTimeout(() => {
    if (token !== moviePlaybackToken) return;
    playMovieCandidateAt(nextIdx, token);
  }, 250);
}

function playMovieCandidateAt(index, token = moviePlaybackToken) {
  const video = $('movieVideo');
  if (!video || token !== moviePlaybackToken) return;
  if (index >= movieCandidates.length) {
    showPlayerMessage('No se pudo reproducir la película. El formato o enlace puede no ser compatible en este dispositivo.');
    return;
  }

  clearMovieFallbackTimer();
  movieCandidateIdx = index;
  currentMovieUrl = movieCandidates[index];

  if (movieHls) {
    movieHls.destroy();
    movieHls = null;
  }

  const savedEntry = playingMovie ? getMovieProgressMap()[getMovieId(playingMovie)] : null;
  const resumeAt = savedEntry && savedEntry.currentTime >= 10 ? savedEntry.currentTime : 0;

  const applyResumeTime = () => {
    if (resumeAt > 0 && Number.isFinite(video.duration) && resumeAt < video.duration - 5) {
      try { video.currentTime = resumeAt; } catch (_) {}
    }
  };

  video.removeEventListener('loadedmetadata', applyResumeTime);
  video.addEventListener('loadedmetadata', applyResumeTime, { once: true });

  const isHls = /\.m3u8($|\?)/i.test(currentMovieUrl);
  if (isHls && window.Hls && Hls.isSupported()) {
    movieHls = new Hls({ enableWorker: true });
    movieHls.loadSource(currentMovieUrl);
    movieHls.attachMedia(video);
    movieHls.on(Hls.Events.ERROR, (_, data) => {
      if (token !== moviePlaybackToken) return;
      if (data.fatal) {
        if (movieHls) { movieHls.destroy(); movieHls = null; }
        scheduleNextMovieCandidate(token, movieCandidateIdx);
      }
    });
  } else {
    video.src = currentMovieUrl;
    video.load();
  }

  const playPromise = video.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(err => {
      if (token !== moviePlaybackToken) return;
      if (err && err.name === 'NotAllowedError') {
        showPlayerMessage('Pulsa REPRODUCIR en los controles para iniciar la película.');
        return;
      }
      scheduleNextMovieCandidate(token, movieCandidateIdx);
    });
  }
}

(function bindMovieProgressListeners() {
  const video = $('movieVideo');
  if (!video) return;
  let lastSavedAt = 0;

  const persist = (force = false) => {
    if (!playingMovie) return;
    const now = Date.now();
    if (!force && now - lastSavedAt < 5000) return;
    lastSavedAt = now;
    saveMovieProgress(playingMovie, video.currentTime, video.duration);
  };

  video.addEventListener('timeupdate', () => persist(false));
  video.addEventListener('pause', () => persist(true));
  video.addEventListener('ended', () => {
    if (!playingMovie) return;
    const map = getMovieProgressMap();
    delete map[getMovieId(playingMovie)];
    saveMovieProgressMap(map);
  });
})();

$('movieVideo')?.addEventListener('error', () => {
  const screen = $('moviePlayerScreen');
  if (!screen || !screen.classList.contains('active')) return;
  if (!movieCandidates.length) return;
  scheduleNextMovieCandidate(moviePlaybackToken, movieCandidateIdx);
});

async function openMoviePlayer(movie) {
  const screen = $('moviePlayerScreen');
  playingMovie = movie;
  const titleEl = $('moviePlayerTitle');
  if (titleEl) titleEl.textContent = movie.name || 'PERCIA IPTV';
  hideMovieDetail();
  clearPlayerMessage();
  moviePlaybackToken += 1;
  const token = moviePlaybackToken;
  stopMoviePlayback();

  try {
    movieCandidates = buildMovieCandidates(movie);
    currentMovieUrl = movieCandidates[0] || '';
  } catch (error) {
    screen?.classList.add('active');
    showMovieControls(true);
    showPlayerMessage(error.message);
    return;
  }

  screen?.classList.add('active');
  if (typeof window.showMoviePlayerControls === 'function') {
    window.showMoviePlayerControls(true);
  } else {
    showMovieControls(true);
  }
  playMovieCandidateAt(0, token);
}

let closingMoviePlayer = false;
async function closeMoviePlayer() {
  if (closingMoviePlayer) return;
  closingMoviePlayer = true;
  try {
    const video = $('movieVideo');
    if (playingMovie && video) {
      saveMovieProgress(playingMovie, video.currentTime, video.duration);
    }
    playingMovie = null;
    if (movieControlsTimer) clearTimeout(movieControlsTimer);
    movieControlsTimer = null;
    movieCandidates = [];
    movieCandidateIdx = 0;
    stopMoviePlayback();
    $('moviePlayerScreen')?.classList.remove('active', 'controls-hidden');
    if (document.fullscreenElement && document.exitFullscreen) {
      try { await document.exitFullscreen(); } catch (_) {}
    }
    try {
      if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
    } catch (_) {}
    if (activeMovieCategoryId === CONTINUE_CATEGORY_ID) {
      loadContinueWatchingMovies();
    }
  } finally {
    closingMoviePlayer = false;
  }
}
window.closeMoviePlayer = closeMoviePlayer;

$('prepareMovieButton')?.addEventListener('click', () => {
  if (selectedMovie) openMoviePlayer(selectedMovie);
});
$('closeMoviePlayer')?.addEventListener('click', closeMoviePlayer);
$('movieExitBtn')?.addEventListener('click', closeMoviePlayer);

/* ================= Teclado virtual D-pad ================= */
(function () {
  const vk = document.getElementById('perciaVirtualKeyboard');
  const keysBox = document.getElementById('perciaVkKeys');
  const preview = document.getElementById('perciaVkPreview');
  const searchInput = document.getElementById('movieSearch');
  if (!vk || !keysBox || !searchInput) return;

  const rows = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫', 'Limpiar'],
    ['Espacio', 'Listo', 'Cerrar']
  ];

  const rowEls = [];

  function syncPreview() {
    if (preview) preview.textContent = searchInput.value || '(vacío)';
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
    if (firstKey) setTimeout(() => focusVkKey(firstKey), 0);
  }

  function closeKeyboard(focusSearch = true) {
    keysBox.querySelectorAll('.vk-focused').forEach(el => el.classList.remove('vk-focused'));
    vk.classList.remove('open');
    if (focusSearch) setTimeout(() => searchInput.focus({ preventScroll: true }), 0);
  }

  function handleKeyAction(label) {
    if (label === '⌫') {
      searchInput.value = searchInput.value.slice(0, -1);
      triggerSearch();
    } else if (label === 'Limpiar') {
      searchInput.value = '';
      triggerSearch();
    } else if (label === 'Espacio') {
      searchInput.value += ' ';
      triggerSearch();
    } else if (label === 'Listo') {
      triggerSearch();
      closeKeyboard(true);
    } else if (label === 'Cerrar') {
      closeKeyboard(true);
    } else {
      searchInput.value += label.toLowerCase();
      triggerSearch();
    }
  }

  rows.forEach((row, rIdx) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'percia-vk-row';
    const btns = [];

    row.forEach((label, cIdx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'percia-vk-key' + ((label === 'Espacio' || label === 'Limpiar' || label === 'Listo' || label === 'Cerrar') ? ' wide' : '');
      btn.textContent = label;
      btn.dataset.row = String(rIdx);
      btn.dataset.col = String(cIdx);
      btn.addEventListener('click', () => handleKeyAction(label));
      rowEl.appendChild(btn);
      btns.push(btn);
    });

    rowEls.push(btns);
    keysBox.appendChild(rowEl);
  });

  keysBox.addEventListener('keydown', event => {
    if (!vk.classList.contains('open')) return;
    const active = document.activeElement;
    const r = Number(active?.dataset?.row ?? 0);
    const c = Number(active?.dataset?.col ?? 0);

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const row = rowEls[r] || [];
      focusVkKey(row[(c + 1) % row.length]);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const row = rowEls[r] || [];
      focusVkKey(row[(c - 1 + row.length) % row.length]);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextRow = rowEls[(r + 1) % rowEls.length] || [];
      focusVkKey(nextRow[Math.min(c, nextRow.length - 1)]);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prevRow = rowEls[(r - 1 + rowEls.length) % rowEls.length] || [];
      focusVkKey(prevRow[Math.min(c, prevRow.length - 1)]);
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeKeyboard(true);
      }
    }
  });

  searchInput.addEventListener('focus', () => {
    syncPreview();
  });
})();
