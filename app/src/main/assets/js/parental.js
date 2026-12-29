/* =========================================================
   Control Parental por PIN (4 dígitos en localStorage)
   Pide el PIN CADA VEZ que se selecciona contenido adulto
   Funciona en Películas, TV en Vivo, Series y Favoritos
   ========================================================= */
(function () {
  const PIN_KEY = 'optimus_parental_pin';

  // Palabras clave para detectar contenido adulto en categorías y títulos
  const ADULT_REGEX = /\b(xxx|adulto|adultos|adult|porn|porno|erotico|erotic|18\+|for\s*adults|playboy|brazzers|hustler|venus|sex|hot\s*tv|hentai)\b/i;

  let modalEl = null;
  let currentMode = 'unlock'; // 'setup' | 'unlock'
  let onSuccessCallback = null;
  let allowOneBypass = false; // Permite solo el clic que acaba de validar el PIN

  window.ParentalControl = {
    hasPin() {
      return /^\d{4}$/.test(localStorage.getItem(PIN_KEY) || '');
    },
    getPin() {
      return localStorage.getItem(PIN_KEY) || '';
    },
    setPin(pin) {
      if (/^\d{4}$/.test(pin)) {
        localStorage.setItem(PIN_KEY, pin);
        return true;
      }
      return false;
    },
    isAdultText(text) {
      if (!text) return false;
      return ADULT_REGEX.test(String(text));
    },
    requireAccess(labelText, callback) {
      if (!this.hasPin()) {
        onSuccessCallback = callback;
        openModal('setup');
        return false;
      }
      if (!this.isAdultText(labelText)) {
        if (typeof callback === 'function') callback();
        return true;
      }
      // Si acaba de validar el PIN para esta acción exacta, permite pasar una vez
      if (allowOneBypass) {
        allowOneBypass = false;
        if (typeof callback === 'function') callback();
        return true;
      }
      onSuccessCallback = callback;
      openModal('unlock');
      return false;
    },
    isOpen() {
      return !!(modalEl && modalEl.style.display === 'flex');
    },
    handleBack() {
      if (this.isOpen()) {
        if (currentMode === 'setup') return true; // Obliga a crear el PIN la primera vez
        closeModal();
        return true;
      }
      return false;
    }
  };

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.id = 'parental-modal';
    modalEl.style.cssText = `
      position: fixed; inset: 0; z-index: 100001;
      background: rgba(0, 0, 0, 0.92);
      display: none; align-items: center; justify-content: center;
      font-family: Arial, sans-serif; color: #fff;
    `;
    modalEl.innerHTML = `
      <div style="background:#14251D; border:2px solid #FFD600; border-radius:14px; padding:28px; width:360px; max-width:92vw; text-align:center; box-shadow:0 18px 48px rgba(0,0,0,0.7);">
        <h2 id="parental-title" style="margin:0 0 8px; font-size:22px; color:#FFD600;">Control Parental</h2>
        <p id="parental-desc" style="margin:0 0 18px; font-size:14px; color:#D6E5DC; line-height:1.4;"></p>
        <input id="parental-pin-input" type="password" inputmode="numeric" maxlength="4" placeholder="••••"
          style="width:170px; font-size:28px; letter-spacing:10px; text-align:center; padding:8px; border-radius:8px; border:2px solid #2D493B; background:#0B1411; color:#fff; outline:none;" />
        <p id="parental-pin-error" style="color:#ff6b6b; font-size:13px; min-height:18px; margin:10px 0 14px;"></p>
        <div style="display:flex; gap:12px; justify-content:center;">
          <button id="parental-btn-cancel" type="button" tabindex="0"
            style="padding:10px 20px; border-radius:8px; border:1px solid #365846; background:#1D4936; color:#fff; font-size:14px; cursor:pointer;">Cancelar</button>
          <button id="parental-btn-ok" type="button" tabindex="0"
            style="padding:10px 20px; border-radius:8px; border:1px solid #FFD600; background:#FFD600; color:#07150E; font-weight:bold; font-size:14px; cursor:pointer;">Guardar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    const input = modalEl.querySelector('#parental-pin-input');
    const err = modalEl.querySelector('#parental-pin-error');
    const btnOk = modalEl.querySelector('#parental-btn-ok');
    const btnCancel = modalEl.querySelector('#parental-btn-cancel');

    function submit() {
      const val = input.value.trim();
      if (currentMode === 'setup') {
        if (!/^\d{4}$/.test(val)) {
          err.textContent = 'Debe ser exactamente 4 números';
          input.focus();
          return;
        }
        window.ParentalControl.setPin(val);
        const cb = onSuccessCallback;
        closeModal();
        if (typeof cb === 'function') cb();
        return;
      }

      if (val === window.ParentalControl.getPin()) {
        const cb = onSuccessCallback;
        closeModal();
        // Autoriza únicamente esta acción; la próxima vez volverá a pedir el PIN
        allowOneBypass = true;
        if (typeof cb === 'function') cb();
        setTimeout(() => { allowOneBypass = false; }, 100);
      } else {
        err.textContent = 'PIN incorrecto';
        input.value = '';
        input.focus();
      }
    }

    btnOk.addEventListener('click', submit);
    btnCancel.addEventListener('click', () => {
      if (currentMode !== 'setup') closeModal();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); }
      if (e.key === 'Escape' && currentMode !== 'setup') { e.preventDefault(); e.stopPropagation(); closeModal(); }
    });
  }

  function openModal(mode) {
    ensureModal();
    currentMode = mode;
    const title = modalEl.querySelector('#parental-title');
    const desc = modalEl.querySelector('#parental-desc');
    const btnOk = modalEl.querySelector('#parental-btn-ok');
    const btnCancel = modalEl.querySelector('#parental-btn-cancel');
    const input = modalEl.querySelector('#parental-pin-input');
    const err = modalEl.querySelector('#parental-pin-error');

    err.textContent = '';
    input.value = '';

    if (mode === 'setup') {
      title.textContent = 'Configurar PIN Parental';
      desc.textContent = 'Crea un código de 4 dígitos para proteger el contenido adulto en TV, Películas, Series y Favoritos.';
      btnOk.textContent = 'Guardar PIN';
      btnCancel.style.display = 'none';
    } else {
      title.textContent = 'Control Parental';
      desc.textContent = 'Ingresa tu PIN de 4 dígitos para acceder a este contenido.';
      btnOk.textContent = 'Desbloquear';
      btnCancel.style.display = 'inline-block';
    }

    modalEl.style.display = 'flex';
    setTimeout(() => input.focus(), 120);
  }

  function closeModal() {
    if (modalEl) modalEl.style.display = 'none';
    onSuccessCallback = null;
  }

  // Envolver showMovieDetail, openSeriesDetails y playLiveChannel si existen
  function hookContentFunctions() {
    const wrap = (fnName) => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__parentalWrapped) return;
      const wrapped = function (item) {
        const label = (item && (item.name || item.title || item.category_name)) || '';
        return window.ParentalControl.requireAccess(label, () => orig.apply(this, arguments));
      };
      wrapped.__parentalWrapped = true;
      window[fnName] = wrapped;
    };
    wrap('showMovieDetail');
    wrap('openSeriesDetails');
    wrap('playLiveChannel');
  }

  // Interceptar clics en categorías y tarjetas de Películas, TV en vivo, Series y Favoritos
  document.addEventListener('click', (e) => {
    if (window.ParentalControl.isOpen()) return;
    if (allowOneBypass) {
      allowOneBypass = false;
      return;
    }

    const target = e.target.closest(
      '#categoryList .category-chip, #liveCategoryList .category-chip, #seriesCategoryList .category-chip, ' +
      '#movieGrid .movie-card, #liveGrid .live-channel-card, #seriesGrid .movie-card, #favoritesGrid .movie-card'
    );
    if (!target) return;

    const text = (target.textContent || '').trim();
    if (!window.ParentalControl.isAdultText(text)) return;

    // Bloquea el clic y pide PIN; si es correcto, deja pasar solo este clic
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    window.ParentalControl.requireAccess(text, () => target.click());
  }, true);

  // Conectar con el botón Atrás del Chromecast 4K
  const prevBack = window.handleAndroidBack;
  window.handleAndroidBack = function () {
    if (window.ParentalControl.handleBack()) return true;
    return typeof prevBack === 'function' ? prevBack() : false;
  };

  // Arrancar hooks y pedir PIN si aún no existe en localStorage
  window.addEventListener('DOMContentLoaded', () => {
    hookContentFunctions();
    if (!window.ParentalControl.hasPin()) {
      openModal('setup');
    }
  });
})();