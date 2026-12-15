'use strict';

(function initCashOpeningCycle(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MacroxelCashOpeningCycle = api;
})(typeof window !== 'undefined' ? window : globalThis, function buildCashOpeningCycle() {
  const VERSION = 1;
  const STORAGE_KEY = 'macroxel:control:fondo_inicial_ciclos:v2';

  function normalizeUser(value) {
    return String(value || '')
      .trim()
      .toUpperCase();
  }

  function normalizeCycle(value, fallbackUser = '') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const amount = Number(value.amount ?? value.monto);
    if (!Number.isFinite(amount) || amount < 0) return null;
    const user = normalizeUser(value.user || value.usuario || fallbackUser);
    if (!user) return null;
    return {
      user,
      amount,
      openedAt: String(value.openedAt || value.abiertoEn || value.capturadoEn || '')
    };
  }

  function normalizeState(value = {}) {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const rawCycles = source.openByUser && typeof source.openByUser === 'object' && !Array.isArray(source.openByUser)
      ? source.openByUser
      : {};
    const openByUser = {};
    Object.entries(rawCycles).forEach(([key, rawCycle]) => {
      const user = normalizeUser(key);
      const cycle = normalizeCycle(rawCycle, user);
      if (user && cycle) openByUser[user] = cycle;
    });
    return { version: VERSION, openByUser };
  }

  function parseState(serialized) {
    if (serialized && typeof serialized === 'object') return normalizeState(serialized);
    try {
      return normalizeState(JSON.parse(String(serialized || '{}')));
    } catch (_) {
      return normalizeState();
    }
  }

  function getOpenCycle(state, user) {
    const key = normalizeUser(user);
    if (!key) return null;
    const normalized = normalizeState(state);
    const cycle = normalized.openByUser[key];
    return cycle ? { ...cycle } : null;
  }

  function openCycle(state, options = {}) {
    const user = normalizeUser(options.user || options.usuario);
    const amount = Number(options.amount ?? options.monto);
    if (!user) throw new Error('El usuario de la apertura de caja es obligatorio.');
    if (!Number.isFinite(amount) || amount < 0) throw new Error('El fondo inicial debe ser un importe igual o mayor a cero.');
    const normalized = normalizeState(state);
    return {
      version: VERSION,
      openByUser: {
        ...normalized.openByUser,
        [user]: {
          user,
          amount,
          openedAt: String(options.openedAt || options.abiertoEn || new Date().toISOString())
        }
      }
    };
  }

  function closeCycle(state, user) {
    const key = normalizeUser(user);
    const normalized = normalizeState(state);
    if (!key || !normalized.openByUser[key]) return normalized;
    const openByUser = { ...normalized.openByUser };
    delete openByUser[key];
    return { version: VERSION, openByUser };
  }

  function hasOpenCycle(state, user) {
    return Boolean(getOpenCycle(state, user));
  }

  return Object.freeze({
    VERSION,
    STORAGE_KEY,
    normalizeUser,
    normalizeCycle,
    normalizeState,
    parseState,
    getOpenCycle,
    openCycle,
    closeCycle,
    hasOpenCycle
  });
});
