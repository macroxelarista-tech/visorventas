(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MacroxelSqliteStrategy = Object.assign({}, root.MacroxelSqliteStrategy || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function n(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? Math.max(0, numero) : 0;
  }

  function evaluarEstado({ kardexRows = 0, operativoBytes = 0, flushPromedioMs = 0, memoriaPicoMB = 0 } = {}) {
    const datos = {
      kardexRows: n(kardexRows),
      operativoBytes: n(operativoBytes),
      flushPromedioMs: n(flushPromedioMs),
      memoriaPicoMB: n(memoriaPicoMB)
    };
    const motivos = [];
    if (datos.kardexRows >= 1000000) motivos.push('KARDEX_MAYOR_O_IGUAL_1000000');
    if (datos.operativoBytes >= 1024 * 1024 * 1024) motivos.push('BASE_OPERATIVA_MAYOR_O_IGUAL_1GB');
    if (datos.flushPromedioMs >= 1200) motivos.push('GUARDADO_PROMEDIO_MAYOR_O_IGUAL_1200MS');
    if (datos.memoriaPicoMB >= 600) motivos.push('MEMORIA_PICO_MAYOR_O_IGUAL_600MB');

    let nivel = 'SQLITE_NATIVO_ESTABLE';
    if (motivos.length >= 2 || datos.flushPromedioMs >= 2500) nivel = 'SQLITE_NATIVO_REQUIERE_MANTENIMIENTO';
    else if (motivos.length === 1) nivel = 'SQLITE_NATIVO_VIGILAR';

    const recomendacion = nivel === 'SQLITE_NATIVO_REQUIERE_MANTENIMIENTO'
      ? 'Ejecutar checkpoint WAL, verificar índices y revisar consultas lentas antes de continuar creciendo.'
      : nivel === 'SQLITE_NATIVO_VIGILAR'
        ? 'Mantener SQLite nativo y vigilar tamaño, memoria y tiempos de guardado.'
        : 'SQLite nativo opera dentro de los límites previstos; conservar WAL, transacciones e índices actuales.';

    return { motor: 'better-sqlite3', nivel, motivos, datos, recomendacion };
  }

  return Object.freeze({ evaluarEstado });
});
