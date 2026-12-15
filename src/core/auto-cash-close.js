'use strict';

(function initAutoCashClose(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MacroxelAutoCashClose = api;
})(typeof window !== 'undefined' ? window : globalThis, function buildAutoCashClose() {
  const STORAGE_KEY = 'macroxel:caja:turnos_automaticos:v1';
  const HOURS = 8;
  const NUMERIC_FIELDS = [
    'lineas','tickets','ventasEfectivo','ventasTarjeta','ventasTransferencia',
    'ventasMonedero','totalVentasSistema','ventasBrutasSistema','ventasTiendaFisica622','ventasTiendaLinea622',
    'devolucionesCantidad','devolucionesPiezas','devolucionesTotal',
    'devolucionesEfectivo','devolucionesTarjeta','devolucionesTransferencia',
    'devolucionesMonedero','descuentosDia','monederoUsadoDia',
    'ventasCanceladasCantidad','ventasCanceladasTotal','efectivoCancelado',
    'tarjetaCancelado','transferenciaCancelada','monederoCancelado',
    'serviciosTotal','gastosVentaDiaria','efectivoMenosGastos'
  ];
  const MONEY_FIELDS = new Set(NUMERIC_FIELDS.filter(k => !['lineas','tickets','devolucionesCantidad','devolucionesPiezas','ventasCanceladasCantidad'].includes(k)));
  const normalUser = value => String(value || '').trim().toUpperCase();
  const validDate = value => {
    const d = new Date(String(value || ''));
    return Number.isFinite(d.getTime()) ? d : null;
  };
  function parseState(value) {
    try {
      const data = typeof value === 'string' ? JSON.parse(value || '{}') : value;
      const result = {};
      for (const [user, turno] of Object.entries(data?.openByUser || {})) {
        const name = normalUser(user);
        const start = validDate(turno?.openedAt);
        if (name && start) {
          const last = validDate(turno?.lastActivityAt);
          result[name] = { user:name, openedAt:start.toISOString() };
          if (last) result[name].lastActivityAt = last.toISOString();
        }
      }
      return { version:1, openByUser:result };
    } catch (_) { return { version:1, openByUser:{} }; }
  }
  function openTurn(state, user, openedAt = new Date().toISOString()) {
    const actual = parseState(state);
    const name = normalUser(user);
    const start = validDate(openedAt);
    if (!name || !start) return actual;
    if (!actual.openByUser[name]) actual.openByUser[name] = {
      user:name, openedAt:start.toISOString(), lastActivityAt:start.toISOString()
    };
    return actual;
  }
  // La apertura nunca se modifica al registrar actividad: identifica el turno.
  // La inactividad se mide por usuario desde lastActivityAt y NO desde openedAt.
  function touchTurn(state, user, at = new Date().toISOString()) {
    const actual = parseState(state);
    const name = normalUser(user);
    const stamp = validDate(at);
    const turn = actual.openByUser[name];
    if (!turn || !stamp) return actual;
    const old = validDate(turn.lastActivityAt);
    if (!old || stamp >= old) turn.lastActivityAt = stamp.toISOString();
    return actual;
  }
  function isInactive(turn, now = new Date().toISOString()) {
    // Los turnos previos a esta mejora deben migrarse antes de habilitar el cierre.
    return Boolean(turn?.lastActivityAt && isDue(turn.lastActivityAt, now));
  }
  function closeTurn(state, user) {
    const actual = parseState(state);
    delete actual.openByUser[normalUser(user)];
    return actual;
  }
  function getTurn(state, user) {
    return parseState(state).openByUser[normalUser(user)] || null;
  }
  function isDue(openedAt, now = new Date().toISOString()) {
    const start = validDate(openedAt), end = validDate(now);
    return Boolean(start && end && (end - start >= HOURS * 3600000) && end >= start);
  }
  function isoLocalDate(value) {
    const d = validDate(value);
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  function datesBetween(start, end, maxDays = 32) {
    const desde = new Date(`${start}T12:00:00`), hasta = new Date(`${end}T12:00:00`);
    if (!Number.isFinite(desde.getTime()) || !Number.isFinite(hasta.getTime()) || desde > hasta) return [];
    const result = [];
    for (let d = desde; d <= hasta && result.length < maxDays; d.setDate(d.getDate()+1)) result.push(isoLocalDate(d));
    return result;
  }
  function round(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function detailDifference(now, old, keyField, qtyFields) {
    const key = r => String(r?.[keyField] || '').trim().toUpperCase();
    const grouped = new Map();
    for (const [rows, sign] of [[old, -1], [now, 1]]) for (const row of (rows || [])) {
      if (!row) continue;
      const name = key(row); if (!name) continue;
      const identifier = keyField === 'descripcion' ? `${name}|${String(row.origen || '').toUpperCase()}` : name;
      const r = grouped.get(identifier) || { ...row, [keyField]:name, ...Object.fromEntries(qtyFields.map(k => [k, 0])) };
      qtyFields.forEach(k => { r[k] = round(Number(r[k] || 0) + sign * Number(row[k] || 0)); });
      grouped.set(identifier,r);
    }
    return Array.from(grouped.values()).filter(row => qtyFields.some(k => Math.abs(Number(row[k] || 0)) > 0.005));
  }
  function systemDifference(current = {}, previous = {}) {
    const r = { ...current };
    NUMERIC_FIELDS.forEach(k => {
      const amount = Number(current[k] || 0) - Number(previous[k] || 0);
      r[k] = MONEY_FIELDS.has(k) ? round(amount) : amount;
    });
    r.ventasCanalVerificado622 = current.ventasCanalVerificado622 === true && (previous.ventasCanalVerificado622 === true || !Object.keys(previous).length);
    r.serviciosDetalle = detailDifference(current.serviciosDetalle, previous.serviciosDetalle, 'servicio', ['cantidad','total']);
    r.gastosDetalle = detailDifference(current.gastosDetalle, previous.gastosDetalle, 'descripcion', ['monto']);
    return r;
  }
  function combineSystems(systems, date, user) {
    const rows = Array.isArray(systems) ? systems : [];
    let result = { fechaISO:date, usuario:normalUser(user), serviciosDetalle:[], gastosDetalle:[] };
    NUMERIC_FIELDS.forEach(k => { result[k] = 0; });
    for (const row of rows) {
      NUMERIC_FIELDS.forEach(k => { result[k] += Number(row?.[k] || 0); });
      result.serviciosDetalle = detailDifference(row?.serviciosDetalle, [], 'servicio', ['cantidad','total']).concat(result.serviciosDetalle);
      result.gastosDetalle = detailDifference(row?.gastosDetalle, [], 'descripcion', ['monto']).concat(result.gastosDetalle);
    }
    result.ventasCanalVerificado622 = rows.length > 0 && rows.every(row => row?.ventasCanalVerificado622 === true);
    // Consolidar posibles servicios/gastos repetidos de jornadas distintas.
    result.serviciosDetalle = detailDifference(result.serviciosDetalle, [], 'servicio', ['cantidad','total']);
    result.gastosDetalle = detailDifference(result.gastosDetalle, [], 'descripcion', ['monto']);
    NUMERIC_FIELDS.forEach(k => { if (MONEY_FIELDS.has(k)) result[k] = round(result[k]); });
    return result;
  }
  function latestSnapshot(cuts, user, iso) {
    const name = normalUser(user);
    for (const corte of Array.isArray(cuts) ? cuts : []) {
      if (normalUser(corte?.usuario) !== name) continue;
      if (corte?.sistemaAcumuladoPorDia?.[iso]) return corte.sistemaAcumuladoPorDia[iso];
      if (String(corte?.fechaISO || '') === iso && corte?.sistema && !corte?.automatico) return corte.sistema;
    }
    return null;
  }
  function identity(user, openedAt) { return `${normalUser(user)}|${String(openedAt || '')}`; }
  return Object.freeze({ STORAGE_KEY, HOURS, NUMERIC_FIELDS, parseState, openTurn, touchTurn, closeTurn, getTurn, isDue, isInactive, isoLocalDate, datesBetween, systemDifference, combineSystems, latestSnapshot, identity });
});
