'use strict';

(function initAntibioticEntryRouting(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MacroxelAntibioticEntryRouting = api;
})(typeof window !== 'undefined' ? window : globalThis, function antibioticEntryRoutingFactory() {
  const INVALID_REQUIRED_VALUES = new Set([
    '-', '--', '0', 'N A', 'NA', 'NO APLICA', 'SIN DATO', 'SIN DATOS',
    'PENDIENTE', 'NO REGISTRADO', 'SIN REGISTRAR', 'SIN CLASIFICAR',
    'DENOMINACION DISTINTIVA', 'PRESENTACION', 'LOTE', 'DOMICILIO',
    'SIN DOMICILIO', 'FACTURA', 'SIN FACTURA'
  ]);

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function validRequiredText(value) {
    const text = normalize(value);
    return !!text && !INVALID_REQUIRED_VALUES.has(text);
  }

  function validProviderAddress(value) {
    const text = normalize(value);
    // El domicilio se considera capturado cuando contiene un valor real.
    // No imponer una longitud mínima arbitraria: domicilios cortos válidos
    // (p. ej. CASA, LOCAL 2) no deben mandar una adquisición completa al carrito.
    return validRequiredText(text) && /[A-Z0-9]/.test(text);
  }

  function evaluate(movement = {}, enabled = false) {
    const missing = [];
    const requireText = (key, label) => {
      if (!validRequiredText(movement[key])) missing.push(label);
    };
    requireText('generica', 'DENOMINACIÓN GENÉRICA');
    // La denominación distintiva puede no existir en productos genéricos.
    requireText('presentacion', 'PRESENTACIÓN');
    requireText('lote', 'LOTE');
    requireText('caducidad', 'CADUCIDAD');
    // AWaRe enriquece el registro, pero no es requisito para reconocer una
    // adquisición ya clasificada como ANTIBIÓTICO / ANTIMICROBIANO.
    requireText('tipo', 'TIPO DE MOVIMIENTO');
    requireText('nombre', 'PROVEEDOR / LABORATORIO');
    if (!validProviderAddress(movement.domicilio)) missing.push('DOMICILIO DEL PROVEEDOR');
    requireText('documento', 'FACTURA');
    if (!(Number(movement.cantidad || 0) > 0)) missing.push('CANTIDAD');
    if (!Number.isFinite(Number(movement.saldo))) missing.push('SALDO');

    const complete = missing.length === 0;
    // El control de Configuración decide si un registro completo va directo al
    // Historial o permanece en el carrito para revisión manual.
    const automatic = !!enabled && complete;
    return {
      automatic,
      complete,
      route: automatic ? 'HISTORY' : 'CART',
      missing,
      reason: !complete ? 'DATOS_INCOMPLETOS' : (automatic ? 'DATOS_COMPLETOS' : 'REGISTRO_AUTOMATICO_APAGADO')
    };
  }

  function partition(movements = [], enabled = false) {
    return (Array.isArray(movements) ? movements : []).reduce((result, movement) => {
      const decision = evaluate(movement, enabled);
      const item = { movement, decision };
      if (decision.automatic) result.history.push(item);
      else result.cart.push(item);
      return result;
    }, { history: [], cart: [] });
  }

  return Object.freeze({
    INVALID_REQUIRED_VALUES,
    normalize,
    validRequiredText,
    validProviderAddress,
    evaluate,
    partition
  });
});
