'use strict';

(function initMacroxelMiFarmaciaSyncCore(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MacroxelMiFarmaciaSyncCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function miFarmaciaSyncFactory() {
  const STATUS = Object.freeze({
    NUEVO: 'NUEVO',
    EN_PROCESO: 'EN_PROCESO',
    SURTIDO: 'SURTIDO',
    FINALIZADO: 'FINALIZADO',
    CANCELADO: 'CANCELADO'
  });
  const ORDER = Object.freeze({
    NUEVO: 10,
    EN_PROCESO: 20,
    SURTIDO: 30,
    FINALIZADO: 40,
    CANCELADO: 90
  });
  const DAY_KEYS = Object.freeze(['domingo','lunes','martes','miercoles','jueves','viernes','sabado']);
  const DAY_LABELS = Object.freeze(['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']);

  function text(value) { return String(value ?? '').trim(); }
  function status(value) {
    const v = text(value || STATUS.NUEVO).toUpperCase();
    return Object.prototype.hasOwnProperty.call(ORDER, v) ? v : STATUS.NUEVO;
  }
  function isTerminal(value) {
    const v = status(value);
    return v === STATUS.FINALIZADO || v === STATUS.CANCELADO;
  }
  function canTransition(fromValue, toValue) {
    const from = status(fromValue);
    const to = status(toValue);
    if (from === to) return true;
    if (from === STATUS.FINALIZADO || from === STATUS.CANCELADO) return false;
    if (to === STATUS.CANCELADO) return true;
    if (to === STATUS.FINALIZADO) return from !== STATUS.CANCELADO;
    return ORDER[to] >= ORDER[from] && to !== STATUS.CANCELADO;
  }
  function publicLabel(value) {
    const v = status(value);
    if (v === STATUS.NUEVO) return 'PEDIDO RECIBIDO';
    if (v === STATUS.EN_PROCESO) return 'PREPARANDO PEDIDO';
    if (v === STATUS.SURTIDO) return 'PEDIDO SURTIDO';
    if (v === STATUS.FINALIZADO) return 'PEDIDO FINALIZADO';
    if (v === STATUS.CANCELADO) return 'PEDIDO CANCELADO';
    return v.replace(/_/g, ' ');
  }
  function publicMessage(value) {
    const v = status(value);
    if (v === STATUS.NUEVO) return 'Pedido recibido en sucursal.';
    if (v === STATUS.EN_PROCESO) return 'La farmacia está preparando tu pedido.';
    if (v === STATUS.SURTIDO) return 'Tu pedido ya fue surtido.';
    if (v === STATUS.FINALIZADO) return 'Pedido finalizado. La venta fue confirmada por la farmacia.';
    if (v === STATUS.CANCELADO) return 'Pedido cancelado por la farmacia.';
    return 'Seguimiento del pedido actualizado.';
  }
  function buildTransitionPatch(fromValue, toValue, extras = {}, now = new Date()) {
    const from = status(fromValue);
    const to = status(toValue);
    if (!canTransition(from, to)) {
      const error = new Error(`TRANSICIÓN DE PEDIDO NO PERMITIDA: ${from} → ${to}`);
      error.code = 'ORDER_STATE_REGRESSION';
      throw error;
    }
    const iso = now instanceof Date ? now.toISOString() : new Date(now || Date.now()).toISOString();
    const patch = { ...extras, estado:to, actualizadoEn:iso };
    if (to === STATUS.EN_PROCESO && !patch.procesadoEn) patch.procesadoEn = iso;
    if (to === STATUS.SURTIDO && !patch.surtidoEn) patch.surtidoEn = iso;
    if (to === STATUS.FINALIZADO) {
      if (!patch.surtidoEn) patch.surtidoEn = iso;
      if (!patch.finalizadoEn) patch.finalizadoEn = iso;
    }
    if (to === STATUS.CANCELADO && !patch.canceladoEn) patch.canceladoEn = iso;
    return patch;
  }

  function validTime(value, fallback = '') {
    const raw = text(value);
    if (!/^\d{2}:\d{2}$/.test(raw)) return fallback;
    const [h, m] = raw.split(':').map(Number);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return fallback;
    return raw;
  }
  function defaultSchedule() {
    const dias = {};
    DAY_KEYS.forEach((key, index) => {
      dias[key] = {
        abierto:true,
        apertura:index === 0 ? '09:00' : '08:00',
        cierre:index === 0 ? '18:00' : '21:00'
      };
    });
    return { version:1, configurado:false, timezone:'', dias };
  }
  function normalizeSchedule(input = {}) {
    const base = defaultSchedule();
    const srcDias = input && typeof input.dias === 'object' && input.dias ? input.dias : {};
    DAY_KEYS.forEach((key, index) => {
      const src = srcDias[key] && typeof srcDias[key] === 'object' ? srcDias[key] : {};
      base.dias[key] = {
        abierto: src.abierto !== false,
        apertura: validTime(src.apertura, index === 0 ? '09:00' : '08:00'),
        cierre: validTime(src.cierre, index === 0 ? '18:00' : '21:00')
      };
    });
    base.configurado = input?.configurado === true;
    base.timezone = text(input?.timezone || '');
    return base;
  }
  function partsInTimeZone(date = new Date(), timeZone = '') {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    if (!timeZone) {
      return { day:d.getDay(), hour:d.getHours(), minute:d.getMinutes(), date:d };
    }
    try {
      const fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
      const parts = Object.fromEntries(fmt.formatToParts(d).map(p => [p.type, p.value]));
      const map = { Sun:0, Mon:1, Tue:2, Wed:3, Thu:4, Fri:5, Sat:6 };
      return { day:map[parts.weekday], hour:Number(parts.hour), minute:Number(parts.minute), date:d };
    } catch (_) {
      return { day:d.getDay(), hour:d.getHours(), minute:d.getMinutes(), date:d };
    }
  }
  function minutes(value) {
    const v = validTime(value, '00:00');
    const [h, m] = v.split(':').map(Number);
    return h * 60 + m;
  }
  function scheduleState(input = {}, date = new Date()) {
    const schedule = normalizeSchedule(input);
    if (!schedule.configurado) return { configured:false, open:true, reason:'SIN_HORARIO_CONFIGURADO', schedule };
    const parts = partsInTimeZone(date, schedule.timezone);
    const key = DAY_KEYS[parts.day] || DAY_KEYS[0];
    const day = schedule.dias[key];
    if (!day?.abierto) return { configured:true, open:false, reason:'DIA_CERRADO', day:key, schedule };
    const now = parts.hour * 60 + parts.minute;
    const start = minutes(day.apertura);
    const end = minutes(day.cierre);
    const open = start <= end ? now >= start && now < end : (now >= start || now < end);
    return { configured:true, open, reason:open ? 'ABIERTO' : 'FUERA_HORARIO', day:key, schedule };
  }
  function sameHours(a, b) {
    return !!a && !!b && a.abierto === b.abierto && (!a.abierto || (a.apertura === b.apertura && a.cierre === b.cierre));
  }
  function scheduleLines(input = {}) {
    const schedule = normalizeSchedule(input);
    if (!schedule.configurado) return [];
    // UI starts on Monday, finishes on Sunday.
    const order = [1,2,3,4,5,6,0];
    const groups = [];
    let current = null;
    order.forEach(dayIndex => {
      const key = DAY_KEYS[dayIndex];
      const day = schedule.dias[key];
      if (!current || !sameHours(current.day, day)) {
        current = { start:dayIndex, end:dayIndex, day };
        groups.push(current);
      } else current.end = dayIndex;
    });
    return groups.map(group => {
      const start = DAY_LABELS[group.start];
      const end = DAY_LABELS[group.end];
      const label = group.start === group.end ? start : `${start} a ${end}`;
      return group.day.abierto ? `${label}: ${group.day.apertura}–${group.day.cierre}` : `${label}: Cerrado`;
    });
  }

  function inDateRange(value, start = '', end = '') {
    const raw = text(value).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
    if (start && raw < start) return false;
    if (end && raw > end) return false;
    return true;
  }
  function purgeCandidates(orders = [], options = {}) {
    const mode = text(options.mode || 'FINALIZADOS').toUpperCase();
    const includeActive = options.includeActive === true;
    const start = text(options.start || '');
    const end = text(options.end || '');
    return (Array.isArray(orders) ? orders : []).filter(order => {
      const st = status(order?.estado);
      const active = [STATUS.NUEVO, STATUS.EN_PROCESO, STATUS.SURTIDO].includes(st);
      if (active && !includeActive) return false;
      if (mode === 'FINALIZADOS' && st !== STATUS.FINALIZADO) return false;
      if (mode === 'CANCELADOS' && st !== STATUS.CANCELADO) return false;
      if (mode === 'TODO_HISTORIAL' && !includeActive && ![STATUS.FINALIZADO, STATUS.CANCELADO].includes(st)) return false;
      if (start || end) return inDateRange(order?.finalizadoEn || order?.canceladoEn || order?.surtidoEn || order?.actualizadoEn || order?.creadoEn, start, end);
      return true;
    });
  }

  return Object.freeze({
    STATUS, ORDER, DAY_KEYS, DAY_LABELS,
    status, isTerminal, canTransition, publicLabel, publicMessage, buildTransitionPatch,
    defaultSchedule, normalizeSchedule, scheduleState, scheduleLines,
    purgeCandidates
  });
});
