/* =========================================================
   Módulo aislado: Favoritos (Optimus IPTV)
   Editar solo este archivo y su CSS para cambios aquí
   ========================================================= */

// ================= FAVORITOS PERSISTENTES =================
const PerciaFavorites = (() => {
  const KEY = 'percia_iptv_favorites_v1';
  let items = [];
  try {
    items = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(items)) items = [];
  } catch (_) {
    items = [];
  }
  const keyOf = (type, item) => type + ':' + String(item.stream_id || item.series_id || item.id || item.num || item.name || '');
  const has = (type, item) => items.some(x => x.key === keyOf(type, item));

  function toggle(type, item) {
    const key = keyOf(type, item);
    if (has(type, item)) items = items.filter(x => x.key !== key);
    else items.push({ key, type, item: { ...item } });
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch (_) {}
    document.dispatchEvent(new CustomEvent('percia:favorites-changed'));
    return has(type, item);
  }

  function button(type, item) {
    const b = document.createElement('button');
    b.type = 'button';
    const update = () => {
      const active = has(type, item);
      b.className = 'favorite-toggle' + (active ? ' is-favorite' : '');
      b.textContent = active ? '♥' : '♡';
      b.title = active ? 'Quitar de favoritos' : 'Agregar a favoritos';
    };
    update();
    b.addEventListener('click', e => {
      e.stopPropagation();
      toggle(type, item);
      update();
    });
    return b;
  }

  return { has, toggle, button, all: () => items.slice() };
})();

/* ================= Navegación D-pad para Favoritos ================= */
(function () {
  const screenEl = document.getElementById('favoritesScreen');
  if (!screenEl) return;

  function isDir(e) {
    const k = e.keyCode || e.which;
    if (e.key === 'ArrowLeft'  || e.key === 'Left'  || k === 37 || k === 21) return 'left';
    if (e.key === 'ArrowUp'    || e.key === 'Up'    || k === 38 || k === 19) return 'up';
    if (e.key === 'ArrowRight' || e.key === 'Right' || k === 39 || k === 22) return 'right';
    if (e.key === 'ArrowDown'  || e.key === 'Down'  || k === 40 || k === 20) return 'down';
    return null;
  }

  function focusFavEl(node, alignCenter = false) {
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
    const bottomSafe = window.innerHeight - 18;
    if (r.top < topSafe) {
      window.scrollBy({ top: r.top - topSafe, left: 0, behavior: 'auto' });
    } else if (r.bottom > bottomSafe) {
      window.scrollBy({ top: r.bottom - bottomSafe, left: 0, behavior: 'auto' });
    }
  }

  function getFilters() {
    return Array.from(screenEl.querySelectorAll('[data-fav-filter]')).filter(el => el.offsetParent !== null);
  }

  function getCards() {
    return Array.from(screenEl.querySelectorAll('#favoritesGrid .movie-card')).filter(el => el.offsetParent !== null);
  }

  function getRemoveBtns() {
    return Array.from(screenEl.querySelectorAll('#favoritesGrid .favorite-remove-button')).filter(el => el.offsetParent !== null);
  }

  function getTopNavFavBtn() {
    return document.getElementById('navFavoritesButton') ||
           document.getElementById('openFavoritesButton') ||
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
    if (getComputedStyle(screenEl).display === 'none') return;
    const dir = isDir(e);
    if (!dir) return;

    const active = document.activeElement;
    const filters = getFilters();
    const activeFilter = screenEl.querySelector('[data-fav-filter].active') || filters[0];

    // 1. Barra superior -> Abajo a filtros
    if (active && active.closest('#globalFixedNav') && dir === 'down') {
      if (activeFilter) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(activeFilter, true);
      }
      return;
    }

    // 2. Filtros (Todos | Películas | Series | TV en vivo)
    const fIdx = filters.indexOf(active);
    if (fIdx !== -1) {
      if (dir === 'left') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(filters[Math.max(0, fIdx - 1)], true);
        return;
      }
      if (dir === 'right') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(filters[Math.min(filters.length - 1, fIdx + 1)], true);
        return;
      }
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(getTopNavFavBtn(), true);
        return;
      }
      if (dir === 'down') {
        const cards = getCards();
        if (cards.length) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusFavEl(cards[0], false);
        }
        return;
      }
    }

    // 3. Tarjetas de Favoritos
    const cards = getCards();
    const removes = getRemoveBtns();
    const cIdx = cards.indexOf(active);
    if (cIdx !== -1) {
      const cols = getGridCols(cards);
      if (dir === 'right' && cIdx + 1 < cards.length) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(cards[cIdx + 1], false);
        return;
      }
      if (dir === 'left' && cIdx - 1 >= 0) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(cards[cIdx - 1], false);
        return;
      }
      if (dir === 'down') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (removes[cIdx]) focusFavEl(removes[cIdx], false);
        else if (cIdx + cols < cards.length) focusFavEl(cards[cIdx + cols], false);
        return;
      }
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (cIdx - cols >= 0) focusFavEl(cards[cIdx - cols], false);
        else if (activeFilter) focusFavEl(activeFilter, true);
        return;
      }
    }

    // 4. Botón "Quitar de favoritos" debajo de cada tarjeta
    const rIdx = removes.indexOf(active);
    if (rIdx !== -1) {
      const cols = getGridCols(cards);
      if (dir === 'up' && cards[rIdx]) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(cards[rIdx], false);
        return;
      }
      if (dir === 'down' && rIdx + cols < cards.length) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(cards[rIdx + cols], false);
        return;
      }
      if (dir === 'right' && rIdx + 1 < removes.length) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(removes[rIdx + 1], false);
        return;
      }
      if (dir === 'left' && rIdx - 1 >= 0) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusFavEl(removes[rIdx - 1], false);
        return;
      }
    }
  }, true);
})();