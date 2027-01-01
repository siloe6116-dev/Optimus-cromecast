/* =========================================================
   Módulo aislado: TV en Vivo (Optimus IPTV)
   Editar solo este archivo y su CSS para cambios aquí
   ========================================================= */

// ================= MAPA DE LOGOS REALES POR NOMBRE =================
const LIVE_LOGO_MAP = {
  'tooncast': 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Tooncast_logo_2008.svg/512px-Tooncast_logo_2008.svg.png',
  'once niños': 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Once_Ni%C3%B1os_logo.svg/512px-Once_Ni%C3%B1os_logo.svg.png',
  'nickelodeon': 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Nickelodeon_2009_logo.svg/512px-Nickelodeon_2009_logo.svg.png',
  'nick en español': 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Nickelodeon_2009_logo.svg/512px-Nickelodeon_2009_logo.svg.png',
  'nick jr': 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/Nick_Jr._logo_2009.svg/512px-Nick_Jr._logo_2009.svg.png',
  'nick teen': 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/TeenNick_logo.svg/512px-TeenNick_logo.svg.png',
  'dreamworks': 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/DreamWorks_Channel_logo.svg/512px-DreamWorks_Channel_logo.svg.png',
  'disney jr': 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Disney_Junior_logo.svg/512px-Disney_Junior_logo.svg.png',
  'disney channel': 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d2/Disney_Channel_logo.svg/512px-Disney_Channel_logo.svg.png',
  'discovery kids': 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Discovery_Kids_logo.svg/512px-Discovery_Kids_logo.svg.png',
  'cartoon network': 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Cartoon_Network_2010_logo.svg/512px-Cartoon_Network_2010_logo.svg.png',
  'cartoonito': 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Cartoonito_-_Logo_2021.svg/512px-Cartoonito_-_Logo_2021.svg.png',
  'baby first': 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/BabyFirst_logo.svg/512px-BabyFirst_logo.svg.png'
};

function getCustomLogoUrl(channelName) {
  const clean = String(channelName || '').toLowerCase();
  for (const [keyword, url] of Object.entries(LIVE_LOGO_MAP)) {
    if (clean.includes(keyword)) return url;
  }
  return '';
}

// ================= TV EN VIVO (módulo independiente) =================
let liveAllChannels = [];
let liveFilteredChannels = [];
let liveCurrentCategory = 'all';
let liveHls = null;
let liveHideTimer = null;
let lastFocusedLiveChannelId = null;
let lastFocusedLiveCardEl = null;
const liveScreen = $('liveScreen');
const livePlayerScreen = $('livePlayerScreen');
const liveVideo = $('liveVideo');

// Botón de favorito flotante alineado junto al icono de volumen
function ensureLiveFavWrap() {
  let wrap = document.getElementById('liveFavBtnWrap');
  if (!wrap && livePlayerScreen) {
    wrap = document.createElement('div');
    wrap.id = 'liveFavBtnWrap';
    wrap.style.cssText = 'position:absolute;right:122px;bottom:22px;z-index:25;transition:opacity 0.2s ease;';
    livePlayerScreen.appendChild(wrap);
  }
  return wrap;
}

function updateLiveFavButton(ch) {
  if (typeof PerciaFavorites === 'undefined' || !PerciaFavorites.button) return;
  const wrap = ensureLiveFavWrap();
  if (!wrap) return;
  wrap.replaceChildren();
  const favBtn = PerciaFavorites.button('live', ch);
  favBtn.classList.add('detail-fav-btn');
  favBtn.style.cssText =
    'position:static!important;width:36px!important;height:36px!important;padding:0!important;' +
    'border-radius:50%!important;background:rgba(11,20,17,0.82)!important;border:2px solid #27A36A!important;' +
    'color:#fff!important;font-size:17px!important;display:inline-flex!important;' +
    'align-items:center!important;justify-content:center!important;cursor:pointer!important;';
  wrap.appendChild(favBtn);
}

// Catálogo global de TV en Vivo para búsqueda instantánea en todo el servidor
let allLiveCatalog = null;
let allLiveCatalogPromise = null;
let allLiveCatalogKey = '';

