(function(){
const module={exports:{}};
'use strict';

// Verificación pura previa al COMMIT: evita confirmar un ticket cobrado cuyo
// importe no quedó realmente representado en Kardex (caso de discos lentos).
function amount(value) {
  const raw = String(value ?? '').trim().replace(/,/g, '').replace(/[$\s]/g, '');
  if (!raw) return null;
  const result = Number(raw);
  return Number.isFinite(result) && result >= 0 ? result : null;
}
// Concilia CADA partida de entrada por producto/lote/cantidad. Se hace en el
// proceso principal, después de la deduplicación y antes del BEGIN/COMMIT, de
// manera que una fila perdida por cualquier capa aborta toda la operación.
// Canonizar sólo diferencias de representación que no cambian la identidad de
// un producto: espacios Unicode, mayúsculas y formato visible de la fecha.
// Nunca se quitan caracteres de un código o de un lote ni se agrupan cantidades.
function entryText(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ').trim().toUpperCase()
    .replace(/\s+/g, ' ').replace(/^[-–—]$/, '');
}
function entryLotAndExpiry(value) {
  return entryText(value)
    .replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})$/g, (_, y, m, d) => `${d.padStart(2,'0')}/${m.padStart(2,'0')}/${y}`)
    .replace(/\b(\d{1,2})-(\d{1,2})-(\d{4})$/g, (_, d, m, y) => `${d.padStart(2,'0')}/${m.padStart(2,'0')}/${y}`)
    .replace(/\b(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/g, (_, d, m, y) => `${d.padStart(2,'0')}/${m.padStart(2,'0')}/${y}`)
    .replace(/\s*\/\s*/g, ' / ');
}
function entrySignature(item = {}) {
  return [entryText(item.codigo),entryText(item.generica),entryText(item.distintiva),
    entryLotAndExpiry(item.loteCaducidad),String(Number(item.cantidad))].join('|');
}
function entryDescription(item = {}) {
  return [`CÓDIGO ${String(item.codigo || 'SIN CÓDIGO')}`,`${String(item.generica || item.distintiva || 'SIN NOMBRE')}`,
    `LOTE/CAD. ${String(item.loteCaducidad || 'SIN LOTE')}`,`PIEZAS ${String(item.cantidad || '0')}`]
    .join(' · ').slice(0, 210);
}
function checkEntryLines(rows = [], expected = []) {
  const actual = rows.map(row => {
    const c = Array.isArray(row?.cells) ? row.cells : [];
    return { codigo:c[3],generica:c[4],distintiva:c[5],loteCaducidad:c[6],cantidad:c[8] };
  });
  const counts = items => {
    const result = new Map();
    items.forEach(item => { const signature=entrySignature(item); result.set(signature,(result.get(signature)||0)+1); });
    return result;
  };
  const disponibles = counts(actual);
  let invalidIndex = -1;
  for (let i=0;i<expected.length;i++) {
    const signature=entrySignature(expected[i]);
    const saldo=disponibles.get(signature)||0;
    if (saldo) disponibles.set(signature,saldo-1);
    else { invalidIndex=i; break; }
  }
  if (rows.length !== expected.length || invalidIndex >= 0) {
    if (invalidIndex < 0 && expected.length) invalidIndex=Math.min(rows.length,expected.length-1);
    const hayDiferenciaDeCantidad = rows.length !== expected.length;
    const linea = invalidIndex >= 0 ? expected[invalidIndex] : null;
    const firmaFaltante = linea ? entrySignature(linea) : '';
    const actualDiferente = (linea && actual.find(item =>
      entryText(item.codigo) === entryText(linea.codigo) &&
      entryLotAndExpiry(item.loteCaducidad) === entryLotAndExpiry(linea.loteCaducidad))) ||
      (linea && actual.find(item => entryText(item.codigo) === entryText(linea.codigo))) ||
      actual[invalidIndex] || actual.find(item => entrySignature(item) !== firmaFaltante);
    const detalle = linea ? ` FILA ${invalidIndex+1} DEL CARRITO: ${entryDescription(linea)}.` : '';
    const contexto = actualDiferente ? ` REVISAR TAMBIÉN KARDEX: ${entryDescription(actualDiferente)}.` : '';
    return {
      ok:false,
      invalidIndex,
      error: hayDiferenciaDeCantidad
        ? `ENTRADA INCOMPLETA: ${expected.length} PARTIDAS EN CARRITO Y ${rows.length} EN KARDEX.${detalle}${contexto} NO SE ACTUALIZÓ INVENTARIO.`
        : `LAS PARTIDAS DE ENTRADA EN KARDEX NO COINCIDEN CON EL CARRITO.${detalle}${contexto} NO SE GUARDÓ NINGUNA PARTIDA.`
    };
  }
  return { ok:true };
}
function validateCriticalKardex(input = {}) {
  const operationType = String(input.operationType || '').trim().toUpperCase();
  const folio = String(input.folio || '').trim().toUpperCase();
  const prepared = Array.isArray(input.preparedUpserts) ? input.preparedUpserts : [];
  const rows = prepared.filter(item => item.tableId === 'tabla-kardex')
    .flatMap(item => Array.isArray(item.rows) ? item.rows : []);
  if (!['VENTA','ENTRADA','SALIDA'].includes(operationType)) return { ok: true, kardexRows: rows.length };
  if (!rows.length) return { ok: false, kardexRows: 0,
    error: `${operationType} SIN MOVIMIENTOS DE KARDEX. NO SE CONFIRMARON EXISTENCIAS.` };
  if (operationType !== 'VENTA') {
    if (operationType === 'ENTRADA' && Array.isArray(input.expectedEntryLines)) {
      const concordancia = checkEntryLines(rows,input.expectedEntryLines);
      if (!concordancia.ok) return { ok:false,kardexRows:rows.length,error:concordancia.error, invalidIndex:concordancia.invalidIndex };
      for (const row of rows) {
        if (!String(row.attrs?.dataset?.inventarioKey || '').trim()) {
          return { ok:false,kardexRows:rows.length,error:'ENTRADA SIN DESTINO DE INVENTARIO PARA UNA PARTIDA. NO SE GUARDÓ NINGUNA.' };
        }
      }
    }
    for (const row of rows) {
      const cells = row.cells || [];
      if (String(cells[1] || '').trim().toUpperCase() !== folio || !Number.isFinite(Number(cells[8])) || Number(cells[8]) <= 0) {
        return { ok:false, kardexRows:rows.length, error:`${operationType} CON FOLIO O CANTIDAD INCONSISTENTE EN KARDEX.` };
      }
    }
    return { ok:true, kardexRows:rows.length };
  }
  const expected = input.expectedTotal === null || input.expectedTotal === undefined ? null : Number(input.expectedTotal);
  if (expected === null || !Number.isFinite(expected) || expected < 0) {
    return { ok: false, kardexRows: rows.length, error: 'VENTA SIN IMPORTE VALIDADO. NO SE CONFIRMÓ KARDEX.' };
  }
  let recordedCents = 0;
  let summaryRows = 0;
  for (const row of rows) {
    const cells = row.cells || [];
    if (String(cells[1] || '').trim().toUpperCase() !== folio) {
      return { ok: false, kardexRows: rows.length, error: 'LA VENTA CONTIENE MOVIMIENTOS CON UN FOLIO DISTINTO.' };
    }
    const qty = Number(cells[8]);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, kardexRows: rows.length, error: 'LA VENTA CONTIENE UNA CANTIDAD INVÁLIDA EN KARDEX.' };
    }
    const text = String(cells[2] ?? '').trim();
    if (text) {
      const value = amount(text);
      if (value === null) return { ok: false, kardexRows: rows.length, error: 'EL IMPORTE DE KARDEX NO ES NUMÉRICO.' };
      recordedCents += Math.round(value * 100);
      summaryRows += 1;
    }
  }
  if (summaryRows !== 1 || recordedCents !== Math.round(expected * 100)) {
    return { ok: false, kardexRows: rows.length,
      error: `IMPORTE DE VENTA INCONSISTENTE: KARDEX ${Number(recordedCents / 100).toFixed(2)}, TOTAL ${expected.toFixed(2)}. NO SE DESCONTÓ INVENTARIO.` };
  }
  return { ok: true, kardexRows: rows.length, expectedTotal: expected };
}
module.exports = { amount, entrySignature, checkEntryLines, validateCriticalKardex };

window.MXWebGuard=module.exports;
})();
