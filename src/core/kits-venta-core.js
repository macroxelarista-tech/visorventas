'use strict';

(function initMacroxelKitsVentaCore(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MacroxelKitsVentaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function kitsVentaFactory() {
  function texto(value) { return String(value ?? '').trim(); }
  function normal(value) { return texto(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); }
  function entero(value) { return Math.max(1, Math.floor(Number(value || 1) || 1)); }
  function dinero(value) { const n = Number(value || 0); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; }

  function normalizarItem(input = {}) {
    const tipo = normal(input.tipo || input.type || '').includes('SERV') ? 'SERVICIO' : 'PRODUCTO';
    if (tipo === 'SERVICIO') {
      return {
        tipo,
        categoria: texto(input.categoria || input.category || '').toLowerCase(),
        nombre: texto(input.nombre || input.name || '').toUpperCase(),
        monto: dinero(input.monto ?? input.precio ?? input.amount ?? 0),
        ivaTipo: normal(input.ivaTipo || input.taxType || 'GENERAL') || 'GENERAL',
        ivaBase: normal(input.ivaBase || input.taxBase || 'TOTAL') || 'TOTAL',
        cantidad: entero(input.cantidad ?? input.quantity ?? 1)
      };
    }
    return {
      tipo,
      codigo: texto(input.codigo || input.code || '').toUpperCase(),
      generica: texto(input.generica || input.generic || input.nombre || '').toUpperCase(),
      distintiva: texto(input.distintiva || input.brand || '').toUpperCase(),
      presentacion: texto(input.presentacion || input.presentation || '').toUpperCase(),
      cantidad: entero(input.cantidad ?? input.quantity ?? 1)
    };
  }

  function claveItem(input = {}) {
    const item = normalizarItem(input);
    if (item.tipo === 'SERVICIO') return ['SERVICIO', normal(item.categoria), normal(item.nombre)].join('|');
    return ['PRODUCTO', normal(item.codigo), normal(item.generica), normal(item.distintiva), normal(item.presentacion)].join('|');
  }

  function fusionarItems(items = []) {
    const mapa = new Map();
    (Array.isArray(items) ? items : []).forEach(raw => {
      const item = normalizarItem(raw);
      if (item.tipo === 'PRODUCTO' && !(item.codigo || item.generica || item.distintiva)) return;
      if (item.tipo === 'SERVICIO' && !item.nombre) return;
      const clave = claveItem(item);
      if (!mapa.has(clave)) mapa.set(clave, item);
      else mapa.get(clave).cantidad += item.cantidad;
    });
    return Array.from(mapa.values());
  }

  function agregarItem(items = [], nuevo = {}) {
    return fusionarItems([...(Array.isArray(items) ? items : []), nuevo]);
  }

  function normalizarKit(input = {}) {
    const ahora = new Date().toISOString();
    return {
      id: texto(input.id || input.kitId || `KIT-${Date.now().toString(36).toUpperCase()}`),
      nombre: texto(input.nombre || input.name || 'KIT').toUpperCase(),
      items: fusionarItems(input.items),
      creadoEn: texto(input.creadoEn || input.createdAt || ahora),
      actualizadoEn: texto(input.actualizadoEn || input.updatedAt || ahora)
    };
  }

  return { normalizarItem, claveItem, fusionarItems, agregarItem, normalizarKit };
});