function getProfileLiveKey() {
  if (!activeProfile) return '';
  return normalizeServer(activeProfile.server) + '|' + (activeProfile.username || '');
}

async function ensureAllLiveCatalog() {
  if (!activeProfile) return [];
  const key = getProfileLiveKey();
  if (allLiveCatalog && allLiveCatalogKey === key) return allLiveCatalog;
  if (allLiveCatalogPromise && allLiveCatalogKey === key) return allLiveCatalogPromise;

  allLiveCatalogKey = key;
  allLiveCatalogPromise = fetchJson(apiUrl(activeProfile, { action: 'get_live_streams' }))
    .then(data => {
      if (Array.isArray(data)) {
        allLiveCatalog = data;
        liveStreamsCache.set(key + '|all', data);
        return data;
      }
      return [];
    })
    .catch(() => [])
    .finally(() => {
      allLiveCatalogPromise = null;
    });

  return allLiveCatalogPromise;
}

function liveMessage(text,type='info') {
  const el=$('liveMessage'); el.textContent=text; el.className='message show '+type;
}
function renderLiveCategories(categories) {
  const wrap=$('liveCategoryList'); wrap.replaceChildren();
  const add=(name,id)=>{
    const b=document.createElement('button');
    b.type='button';
    b.dataset.categoryId=String(id);
    b.className='category-chip'+(String(id)===String(liveCurrentCategory)?' active':'');
    b.textContent=name;
    b.addEventListener('click',()=>{
      liveCurrentCategory=String(id);
      wrap.querySelectorAll('.category-chip').forEach(btn=>btn.classList.remove('active'));
      b.classList.add('active');
      b.focus({preventScroll:true});
      loadLiveChannels(id);
    });
    wrap.appendChild(b);
  };
  add('Todos','all');
  categories.forEach(c=>add(c.category_name||'Sin categoría',c.category_id));
}
let liveCacheKey = '';
let liveCategoriesCache = [];
async function openLiveTV() {
  if(!activeProfile){liveMessage('Primero conecta un perfil Xtream.','error');return;}
  $('catalogScreen').style.display='none'; $('connectionScreen').style.display='none'; liveScreen.style.display='block';
  $('liveSearch').value=''; liveCurrentCategory='all';
  const key = getProfileLiveKey();
  if (liveCacheKey === key && liveCategoriesCache.length && liveAllChannels.length) {
    renderLiveCategories(liveCategoriesCache);
    applyLiveSearch();
    liveMessage('Canales listos.', 'success');
    ensureAllLiveCatalog();
    return;
  }
  liveMessage('Cargando categorías de TV en vivo...');
  try {
    const cats=await fetchJson(apiUrl(activeProfile,{action:'get_live_categories'}));
    if(!Array.isArray(cats)) throw new Error('El servidor no devolvió categorías válidas.');
    liveCategoriesCache = cats;
    renderLiveCategories(cats);
    await loadLiveChannels('all');
    liveCacheKey = key;
    ensureAllLiveCatalog();
  } catch(e) { liveMessage('No se pudieron cargar las categorías: '+e.message,'error'); }
}
const liveStreamsCache = new Map();
async function loadLiveChannels(categoryId='all') {
  const cacheKey = getProfileLiveKey() + '|' + String(categoryId);
  if (liveStreamsCache.has(cacheKey)) {
    liveAllChannels = liveStreamsCache.get(cacheKey);
    applyLiveSearch();
    liveMessage(liveAllChannels.length ? 'Canales listos.' : 'Esta categoría no tiene canales.', liveAllChannels.length ? 'success' : 'info');
    return;
  }
  liveMessage('Cargando canales...'); $('liveGrid').replaceChildren();
  try {
    const params={action:'get_live_streams'};
    if(String(categoryId)!=='all') params.category_id=categoryId;
    const data=await fetchJson(apiUrl(activeProfile,params));
    if(!Array.isArray(data)) throw new Error('Respuesta de canales no válida.');
    liveStreamsCache.set(cacheKey, data);
    if (String(categoryId) === 'all') {
      allLiveCatalog = data;
      allLiveCatalogKey = getProfileLiveKey();
    }
    liveAllChannels=data; applyLiveSearch();
    liveMessage(data.length? 'Canales cargados.':'Esta categoría no tiene canales.',data.length?'success':'info');
  } catch(e) { liveMessage('Error al cargar canales: '+e.message,'error'); }
}

