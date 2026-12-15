(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MacroxelKardexClassification = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EXIT_MOVEMENTS = Object.freeze([
    'SALIDA', 'CADUCIDAD', 'APERTURA DE CAJA', 'APERTURA CAJA',
    'DEVOLUCION A PROVEEDOR', 'DEVOLUCION PROVEEDOR', 'CUARENTENA',
    'DANADO', 'TRASPASO', 'DESTRUCCION'
  ]);

  function normalize(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function folioPrefix(value) {
    const match = normalize(value).match(/^(VE|EN|SA|CF|CV|AB)\s+\d+$/);
    return match ? match[1] : '';
  }

  function operationKind({ folio = '', movimiento = '' } = {}) {
    const prefix = folioPrefix(folio);
    const movement = normalize(movimiento);
    // Los folios operativos prevalecen: un conteo CF- no es VENTA, aunque
    // INVENTARIO contenga las letras "VENTA" en su interior.
    if (prefix === 'CF' || /^AJUSTE (?:DE )?INVENTARIO FISICO(?: |$)/.test(movement)
        || /^CONTEO(?: FISICO| DE INVENTARIO| INVENTARIO)?(?: |$)/.test(movement)) return 'CONTEO';
    if (prefix === 'VE') return 'VENTA';
    if (prefix === 'EN') return 'ENTRADA';
    // Una apertura/venta por pieza genera un movimiento ENTRADA INTERNA
    // con el mismo folio SA de la salida: el movimiento explícito prevalece.
    if (prefix === 'SA' && /^(?:ENTRADA|ADQUISICION)(?: |$)/.test(movement)) return 'ENTRADA';
    if (prefix === 'SA') return 'SALIDA';
    if (/^VENTA(?: |$)/.test(movement)) return 'VENTA';
    if (/^(?:ENTRADA|ADQUISICION)(?: |$)/.test(movement)) return 'ENTRADA';
    if (EXIT_MOVEMENTS.some(value => movement === value || movement.startsWith(value + ' '))) return 'SALIDA';
    return movement;
  }

  function isCancelled({ movimiento = '', observaciones = '', rowClass = '', dataset = {} } = {}) {
    const data = dataset && typeof dataset === 'object' ? dataset : {};
    const flag = value => ['1', 'TRUE', 'SI', 'YES'].includes(normalize(value));
    if (flag(data.registroCancelado) || flag(data.ventaCancelada) || flag(data.cancelacionVenta)) return true;
    if (normalize(data.tipoCancelacion)) return true;
    return normalize(movimiento).includes('CANCELAD')
      || normalize(observaciones).includes('CANCELAD')
      || normalize(rowClass).includes('CANCELAD');
  }

  function matches(row = {}, filter = '') {
    const selected = normalize(filter);
    if (!selected) return true;
    if (selected === 'CANCELADO' || selected === 'CANCELADOS') return isCancelled(row);
    if (selected === 'VENTA' || selected === 'ENTRADA' || selected === 'SALIDA' || selected === 'CONTEO') {
      return operationKind(row) === selected;
    }
    return normalize(row.movimiento) === selected;
  }

  function sqlPredicate(filter = '') {
    const selected = normalize(filter);
    if (!selected) return { clause: '', params: [] };
    if (selected === 'CANCELADO' || selected === 'CANCELADOS') {
      return {
        clause: ` AND (
          cancelacion_venta = 1 OR tipo_cancelacion <> '' OR
          movement_key LIKE '%CANCELAD%' OR UPPER(observaciones) LIKE '%CANCELAD%' OR
          UPPER(row_class) LIKE '%CANCELAD%' OR
          attrs_json LIKE '%"registroCancelado":"1"%' OR
          attrs_json LIKE '%"ventaCancelada":"1"%' OR
          attrs_json LIKE '%"cancelacionVenta":"1"%'
        )`,
        params: []
      };
    }
    if (selected === 'CONTEO') {
      return { clause: " AND (folio_prefix = 'CF' OR movement_key LIKE 'AJUSTE INVENTARIO FISICO%' OR movement_key LIKE 'AJUSTE DE INVENTARIO FISICO%' OR movement_key LIKE 'CONTEO%')", params: [] };
    }
    if (selected === 'VENTA') {
      // Coincidencia por palabra inicial, NUNCA un LIKE '%VENTA%': INVENTARIO.
      return { clause: " AND (folio_prefix = 'VE' OR (folio_prefix NOT IN ('CF','EN','SA') AND (movement_key = 'VENTA' OR movement_key LIKE 'VENTA %')))", params: [] };
    }
    if (selected === 'ENTRADA') {
      return { clause: " AND (folio_prefix = 'EN' OR (folio_prefix NOT IN ('CF','VE') AND (movement_key = 'ENTRADA' OR movement_key LIKE 'ENTRADA %' OR movement_key = 'ADQUISICION' OR movement_key LIKE 'ADQUISICION %')))", params: [] };
    }
    if (selected === 'SALIDA') {
      const clauses = ["(folio_prefix = 'SA' AND movement_key NOT LIKE 'ENTRADA %' AND movement_key <> 'ENTRADA' AND movement_key NOT LIKE 'ADQUISICION %')", ...EXIT_MOVEMENTS.map(() => "(folio_prefix NOT IN ('CF','VE','EN') AND (movement_key = ? OR movement_key LIKE ?))")];
      return { clause: ` AND (${clauses.join(' OR ')})`, params: EXIT_MOVEMENTS.flatMap(value => [value, `${value} %`]) };
    }
    return { clause: ' AND movement_key = ?', params: [selected] };
  }

  return Object.freeze({
    EXIT_MOVEMENTS,
    normalize,
    folioPrefix,
    operationKind,
    isCancelled,
    matches,
    sqlPredicate
  });
});
