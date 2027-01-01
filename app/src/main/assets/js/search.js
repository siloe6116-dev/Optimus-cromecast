/* =========================================================
   Módulo aislado: Búsqueda Global (Optimus IPTV)
   Busca simultáneamente en Películas, Series y TV en Vivo
   ========================================================= */
(() => {
  const $id = id => document.getElementById(id);

  let currentFilter = 'all';
  let searchResults = { movies: [], series: [], live: [] };
  let searchDebounce = null;
  let globalSearchBusy = false;

  // Estilos propios para que la pantalla de búsqueda sea 100% legible
  function injectSearchStyles() {
    if ($id('globalSearchCustomStyles')) return;
    const style = document.createElement('style');
    style.id = 'globalSearchCustomStyles';
    style.textContent = `
      #globalSearchScreen {
        background: rgba(11, 20, 17, 0.92);
        border-radius: 12px;
        padding: 12px;
      }
      #globalSearchScreen .catalog-header h2 {
        color: #f5f2eb;
      }
      #globalSearchScreen .empty {
        color: #cfe0d6;
        font-size: 14px;
        padding: 18px 8px;
      }
    `;
    document.head.appendChild(style);
  }

  // Normaliza texto para encontrar "spider man", "spider-man" o "spiderman" indistintamente
  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function matchItem(item, termRaw, termNorm) {
    const rawName = String((item && (item.name || item.title)) || '').toLowerCase();
    if (rawName.includes(termRaw)) return true;
    if (!termNorm) return false;
    return normalizeText(rawName).includes(termNorm);
  }

  async function ensureCatalogsForGlobalSearch() {
    if (typeof activeProfile === 'undefined' || !activeProfile) return;
    if (globalSearchBusy) return;
    globalSearchBusy = true;

    const msgEl = $id('globalSearchMessage');
    if (msgEl) {
      msgEl.textContent = 'Preparando catálogo global (películas, series y TV en vivo)...';
      msgEl.className = 'message show info';
    }

    const tasks = [];
    if (typeof ensureAllVodCatalog === 'function') tasks.push(ensureAllVodCatalog().catch(() => []));
    if (typeof ensureAllLiveCatalog === 'function') tasks.push(ensureAllLiveCatalog().catch(() => []));
    if (typeof ensureAllSeriesCatalog === 'function') tasks.push(ensureAllSeriesCatalog().catch(() => []));

    await Promise.all(tasks);
    globalSearchBusy = false;

    if (msgEl) {
      msgEl.textContent = 'Catálogo global listo.';
      msgEl.className = 'message show success';
    }
  }

  function getCachedVod() {
    if (typeof allVodCatalog !== 'undefined' && Array.isArray(allVodCatalog)) return allVodCatalog;
    if (typeof allMovies !== 'undefined' && Array.isArray(allMovies)) return allMovies;
    return [];
  }

  function getCachedLive() {
    if (typeof allLiveCatalog !== 'undefined' && Array.isArray(allLiveCatalog)) return allLiveCatalog;
    if (typeof liveAllChannels !== 'undefined' && Array.isArray(liveAllChannels)) return liveAllChannels;
    return [];
  }

  function getCachedSeries() {
    if (typeof allSeriesCatalog !== 'undefined' && Array.isArray(allSeriesCatalog)) return allSeriesCatalog;
    return [];
  }

  function makeResultCard(type, item) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = type === 'live' ? 'live-channel-card' : 'movie-card';
    card.tabIndex = 0;

    const posterUrl = item.stream_icon || item.cover || item.poster || '';
    if (type === 'live') {
      const customLogo = (typeof getCustomLogoUrl === 'function') ? getCustomLogoUrl(item.name) : '';
      const logoUrl = customLogo || posterUrl;
      if (logoUrl) {
        const img = document.createElement('img');
        img.className = 'live-channel-logo';
        img.src = logoUrl;
        img.alt = item.name || 'Canal';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          const p = document.createElement('div');
          p.className = 'live-channel-placeholder';
          p.textContent = '📺';
          img.replaceWith(p);
        };
        card.appendChild(img);
      } else {
        const p = document.createElement('div');
        p.className = 'live-channel-placeholder';
        p.textContent = '📺';
        card.appendChild(p);
      }
      const name = document.createElement('span');
      name.className = 'live-channel-name';
      name.textContent = item.name || 'Canal';
      card.appendChild(name);
    } else {
      if (posterUrl) {
        const img = document.createElement('img');
        img.className = type === 'series' ? 'series-poster' : 'poster';
        img.src = posterUrl;
        img.alt = item.name || 'Contenido';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          const p = document.createElement('div');
          p.className = 'poster-placeholder';
          p.textContent = type === 'series' ? '📺' : '🎬';
          img.replaceWith(p);
        };
        card.appendChild(img);
      } else {
        const p = document.createElement('div');
        p.className = 'poster-placeholder';
        p.textContent = type === 'series' ? '📺' : '🎬';
        card.appendChild(p);
      }
      const title = document.createElement('div');
      title.className = 'movie-name';
      title.textContent = item.name || 'Sin título';
      card.appendChild(title);
    }

    card.addEventListener('click', () => {
      const searchScreen = $id('globalSearchScreen');
      if (searchScreen) searchScreen.style.display = 'none';

      if (type === 'movie') {
        if ($id('catalogScreen')) $id('catalogScreen').style.display = 'block';
        if (typeof window.setActiveNav === 'function') window.setActiveNav('movies');
        if (typeof showMovieDetail === 'function') showMovieDetail(item);
      } else if (type === 'series') {
        if ($id('seriesScreen')) $id('seriesScreen').style.display = 'block';
        if (typeof window.setActiveNav === 'function') window.setActiveNav('series');
        if (typeof window.openSeriesDetails === 'function') window.openSeriesDetails(item);
      } else if (type === 'live') {
        if ($id('liveScreen')) $id('liveScreen').style.display = 'block';
        if (typeof window.setActiveNav === 'function') window.setActiveNav('live');
        if (typeof playLiveChannel === 'function') playLiveChannel(item);
      }
    });

    return card;
  }

  function appendGroup(container, titleText, items, type) {
    if (!items.length) return;
    const header = document.createElement('div');
    header.style.cssText = 'font-size:15px;font-weight:800;color:#27A36A;margin:14px 0 8px;';
    header.textContent = `${titleText} (${items.length})`;
    container.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'movie-grid';
    if (type === 'live') {
      grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(135px, 1fr))';
    }
    const maxPerGroup = 60;
    items.slice(0, maxPerGroup).forEach(item => grid.appendChild(makeResultCard(type, item)));
    container.appendChild(grid);
  }

  function renderGlobalResults() {
    const container = $id('globalSearchResults');
    const countEl = $id('globalSearchCount');
    const input = $id('globalSearchInput');
    if (!container) return;
    container.replaceChildren();

    const term = input ? input.value.trim() : '';
    const m = (currentFilter === 'all' || currentFilter === 'movie') ? searchResults.movies : [];
    const s = (currentFilter === 'all' || currentFilter === 'series') ? searchResults.series : [];
    const l = (currentFilter === 'all' || currentFilter === 'live') ? searchResults.live : [];
    const total = m.length + s.length + l.length;

    if (countEl) countEl.textContent = `${total} resultados`;

    if (!term) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Escribe un título para buscar en Películas, Series y TV en vivo.';
      container.appendChild(empty);
      return;
    }

    if (!total) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = `Sin resultados para "${term}".`;
      container.appendChild(empty);
      return;
    }

    appendGroup(container, '🎞️ Películas', m, 'movie');
    appendGroup(container, '🎬 Series', s, 'series');
    appendGroup(container, '📺 TV en Vivo', l, 'live');
  }

  async function runGlobalSearch() {
    const input = $id('globalSearchInput');
    const termRaw = input ? input.value.trim().toLowerCase() : '';
    const termNorm = normalizeText(termRaw);
    const msgEl = $id('globalSearchMessage');

    if (!termRaw) {
      searchResults = { movies: [], series: [], live: [] };
      if (msgEl) msgEl.className = 'message';
      renderGlobalResults();
      return;
    }

    if (!activeProfile) {
      if (msgEl) {
        msgEl.textContent = 'Primero selecciona un servidor en SERVIDORES.';
        msgEl.className = 'message show error';
      }
      return;
    }

    const needVod = !getCachedVod().length;
    const needLive = !getCachedLive().length;
    const needSeries = !getCachedSeries().length;
    if (needVod || needLive || needSeries) {
      await ensureCatalogsForGlobalSearch();
    }

    searchResults = {
      movies: getCachedVod().filter(x => matchItem(x, termRaw, termNorm)),
      series: getCachedSeries().filter(x => matchItem(x, termRaw, termNorm)),
      live: getCachedLive().filter(x => matchItem(x, termRaw, termNorm))
    };

    if (msgEl) msgEl.className = 'message';
    renderGlobalResults();
  }

  window.openGlobalSearch = async function () {
    injectSearchStyles();
    ['connectionScreen', 'catalogScreen', 'liveScreen', 'seriesScreen', 'favoritesScreen'].forEach(id => {
      const s = $id(id);
      if (s) s.style.setProperty('display', 'none', 'important');
    });
    const screen = $id('globalSearchScreen');
    if (screen) screen.style.setProperty('display', 'block', 'important');

    currentFilter = 'all';
    document.querySelectorAll('[data-gsearch-filter]').forEach(btn =>
      btn.classList.toggle('active', btn.dataset.gsearchFilter === 'all')
    );

    renderGlobalResults();
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (activeProfile) {
      ensureCatalogsForGlobalSearch().then(() => {
        const input = $id('globalSearchInput');
        if (input && input.value.trim()) runGlobalSearch();
      });
    }
    const input = $id('globalSearchInput');
    if (input) setTimeout(() => input.focus({ preventScroll: true }), 80);
  };

  function bindGlobalSearchUI() {
    const input = $id('globalSearchInput');
    if (input) {
      input.addEventListener('input', () => {
        if (searchDebounce) clearTimeout(searchDebounce);
        searchDebounce = setTimeout(runGlobalSearch, 200);
      });
    }

    document.querySelectorAll('[data-gsearch-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.gsearchFilter || 'all';
        document.querySelectorAll('[data-gsearch-filter]').forEach(x =>
          x.classList.toggle('active', x === btn)
        );
        renderGlobalResults();
      });
    });
  }

  injectSearchStyles();
  document.addEventListener('DOMContentLoaded', () => {
    injectSearchStyles();
    bindGlobalSearchUI();
  });
})();
