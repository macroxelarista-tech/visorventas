(function(){
const module={exports:{}};
'use strict';

const OPERATION_DIRECTIONS = Object.freeze({
  VENTA: -1,
  SALIDA: -1,
  ENTRADA: 1,
  CANCELACION_VENTA: 1
});

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function operationType(value) {
  return normalizeText(value).replace(/ /g, '_');
}

function numberValue(value) {
  const cleaned = String(value ?? '')
    .replace(/,/g, '')
    .replace(/[^0-9+\-.]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function rowKey(row = {}) {
  return String(row.rowKey || row.key || '').trim();
}

function rowDataset(row = {}) {
  return row?.attrs?.dataset && typeof row.attrs.dataset === 'object'
    ? row.attrs.dataset
    : {};
}

function tableRows(upserts = [], tableId = '') {
  const table = (Array.isArray(upserts) ? upserts : []).find(item => item?.tableId === tableId);
  return Array.isArray(table?.rows) ? table.rows : [];
}

function cloneRow(row = {}) {
  return {
    ...row,
    key: row.key,
    rowKey: row.rowKey,
    cells: Array.isArray(row.cells) ? [...row.cells] : [],
    htmlCells: Array.isArray(row.htmlCells) ? [...row.htmlCells] : [],
    attrs: {
      ...(row.attrs && typeof row.attrs === 'object' ? row.attrs : {}),
      dataset: { ...rowDataset(row) }
    }
  };
}

function isPhysicalProduct(code = '') {
  const value = normalizeText(code);
  return Boolean(value) && !value.startsWith('SERV ');
}

function inventoryLotMatchesKardex(inventoryLot = '', kardexLotAndExpiry = '') {
  const inventory = normalizeText(inventoryLot);
  const kardex = normalizeText(kardexLotAndExpiry);
  if (!inventory || inventory === 'LOTE') {
    return !kardex || kardex === 'SIN LOTE' || kardex === 'NA';
  }
  return kardex === inventory || kardex.startsWith(`${inventory} `);
}

function replaceControlValue(html = '', value = '') {
  const source = String(html ?? '');
  const escaped = String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  if (!source.trim()) return String(value ?? '');
  if (!/<(?:input|select|textarea)\b/i.test(source)) return String(value ?? '');
  if (/<input\b/i.test(source)) {
    if (/\bvalue\s*=\s*(["']).*?\1/i.test(source)) {
      return source.replace(/\bvalue\s*=\s*(["']).*?\1/i, `value="${escaped}"`);
    }
    return source.replace(/<input\b/i, `<input value="${escaped}"`);
  }
  return String(value ?? '');
}

function formatQuantity(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return Number.isInteger(number) ? String(number) : String(Math.round(number * 1000000) / 1000000);
}

function findPreparedInventoryRow(inventoryRows, movement) {
  if (movement.inventoryKey) {
    const exact = inventoryRows.find(row => rowKey(row) === movement.inventoryKey);
    if (exact) return exact;
  }
  const candidates = inventoryRows.filter(row => {
    const cells = Array.isArray(row?.cells) ? row.cells : [];
    return normalizeText(cells[0]) === movement.code
      && inventoryLotMatchesKardex(cells[4], movement.lotAndExpiry);
  });
  if (candidates.length === 1) return candidates[0];
  if (!movement.lotAndExpiry) {
    const byCode = inventoryRows.filter(row => normalizeText(row?.cells?.[0]) === movement.code);
    if (byCode.length === 1) return byCode[0];
  }
  return null;
}

function rebuildInventoryAndKardex({ operation = '', preparedUpserts = [], loadInventoryRow } = {}) {
  const type = operationType(operation);
  const direction = OPERATION_DIRECTIONS[type];
  if (!direction) {
    return {
      ok: true,
      skipped: true,
      operationType: type,
      preparedUpserts,
      inventoryChanges: []
    };
  }

  const inventoryRows = tableRows(preparedUpserts, 'tabla-inventario').map(cloneRow);
  const kardexRows = tableRows(preparedUpserts, 'tabla-kardex').map(cloneRow);
  const inventoryByKey = new Map(inventoryRows.map(row => [rowKey(row), row]).filter(([key]) => key));
  const workingInventory = new Map();
  const inventoryChanges = new Map();
  const missing = [];
  const invalid = [];

  const movements = kardexRows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (Number(a.row.orderIndex || 0) - Number(b.row.orderIndex || 0)) || a.index - b.index);

  movements.forEach(item => {
    const cells = item.row.cells;
    const code = normalizeText(cells[3]);
    const inventarioKeyRegistrada = String(rowDataset(item.row).inventarioKey || '').trim();
    // Los registros sanitarios pueden carecer de código de barras. En ese caso
    // sólo procesar si Kardex conserva la clave exacta de inventario: nunca
    // adivinar por nombre y descontar otra presentación.
    if (!isPhysicalProduct(code) && !(code === '' && inventarioKeyRegistrada)) return;
    const quantity = Math.abs(numberValue(cells[8]) ?? 0);
    if (!(quantity > 0)) {
      invalid.push({ code, reason: 'CANTIDAD INVÁLIDA' });
      return;
    }
    // Una apertura/fraccionamiento se confirma bajo el folio de SALIDA, pero contiene
    // dos movimientos físicos distintos: sale el empaque cerrado y entra el producto
    // suelto generado. La dirección debe resolverse por movimiento para no descontar
    // también la nueva presentación ni exigir que exista antes de crearla.
    const movementType = operationType(cells[7] || '');
    const internalOpeningEntry = type === 'SALIDA' && movementType === 'ENTRADA_INTERNA_POR_APERTURA';
    const movementDirection = internalOpeningEntry ? 1 : direction;
    const entryLikeMovement = type === 'ENTRADA' || internalOpeningEntry;
    const dataset = rowDataset(item.row);
    const movement = {
      code,
      lotAndExpiry: cells[6] || '',
      inventoryKey: String(dataset.inventarioKey || '').trim()
    };
    const preparedInventory = findPreparedInventoryRow(inventoryRows, movement);
    if (!preparedInventory) {
      missing.push({ code, inventoryKey: movement.inventoryKey, lotAndExpiry: normalizeText(movement.lotAndExpiry) });
      return;
    }
    const key = rowKey(preparedInventory);
    if (!key) {
      missing.push({ code, inventoryKey: '', lotAndExpiry: normalizeText(movement.lotAndExpiry) });
      return;
    }

    let current = workingInventory.get(key) || null;
    if (!current) {
      const persisted = typeof loadInventoryRow === 'function' ? loadInventoryRow(key) : null;
      if (!persisted && !entryLikeMovement) {
        missing.push({ code, inventoryKey: key, lotAndExpiry: normalizeText(movement.lotAndExpiry) });
        return;
      }
      const base = cloneRow(persisted || preparedInventory);
      const metadata = entryLikeMovement ? cloneRow(preparedInventory) : base;
      current = {
        persisted: Boolean(persisted),
        row: metadata,
        quantity: persisted ? (numberValue(base.cells[7]) ?? 0) : 0
      };
      current.row.key = key;
      current.row.rowKey = key;
      if (persisted) current.row.orderIndex = base.orderIndex;
      const rev=base.attrs?.dataset?.mxCountRev;
      if(rev)current.row.attrs={...current.row.attrs,dataset:{...current.row.attrs?.dataset,mxCountRev:rev}};
      workingInventory.set(key, current);
    }

    // En una ENTRADA los valores capturados en la partida son autoritativos para
    // el lote existente: costo, precio público, IVA unitario e IEPS unitario.
    // Se aplican en este motor transaccional (no sólo en el DOM) para impedir que
    // una copia visual antigua vuelva a grabar impuestos previos después del COMMIT.
    if (entryLikeMovement) {
      const costoEntrada = numberValue(cells[12]);
      const precioEntrada = numberValue(cells[13]);
      const ivaUnitarioEntrada = numberValue(dataset.ivaUnitarioEntrada);
      const iepsUnitarioEntrada = numberValue(dataset.iepsUnitarioEntrada);
      while (current.row.cells.length < 13) current.row.cells.push('');
      while (current.row.htmlCells.length < current.row.cells.length) current.row.htmlCells.push('');
      if (ivaUnitarioEntrada !== null) {
        current.row.cells[9] = Math.max(0, ivaUnitarioEntrada).toFixed(6);
        current.row.htmlCells[9] = replaceControlValue(current.row.htmlCells[9], current.row.cells[9]);
      }
      if (costoEntrada !== null) {
        current.row.cells[10] = Math.max(0, costoEntrada).toFixed(2);
        current.row.htmlCells[10] = replaceControlValue(current.row.htmlCells[10], current.row.cells[10]);
      }
      if (precioEntrada !== null) {
        current.row.cells[11] = Math.max(0, precioEntrada).toFixed(2);
        current.row.htmlCells[11] = replaceControlValue(current.row.htmlCells[11], current.row.cells[11]);
      }
      if (iepsUnitarioEntrada !== null) {
        current.row.cells[12] = Math.max(0, iepsUnitarioEntrada).toFixed(6);
        current.row.htmlCells[12] = replaceControlValue(current.row.htmlCells[12], current.row.cells[12]);
      }
    }

    const before = current.quantity;
    const after = before + (movementDirection * quantity);
    current.quantity = after;
    current.row.cells[7] = formatQuantity(after);
    while (current.row.htmlCells.length < current.row.cells.length) current.row.htmlCells.push('');
    current.row.htmlCells[7] = replaceControlValue(current.row.htmlCells[7], current.row.cells[7]);
    item.row.cells[10] = formatQuantity(before);
    item.row.cells[11] = formatQuantity(after);
    item.row.attrs.dataset.inventarioKey = key;
    const cambioInventario = {
      key,
      code,
      before: inventoryChanges.has(key) ? inventoryChanges.get(key).before : before,
      after,
      quantity: Math.abs(after - (inventoryChanges.has(key) ? inventoryChanges.get(key).before : before))
    };
    if (entryLikeMovement) {
      cambioInventario.iva = String(current.row.cells[9] || '0.00');
      cambioInventario.cost = String(current.row.cells[10] || '0.00');
      cambioInventario.price = String(current.row.cells[11] || '0.00');
      cambioInventario.ieps = String(current.row.cells[12] || '0.00');
    }
    inventoryChanges.set(key, cambioInventario);
  });

  if (missing.length || invalid.length) {
    return {
      ok: false,
      skipped: false,
      operationType: type,
      missing,
      invalid,
      error: [
        missing.length ? `NO SE ENCONTRÓ LA FILA REAL DE INVENTARIO PARA: ${missing.map(item => item.code).join(', ')}.` : '',
        invalid.length ? `HAY CANTIDADES INVÁLIDAS EN: ${invalid.map(item => item.code).join(', ')}.` : ''
      ].filter(Boolean).join(' ')
    };
  }

  const rebuiltInventory = [];
  const emitted = new Set();
  inventoryRows.forEach(row => {
    const key = rowKey(row);
    if (workingInventory.has(key)) {
      if (!emitted.has(key)) rebuiltInventory.push(workingInventory.get(key).row);
      emitted.add(key);
      return;
    }
    if (!emitted.has(key)) rebuiltInventory.push(row);
    emitted.add(key);
  });
  workingInventory.forEach((value, key) => {
    if (!emitted.has(key)) rebuiltInventory.push(value.row);
  });

  const rebuiltUpserts = (Array.isArray(preparedUpserts) ? preparedUpserts : []).map(item => {
    if (item?.tableId === 'tabla-inventario') return { ...item, rows: rebuiltInventory };
    if (item?.tableId === 'tabla-kardex') return { ...item, rows: kardexRows };
    return item;
  });

  return {
    ok: true,
    skipped: false,
    operationType: type,
    preparedUpserts: rebuiltUpserts,
    inventoryChanges: Array.from(inventoryChanges.values()),
    checked: inventoryChanges.size
  };
}

module.exports = Object.freeze({
  OPERATION_DIRECTIONS,
  normalizeText,
  operationType,
  numberValue,
  rowKey,
  inventoryLotMatchesKardex,
  replaceControlValue,
  rebuildInventoryAndKardex
});

window.MXWebStock=module.exports;
})();
