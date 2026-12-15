'use strict';

(function iniciarMacroxelTrendsPeriods(globalScope, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.MacroxelTrendsPeriods = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function crearMacroxelTrendsPeriods() {
  const DAY_MS = 86400000;

  function normalizeIso(value) {
    const text = String(value || '').trim();
    const match = text.match(/^(20\d{2})-(\d{2})-(\d{2})$/);
    if (!match) return '';
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return '';
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function dateFromIso(value) {
    const iso = normalizeIso(value);
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }

  function isoFromDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function todayIso(now = new Date()) {
    return isoFromDate(now);
  }

  function addDays(iso, delta) {
    const date = dateFromIso(iso);
    if (!date) return '';
    date.setDate(date.getDate() + Number(delta || 0));
    return isoFromDate(date);
  }

  function inclusiveDays(start, end) {
    const a = dateFromIso(start);
    const b = dateFromIso(end);
    if (!a || !b || b < a) return 0;
    return Math.round((b - a) / DAY_MS) + 1;
  }

  function rangeForPreset(preset, referenceIso = todayIso()) {
    const mode = String(preset || '30').toUpperCase();
    const reference = normalizeIso(referenceIso) || todayIso();
    const ref = dateFromIso(reference);
    if (!ref) return { start: reference, end: reference, preset: mode };

    let start = new Date(ref);
    let end = new Date(ref);

    switch (mode) {
      case 'HOY':
        break;
      case '7':
        start.setDate(start.getDate() - 6);
        break;
      case '90':
        start.setDate(start.getDate() - 89);
        break;
      case 'MES':
        start = new Date(ref.getFullYear(), ref.getMonth(), 1, 12);
        break;
      case 'MES_ANTERIOR':
        start = new Date(ref.getFullYear(), ref.getMonth() - 1, 1, 12);
        end = new Date(ref.getFullYear(), ref.getMonth(), 0, 12);
        break;
      case 'ANIO':
        start = new Date(ref.getFullYear(), 0, 1, 12);
        break;
      case 'PERSONALIZADO':
        return { start: '', end: '', preset: mode };
      case '30':
      default:
        start.setDate(start.getDate() - 29);
        break;
    }

    return { start: isoFromDate(start), end: isoFromDate(end), preset: mode };
  }

  function previousRange(start, end) {
    const normalizedStart = normalizeIso(start);
    const normalizedEnd = normalizeIso(end);
    const days = inclusiveDays(normalizedStart, normalizedEnd);
    if (!days) return { start: '', end: '', days: 0 };
    const previousEnd = addDays(normalizedStart, -1);
    return {
      start: addDays(previousEnd, -(days - 1)),
      end: previousEnd,
      days
    };
  }

  function rangeContains(start, end, value) {
    const s = normalizeIso(start);
    const e = normalizeIso(end);
    const v = normalizeIso(value);
    return !!s && !!e && !!v && v >= s && v <= e;
  }

  function shouldAlignToHistory({
    preset = '30',
    currentStart = '',
    currentEnd = '',
    availableEnd = '',
    tickets = 0,
    rowsScanned = 0,
    totalSaleRows = 0
  } = {}) {
    if (String(preset || '').toUpperCase() === 'PERSONALIZADO') return false;
    const latest = normalizeIso(availableEnd);
    if (!latest || rangeContains(currentStart, currentEnd, latest)) return false;
    const hasHistory = Number(totalSaleRows || 0) > 0;
    const emptyResult = Number(tickets || 0) === 0 && Number(rowsScanned || 0) === 0;
    return hasHistory && emptyResult;
  }

  return Object.freeze({
    normalizeIso,
    dateFromIso,
    isoFromDate,
    todayIso,
    addDays,
    inclusiveDays,
    rangeForPreset,
    previousRange,
    rangeContains,
    shouldAlignToHistory
  });
});
