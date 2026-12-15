(() => {
  'use strict';

  window.__macroxelSqliteConfigReady = false;

  const estado = {
    iniciadoEn: Date.now(),
    completo: false,
    ultimoError: '',
    ultimaEtapa: 'INICIO'
  };

  const byId = id => document.getElementById(id);

  function actualizarEtapa(texto = '', porcentaje = null) {
    estado.ultimaEtapa = String(texto || estado.ultimaEtapa || 'INICIO');
    const panel = byId('login-rs-preload');
    const textoEl = byId('login-rs-preload-text');
    const cuentaEl = byId('login-rs-preload-count');
    const barraEl = byId('login-rs-preload-bar');
    if (!panel || !textoEl || !cuentaEl || !barraEl) return;
    if (texto) textoEl.textContent = texto;
    if (porcentaje !== null && Number.isFinite(Number(porcentaje))) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(porcentaje))));
      cuentaEl.textContent = `${pct}%`;
      barraEl.style.width = `${pct}%`;
    }
  }

  function pintarIdentidad() {
    const el = byId('login-device-id');
    if (!el || String(el.textContent || '').trim().toUpperCase() !== 'GENERANDO...') return;
    try {
      const info = window.macroxelElectron?.identidadEquipoSync?.();
      const id = String(info?.id || '').trim().toUpperCase();
      if (id) el.textContent = id;
    } catch (_) {}
  }

  function registrarError(error) {
    if (estado.completo) return;
    const texto = String(error?.message || error || '').trim();
    if (!texto) return;
    estado.ultimoError = texto;
  }

  function completar() {
    estado.completo = true;
  }

  window.addEventListener('error', event => {
    if (estado.completo) return;
    registrarError(event?.error || event?.message || '');
  });
  window.addEventListener('unhandledrejection', event => {
    if (estado.completo) return;
    registrarError(event?.reason || '');
  });

  // Solo muestra un error de arranque si el bloque principal realmente no llegó
  // a completar su inicialización. No convierte errores secundarios en un falso
  // bloqueo del login.
  setTimeout(() => {
    if (estado.completo || !estado.ultimoError) return;
    const err = byId('login-error');
    if (!err || err.textContent) return;
    err.textContent = `NO SE PUDO INICIAR MACROXEL: ${estado.ultimoError}`.toUpperCase();
  }, 4500);

  actualizarEtapa('Preparando sistema...', 1);
  pintarIdentidad();
  setTimeout(pintarIdentidad, 350);
  setTimeout(pintarIdentidad, 1000);

  window.MacroxelArranque = Object.freeze({
    actualizarEtapa,
    pintarIdentidad,
    registrarError,
    completar,
    estado
  });
})();
