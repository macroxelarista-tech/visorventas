'use strict';

(function iniciarMacroxelInventoryEntrySync(globalScope, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.MacroxelInventoryEntrySync = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function crearMacroxelInventoryEntrySync() {
  const MAPA_ENTRADA_A_INVENTARIO = Object.freeze([
    [0, 0],  // código
    [1, 1],  // denominación genérica
    [2, 2],  // denominación distintiva
    [3, 3],  // presentación
    [4, 4],  // lote
    [5, 5],  // caducidad
    [7, 8],  // departamento / clasificación
    [8, 9],  // IVA
    [9, 10], // costo
    [10, 11], // precio de venta
    [11, 12]  // IEPS unitario
  ]);

  function texto(valor) {
    return String(valor ?? '').trim().toUpperCase();
  }

  // El costo simbólico (centavos) corresponde al precio de adquisición de
  // una partida obsequiada; no debe reemplazar el costo de referencia existente.
  // La decisión NO altera el costo original que se consigna en Kardex.
  function costoNumerico(valor) {
    const limpio = String(valor ?? '').replace(/[$,\s]/g, '').trim();
    if (!limpio) return 0;
    const numero = Number(limpio);
    return Number.isFinite(numero) && numero >= 0 ? numero : 0;
  }

  function esCostoSimbolicoObsequio(valor) {
    const costo = costoNumerico(valor);
    return costo > 0 && costo < 1;
  }

  function costoInventarioProtegido(costoFactura, costoInventarioAnterior = '', costoReferencia = '') {
    const original = texto(costoFactura);
    if (!esCostoSimbolicoObsequio(original)) return original;
    const previo = texto(costoInventarioAnterior);
    const alterno = texto(costoReferencia);
    // Prioridad: costo vigente del lote, costo regular del mismo producto,
    // costo anterior positivo (aunque sea centavos) y, por último, la factura.
    if (costoNumerico(previo) >= 1) return previo;
    if (costoNumerico(alterno) >= 1) return alterno;
    if (costoNumerico(previo) > 0) return previo;
    return original;
  }

  function combinarCeldasInventarioDesdeEntrada(celdasInventario = [], datosEntrada = []) {
    const actuales = Array.from({ length: 13 }, (_, indice) => texto(celdasInventario[indice]));
    const resultado = actuales.slice();
    const indicesActualizados = [];

    for (const [indiceEntrada, indiceInventario] of MAPA_ENTRADA_A_INVENTARIO) {
      if (indiceEntrada >= datosEntrada.length) continue;
      const nuevo = indiceInventario === 10
        ? costoInventarioProtegido(datosEntrada[indiceEntrada], resultado[indiceInventario])
        : texto(datosEntrada[indiceEntrada]);
      if (resultado[indiceInventario] === nuevo) continue;
      resultado[indiceInventario] = nuevo;
      indicesActualizados.push(indiceInventario);
    }

    return Object.freeze({
      cells: Object.freeze(resultado),
      changed: indicesActualizados.length > 0,
      changedIndexes: Object.freeze(indicesActualizados)
    });
  }

  return Object.freeze({
    MAPA_ENTRADA_A_INVENTARIO,
    esCostoSimbolicoObsequio,
    costoInventarioProtegido,
    combinarCeldasInventarioDesdeEntrada
  });
});