async function applyLiveSearch() {
  const term = $('liveSearch').value.trim().toLowerCase();

  if (!term) {
    liveFilteredChannels = liveAllChannels;
    renderLiveChannels();
    return;
  }

  const key = getProfileLiveKey();
  let source = (allLiveCatalog && allLiveCatalogKey === key) ? allLiveCatalog : null;

  if (!source) {
    liveMessage('Buscando en todos los canales...', 'info');
    source = await ensureAllLiveCatalog();
    const currentTerm = $('liveSearch').value.trim().toLowerCase();
    if (currentTerm !== term) return;
    if (!source || !source.length) {
      source = liveAllChannels;
    }
    liveMessage('Búsqueda global lista.', 'success');
  }

  liveFilteredChannels = source.filter(c =>
    String(c.name || '').toLowerCase().includes(term)
  );
  renderLiveChannels();
}

function renderLiveChannels() {
  const grid=$('liveGrid'); grid.replaceChildren();
  $('liveCount').textContent=liveFilteredChannels.length+' canales';
  liveFilteredChannels.forEach(ch=>{
    const card=document.createElement('button');
    card.type='button';
    card.className='live-channel-card';
    card.dataset.streamId=String(ch.stream_id ?? '');

    const customLogo = getCustomLogoUrl(ch.name);
    const serverLogo = ch.stream_icon || '';
    const logoUrl = customLogo || serverLogo;

    if(logoUrl){
      const img=document.createElement('img');
      img.className='live-channel-logo';
      img.src=logoUrl;
      img.alt=ch.name||'Canal';
      img.loading='lazy';
      img.referrerPolicy='no-referrer';
      img.onerror=()=>{
        if (customLogo && serverLogo && img.src !== serverLogo) {
          img.src = serverLogo;
          return;
        }
        const p=document.createElement('div');
        p.className='live-channel-placeholder';
        p.textContent='📺';
        img.replaceWith(p);
      };
      card.appendChild(img);
    } else {
      const p=document.createElement('div');
      p.className='live-channel-placeholder';
      p.textContent='📺';
      card.appendChild(p);
    }

    const name=document.createElement('span');
    name.className='live-channel-name';
    name.textContent=ch.name||'Canal';
    card.appendChild(name);
    card.addEventListener('click',()=>{
      lastFocusedLiveChannelId = String(ch.stream_id ?? '');
      lastFocusedLiveCardEl = card;
      playLiveChannel(ch);
    });

    grid.appendChild(card);
  });
  if(!liveFilteredChannels.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No hay canales para mostrar.';grid.appendChild(empty);}
}

let liveSearchDebounceTimer = null;
$('liveSearch').addEventListener('input', () => {
  if (liveSearchDebounceTimer) clearTimeout(liveSearchDebounceTimer);
  liveSearchDebounceTimer = setTimeout(applyLiveSearch, 180);
});
$('openLiveButton').addEventListener('click',openLiveTV);
$('liveBackButton').addEventListener('click',()=>{liveScreen.style.display='none';$('catalogScreen').style.display='block';window.scrollTo({top:0,behavior:'smooth'});});

function liveStreamUrl(ch) {
  const base=normalizeServer(activeProfile.server);
  const id=encodeURIComponent(ch.stream_id);
  const user=encodeURIComponent(activeProfile.username), pass=encodeURIComponent(activeProfile.password);
  return `${base}/live/${user}/${pass}/${id}.m3u8`;
}
function showLivePlayerError(text) {
  const el=$('livePlayerMessage');
  el.textContent=text;
  el.classList.add('show');
}
function showLiveControls(){
  $('livePlayerTopbar').classList.remove('hidden');
  $('backLivePlayer').classList.remove('hidden');
  const favWrap = document.getElementById('liveFavBtnWrap');
  if (favWrap) {
    favWrap.classList.remove('hidden');
    favWrap.style.opacity = '1';
    favWrap.style.pointerEvents = 'auto';
  }
  clearTimeout(liveHideTimer);
  liveHideTimer=setTimeout(()=>{
    $('livePlayerTopbar').classList.add('hidden');
    $('backLivePlayer').classList.add('hidden');
    const fw = document.getElementById('liveFavBtnWrap');
    if (fw) {
      fw.classList.add('hidden');
      fw.style.opacity = '0';
      fw.style.pointerEvents = 'none';
    }
  },5000);
}
async function playLiveChannel(ch) {
  stopLivePlayback();
  lastFocusedLiveChannelId = String(ch.stream_id ?? '');
  $('livePlayerTitle').textContent=ch.name||'TV EN VIVO';
  $('livePlayerMessage').classList.remove('show');
  $('livePlayerMessage').textContent='Conectando al canal...';
  livePlayerScreen.classList.add('active');
  updateLiveFavButton(ch);
  showLiveControls();
  const url=liveStreamUrl(ch);
  liveVideo.onerror=()=>showLivePlayerError('No se pudo abrir el flujo HLS. Verifica que tu servidor Xtream permita enlaces .m3u8 y que el canal esté activo.');
  if(window.Hls && Hls.isSupported()){
    let liveManifestRetries = 0;
    let liveTsFallbackTried = false;
    liveHls=new Hls({
      enableWorker:true,
      lowLatencyMode:false,
      backBufferLength:30,
      manifestLoadingTimeOut:15000,
      manifestLoadingMaxRetry:3,
      manifestLoadingRetryDelay:1000,
      levelLoadingTimeOut:15000,
      fragLoadingTimeOut:20000
    });
    liveHls.on(Hls.Events.ERROR,(_,data)=>{
      if(!data.fatal) return;
      const code = (data.response && data.response.code) ? ' HTTP ' + data.response.code : '';
      const detail = data.details || data.type || 'error desconocido';
      if(data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR || data.type === Hls.ErrorTypes.NETWORK_ERROR){
        if(liveManifestRetries < 2){
          liveManifestRetries++;
          showLivePlayerError('Reintentando canal ('+liveManifestRetries+'/2)...'+code);
          setTimeout(()=>{ if(liveHls){ liveHls.startLoad(-1); } }, 1200);
          return;
        }
        if(!liveTsFallbackTried){
          liveTsFallbackTried = true;
          const base = normalizeServer(activeProfile.server);
          const id = encodeURIComponent(ch.stream_id);
          const user = encodeURIComponent(activeProfile.username), pass = encodeURIComponent(activeProfile.password);
          const tsUrl = `${base}/live/${user}/${pass}/${id}.ts`;
          showLivePlayerError('Probando flujo directo (.ts) para este canal...'+code);
          if(liveHls){ liveHls.destroy(); liveHls=null; }
          liveVideo.onerror = ()=>showLivePlayerError('Error HLS: '+detail+code+'. El canal no responde en .m3u8 ni en .ts (revisa si está activo, CORS o límite de conexiones).');
          liveVideo.src = tsUrl;
          liveVideo.play().catch(()=>showLivePlayerError('No se pudo iniciar el flujo directo (.ts)'+code+'.'));
          return;
        }
      }
      if(data.type === Hls.ErrorTypes.MEDIA_ERROR){
        showLivePlayerError('Recuperando decodificación de video...'+code);
        liveHls.recoverMediaError();
        return;
      }
      showLivePlayerError('Error HLS: '+detail+code+'. El servidor debe permitir reproducción HLS (.m3u8).');
      liveHls.destroy(); liveHls=null;
    });
    liveHls.on(Hls.Events.MANIFEST_PARSED,()=>{
      $('livePlayerMessage').classList.remove('show');
      liveVideo.play().catch(()=>showLivePlayerError('Pulsa reproducir para iniciar el canal.'));
    });
    liveHls.loadSource(url);
    liveHls.attachMedia(liveVideo);
  } else if(liveVideo.canPlayType('application/vnd.apple.mpegurl')) {
    liveVideo.src=url;
    liveVideo.play().catch(()=>showLivePlayerError('El teléfono no pudo iniciar el flujo HLS.'));
  } else {
    showLivePlayerError('Este WebView no admite HLS. Actualiza Android System WebView o Chrome.');
  }
}
function stopLivePlayback(){clearTimeout(liveHideTimer);if(liveHls){liveHls.destroy();liveHls=null;}liveVideo.pause();liveVideo.removeAttribute('src');liveVideo.load();}
function restoreLastLiveChannelFocus(){
  let target = (lastFocusedLiveCardEl && document.body.contains(lastFocusedLiveCardEl))
    ? lastFocusedLiveCardEl
    : null;
  if (!target && lastFocusedLiveChannelId) {
    target = Array.from(document.querySelectorAll('#liveGrid .live-channel-card'))
      .find(el => el.dataset.streamId === lastFocusedLiveChannelId) || null;
  }
  if (!target) return;
  setTimeout(()=>{
    if (!target || !document.body.contains(target)) return;
    target.focus({preventScroll:true});
    const r = target.getBoundingClientRect();
    let topSafe = 14;
    const nav = document.getElementById('globalFixedNav');
    if (nav) topSafe = Math.max(topSafe, nav.getBoundingClientRect().bottom + 14);
    const hdr = document.querySelector('#liveScreen .section-sticky-header');
    if (hdr) topSafe = Math.max(topSafe, hdr.getBoundingClientRect().bottom + 14);
    const bottomSafe = window.innerHeight - 18;
    if (r.top < topSafe) {
      window.scrollBy({ top: r.top - topSafe, left: 0, behavior: 'auto' });
    } else if (r.bottom > bottomSafe) {
      window.scrollBy({ top: r.bottom - bottomSafe, left: 0, behavior: 'auto' });
    }
  }, 50);
}
function closeLivePlayer(){
  stopLivePlayback();
  livePlayerScreen.classList.remove('active');
  restoreLastLiveChannelFocus();
}
$('closeLivePlayer').addEventListener('click',closeLivePlayer);
$('backLivePlayer').addEventListener('click',closeLivePlayer);

window.handleAndroidBack = function() {
  if (livePlayerScreen.classList.contains('active')) {
    closeLivePlayer();
    return true;
  }
  return false;
};
document.addEventListener('keydown', event => {
  if ((event.key === 'Escape' || event.key === 'Backspace') &&
      livePlayerScreen.classList.contains('active')) {
    event.preventDefault();
    closeLivePlayer();
  }
});
function revealLiveOverlay(e){
  if (e.target && e.target.closest && e.target.closest('#backLivePlayer,#closeLivePlayer,#liveFavBtnWrap')) return;
  showLiveControls();
}
livePlayerScreen.addEventListener('pointerdown', revealLiveOverlay, true);
livePlayerScreen.addEventListener('touchstart', revealLiveOverlay, {capture:true, passive:true});
livePlayerScreen.addEventListener('click', revealLiveOverlay, true);

/* ================= Teclado virtual D-pad para TV en Vivo ================= */
(function(){
  const searchInput = document.getElementById('liveSearch');
  const screenEl = document.getElementById('liveScreen');
  if (!searchInput || !screenEl) return;

  let vk = document.getElementById('liveVirtualKeyboard');
  if (!vk) {
    vk = document.createElement('div');
    vk.id = 'liveVirtualKeyboard';
    vk.innerHTML =
      '<div id="liveVkHeader">' +
        '<span>Buscar canal:</span>' +
        '<div id="liveVkPreview">(vacío)</div>' +
      '</div>' +
      '<div id="liveVkKeys"></div>';
    document.body.appendChild(vk);
  }

  const keysBox = document.getElementById('liveVkKeys');
  const preview = document.getElementById('liveVkPreview');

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

  window.openLiveKeyboard = openKeyboard;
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

  function isLiveDir(e) {
    const k = e.keyCode || e.which;
    if (e.key === 'ArrowLeft'  || e.key === 'Left'  || k === 37 || k === 21) return 'left';
    if (e.key === 'ArrowUp'    || e.key === 'Up'    || k === 38 || k === 19) return 'up';
    if (e.key === 'ArrowRight' || e.key === 'Right' || k === 39 || k === 22) return 'right';
    if (e.key === 'ArrowDown'  || e.key === 'Down'  || k === 40 || k === 20) return 'down';
    return null;
  }

  function isLiveOk(e) {
    const k = e.keyCode || e.which;
    return e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === 'Select' ||
           k === 13 || k === 23 || k === 66;
  }

  function focusLiveEl(el, alignCenter = false) {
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
    const hdr = document.querySelector('#liveScreen .section-sticky-header');
    if (hdr) topSafe = Math.max(topSafe, hdr.getBoundingClientRect().bottom + 14);
    const bottomSafe = window.innerHeight - 18;
    if (r.top < topSafe) {
      window.scrollBy({ top: r.top - topSafe, left: 0, behavior: 'auto' });
    } else if (r.bottom > bottomSafe) {
      window.scrollBy({ top: r.bottom - bottomSafe, left: 0, behavior: 'auto' });
    }
  }

  function getLiveCards() {
    return Array.from(document.querySelectorAll('#liveGrid .live-channel-card')).filter(el => el.offsetParent !== null);
  }

  function getTopNavLiveBtn() {
    return document.getElementById('navLiveButton') || document.querySelector('#globalFixedNav .nav-btn.is-active') || document.querySelector('#globalFixedNav .nav-btn');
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
      const dirVk = isLiveDir(e);
      const okVk = isLiveOk(e);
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
    if (livePlayerScreen.classList.contains('active')) return;

    const active = document.activeElement;
    const dir = isLiveDir(e);

    if (isLiveOk(e) && active === searchInput) {
      e.preventDefault();
      e.stopPropagation();
      openKeyboard();
      return;
    }

    if (!dir) return;

    const getTargetCategory = () =>
      document.querySelector('#liveCategoryList .category-chip.active') ||
      document.querySelector('#liveCategoryList .category-chip');

    if (active && active.closest('#globalFixedNav') && dir === 'down') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      focusLiveEl(searchInput, false);
      return;
    }

    if (active === searchInput) {
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusLiveEl(getTopNavLiveBtn(), true);
        return;
      }
      if (dir === 'down') {
        const targetCat = getTargetCategory();
        if (targetCat) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusLiveEl(targetCat, true);
        }
        return;
      }
    }

    const cats = Array.from(document.querySelectorAll('#liveCategoryList .category-chip'));
    const catIdx = cats.indexOf(active);
    if (catIdx !== -1) {
      if (dir === 'left') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusLiveEl(cats[Math.max(0, catIdx - 1)], true);
        return;
      }
      if (dir === 'right') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusLiveEl(cats[Math.min(cats.length - 1, catIdx + 1)], true);
        return;
      }
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusLiveEl(searchInput, false);
        return;
      }
      if (dir === 'down') {
        const cards = getLiveCards();
        if (cards.length) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusLiveEl(cards[0], false);
        }
        return;
      }
    }

    const cards = getLiveCards();
    const cardIdx = cards.indexOf(active);
    if (cardIdx !== -1) {
      const cols = getGridCols(cards);
      if (dir === 'right') {
        if (cardIdx + 1 < cards.length) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusLiveEl(cards[cardIdx + 1], false);
        }
        return;
      }
      if (dir === 'left') {
        if (cardIdx - 1 >= 0) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          focusLiveEl(cards[cardIdx - 1], false);
        }
        return;
      }
      if (dir === 'down') {
        const target = Math.min(cards.length - 1, cardIdx + cols);
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        focusLiveEl(cards[target], false);
        return;
      }
      if (dir === 'up') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (cardIdx - cols >= 0) {
          focusLiveEl(cards[cardIdx - cols], false);
        } else {
          const targetCat = getTargetCategory();
          if (targetCat) {
            focusLiveEl(targetCat, true);
          }
        }
        return;
      }
    }
  }, true);
})();