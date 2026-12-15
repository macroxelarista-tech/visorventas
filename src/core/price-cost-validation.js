'use strict';

(function iniciarMacroxelPriceCostCore(globalScope, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.MacroxelPriceCostCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function crearMacroxelPriceCostCore() {
  const MAX_IMPORTE_UNITARIO_MX = 100000000;

  function textoNumericoLimpio(valor) {
    if (typeof valor === 'number') return Number.isFinite(valor) ? String(valor) : '';
    let texto = String(valor ?? '').trim();
    if (!texto) return '';
    const negativoParentesis = /^\(.*\)$/.test(texto);
    texto = texto
      .replace(/[\u00A0\u202F\s]/g, '')
      .replace(/[^0-9,\.\-]/g, '');
    const negativo = negativoParentesis || texto.startsWith('-');
    texto = texto.replace(/-/g, '');
    return (negativo ? '-' : '') + texto;
  }

  function normalizarSeparadores(valor) {
    const limpio = textoNumericoLimpio(valor);
    if (!limpio || limpio === '-') return '';
    const signo = limpio.startsWith('-') ? '-' : '';
    const texto = limpio.replace(/-/g, '');
    const comas = (texto.match(/,/g) || []).length;
    const puntos = (texto.match(/\./g) || []).length;
    if (!comas && !puntos) return signo + texto.replace(/\D/g, '');

    if (comas && puntos) {
      const ultimaComa = texto.lastIndexOf(',');
      const ultimoPunto = texto.lastIndexOf('.');
      const separadorDecimal = ultimaComa > ultimoPunto ? ',' : '.';
      const posicion = texto.lastIndexOf(separadorDecimal);
      const enteros = texto.slice(0, posicion).replace(/[,.]/g, '') || '0';
      const decimales = texto.slice(posicion + 1).replace(/[,.]/g, '');
      return signo + enteros + (decimales ? '.' + decimales : '');
    }

    const separador = comas ? ',' : '.';
    const partes = texto.split(separador);
    if (partes.length === 2) {
      const [enteroRaw, decimalRaw] = partes;
      const entero = enteroRaw.replace(/\D/g, '') || '0';
      const decimal = decimalRaw.replace(/\D/g, '');
      if (separador === ',' && decimal.length === 3 && entero !== '0' && entero.length >= 1 && entero.length <= 3) {
        return signo + entero + decimal;
      }
      return signo + entero + (decimal ? '.' + decimal : '');
    }

    const grupos = partes.map(p => p.replace(/\D/g, ''));
    const agrupacionMiles = grupos.slice(1).every(g => g.length === 3);
    if (agrupacionMiles) return signo + grupos.join('');
    const decimales = grupos.pop() || '';
    const enteros = grupos.join('') || '0';
    return signo + enteros + (decimales ? '.' + decimales : '');
  }

  function numeroMX(valor, opciones = {}) {
    if (typeof valor === 'number') {
      if (!Number.isFinite(valor)) return 0;
      return opciones.noNegativo === false ? valor : Math.max(0, valor);
    }
    const normalizado = normalizarSeparadores(valor);
    const n = Number(normalizado);
    if (!Number.isFinite(n)) return 0;
    return opciones.noNegativo === false ? n : Math.max(0, n);
  }

  function redondearMoneda(valor, decimales = 2) {
    const factor = 10 ** Math.max(0, Math.min(8, Number(decimales) || 0));
    const n = numeroMX(valor, { noNegativo: false });
    return Math.round((n + Number.EPSILON) * factor) / factor;
  }

  function canonicoMonedaMX(valor, decimales = 2) {
    return redondearMoneda(numeroMX(valor), decimales).toFixed(decimales);
  }

  function digitos(valor) {
    return String(valor ?? '').replace(/\D/g, '');
  }

  function analizarImporteUnitario(valor, opciones = {}) {
    const codigo = digitos(opciones.codigo || '');
    const campo = String(opciones.campo || 'IMPORTE').toUpperCase();
    const maximo = Number.isFinite(Number(opciones.maximo)) ? Math.max(0, Number(opciones.maximo)) : MAX_IMPORTE_UNITARIO_MX;
    const decimales = Number.isFinite(Number(opciones.decimales)) ? Math.max(0, Math.min(8, Number(opciones.decimales))) : 2;
    const original = String(valor ?? '').trim();
    const numero = numeroMX(valor, { noNegativo: false });
    const valorDigitos = digitos(valor);
    let razon = '';

    if (original && !valorDigitos) razon = 'NO_NUMERICO';
    if (!razon && (!Number.isFinite(numero) || numero < 0)) razon = 'NO_NUMERICO';
    if (!razon && codigo.length >= 8 && valorDigitos.length >= codigo.length && valorDigitos.startsWith(codigo) && numero >= 1000000) {
      razon = 'CODIGO_DE_BARRAS_EN_IMPORTE';
    }
    if (!razon && numero > maximo) razon = 'FUERA_DE_RANGO';

    const valido = !razon;
    return {
      campo,
      valido,
      razon,
      numero: valido ? numero : 0,
      original,
      canonico: valido ? canonicoMonedaMX(numero, decimales) : '0.' + '0'.repeat(decimales),
      maximo
    };
  }

  function numero(valor) {
    return numeroMX(valor);
  }

  function evaluarInventario({ costo = 0, precio = 0 } = {}) {
    const costoN = numero(costo);
    const precioN = numero(precio);
    return {
      costo: costoN,
      precio: precioN,
      precioMenorCosto: costoN > 0 && precioN + 0.0001 < costoN
    };
  }

  function evaluarVenta({ costo = 0, precio = 0, descuento = 0 } = {}) {
    const base = evaluarInventario({ costo, precio });
    const descuentoN = Math.min(100, numero(descuento));
    const requiereDescuento = base.precioMenorCosto;
    return {
      ...base,
      descuento: descuentoN,
      requiereDescuento,
      autorizadaPorDescuento: requiereDescuento && descuentoN > 0,
      bloqueada: requiereDescuento && descuentoN <= 0
    };
  }

  function validarVenta(items = []) {
    const resultados = (Array.isArray(items) ? items : []).map((item, indice) => ({
      indice,
      item,
      ...evaluarVenta(item)
    }));
    const bloqueadas = resultados.filter(r => r.bloqueada);
    return {
      ok: bloqueadas.length === 0,
      resultados,
      bloqueadas
    };
  }

  return Object.freeze({
    MAX_IMPORTE_UNITARIO_MX,
    textoNumericoLimpio,
    normalizarSeparadores,
    numeroMX,
    numero,
    redondearMoneda,
    canonicoMonedaMX,
    analizarImporteUnitario,
    evaluarInventario,
    evaluarVenta,
    validarVenta
  });
});
