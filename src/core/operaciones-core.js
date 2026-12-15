(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MacroxelCore = Object.assign({}, root.MacroxelCore || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EPSILON = 1e-9;

  function numero(valor, fallback = 0) {
    const n = Number(valor);
    return Number.isFinite(n) ? n : fallback;
  }

  function redondearDinero(valor) {
    return Math.round((numero(valor, 0) + Number.EPSILON) * 100) / 100;
  }

  function normalizarClave(valor) {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');
  }

  function claveProducto(codigo, lote = '') {
    return `${normalizarClave(codigo)}||${normalizarClave(lote)}`;
  }

  function agruparMovimientos(items = []) {
    const agrupados = new Map();
    for (const item of Array.isArray(items) ? items : []) {
      const codigo = normalizarClave(item?.codigo);
      const lote = normalizarClave(item?.lote);
      const rowKey = String(item?.rowKey || item?.inventarioKey || '').trim();
      const cantidad = Math.max(0, numero(item?.cantidad, 0));
      if (!codigo || cantidad <= 0 || /^SERV[-_]/.test(codigo)) continue;
      const clave = rowKey ? `ROW:${rowKey}` : claveProducto(codigo, lote);
      const actual = agrupados.get(clave) || {
        clave,
        codigo,
        lote,
        rowKey,
        producto: normalizarClave(item?.producto || codigo),
        cantidad: 0
      };
      actual.cantidad += cantidad;
      agrupados.set(clave, actual);
    }
    return Array.from(agrupados.values());
  }

  function obtenerExistencia(existencias, item) {
    if (typeof existencias === 'function') return numero(existencias(item.codigo, item.lote, item), 0);
    const clave = item.clave || claveProducto(item.codigo, item.lote);
    if (existencias instanceof Map) return numero(existencias.get(clave), 0);
    if (existencias && typeof existencias === 'object') {
      if (Object.prototype.hasOwnProperty.call(existencias, clave)) return numero(existencias[clave], 0);
      if (Object.prototype.hasOwnProperty.call(existencias, item.codigo)) return numero(existencias[item.codigo], 0);
    }
    return 0;
  }

  function validarDisponibilidadOperacion({ items = [], existencias = {}, permitirNegativos = false } = {}) {
    const agrupados = agruparMovimientos(items);
    const insuficientes = [];
    for (const item of agrupados) {
      const disponible = obtenerExistencia(existencias, item);
      const saldoFinal = disponible - item.cantidad;
      if (!permitirNegativos && saldoFinal < -EPSILON) {
        insuficientes.push({ ...item, disponible, saldoFinal });
      }
    }
    return { ok: insuficientes.length === 0, insuficientes, agrupados };
  }

  function calcularSaldoInventario({ actual = 0, delta = 0, permitirNegativos = true } = {}) {
    const saldoActual = numero(actual, 0);
    const movimiento = numero(delta, 0);
    const saldoFinal = saldoActual + movimiento;
    return {
      ok: !!permitirNegativos || saldoFinal >= -EPSILON,
      actual: saldoActual,
      delta: movimiento,
      saldoFinal
    };
  }

  function construirPlanInventario(tipo, items = []) {
    const operacion = normalizarClave(tipo);
    const factor = operacion === 'ENTRADA' || operacion === 'DEVOLUCION' || operacion === 'DEVOLUCION_CLIENTE' ? 1 : -1;
    return agruparMovimientos(items).map(item => ({ ...item, delta: item.cantidad * factor }));
  }


  function valorCaducidadFEFO(valor) {
    const texto = String(valor ?? '').trim();
    if (!texto) return Number.MAX_SAFE_INTEGER;
    let m = texto.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (m) {
      const d = Number(m[1]);
      const mes = Number(m[2]);
      const y = Number(m[3]);
      const t = Date.UTC(y, mes - 1, d);
      return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
    }
    m = texto.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
    if (m) {
      const y = Number(m[1]);
      const mes = Number(m[2]);
      const d = Number(m[3]);
      const t = Date.UTC(y, mes - 1, d);
      return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
    }
    const t = Date.parse(texto);
    return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
  }

  function ordenarLotesFEFO(lotes = []) {
    return (Array.isArray(lotes) ? lotes : [])
      .map((lote, indice) => ({
        ...lote,
        __indiceFEFO: indice,
        existencia: numero(lote?.existencia, 0),
        lote: String(lote?.lote || '').trim(),
        caducidad: String(lote?.caducidad || '').trim(),
        id: String(lote?.id || lote?.rowKey || lote?.key || `LOTE-${indice}`).trim() || `LOTE-${indice}`
      }))
      .sort((a, b) => {
        const fa = valorCaducidadFEFO(a.caducidad);
        const fb = valorCaducidadFEFO(b.caducidad);
        if (fa !== fb) return fa - fb;
        const alta = item => {
          const raw = item.entradaOrden ?? item.orderIndex;
          const n = Number(raw);
          return raw !== undefined && raw !== '' && Number.isFinite(n) && n >= 0 ? n : Number.MAX_SAFE_INTEGER;
        };
        const porEntrada = alta(a) - alta(b);
        if (porEntrada) return porEntrada;
        return a.__indiceFEFO - b.__indiceFEFO;
      });
  }

  function planificarConsumoFEFO({ lotes = [], cantidad = 0, permitirNegativos = false } = {}) {
    const solicitada = Math.max(0, numero(cantidad, 0));
    const ordenados = ordenarLotesFEFO(lotes);
    const positivos = ordenados.filter(item => item.existencia > EPSILON);
    const disponiblePositivo = positivos.reduce((suma, item) => suma + item.existencia, 0);
    if (!(solicitada > EPSILON)) {
      return { ok: true, cantidad: solicitada, disponiblePositivo, restante: 0, partes: [], motivo: '' };
    }
    if (!positivos.length) {
      return {
        ok: false,
        cantidad: solicitada,
        disponiblePositivo,
        restante: solicitada,
        partes: [],
        motivo: 'SIN_EXISTENCIA_POSITIVA'
      };
    }

    let restante = solicitada;
    const partes = [];
    positivos.forEach((item, indice) => {
      if (!(restante > EPSILON)) return;
      const esUltimoConExistencia = indice === positivos.length - 1;
      let usar = Math.min(restante, item.existencia);
      let negativoPermitido = false;

      // Regla Macroxel: mientras haya otro lote con existencia, se consume por FEFO
      // sin llevar ninguno a negativo. Sólo el último lote que todavía tiene
      // existencia positiva puede bajar de cero, y únicamente si el control de
      // existencias negativas está habilitado.
      if (esUltimoConExistencia && restante > item.existencia + EPSILON && permitirNegativos) {
        usar = restante;
        negativoPermitido = true;
      }

      if (usar > EPSILON) {
        partes.push({
          ...item,
          cantidad: usar,
          existenciaAntes: item.existencia,
          saldoDespues: item.existencia - usar,
          negativoPermitido
        });
        restante -= usar;
      }
    });

    if (Math.abs(restante) <= EPSILON) restante = 0;
    return {
      ok: restante === 0,
      cantidad: solicitada,
      disponiblePositivo,
      restante,
      partes,
      motivo: restante > 0 ? 'EXISTENCIA_INSUFICIENTE' : '',
      usoNegativo: partes.some(item => item.negativoPermitido)
    };
  }

  function formatearFolio(prefijo, numeroFolio, digitos = 3) {
    const pref = normalizarClave(prefijo).replace(/[^A-Z0-9]/g, '');
    const n = Math.max(1, Math.trunc(numero(numeroFolio, 1)));
    return `${pref}-${String(n).padStart(Math.max(1, Math.trunc(numero(digitos, 3))), '0')}`;
  }

  function numeroFolio(folio, prefijo) {
    const pref = normalizarClave(prefijo).replace(/[^A-Z0-9]/g, '');
    const match = normalizarClave(folio).match(new RegExp(`^${pref}-(\\d+)$`));
    return match ? Math.max(0, Math.trunc(numero(match[1], 0))) : 0;
  }

  function siguienteNumeroFolio({ almacenado = 1, maxRegistrado = 0, minimoSesion = 1, ultimoUsado = 0 } = {}) {
    const guardado = Math.max(1, Math.trunc(numero(almacenado, 1)));
    const desdeRegistros = Math.max(0, Math.trunc(numero(maxRegistrado, 0))) + 1;
    const marcaSesion = Math.max(1, Math.trunc(numero(minimoSesion, 1)));
    const despuesDelUsado = Math.max(0, Math.trunc(numero(ultimoUsado, 0))) + 1;
    return Math.max(guardado, desdeRegistros, marcaSesion, despuesDelUsado);
  }

  function calcularMonederoVenta({
    saldo = 0,
    subtotal = 0,
    usarSaldo = false,
    acumularSaldo = false,
    porcentaje = 0,
    saldoMinimo = 0,
    permiteAcumular = true
  } = {}) {
    const saldoActual = Math.max(0, redondearDinero(saldo));
    const base = Math.max(0, redondearDinero(subtotal));
    const minimo = Math.max(0, redondearDinero(saldoMinimo));
    const porc = Math.max(0, numero(porcentaje, 0));
    const puedeUsar = !!usarSaldo && saldoActual > 0 && base > 0 && saldoActual >= minimo;
    const usado = puedeUsar ? redondearDinero(Math.min(saldoActual, base)) : 0;
    const totalFinal = redondearDinero(Math.max(0, base - usado));
    const puedeAcumular = !!acumularSaldo && !!permiteAcumular && usado <= 0 && base > 0 && totalFinal > 0 && porc > 0;
    const acumulado = puedeAcumular ? redondearDinero(totalFinal * (porc / 100)) : 0;
    return { saldo: saldoActual, subtotal: base, usado, totalFinal, acumulado, porcentaje: porc };
  }

  function aplicarAjusteMonedero(saldo, { usado = 0, acumulado = 0 } = {}) {
    const anterior = Math.max(0, redondearDinero(saldo));
    const uso = Math.max(0, redondearDinero(usado));
    const acumula = Math.max(0, redondearDinero(acumulado));
    const nuevo = redondearDinero(Math.max(0, anterior - uso) + acumula);
    return { anterior, nuevo, usado: uso, acumulado: acumula };
  }

  function revertirAjusteMonedero(saldoActual, { usado = 0, acumulado = 0 } = {}) {
    const actual = Math.max(0, redondearDinero(saldoActual));
    const uso = Math.max(0, redondearDinero(usado));
    const acumula = Math.max(0, redondearDinero(acumulado));
    const restaurado = redondearDinero(Math.max(0, actual - acumula + uso));
    return { actual, restaurado, usado: uso, acumulado: acumula };
  }

  function calcularDisponibilidadDevolucion({ cantidadVendida = 0, cantidadDevuelta = 0, importeOriginal = 0, importeDevuelto = 0 } = {}) {
    const vendida = Math.max(0, numero(cantidadVendida, 0));
    const devuelta = Math.max(0, numero(cantidadDevuelta, 0));
    const cantidadDisponible = Math.max(0, vendida - devuelta);
    const importeDisponible = redondearDinero(Math.max(0, numero(importeOriginal, 0) - numero(importeDevuelto, 0)));
    const precioNetoDisponible = cantidadDisponible > 0 ? redondearDinero(importeDisponible / cantidadDisponible) : 0;
    return { vendida, devuelta, cantidadDisponible, importeDisponible, precioNetoDisponible };
  }

  function validarCantidadDevolucion({ solicitada = 0, disponible = 0 } = {}) {
    const cantidad = numero(solicitada, 0);
    const maximo = Math.max(0, numero(disponible, 0));
    return { ok: cantidad > 0 && cantidad <= maximo + EPSILON, solicitada: cantidad, disponible: maximo };
  }

  function validarMovimientoAntibiotico({
    esAntibiotico = false,
    tipo = '',
    lote = '',
    caducidad = '',
    medico = '',
    cedula = '',
    domicilio = '',
    retencionDefinida = null
  } = {}) {
    if (!esAntibiotico) return { ok: true, faltantes: [] };
    const faltantes = [];
    if (!normalizarClave(lote)) faltantes.push('LOTE');
    if (!normalizarClave(caducidad)) faltantes.push('CADUCIDAD');
    if (normalizarClave(tipo) === 'VENTA') {
      if (!normalizarClave(medico)) faltantes.push('MÉDICO');
      if (!normalizarClave(cedula)) faltantes.push('CÉDULA');
      if (!normalizarClave(domicilio)) faltantes.push('DOMICILIO');
      if (retencionDefinida !== true && retencionDefinida !== false) faltantes.push('RETENCIÓN');
    }
    return { ok: faltantes.length === 0, faltantes };
  }

  return Object.freeze({
    numero,
    redondearDinero,
    normalizarClave,
    claveProducto,
    agruparMovimientos,
    validarDisponibilidadOperacion,
    calcularSaldoInventario,
    construirPlanInventario,
    valorCaducidadFEFO,
    ordenarLotesFEFO,
    planificarConsumoFEFO,
    formatearFolio,
    numeroFolio,
    siguienteNumeroFolio,
    calcularMonederoVenta,
    aplicarAjusteMonedero,
    revertirAjusteMonedero,
    calcularDisponibilidadDevolucion,
    validarCantidadDevolucion,
    validarMovimientoAntibiotico
  });
});
