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

  // Inyectar estilos propios para que el teclado y la pantalla sean 100% legibles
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
      #globalSearchVirtualKeyboard {
        display: none;
        position: fixed;
        left: 50%;
        transform: translateX(-50%);
        width: 92%;
        max-width: 640px;
        bottom: 18px;
        z-index: 9999;
        background: rgba(10, 22, 17, 0.98);
        border: 2px solid #27A36A;
        border-radius: 14px;
        padding: 12px;
        box-shadow: 0 12px 36px rgba(0, 0, 0, 0.85);
      }
      #globalSearchVirtualKeyboard.open {
        display: block;
      }
      #gsVkHeader {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 10px;
        color: #f5f2eb;
        font-size: 14px;
        font-weight: bold;
      }
      #gsVkPreview {
        flex: 1;
        background: #0B1411;
        border: 1px solid #2D493B;
        border-radius: 8px;
        padding: 8px 12px;
        color: #7ef9a9;
        font-size: 15px;
      }
      #gsVkKeys {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      #globalSearchVirtualKeyboard .percia-vk-row {
        display: flex;
        gap: 6px;
      }
      #globalSearchVirtualKeyboard .percia-vk-key {
        flex: 1;
        padding: 8px 4px;
        background: #14251D;
        color: #f5f2eb;
        border: 1px solid #2D493B;
        border-radius: 8px;
        font-size: 13px;
        font-weight: bold;
        cursor: pointer;
      }
      #globalSearchVirtualKeyboard .percia-vk-key.wide {
        flex: 1.8;
        background: #1D4936;
      }
      #globalSearchVirtualKeyboard .percia-vk-key:focus,
      #globalSearchVirtualKeyboard .percia-vk-key.vk-focused {
        outline: none !important;
        border-color: #FFD600 !important;
        box-shadow: 0 0 0 3px #FFD600 !important;
        background: #27A36A;
        color: #06130d;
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

  /* Teclado virtual D-pad exclusivo para Búsqueda Global */
  function setupGlobalSearchKeyboard() {
    const input = $id('globalSearchInput');
    const screenEl = $id('globalSearchScreen');
    if (!input || !screenEl) return;

    let vk = $id('globalSearchVirtualKeyboard');
    if (!vk) {
      vk = document.createElement('div');
      vk.id = 'globalSearchVirtualKeyboard';
      vk.innerHTML =
        '<div id="gsVkHeader">' +
          '<span>Búsqueda global:</span>' +
          '<div id="gsVkPreview">(vacío)</div>' +
        '</div>' +
        '<div id="gsVkKeys"></div>';
      document.body.appendChild(vk);
    }

    const keysBox = $id('gsVkKeys');
    const preview = $id('gsVkPreview');
    const rows = [
      ['1','2','3','4','5','6','7','8','9','0'],
      ['Q','W','E','R','T','Y','U','I','O','P'],
      ['A','S','D','F','G','H','J','K','L','Ñ'],
      ['Z','X','C','V','B','N','M','⌫','Limpiar'],
      ['Espacio','Listo','Cerrar']
    ];
    const rowEls = [];

    const syncPreview = () => { if (preview) preview.textContent = input.value || '(vacío)'; };
    const triggerSearch = () => {
      input.dispatchEvent(new Event('input', { bubbles: true }));
      syncPreview();
    };
    const focusKey = btn => {
      if (!btn) return;
      keysBox.querySelectorAll('.vk-focused').forEach(el => el.classList.remove('vk-focused'));
      btn.classList.add('vk-focused');
      btn.focus({ preventScroll: true });
    };
    const openKb = () => {
      syncPreview();
      vk.classList.add('open');
      const first = keysBox.querySelector('.percia-vk-key');
      if (first) setTimeout(() => focusKey(first), 0);
    };
    const closeKb = () => {
      keysBox.querySelectorAll('.vk-focused').forEach(el => el.classList.remove('vk-focused'));
      vk.classList.remove('open');
      setTimeout(() => input.focus({ preventScroll: true }), 0);
    };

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
          if (label === '⌫') { input.value = input.value.slice(0, -1); triggerSearch(); }
          else if (label === 'Limpiar') { input.value = ''; triggerSearch(); }
          else if (label === 'Espacio') { input.value += ' '; triggerSearch(); }
          else if (label === 'Listo' || label === 'Cerrar') { closeKb(); }
          else { input.value += label.toLowerCase(); triggerSearch(); }
        });
        rowEl.appendChild(btn);
      });
      keysBox.appendChild(rowEl);
      rowEls.push(rowEl);
    });

    const isDir = e => {
      const k = e.keyCode || e.which;
      if (e.key === 'ArrowLeft' || k === 37 || k === 21) return 'left';
      if (e.key === 'ArrowUp' || k === 38 || k === 19) return 'up';
      if (e.key === 'ArrowRight' || k === 39 || k === 22) return 'right';
      if (e.key === 'ArrowDown' || k === 40 || k === 20) return 'down';
      return null;
    };
    const isOk = e => {
      const k = e.keyCode || e.which;
      return e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === 'Select' || k === 13 || k === 23 || k === 66;
    };

    window.addEventListener('keydown', e => {
      if (vk.classList.contains('open')) {
        const d = isDir(e), ok = isOk(e);
        const back = e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 27 || e.keyCode === 4;
        if (!d && !ok && !back) return;
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        if (back) { closeKb(); return; }
        const current = document.activeElement;
        if (ok && current && vk.contains(current)) { current.click(); return; }
        const rowEl = current && current.closest('.percia-vk-row');
        const rIdx = rowEls.indexOf(rowEl);
        if (rIdx === -1) { focusKey(keysBox.querySelector('.percia-vk-key')); return; }
        const rowKeys = Array.from(rowEl.querySelectorAll('.percia-vk-key'));
        const cIdx = rowKeys.indexOf(current);
        if (d === 'left') focusKey(rowKeys[(cIdx - 1 + rowKeys.length) % rowKeys.length]);
        else if (d === 'right') focusKey(rowKeys[(cIdx + 1) % rowKeys.length]);
        else if (d === 'up' || d === 'down') {
          const targetIdx = d === 'up' ? (rIdx - 1 + rowEls.length) % rowEls.length : (rIdx + 1) % rowEls.length;
          const targetKeys = Array.from(rowEls[targetIdx].querySelectorAll('.percia-vk-key'));
          const curX = current.getBoundingClientRect().left + current.getBoundingClientRect().width / 2;
          let best = targetKeys[0], bestDist = Infinity;
          for (const k of targetKeys) {
            const kr = k.getBoundingClientRect();
            const dist = Math.abs((kr.left + kr.width / 2) - curX);
            if (dist < bestDist) { bestDist = dist; best = k; }
          }
          focusKey(best);
        }
        return;
      }

      if (getComputedStyle(screenEl).display === 'none') return;
      if (isOk(e) && document.activeElement === input) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        openKb();
      }
    }, true);
  }

  injectSearchStyles();
  document.addEventListener('DOMContentLoaded', () => {
    injectSearchStyles();
    bindGlobalSearchUI();
    setupGlobalSearchKeyboard();
  });
})();