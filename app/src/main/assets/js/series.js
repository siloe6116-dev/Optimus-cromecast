/* =========================================================
   Módulo aislado: Series (Optimus IPTV)
   Editar solo este archivo y su CSS para cambios aquí
   ========================================================= */

// ================= SERIES (módulo independiente) =================
(() => {
  const state = {
    all: [],
    filtered: [],
    category: 'all',
    visible: Infinity,
    categories: [],
    info: null
  };
  const el = id => document.getElementById(id);
  let seriesHls = null;
  let seriesUiTimer = null;
  let lastFocusedSeriesId = null;
  let lastFocusedSeriesCardEl = null;

  // Caché por categoría y catálogo global para búsqueda instantánea
  const seriesStreamsCache = new Map();
  let allSeriesCatalog = null;
  let allSeriesCatalogPromise = null;
  let allSeriesCatalogKey = '';
  let seriesCacheKey = '';

  function getProfileSeriesKey() {
    if (typeof activeProfile === 'undefined' || !activeProfile) return '';
    return normalizeServer(activeProfile.server) + '|' + (activeProfile.username || '');
  }

  async function ensureAllSeriesCatalog() {
    if (typeof activeProfile === 'undefined' || !activeProfile) return [];
    const key = getProfileSeriesKey();
    if (allSeriesCatalog && allSeriesCatalogKey === key) return allSeriesCatalog;
    if (allSeriesCatalogPromise && allSeriesCatalogKey === key) return allSeriesCatalogPromise;

    allSeriesCatalogKey = key;
    allSeriesCatalogPromise = fetchJson(apiUrl(activeProfile, { action: 'get_series' }))
      .then(data => {
        if (Array.isArray(data)) {
          allSeriesCatalog = data;
          seriesStreamsCache.set(key + '|all', data);
          return data;
        }
        return [];
      })
      .catch(() => [])
      .finally(() => {
        allSeriesCatalogPromise = null;
      });

    return allSeriesCatalogPromise;
  }

  function showSeriesControls() {
    const player = el('seriesPlayer');
    if (!player) return;
    player.classList.remove('series-ui-hidden');
    clearTimeout(seriesUiTimer);
    const video = el('seriesVideo');
    if (video && !video.paused && !video.ended) {
      seriesUiTimer = setTimeout(() => player.classList.add('series-ui-hidden'), 5000);
    }
  }

  function msg(text, type = 'info') {
    const node = el('seriesMessage');
    if (!node) return;
    node.textContent = text;
    node.className = 'message show ' + type;
  }

  // Renderizado de categorías conservando el foco amarillo al hacer clic / OK
  function renderCategories() {
    const wrap = el('seriesCategoryList');
    if (!wrap) return;
    wrap.replaceChildren();
    const add = (name, id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.categoryId = String(id);
      b.className = 'category-chip' + (String(state.category) === String(id) ? ' active' : '');
      b.textContent = name;
      b.addEventListener('click', () => {
        state.category = String(id);
        wrap.querySelectorAll('.category-chip').forEach(btn => btn.classList.remove('active'));
        b.classList.add('active');
        b.focus({ preventScroll: true });
        loadCatalog(id);
      });
      wrap.appendChild(b);
    };
    add('Todas', 'all');
    state.categories.forEach(c => add(c.category_name || 'Sin categoría', c.category_id ?? c.id));
  }

  async function filter() {
    const searchEl = el('seriesSearch');
    const term = searchEl ? searchEl.value.trim().toLowerCase() : '';

    if (!term) {
      state.filtered = state.all;
      state.visible = Infinity;
      renderCatalog();
      return;
    }

    const key = getProfileSeriesKey();
    let source = (allSeriesCatalog && allSeriesCatalogKey === key) ? allSeriesCatalog : null;

    if (!source) {
      msg('Buscando en todo el catálogo...', 'info');
      source = await ensureAllSeriesCatalog();
      const currentTerm = el('seriesSearch') ? el('seriesSearch').value.trim().toLowerCase() : '';
      if (currentTerm !== term) return;
      if (!source || !source.length) {
        source = state.all;
      }
      msg('Búsqueda global lista.', 'success');
    }

    state.filtered = source.filter(x =>
      String(x.name || '').toLowerCase().includes(term)
    );
    state.visible = Infinity;
    renderCatalog();
  }

  function renderCatalog() {
    const grid = el('seriesGrid');
    if (!grid) return;
    grid.replaceChildren();
    const frag = document.createDocumentFragment();

    state.filtered.forEach(item => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'movie-card';
      card.dataset.seriesId = String(item.series_id ?? '');

      const posterUrl = item.cover || item.stream_icon || '';
      if (posterUrl) {
        const img = document.createElement('img');
        img.className = 'series-poster';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.alt = item.name || 'Serie';
        img.src = posterUrl;
        img.onerror = () => {
          const placeholder = document.createElement('div');
          placeholder.className = 'poster-placeholder';
          placeholder.textContent = '📺';
          img.replaceWith(placeholder);
        };
        card.appendChild(img);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'poster-placeholder';
        placeholder.textContent = '📺';
        card.appendChild(placeholder);
      }

      const name = document.createElement('div');
      name.className = 'series-name';
      name.textContent = item.name || 'Serie';

      const meta = document.createElement('div');
      meta.className = 'series-meta';
      meta.textContent = item.year || 'Ver temporadas';

      card.append(name, meta);
      card.addEventListener('click', () => {
        lastFocusedSeriesId = String(item.series_id ?? '');
        lastFocusedSeriesCardEl = card;
        openSeriesDetails(item);
      });

      frag.appendChild(card);
    });

    grid.appendChild(frag);
    if (el('seriesCount')) el('seriesCount').textContent = state.filtered.length + ' series';
    if (el('seriesLoadMoreButton')) {
      el('seriesLoadMoreButton').style.display = state.visible < state.filtered.length ? 'block' : 'none';
    }

    if (!state.filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No hay series para mostrar.';
      grid.appendChild(empty);
    }
  }

  async function loadCatalog(category = 'all') {
    const cacheKey = getProfileSeriesKey() + '|' + String(category);
    if (seriesStreamsCache.has(cacheKey)) {
      state.all = seriesStreamsCache.get(cacheKey);
      filter();
      msg(state.all.length ? 'Catálogo de series listo.' : 'No hay series en esta categoría.', state.all.length ? 'success' : 'info');
      return;
    }

    msg('Cargando series...');
    if (el('seriesGrid')) el('seriesGrid').replaceChildren();
    try {
      const args = { action: 'get_series' };
      if (String(category) !== 'all') args.category_id = category;
      const data = await fetchJson(apiUrl(activeProfile, args));
      if (!Array.isArray(data)) throw new Error('Respuesta de catálogo no válida.');
      seriesStreamsCache.set(cacheKey, data);
      if (String(category) === 'all') {
        allSeriesCatalog = data;
        allSeriesCatalogKey = getProfileSeriesKey();
      }
      state.all = data;
      filter();
      msg(data.length ? 'Catálogo de series cargado.' : 'No hay series en esta categoría.', data.length ? 'success' : 'info');
    } catch (e) {
      msg('Error al cargar series: ' + (e.message || 'verifica el servidor'), 'error');
    }
  }

  async function openSeries() {
    if (typeof activeProfile === 'undefined' || !activeProfile) {
      msg('Primero conecta un perfil Xtream en SERVIDORES.', 'error');
      return;
    }
    if (el('catalogScreen')) el('catalogScreen').style.display = 'none';
    if (el('liveScreen')) el('liveScreen').style.display = 'none';
    if (el('connectionScreen')) el('connectionScreen').style.display = 'none';
    if (el('favoritesScreen')) el('favoritesScreen').style.display = 'none';
    if (el('seriesScreen')) el('seriesScreen').style.display = 'block';
    if (el('seriesGrid')) el('seriesGrid').style.display = 'grid';
    if (el('seriesCategoryList')) el('seriesCategoryList').style.display = 'flex';
    if (el('seriesSearch')) {
      el('seriesSearch').style.display = 'block';
      el('seriesSearch').value = '';
    }
    if (el('seriesDetail')) el('seriesDetail').style.setProperty('display', 'none', 'important');

    const key = getProfileSeriesKey();
    if (seriesCacheKey === key && state.all.length) {
      renderCategories();
      filter();
      msg('Catálogo de series listo.', 'success');
      ensureAllSeriesCatalog();
      window.scrollTo(0, 0);
      return;
    }

    msg('Cargando categorías...');
    try {
      const cats = await fetchJson(apiUrl(activeProfile, { action: 'get_series_categories' }));
      state.categories = Array.isArray(cats) ? cats : [];
      state.category = 'all';
      renderCategories();
      await loadCatalog('all');
      seriesCacheKey = key;
    } catch (e) {
      state.categories = [];
      state.category = 'all';
      renderCategories();
      await loadCatalog('all');
    }
    window.scrollTo(0, 0);
  }

  function restoreLastSeriesFocus() {
    let target = (lastFocusedSeriesCardEl && document.body.contains(lastFocusedSeriesCardEl))
      ? lastFocusedSeriesCardEl
      : null;
    if (!target && lastFocusedSeriesId) {
      target = Array.from(document.querySelectorAll('#seriesGrid .movie-card'))
        .find(node => node.dataset.seriesId === lastFocusedSeriesId) || null;
    }
    if (!target) return;
    setTimeout(() => {
      if (!target || !document.body.contains(target)) return;
      target.focus({ preventScroll: true });
      const r = target.getBoundingClientRect();
      let topSafe = 14;
      const nav = document.getElementById('globalFixedNav');
      if (nav) topSafe = Math.max(topSafe, nav.getBoundingClientRect().bottom + 14);
      const hdr = document.querySelector('#seriesScreen .section-sticky-header');
      if (hdr) topSafe = Math.max(topSafe, hdr.getBoundingClientRect().bottom + 14);
      const bottomSafe = window.innerHeight - 18;
      if (r.top < topSafe) {
        window.scrollBy({ top: r.top - topSafe, left: 0, behavior: 'auto' });
      } else if (r.bottom > bottomSafe) {
        window.scrollBy({ top: r.bottom - bottomSafe, left: 0, behavior: 'auto' });
      }
    }, 50);
  }

  // Abre la pantalla completa de la serie (Temporadas Izq | Episodios Der)
  async function openSeriesDetails(item) {
    lastFocusedSeriesId = String(item.series_id ?? '');
    msg('Cargando temporadas...');
    try {
      const data = await fetchJson(apiUrl(activeProfile, { action: 'get_series_info', series_id: item.series_id }));
      if (!data || !data.episodes) throw new Error('El servidor no devolvió temporadas o episodios.');
      state.info = { item, data };

      if (el('seriesGrid')) el('seriesGrid').style.display = 'none';
      if (el('seriesCategoryList')) el('seriesCategoryList').style.display = 'none';
      if (el('seriesSearch')) el('seriesSearch').style.display = 'none';
      if (el('seriesLoadMoreButton')) el('seriesLoadMoreButton').style.display = 'none';
      if (el('seriesCount')) el('seriesCount').textContent = item.name || 'Serie';
      if (el('seriesDetail')) {
        el('seriesDetail').style.setProperty('display', 'grid', 'important');
        el('seriesDetail').scrollTop = 0;
      }
      if (el('seriesMessage')) el('seriesMessage').className = 'message';

      const info = el('seriesDetailContent');
      info.replaceChildren();
      const title = document.createElement('h3');
      title.textContent = item.name || 'Serie';
      const desc = document.createElement('p');
      desc.textContent = (data.info && data.info.plot) || item.plot || item.name || 'Selecciona una temporada para ver sus episodios.';
      info.append(title, desc);

      if (typeof PerciaFavorites !== 'undefined' && PerciaFavorites.button) {
        const favBtn = PerciaFavorites.button('series', item);
        favBtn.classList.add('detail-fav-btn');
        info.appendChild(favBtn);
      }

      showSeasonsView();
    } catch (e) {
      msg('No se pudieron cargar las temporadas: ' + (e.message || 'error del servidor'), 'error');
    }
  }

  // Vista 1: Solo Temporadas (columna izquierda)
  function showSeasonsView() {
    const buttons = el('seriesSeasonButtons');
    const list = el('seriesEpisodes');
    buttons.replaceChildren();
    buttons.style.display = 'flex';
    list.replaceChildren();
    list.style.display = 'none';

    const seasons = Object.keys(state.info.data.episodes || {});
    if (!seasons.length) {
      list.style.display = 'block';
      list.textContent = 'Esta serie no tiene temporadas ni episodios disponibles.';
      return;
    }

    seasons.forEach((season, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'category-chip' + (i === 0 ? ' active' : '');
      b.textContent = 'Temporada ' + season;
      b.addEventListener('click', () => {
        buttons.querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        renderEpisodes(season);
      });
      buttons.appendChild(b);
    });

    setTimeout(() => {
      const firstSeason = buttons.querySelector('button');
      if (firstSeason) firstSeason.focus({ preventScroll: true });
    }, 40);
  }

  // Vista 2: Episodios de la temporada seleccionada (columna derecha)
  function renderEpisodes(season) {
    const list = el('seriesEpisodes');
    list.replaceChildren();
    list.style.display = 'flex';

    const header = document.createElement('div');
    header.className = 'series-episodes-header';

    const heading = document.createElement('h4');
    heading.textContent = 'Temporada ' + season + ' — Episodios';

    const backSeasons = document.createElement('button');
    backSeasons.type = 'button';
    backSeasons.className = 'category-chip';
    backSeasons.id = 'seriesBackToSeasonsBtn';
    backSeasons.textContent = '← Cambiar temporada';
    backSeasons.addEventListener('click', () => showSeasonsView());

    header.append(heading, backSeasons);
    list.appendChild(header);

    const episodes = state.info.data.episodes[season] || [];
    if (!episodes.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No hay episodios en esta temporada.';
      list.appendChild(empty);
      return;
    }

    episodes.forEach((ep, i) => {
      const row = document.createElement('div');
      row.className = 'series-episode';
      if (ep.info && ep.info.movie_image) {
        const img = document.createElement('img');
        img.src = ep.info.movie_image;
        img.alt = '';
        row.appendChild(img);
      }
      const details = document.createElement('div');
      details.className = 'series-episode-info';
      const name = document.createElement('strong');
      name.textContent = ep.title || ep.name || ('Episodio ' + (i + 1));
      const small = document.createElement('small');
      small.textContent = ep.info && ep.info.duration ? ep.info.duration : 'Episodio ' + (ep.episode_num || i + 1);
      details.append(name, small);
      const play = document.createElement('button');
      play.type = 'button';
      play.textContent = '▶';
      play.setAttribute('aria-label', 'Reproducir episodio');
      play.addEventListener('click', () => playEpisode(ep, name.textContent));
      row.append(details, play);
      list.appendChild(row);
    });

    setTimeout(() => {
      const firstPlay = list.querySelector('.series-episode button');
      if (firstPlay) firstPlay.focus({ preventScroll: true });
    }, 40);
  }

  function playEpisode(ep, title) {
    const ext = String(ep.container_extension || 'mp4').replace(/[^a-z0-9]/gi, '') || 'mp4';
    const url = activeProfile.server.replace(/\/+$/, '') + '/series/' +
      encodeURIComponent(activeProfile.username) + '/' +
      encodeURIComponent(activeProfile.password) + '/' +
      encodeURIComponent(ep.id) + '.' + ext;
    stopEpisode();
    el('seriesPlayerTitle').textContent = title;
    el('seriesPlayer').classList.add('active');
    el('seriesPlayer').classList.remove('series-ui-hidden');
    const video = el('seriesVideo');
    if (/\.m3u8($|\?)/i.test(url) && window.Hls && Hls.isSupported()) {
      seriesHls = new Hls({ enableWorker: true });
      seriesHls.loadSource(url);
      seriesHls.attachMedia(video);
      seriesHls.on(Hls.Events.ERROR, (_, d) => {
        if (d.fatal) msg('No se pudo reproducir el episodio. Comprueba el formato y acceso del servidor.', 'error');
      });
    } else {
      video.src = url;
    }
    video.play().catch(() => {});
    if (el('seriesPlayer').requestFullscreen) el('seriesPlayer').requestFullscreen().catch(() => {});
  }

  function stopEpisode() {
    if (seriesHls) {
      seriesHls.destroy();
      seriesHls = null;
    }
    const v = el('seriesVideo');
    if (!v) return;
    v.pause();
    v.removeAttribute('src');
    v.load();
  }

  function closeSeriesDetail() {
    const detail = el('seriesDetail');
    if (detail) detail.style.setProperty('display', 'none', 'important');
    if (el('seriesGrid')) el('seriesGrid').style.display = 'grid';
    if (el('seriesCategoryList')) el('seriesCategoryList').style.display = 'flex';
    if (el('seriesSearch')) el('seriesSearch').style.display = 'block';
    try { filter(); } catch (_) {}
    restoreLastSeriesFocus();
  }
  window.closeSeriesDetail = closeSeriesDetail;

  let seriesSearchDebounceTimer = null;
  if (el('seriesSearch')) {
    el('seriesSearch').addEventListener('input', () => {
      if (seriesSearchDebounceTimer) clearTimeout(seriesSearchDebounceTimer);
      seriesSearchDebounceTimer = setTimeout(filter, 180);
    });
  }

  if (el('openSeriesButton')) el('openSeriesButton').addEventListener('click', openSeries);
  if (el('seriesBackButton')) {
    el('seriesBackButton').addEventListener('click', () => {
      el('seriesScreen').style.display = 'none';
      el('catalogScreen').style.display = 'block';
    });
  }
  if (el('seriesDetailBack')) el('seriesDetailBack').addEventListener('click', closeSeriesDetail);
  if (el('seriesLoadMoreButton')) {
    el('seriesLoadMoreButton').addEventListener('click', () => {
      state.visible = Infinity;
      renderCatalog();
    });
  }

  if (el('seriesPlayer') && el('seriesVideo')) {
    ['pointerdown', 'touchstart', 'mousemove', 'keydown'].forEach(evt => {
      el('seriesPlayer').addEventListener(evt, showSeriesControls, { passive: true });
    });
    el('seriesVideo').addEventListener('play', showSeriesControls);
    el('seriesVideo').addEventListener('pause', () => {
      clearTimeout(seriesUiTimer);
      el('seriesPlayer').classList.remove('series-ui-hidden');
    });
    el('seriesVideo').addEventListener('ended', () => {
      clearTimeout(seriesUiTimer);
      el('seriesPlayer').classList.remove('series-ui-hidden');
    });
  }
  if (el('seriesPlayerClose')) {
    el('seriesPlayerClose').addEventListener('click', async () => {
      clearTimeout(seriesUiTimer);
      stopEpisode();
      el('seriesPlayer').classList.remove('active', 'series-ui-hidden');
      if (document.fullscreenElement) try { await document.exitFullscreen(); } catch (_) {}
    });
  }

  window.openSeries = openSeries;
  window.openSeriesDetails = openSeriesDetails;

  /* ================= Navegación D-pad y Teclado virtual para Series ================= */
  (function () {
    const searchInput = el('seriesSearch');
    const screenEl = el('seriesScreen');
    if (!searchInput || !screenEl) return;

    let vk = document.getElementById('seriesVirtualKeyboard');
    if (!vk) {
      vk = document.createElement('div');
      vk.id = 'seriesVirtualKeyboard';
      vk.innerHTML =
        '<div id="seriesVkHeader">' +
          '<span>Buscar serie:</span>' +
          '<div id="seriesVkPreview">(vacío)</div>' +
        '</div>' +
        '<div id="seriesVkKeys"></div>';
      document.body.appendChild(vk);
    }

    const keysBox = document.getElementById('seriesVkKeys');
    const preview = document.getElementById('seriesVkPreview');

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
      keysBox.querySelectorAll('.vk-focused').forEach(node => node.classList.remove('vk-focused'));
      btn.classList.add('vk-focused');
      btn.focus({ preventScroll: true });
    }

    window.openSeriesKeyboard = openKeyboard;
    function openKeyboard() {
      syncPreview();
      vk.classList.add('open');
      const firstKey = keysBox.querySelector('.percia-vk-key');
      if (firstKey) setTimeout(() => focusVkKey(firstKey), 0);
    }

    function closeKeyboard(focusSearch = true) {
      keysBox.querySelectorAll('.vk-focused').forEach(node => node.classList.remove('vk-focused'));
      vk.classList.remove('open');
      if (focusSearch) setTimeout(() => searchInput.focus({ preventScroll: true }), 0);
    }

    keysBox.replaceChildren();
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

    function isDir(e) {
      const k = e.keyCode || e.which;
      if (e.key === 'ArrowLeft'  || e.key === 'Left'  || k === 37 || k === 21) return 'left';
      if (e.key === 'ArrowUp'    || e.key === 'Up'    || k === 38 || k === 19) return 'up';
      if (e.key === 'ArrowRight' || e.key === 'Right' || k === 39 || k === 22) return 'right';
      if (e.key === 'ArrowDown'  || e.key === 'Down'  || k === 40 || k === 20) return 'down';
      return null;
    }

    function isOk(e) {
      const k = e.keyCode || e.which;
      return e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === 'Select' ||
             k === 13 || k === 23 || k === 66;
    }

    function focusDetailEl(node) {
      if (!node) return;
      node.focus({ preventScroll: true });
      node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    }

    function focusSeriesEl(node, alignCenter = false) {
      if (!node) return;
      node.focus({ preventScroll: true });
      if (alignCenter) {
        node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });
        return;
      }
      const r = node.getBoundingClientRect();
      let topSafe = 14;
      const nav = document.getElementById('globalFixedNav');
      if (nav) topSafe = Math.max(topSafe, nav.getBoundingClientRect().bottom + 14);
      const hdr = document.querySelector('#seriesScreen .section-sticky-header');
      if (hdr) topSafe = Math.max(topSafe, hdr.getBoundingClientRect().bottom + 14);
      const bottomSafe = window.innerHeight - 18;
      if (r.top < topSafe) {
        window.scrollBy({ top: r.top - topSafe, left: 0, behavior: 'auto' });
      } else if (r.bottom > bottomSafe) {
        window.scrollBy({ top: r.bottom - bottomSafe, left: 0, behavior: 'auto' });
      }
    }

    function getSeriesCards() {
      return Array.from(document.querySelectorAll('#seriesGrid .movie-card')).filter(node => node.offsetParent !== null);
    }

    function getTopNavSeriesBtn() {
      return document.getElementById('navSeriesButton') ||
             document.querySelector('#globalFixedNav .nav-btn.is-active') ||
             document.querySelector('#globalFixedNav .nav-btn');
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

    window.addEventListener('keydown', (e) => {
      if (vk.classList.contains('open')) {
        const dirVk = isDir(e);
        const okVk = isOk(e);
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
          focusVkKey(rowKeys[(cIdx - 1 + rowKeys.length) % rowKeys.length]);
        } else if (dirVk === 'right') {
          focusVkKey(rowKeys[(cIdx + 1) % rowKeys.length]);
        } else if (dirVk === 'up' || dirVk === 'down') {
          const targetRowIdx = dirVk === 'up'
            ? (rIdx - 1 + rowEls.length) % rowEls.length
            : (rIdx + 1) % rowEls.length;
          const targetKeys = Array.from(rowEls[targetRowIdx].querySelectorAll('.percia-vk-key'));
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

      if (getComputedStyle(screenEl).display === 'none') return;
      if (el('seriesPlayer') && el('seriesPlayer').classList.contains('active')) return;

      // Navegación D-pad completa dentro de #seriesDetail (Temporadas Izq | Episodios Der)
      const detail = el('seriesDetail');
      if (detail && getComputedStyle(detail).display !== 'none') {
        const dirD = isDir(e);
        const isBackD = (e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 27 || e.keyCode === 4);

        if (!dirD && !isBackD) return;

        const backBtn = el('seriesDetailBack');
        const favBtn = detail.querySelector('.detail-fav-btn, .favorite-btn');
        const seasonBtns = Array.from(detail.querySelectorAll('#seriesSeasonButtons button'));
        const activeSeasonBtn = detail.querySelector('#seriesSeasonButtons button.active') || seasonBtns[0];
        const changeSeasonBtn = el('seriesBackToSeasonsBtn');
        const episodeBtns = Array.from(detail.querySelectorAll('#seriesEpisodes .series-episode button'));
        const active = document.activeElement;

        if (isBackD) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          closeSeriesDetail();
          return;
        }

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        if (active === backBtn) {
          if (dirD === 'down') focusDetailEl(favBtn || activeSeasonBtn || episodeBtns[0]);
          return;
        }

        if (favBtn && active === favBtn) {
          if (dirD === 'up') focusDetailEl(backBtn);
          else if (dirD === 'down') focusDetailEl(activeSeasonBtn || changeSeasonBtn || episodeBtns[0]);
          return;
        }

        const sIdx = seasonBtns.indexOf(active);
        if (sIdx !== -1) {
          if (dirD === 'up') {
            if (sIdx > 0) focusDetailEl(seasonBtns[sIdx - 1]);
            else focusDetailEl(favBtn || backBtn);
          } else if (dirD === 'down') {
            if (sIdx + 1 < seasonBtns.length) focusDetailEl(seasonBtns[sIdx + 1]);
          } else if (dirD === 'right') {
            focusDetailEl(episodeBtns[0] || changeSeasonBtn);
          }
          return;
        }

        if (changeSeasonBtn && active === changeSeasonBtn) {
          if (dirD === 'up') focusDetailEl(favBtn || backBtn);
          else if (dirD === 'down') focusDetailEl(episodeBtns[0]);
          else if (dirD === 'left') focusDetailEl(activeSeasonBtn);
          return;
        }

        const epIdx = episodeBtns.indexOf(active);
        if (epIdx !== -1) {
          if (dirD === 'up') {
            if (epIdx > 0) focusDetailEl(episodeBtns[epIdx - 1]);
            else focusDetailEl(changeSeasonBtn || favBtn || backBtn);
          } else if (dirD === 'down') {
            if (epIdx + 1 < episodeBtns.length) focusDetailEl(episodeBtns[epIdx + 1]);
          } else if (dirD === 'left') {
            focusDetailEl(activeSeasonBtn);
          }
          return;
        }

        focusDetailEl(activeSeasonBtn || backBtn);
        return;
      }

      const active = document.activeElement;
      const dir = isDir(e);

      if (isOk(e) && active === searchInput) {
        e.preventDefault();
        e.stopPropagation();
        openKeyboard();
        return;
      }

      if (!dir) return;

      const getTargetCategory = () =>
        document.querySelector('#seriesCategoryList .category-chip.active') ||
        document.querySelector('#seriesCategoryList .category-chip');

      if (active && active.closest('#globalFixedNav') && dir === 'down') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusSeriesEl(searchInput, false);
        return;
      }

      if (active === searchInput) {
        if (dir === 'up') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusSeriesEl(getTopNavSeriesBtn(), true);
          return;
        }
        if (dir === 'down') {
          const targetCat = getTargetCategory();
          if (targetCat) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            focusSeriesEl(targetCat, true);
          }
          return;
        }
      }

      const cats = Array.from(document.querySelectorAll('#seriesCategoryList .category-chip'));
      const catIdx = cats.indexOf(active);
      if (catIdx !== -1) {
        if (dir === 'left') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusSeriesEl(cats[Math.max(0, catIdx - 1)], true);
          return;
        }
        if (dir === 'right') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusSeriesEl(cats[Math.min(cats.length - 1, catIdx + 1)], true);
          return;
        }
        if (dir === 'up') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusSeriesEl(searchInput, false);
          return;
        }
        if (dir === 'down') {
          const cards = getSeriesCards();
          if (cards.length) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            focusSeriesEl(cards[0], false);
          }
          return;
        }
      }

      const cards = getSeriesCards();
      const cardIdx = cards.indexOf(active);
      if (cardIdx !== -1) {
        const cols = getGridCols(cards);
        if (dir === 'right') {
          if (cardIdx + 1 < cards.length) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            focusSeriesEl(cards[cardIdx + 1], false);
          }
          return;
        }
        if (dir === 'left') {
          if (cardIdx - 1 >= 0) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            focusSeriesEl(cards[cardIdx - 1], false);
          }
          return;
        }
        if (dir === 'down') {
          const target = Math.min(cards.length - 1, cardIdx + cols);
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusSeriesEl(cards[target], false);
          return;
        }
        if (dir === 'up') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (cardIdx - cols >= 0) {
            focusSeriesEl(cards[cardIdx - cols], false);
          } else {
            const targetCat = getTargetCategory();
            if (targetCat) focusSeriesEl(targetCat, true);
          }
          return;
        }
      }
    }, true);
  })();
})();


