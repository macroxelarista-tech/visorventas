(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MacroxelCancelaciones = Object.assign({}, root.MacroxelCancelaciones || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function texto(valor) {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');
  }

  function dinero(valor) {
    const n = Number(valor || 0);
    return Math.round(((Number.isFinite(n) ? n : 0) + Number.EPSILON) * 100) / 100;
  }

  function esFolioVenta(valor) {
    return /^VE-\d+$/.test(texto(valor).replace(/\s+/g, ''));
  }

  function esFolioCancelacionVenta(valor) {
    return /^CV-\d+$/.test(texto(valor).replace(/\s+/g, ''));
  }

  function folioVentaOriginalDesdeTexto(valor) {
    const t = texto(valor);
    const m = t.match(/(?:TICKET|VENTA|FOLIO)\s+ORIGINAL\s*:\s*(VE-\d+)/);
    return m ? m[1] : '';
  }

  function esMovimientoCancelacionVenta(movimiento = '', observaciones = '', dataset = {}) {
    const mov = texto(movimiento);
    const obs = texto(observaciones);
    const ds = dataset && typeof dataset === 'object' ? dataset : {};
    return ds.cancelacionVenta === '1'
      || ds.tipoCancelacion === 'VENTA_TOTAL'
      || mov.includes('CANCELACION DE VENTA')
      || obs.includes('CANCELACION TOTAL DE VENTA');
  }

  function evaluarCancelacionIntegral({
    yaCancelada = false,
    fechaVentaISO = '',
    fechaActualISO = '',
    piezasDevueltas = 0
  } = {}) {
    if (yaCancelada) {
      return { permitida: false, codigo: 'YA_CANCELADA', mensaje: 'La venta ya tiene una cancelación total registrada.' };
    }
    if ((Number(piezasDevueltas || 0) || 0) > 0) {
      return { permitida: false, codigo: 'CON_DEVOLUCIONES', mensaje: 'La venta ya tiene devoluciones parciales y no puede cancelarse completa.' };
    }
    if (fechaVentaISO && fechaActualISO && String(fechaVentaISO) !== String(fechaActualISO)) {
      return { permitida: false, codigo: 'OTRO_DIA', mensaje: 'La venta pertenece a otra fecha y debe atenderse mediante devolución parcial.' };
    }
    return { permitida: true, codigo: 'OK', mensaje: '' };
  }


  function calcularReversionMonedero({ saldoActual = 0, usado = 0, acumulado = 0 } = {}) {
    const actual = dinero(saldoActual);
    const restaurar = Math.max(0, dinero(usado));
    const retirar = Math.max(0, dinero(acumulado));
    const saldoNuevo = dinero(actual + restaurar - retirar);
    return { saldoAnterior: actual, saldoNuevo, restaurado: restaurar, retirado: retirar };
  }

  function numeroSaldo(valor) {
    if (valor === null || valor === undefined || String(valor).trim() === '') return null;
    const n = Number(String(valor).replace(/[^0-9+-.]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  // Para una cancelación sobre el mismo folio, el Kardex debe reflejar la
  // reversión exacta de la venta original: parte del saldo que dejó la venta
  // y termina en el saldo que existía antes de vender. Solo si el registro
  // histórico no conserva esos saldos se usan los valores del inventario.
  function calcularSaldosCancelacionVenta({
    saldoAntesVenta = null,
    saldoDespuesVenta = null,
    saldoInventarioAntesReversion = null,
    saldoInventarioDespuesReversion = null,
    cantidad = 0
  } = {}) {
    const antesVenta = numeroSaldo(saldoAntesVenta);
    const despuesVenta = numeroSaldo(saldoDespuesVenta);
    if (antesVenta !== null && despuesVenta !== null) {
      return { saldoActual: despuesVenta, saldoFinal: antesVenta, fuente: 'VENTA_ORIGINAL' };
    }
    const antesReversion = numeroSaldo(saldoInventarioAntesReversion);
    const despuesReversion = numeroSaldo(saldoInventarioDespuesReversion);
    if (antesReversion !== null && despuesReversion !== null) {
      return { saldoActual: antesReversion, saldoFinal: despuesReversion, fuente: 'INVENTARIO' };
    }
    const base = despuesVenta !== null ? despuesVenta : (antesReversion !== null ? antesReversion : 0);
    const piezas = Math.max(0, Number(cantidad || 0) || 0);
    return { saldoActual: base, saldoFinal: base + piezas, fuente: 'CALCULADO' };
  }

  return Object.freeze({
    texto,
    dinero,
    esFolioVenta,
    esFolioCancelacionVenta,
    folioVentaOriginalDesdeTexto,
    esMovimientoCancelacionVenta,
    evaluarCancelacionIntegral,
    calcularReversionMonedero,
    calcularSaldosCancelacionVenta
  });
});
