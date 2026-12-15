'use strict';

(function iniciarMacroxelFiscalTaxEngine(globalScope, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.MacroxelFiscalTaxEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function crearMacroxelFiscalTaxEngine() {
  const VERSION = '1.0.0';

  function n(valor) {
    const numero = Number(String(valor ?? 0).replace(/,/g, ''));
    return Number.isFinite(numero) ? Math.max(0, numero) : 0;
  }

  function redondear(valor, decimales = 2) {
    const f = 10 ** Math.max(0, Math.min(8, Number(decimales) || 0));
    return Math.round((n(valor) + Number.EPSILON) * f) / f;
  }

  function estadoAcreditamiento(valor, fallback = 'POR_VALIDAR') {
    const v = String(valor || '').toUpperCase().trim();
    if (v === 'ACREDITABLE') return 'ACREDITABLE';
    if (v === 'NO_ACREDITABLE' || v === 'NO ACREDITABLE') return 'NO_ACREDITABLE';
    return fallback;
  }

  function tipoIVA(valor, fallback = 'POR_VALIDAR') {
    const v = String(valor || '').toUpperCase().trim();
    if (v === 'GENERAL' || v.includes('GRAV') || /^IVA\s*\d/.test(v)) return 'GENERAL';
    if (v === 'TASA_0' || v === 'TASA 0' || v === '0%') return 'TASA_0';
    if (v === 'EXENTO' || v.includes('EXENT')) return 'EXENTO';
    if (v === 'NO_OBJETO' || v === 'NO OBJETO') return 'NO_OBJETO';
    if (v === 'POR_VALIDAR' || v === 'PENDIENTE') return 'POR_VALIDAR';
    return fallback;
  }

  function tipoIEPS(valor, fallback = 'NO_APLICA') {
    const v = String(valor || '').toUpperCase().trim();
    if (v === 'TASA' || v.includes('PORCENT')) return 'TASA';
    if (v === 'CUOTA') return 'CUOTA';
    if (v === 'POR_VALIDAR' || v === 'PENDIENTE') return 'POR_VALIDAR';
    if (v === 'NO_APLICA' || v === 'NO APLICA' || v === 'NINGUNO' || v === '0') return 'NO_APLICA';
    return fallback;
  }

  function costoCompra({ costoBase = 0, ivaCompra = 0, iepsCompra = 0, ivaAcreditamiento = 'POR_VALIDAR', iepsAcreditamiento = 'POR_VALIDAR' } = {}) {
    const base = n(costoBase);
    const iva = n(ivaCompra);
    const ieps = n(iepsCompra);
    const estadoIVA = estadoAcreditamiento(ivaAcreditamiento);
    const estadoIEPS = estadoAcreditamiento(iepsAcreditamiento);
    // Mientras un impuesto está POR_VALIDAR se incluye provisionalmente en el costo
    // contable para no sobreestimar utilidad. Al marcarlo ACREDITABLE se excluye.
    const ivaCosto = estadoIVA === 'ACREDITABLE' ? 0 : iva;
    const iepsCosto = estadoIEPS === 'ACREDITABLE' ? 0 : ieps;
    return {
      costoBase: redondear(base, 3),
      ivaCompra: redondear(iva, 6),
      iepsCompra: redondear(ieps, 6),
      desembolsoUnitario: redondear(base + iva + ieps, 6),
      costoContableUnitario: redondear(base + ivaCosto + iepsCosto, 6),
      ivaAcreditamiento: estadoIVA,
      iepsAcreditamiento: estadoIEPS,
      pendiente: estadoIVA === 'POR_VALIDAR' || estadoIEPS === 'POR_VALIDAR'
    };
  }

  function desglosePrecioFinal({ totalFinal = 0, cantidad = 1, ivaTipo = 'POR_VALIDAR', ivaTasa = 16, iepsTipo = 'NO_APLICA', iepsTasa = 0, iepsCuota = 0 } = {}) {
    const total = n(totalFinal);
    const qty = Math.max(0, n(cantidad));
    const tipoIva = tipoIVA(ivaTipo);
    const tipoIeps = tipoIEPS(iepsTipo);
    const tasaIva = tipoIva === 'GENERAL' ? Math.max(0, n(ivaTasa)) / 100 : 0;
    const tasaIeps = tipoIeps === 'TASA' ? Math.max(0, n(iepsTasa)) / 100 : 0;
    const cuotaIeps = tipoIeps === 'CUOTA' ? Math.max(0, n(iepsCuota)) * qty : 0;
    const pendiente = tipoIva === 'POR_VALIDAR' || tipoIeps === 'POR_VALIDAR';

    let base = total;
    let ieps = 0;
    let iva = 0;
    let tasa0 = 0;
    let exento = 0;
    let noObjeto = 0;

    if (tipoIeps === 'TASA' && tasaIeps > 0) {
      if (tasaIva > 0) base = total / ((1 + tasaIeps) * (1 + tasaIva));
      else base = total / (1 + tasaIeps);
      ieps = base * tasaIeps;
    } else if (tipoIeps === 'CUOTA' && cuotaIeps > 0) {
      if (tasaIva > 0) {
        const baseMasIeps = total / (1 + tasaIva);
        ieps = Math.min(cuotaIeps, baseMasIeps);
        base = Math.max(0, baseMasIeps - ieps);
      } else {
        ieps = Math.min(cuotaIeps, total);
        base = Math.max(0, total - ieps);
      }
    } else if (tipoIeps !== 'POR_VALIDAR' && tasaIva > 0) {
      // Sin IEPS efectivo, el precio público final se desglosa como base + IVA.
      // No se agrega impuesto encima del precio guardado.
      base = total / (1 + tasaIva);
    }

    if (tipoIva === 'GENERAL' && tasaIva > 0) {
      iva = Math.max(0, total - (base + ieps));
    } else if (tipoIva === 'TASA_0') {
      tasa0 = total;
      if (tipoIeps === 'NO_APLICA' || tipoIeps === 'POR_VALIDAR') base = total;
    } else if (tipoIva === 'EXENTO') {
      exento = total;
      if (tipoIeps === 'NO_APLICA' || tipoIeps === 'POR_VALIDAR') base = total;
    } else if (tipoIva === 'NO_OBJETO') {
      noObjeto = total;
      if (tipoIeps === 'NO_APLICA' || tipoIeps === 'POR_VALIDAR') base = total;
    } else if (tipoIva === 'POR_VALIDAR') {
      // No inventar IVA de salida. Se conserva todo el precio como base pendiente.
      base = Math.max(0, total - ieps);
    }

    return {
      total: redondear(total, 2),
      base: redondear(base, 2),
      iva: redondear(iva, 2),
      ieps: redondear(ieps, 2),
      tasa0: redondear(tasa0, 2),
      exento: redondear(exento, 2),
      noObjeto: redondear(noObjeto, 2),
      ivaTipo: tipoIva,
      ivaTasa: redondear(tasaIva * 100, 4),
      iepsTipo: tipoIeps,
      iepsTasa: redondear(tasaIeps * 100, 4),
      iepsCuota: redondear(n(iepsCuota), 6),
      pendiente
    };
  }

  return { VERSION, estadoAcreditamiento, tipoIVA, tipoIEPS, costoCompra, desglosePrecioFinal, redondear };
});