// Pantalla y acciones de Favoritos
let currentFavoritesFilter = 'all';
function renderFavorites() {
  const grid = $('favoritesGrid');
  if (!grid) return;
  grid.replaceChildren();
  const all = PerciaFavorites.all().filter(x => currentFavoritesFilter === 'all' || x.type === currentFavoritesFilter);
  if ($('favoritesCount')) $('favoritesCount').textContent = all.length + ' elementos';
  if ($('favoritesEmpty')) $('favoritesEmpty').style.display = all.length ? 'none' : 'block';
  all.forEach(entry => {
    const item = entry.item || {}, type = entry.type;
    const wrap = document.createElement('div');
    wrap.className = 'favorite-card-wrap';
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'movie-card';
    card.style.cssText = 'width:100%;text-align:left;padding:0;color:inherit;background:#14251D';
    const image = document.createElement('img');
    image.className = 'poster';
    image.loading = 'lazy';
    image.alt = item.name || 'Favorito';
    image.src = item.stream_icon || item.cover || '';
    image.onerror = () => { image.style.display = 'none'; };
    const title = document.createElement('div');
    title.className = 'movie-name';
    title.textContent = item.name || 'Elemento';
    card.append(image, title);
    card.addEventListener('click', () => {
      $('favoritesScreen').style.display = 'none';
      if (type === 'movie') { $('catalogScreen').style.display = 'block'; showMovieDetail(item); }
      else if (type === 'series') { $('seriesScreen').style.display = 'block'; openSeriesDetails(item); }
      else if (type === 'live') { $('liveScreen').style.display = 'block'; playLiveChannel(item); }
    });
    const removeButton = PerciaFavorites.button(type, item);
    removeButton.classList.add('favorite-remove-button');
    removeButton.textContent = '♥ Quitar de favoritos';
    removeButton.style.cssText = 'position:relative;top:auto;right:auto;width:100%;height:auto;margin-top:7px;padding:9px 10px;border-radius:8px;font-size:13px;background:#302020;color:#f0caca;border:1px solid #8b5555;pointer-events:auto';
    wrap.append(card, removeButton);
    grid.appendChild(wrap);
  });
}
if ($('openFavoritesButton')) {
  $('openFavoritesButton').addEventListener('click', () => {
    $('catalogScreen').style.display = 'none';
    $('liveScreen').style.display = 'none';
    $('seriesScreen').style.display = 'none';
    $('favoritesScreen').style.display = 'block';
    currentFavoritesFilter = 'all';
    document.querySelectorAll('[data-fav-filter]').forEach(b => b.classList.toggle('active', b.dataset.favFilter === 'all'));
    renderFavorites();
  });
}
if ($('favoritesBackButton')) {
  $('favoritesBackButton').addEventListener('click', () => {
    $('favoritesScreen').style.display = 'none';
    $('catalogScreen').style.display = 'block';
  });
}
document.querySelectorAll('[data-fav-filter]').forEach(b => b.addEventListener('click', () => {
  currentFavoritesFilter = b.dataset.favFilter;
  document.querySelectorAll('[data-fav-filter]').forEach(x => x.classList.toggle('active', x === b));
  renderFavorites();
}));
document.addEventListener('percia:favorites-changed', () => {
  if ($('favoritesScreen') && $('favoritesScreen').style.display !== 'none') renderFavorites();
});
