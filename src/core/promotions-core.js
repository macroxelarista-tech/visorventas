'use strict';

(function initMacroxelPromotionsCore(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MacroxelPromotionsCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function promotionsFactory() {
  function text(value) { return String(value ?? '').trim(); }
  function norm(value) {
    return text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  }
  function money(value) {
    const n = Number(value || 0);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  function clamp(value, min, max) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  }
  function dateISO(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function timeMinutes(value) {
    const match = text(value).match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const h = Math.min(23, Math.max(0, Number(match[1]) || 0));
    const m = Math.min(59, Math.max(0, Number(match[2]) || 0));
    return h * 60 + m;
  }
  function nowMinutes(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    return d.getHours() * 60 + d.getMinutes();
  }
  function normalizeDays(days) {
    const arr = Array.isArray(days) ? days : [];
    return Array.from(new Set(arr.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))).sort((a,b)=>a-b);
  }
  // Caducidades de Inventario pueden venir como DD/MM/AAAA, ISO o serial Excel.
  // La comparación de lote promocional usa una fecha normalizada y no texto libre.
  function expiryDay(value) {
    let s = text(value);
    if (!s || /^(?:-|S\/?F|SIN FECHA|SIN CAPTURAR)$/i.test(s)) return null;
    let y, m, d;
    if (/^\d{4,6}(?:\.0+)?$/.test(s) && Number(s) > 20000 && Number(s) < 90000) {
      const t = new Date(Date.UTC(1899,11,30) + Math.floor(Number(s)) * 86400000);
      y=t.getUTCFullYear(); m=t.getUTCMonth()+1; d=t.getUTCDate();
    } else {
      const p = s.replace(/[^0-9]+/g,'/').replace(/^\/+|\/+$/g,'').split('/');
      if (p.length !== 3) return null;
      if (p[0].length === 4) [y,m,d] = p.map(Number);
      else [d,m,y] = p.map(Number);
    }
    if (!y || !m || !d) return null;
    if (y < 100) y += y>=70 ? 1900 : 2000;
    const date = new Date(y,m-1,d);
    if (date.getFullYear()!==y || date.getMonth()!==m-1 || date.getDate()!==d) return null;
    return dateISO(date);
  }
  function isExpired(value, when = new Date()) {
    const expiry=expiryDay(value);
    return expiry !== null && expiry < dateISO(when);
  }
  function normalizeProduct(product = {}) {
    const codigo = norm(product.codigo || product.code || '');
    const nombre = norm(product.nombre || product.producto || product.generica || '');
    const generica = norm(product.generica || '');
    const distintiva = norm(product.distintiva || '');
    const presentacion = norm(product.presentacion || '');
    const departamento = norm(product.departamento || product.clasificacion || '');
    const lote = norm(product.lote || product.lot || '');
    const caducidad = norm(product.caducidad || product.expiry || product.expiration || '');
    const clave = norm(product.clave || [codigo, generica, distintiva, presentacion].filter(Boolean).join('|'));
    return { codigo, nombre, generica, distintiva, presentacion, departamento, lote, caducidad, clave };
  }
  function normalizePromoProduct(product = {}) {
    const p = normalizeProduct(product);
    return {
      codigo: p.codigo,
      clave: p.clave,
      nombre: text(product.nombre || product.producto || [product.generica, product.distintiva].filter(Boolean).join(' ') || p.nombre),
      presentacion: text(product.presentacion || ''),
      lote: text(product.lote || product.lot || ''),
      caducidad: text(product.caducidad || product.expiry || product.expiration || '')
    };
  }
  function normalizePromotion(input = {}) {
    const typeRaw = norm(input.tipo || input.type || 'X_POR_Y').replace(/\s+/g, '_');
    const allowed = new Set(['X_POR_Y','PORCENTAJE','COMBO_PORCENTAJE','PRECIO_CANTIDAD','SEGUNDA_PIEZA']);
    const tipo = allowed.has(typeRaw) ? typeRaw : 'X_POR_Y';
    const alcanceRaw = norm(input.alcance || input.scope || 'PRODUCTOS');
    // TODOS es un alcance dinámico: no copiar miles de productos ni fijar el inventario actual.
    // Los combos siempre requieren productos definidos, nunca alcance global.
    const alcance = tipo === 'COMBO_PORCENTAJE' ? 'PRODUCTOS'
      : alcanceRaw === 'TODOS' ? 'TODOS'
      : alcanceRaw.includes('DEPART') ? 'DEPARTAMENTO' : 'PRODUCTOS';
    const productos = (Array.isArray(input.productos) ? input.productos : []).map(normalizePromoProduct).filter(p => p.codigo || p.clave || p.nombre);
    const compra = Math.max(1, Math.round(Number(input.compra ?? input.cantidadCompra ?? 3) || 3));
    const paga = Math.max(0, Math.min(compra, Math.round(Number(input.paga ?? input.cantidadPaga ?? 2) || 0)));
    const cantidadPrecio = Math.max(1, Math.round(Number(input.cantidadPrecio ?? input.cantidadEspecial ?? 2) || 2));
    const precioEspecial = money(Math.max(0, Number(input.precioEspecial ?? input.precioPaquete ?? 0) || 0));
    return {
      id: text(input.id || input.promoId || ''),
      nombre: text(input.nombre || input.name || 'PROMOCIÓN').toUpperCase(),
      tipo,
      activo: input.activo !== false && String(input.estado || '').toUpperCase() !== 'SUSPENDIDA',
      alcance,
      departamento: norm(input.departamento || ''),
      productos,
      // Lista negativa: evita importar todo el inventario para crear promociones globales.
      // Los productos excluidos no reciben esta oferta ni aunque sean nuevos lotes.
      productosExcluidos: (Array.isArray(input.productosExcluidos) ? input.productosExcluidos : []).map(normalizePromoProduct).filter(x => x.codigo || x.clave),
      compra,
      paga,
      porcentaje: clamp(input.porcentaje ?? input.discountPercent ?? 0, 0, 100),
      cantidadPrecio,
      precioEspecial,
      segundaPiezaPorcentaje: clamp(input.segundaPiezaPorcentaje ?? input.porcentajeSegunda ?? 50, 0, 100),
      fechaInicio: text(input.fechaInicio || input.startDate || ''),
      fechaFin: text(input.fechaFin || input.endDate || ''),
      dias: normalizeDays(input.dias || input.days),
      horaInicio: text(input.horaInicio || input.startTime || ''),
      horaFin: text(input.horaFin || input.endTime || ''),
      maxAplicaciones: Math.max(0, Math.floor(Number(input.maxAplicaciones ?? input.maxApplications ?? 0) || 0)),
      acumulable: input.acumulable === true || String(input.acumulable || '').toLowerCase() === 'true',
      prioridad: Math.max(0, Math.floor(Number(input.prioridad ?? input.priority ?? 100) || 100)),
      nota: text(input.nota || input.note || ''),
      origen: norm(input.origen || input.source || ''),
      autoCaducidad: input.autoCaducidad === true || String(input.autoCaducidad || '').toLowerCase() === 'true' || norm(input.origen || input.source || '') === 'AUTO_CADUCIDAD',
      margenMinimoPct: clamp(input.margenMinimoPct ?? input.minimumMarginPct ?? 0, 0, 500),
      stockReferencia: Math.max(0, Number(input.stockReferencia ?? input.referenceStock ?? 0) || 0),
      costoReferencia: money(Math.max(0, Number(input.costoReferencia ?? input.referenceCost ?? 0) || 0)),
      precioReferencia: money(Math.max(0, Number(input.precioReferencia ?? input.referencePrice ?? 0) || 0)),
      diasCaducidadReferencia: Math.max(0, Math.floor(Number(input.diasCaducidadReferencia ?? input.referenceExpiryDays ?? 0) || 0)),
      rotacion30Referencia: Math.max(0, Number(input.rotacion30Referencia ?? input.referenceRotation30 ?? 0) || 0),
      rotacion90Referencia: Math.max(0, Number(input.rotacion90Referencia ?? input.referenceRotation90 ?? 0) || 0),
      coberturaReferencia: input.coberturaReferencia === null || input.coberturaReferencia === undefined ? null : Math.max(0, Number(input.coberturaReferencia) || 0),
      riesgoCaducidadPct: clamp(input.riesgoCaducidadPct ?? input.expiryRiskPct ?? 0, 0, 100),
      unidadesRiesgo: Math.max(0, Number(input.unidadesRiesgo ?? input.unitsAtRisk ?? 0) || 0),
      creadoEn: text(input.creadoEn || input.createdAt || ''),
      actualizadoEn: text(input.actualizadoEn || input.updatedAt || '')
    };
  }
  function promotionRuleText(input = {}) {
    const p = normalizePromotion(input);
    if (p.tipo === 'X_POR_Y') return `${p.compra}x${p.paga}`;
    if (p.tipo === 'PORCENTAJE') return `${p.porcentaje.toFixed(2).replace(/\.00$/,'')}% DE DESCUENTO`;
    if (p.tipo === 'COMBO_PORCENTAJE') return `COMBO ${p.productos.length} PRODUCTOS · -${p.porcentaje.toFixed(2).replace(/\.00$/,'')}%`;
    if (p.tipo === 'PRECIO_CANTIDAD') return `${p.cantidadPrecio} POR $${p.precioEspecial.toFixed(2)}`;
    if (p.tipo === 'SEGUNDA_PIEZA') return `2ª PIEZA -${p.segundaPiezaPorcentaje.toFixed(2).replace(/\.00$/,'')}%`;
    return p.tipo;
  }
  function promotionScheduleText(input = {}) {
    const p = normalizePromotion(input);
    const dayNames = ['DOM','LUN','MAR','MIÉ','JUE','VIE','SÁB'];
    const days = p.dias.length && p.dias.length < 7 ? p.dias.map(d => dayNames[d]).join(', ') : 'TODOS LOS DÍAS';
    const dates = p.fechaInicio || p.fechaFin ? `${p.fechaInicio || 'SIN INICIO'} → ${p.fechaFin || 'SIN FIN'}` : 'SIN LÍMITE DE FECHA';
    const hours = p.horaInicio || p.horaFin ? `${p.horaInicio || '00:00'}–${p.horaFin || '23:59'}` : 'TODO EL DÍA';
    return `${dates} · ${days} · ${hours}`;
  }
  function isScheduleActive(input = {}, when = new Date()) {
    const p = normalizePromotion(input);
    if (!p.activo) return false;
    const date = when instanceof Date ? when : new Date(when || Date.now());
    if (Number.isNaN(date.getTime())) return false;
    const iso = dateISO(date);
    if (p.fechaInicio && iso < p.fechaInicio) return false;
    if (p.fechaFin && iso > p.fechaFin) return false;
    if (p.dias.length && !p.dias.includes(date.getDay())) return false;
    const start = timeMinutes(p.horaInicio);
    const end = timeMinutes(p.horaFin);
    if (start !== null || end !== null) {
      const now = nowMinutes(date);
      if (start !== null && end !== null) {
        if (start <= end) {
          if (now < start || now > end) return false;
        } else if (!(now >= start || now <= end)) return false;
      } else if (start !== null && now < start) return false;
      else if (end !== null && now > end) return false;
    }
    return true;
  }
  function matchesProduct(input = {}, line = {}) {
    const p = normalizePromotion(input);
    const item = normalizeProduct(line);
    // Las promociones enviadas desde Inventario nunca rebajan un lote vencido.
    if (p.origen === 'SEMAFORO_ROJO' && (!expiryDay(item.caducidad) || isExpired(item.caducidad))) return false;
    // La selección 'todos' y los departamentos admiten excepciones exactas.
    // Código + presentación evita excluir por error otros tamaños del mismo código.
    // La exclusión tiene prioridad incluso sobre una promoción general.
    if ((p.alcance === 'TODOS' || p.alcance === 'DEPARTAMENTO') && p.productosExcluidos.some(product => {
      const exc = normalizePromoProduct(product);
      const targetCode = norm(exc.codigo);
      if (targetCode) {
        if (targetCode !== item.codigo) return false;
        return !exc.presentacion || norm(exc.presentacion) === item.presentacion;
      }
      return !!exc.clave && norm(exc.clave) === item.clave;
    })) return false;
    // TODOS incluye también productos incorporados después de crear la oferta.
    // No admite filas vacías ni altera las restricciones sanitarias de evaluatePromotion.
    if (p.alcance === 'TODOS') return !!(item.codigo || item.nombre || item.clave);
    if (p.alcance === 'DEPARTAMENTO') return !!p.departamento && (item.departamento === p.departamento || item.departamento.includes(p.departamento));
    if (!p.productos.length) return false;
    return p.productos.some(product => {
      const pr = normalizePromoProduct(product);
      if (pr.codigo && item.codigo) {
        if (pr.codigo !== item.codigo) return false;
        // Las ofertas comerciales (3x2, %, precio especial y combos) son por
        // código: un lote recibido después conserva la promoción sin darlo de alta.
        // En cambio, las ofertas del semáforo rojo y la caducidad automática
        // siguen siendo EXCLUSIVAS del lote y fecha seleccionados.
        const limitadaALote = p.autoCaducidad || p.origen === 'AUTO_CADUCIDAD' || p.origen === 'SEMAFORO_ROJO';
        if (limitadaALote) {
          if (pr.lote && norm(pr.lote) !== item.lote) return false;
          if (pr.caducidad && expiryDay(pr.caducidad) !== expiryDay(item.caducidad)) return false;
          if ((pr.lote || pr.caducidad) && pr.presentacion && norm(pr.presentacion) !== item.presentacion) return false;
        }
        return true;
      }
      if (pr.clave && item.clave) return pr.clave === item.clave;
      const target = norm(`${pr.nombre} ${pr.presentacion}`);
      const source = norm(`${item.nombre} ${item.generica} ${item.distintiva} ${item.presentacion}`);
      return !!target && source.includes(target);
    });
  }

  function smartExpiryOffer(input = {}) {
    const costo = Math.max(0, Number(input.costo ?? input.cost ?? 0) || 0);
    const precio = Math.max(0, Number(input.precio ?? input.price ?? 0) || 0);
    const stock = Math.max(0, Number(input.stock ?? input.existencia ?? 0) || 0);
    const dias = Math.floor(Number(input.dias ?? input.daysLeft ?? 0));
    const diasVentana = Math.max(1, Math.floor(Number(input.diasVentana ?? input.windowDays ?? 30) || 30));
    const diasCercana = Math.max(0, Math.floor(Number(input.diasCercana ?? input.nearDays ?? 0) || 0));
    const descuentoMaximo = clamp(input.descuentoMaximo ?? input.maxDiscountPct ?? 0, 0, 100);
    const margenMinimoPct = clamp(input.margenMinimoPct ?? input.minimumMarginPct ?? 10, 0.01, 500);
    if (!(costo > 0) || !(precio > costo) || !(stock > 0) || !Number.isFinite(dias)) return { aplica:false, motivo:'DATOS_INSUFICIENTES', porcentaje:0 };
    if (dias < 0 || dias > diasVentana || dias <= diasCercana) return { aplica:false, motivo:'FUERA_VENTANA_PREVENTIVA', porcentaje:0 };
    if (!(descuentoMaximo > 0)) return { aplica:false, motivo:'SIN_DESCUENTO_CONFIGURADO', porcentaje:0 };

    // Precio mínimo rentable: costo + margen mínimo sobre costo. Nunca se crea
    // una oferta que lo atraviese, aun cuando el porcentaje configurado sea mayor.
    const precioMinimo = money(costo * (1 + margenMinimoPct / 100));
    if (!(precio > precioMinimo)) return { aplica:false, motivo:'MARGEN_INSUFICIENTE', porcentaje:0, precioMinimo };
    const maxSeguro = Math.max(0, (1 - precioMinimo / precio) * 100);
    if (maxSeguro < 0.5) return { aplica:false, motivo:'SIN_ESPACIO_RENTABLE', porcentaje:0, precioMinimo, maxSeguro };

    const tramo = Math.max(1, diasVentana - diasCercana);
    const urgencia = clamp(1 - ((dias - diasCercana) / tramo), 0, 1);
    const presionStock = clamp((stock - 1) / 24, 0, 1);
    // El porcentaje configurado en “Vender con descuento” es la oferta objetivo
    // real para la ventana preventiva. Sólo se reduce cuando ese porcentaje
    // violaría el margen mínimo sobre costo. La intensidad por rotación/stock
    // se usa para decidir 2x1/3x2, no para esconder un 25% configurado como 10%.
    const objetivo = Math.min(descuentoMaximo, maxSeguro);
    // Redondeo hacia abajo protege el margen. Mínimo comercial: 1%.
    const porcentaje = Math.floor((objetivo + 1e-9) * 100) / 100;
    if (porcentaje < 1) return { aplica:false, motivo:'OFERTA_NO_RELEVANTE', porcentaje:0, precioMinimo, maxSeguro };
    const precioOferta = money(precio * (1 - porcentaje / 100));
    const utilidadUnidad = money(precioOferta - costo);
    if (!(precioOferta > costo) || utilidadUnidad <= 0) return { aplica:false, motivo:'SIN_UTILIDAD', porcentaje:0, precioMinimo, maxSeguro };
    return {
      aplica:true,
      porcentaje,
      precioOferta,
      utilidadUnidad,
      margenSobreCostoPct: costo > 0 ? money((utilidadUnidad / costo) * 100) : 0,
      precioMinimo,
      maxSeguro: money(maxSeguro),
      urgencia,
      presionStock,
      factor: descuentoMaximo > 0 ? porcentaje / descuentoMaximo : 0
    };
  }


  function smartExpiryPromotion(input = {}) {
    const costo = Math.max(0, Number(input.costo ?? input.cost ?? 0) || 0);
    const precio = Math.max(0, Number(input.precio ?? input.price ?? 0) || 0);
    const stock = Math.max(0, Number(input.stock ?? input.existencia ?? 0) || 0);
    const dias = Math.floor(Number(input.dias ?? input.daysLeft ?? 0));
    const diasVentana = Math.max(1, Math.floor(Number(input.diasVentana ?? input.windowDays ?? 30) || 30));
    const diasCercana = Math.max(0, Math.floor(Number(input.diasCercana ?? input.nearDays ?? 0) || 0));
    const margenMinimoPct = clamp(input.margenMinimoPct ?? input.minimumMarginPct ?? 10, 0.01, 500);
    const avg30 = Math.max(0, Number(input.avg30 ?? input.rotation30 ?? 0) || 0);
    const avg90 = Math.max(0, Number(input.avg90 ?? input.rotation90 ?? 0) || 0);
    const dailyAverage = Math.max(0, Number(input.dailyAverage ?? avg30 ?? avg90 ?? 0) || 0);
    const coverageDaysRaw = input.coverageDays;
    const coverageDays = coverageDaysRaw === null || coverageDaysRaw === undefined
      ? (dailyAverage > 0 ? stock / dailyAverage : null)
      : Math.max(0, Number(coverageDaysRaw) || 0);
    const noMovement = input.noMovement === true || dailyAverage <= 0.000001;
    const overstock = input.overstock === true;
    const unitsAtRiskInput = Number(input.unitsAtRisk);
    const expectedNormalSales = dailyAverage > 0 && Number.isFinite(dias) ? Math.max(0, dailyAverage * Math.max(0, dias)) : 0;
    const unitsAtRisk = Number.isFinite(unitsAtRiskInput)
      ? Math.min(stock, Math.max(0, unitsAtRiskInput))
      : Math.min(stock, Math.max(0, stock - expectedNormalSales));
    const riskRatio = stock > 0 ? clamp(unitsAtRisk / stock, 0, 1) : 0;
    const tramo = Math.max(1, diasVentana - diasCercana);
    const urgency = Number.isFinite(dias) ? clamp(1 - ((dias - diasCercana) / tramo), 0, 1) : 0;
    const coveragePressure = coverageDays === null
      ? (noMovement ? 1 : 0)
      : clamp((coverageDays - Math.max(dias, 1)) / Math.max(Math.max(dias, 1), 1), 0, 1);
    const stockPressure = clamp((stock - 2) / 18, 0, 1);
    const rotationRisk = clamp(
      (riskRatio * 0.46) +
      (urgency * 0.27) +
      (coveragePressure * 0.12) +
      (stockPressure * 0.08) +
      (noMovement ? 0.05 : 0) +
      (overstock ? 0.02 : 0),
      0, 1
    );

    if (!(costo > 0) || !(precio > costo) || !(stock > 0) || !Number.isFinite(dias)) {
      return { aplica:false, motivo:'DATOS_INSUFICIENTES', tipo:'NINGUNA', riesgo:rotationRisk, riesgoPct:money(rotationRisk*100), unitsAtRisk };
    }
    if (dias < 0 || dias > diasVentana || dias <= diasCercana) {
      return { aplica:false, motivo:'FUERA_VENTANA_PREVENTIVA', tipo:'NINGUNA', riesgo:rotationRisk, riesgoPct:money(rotationRisk*100), unitsAtRisk };
    }

    const minMarginFactor = 1 + (margenMinimoPct / 100);
    function combo(compra, paga) {
      const ingreso = money(paga * precio);
      const costoGrupo = money(compra * costo);
      const piso = money(costoGrupo * minMarginFactor);
      const utilidad = money(ingreso - costoGrupo);
      const margen = costoGrupo > 0 ? money((utilidad / costoGrupo) * 100) : 0;
      const descuentoEquivalente = money(((compra - paga) / compra) * 100);
      return {
        compra, paga, ingreso, costoGrupo, piso, utilidad, margen,
        descuentoEquivalente,
        rentable: ingreso + 0.0001 >= piso && utilidad > 0
      };
    }

    const c2x1 = combo(2,1);
    const c3x2 = combo(3,2);
    const enoughRisk2x1 = unitsAtRisk >= 2 && stock >= 2 && rotationRisk >= 0.80 && (riskRatio >= 0.55 || noMovement || coveragePressure >= 0.70);
    const enoughRisk3x2 = unitsAtRisk >= 3 && stock >= 3 && rotationRisk >= 0.58 && (riskRatio >= 0.30 || noMovement || overstock || coveragePressure >= 0.35);

    if (enoughRisk2x1 && c2x1.rentable) {
      return {
        aplica:true, tipo:'X_POR_Y', compra:2, paga:1,
        porcentajeEquivalente:c2x1.descuentoEquivalente,
        precioGrupo:c2x1.ingreso, utilidadGrupo:c2x1.utilidad,
        margenSobreCostoPct:c2x1.margen, riesgo:rotationRisk,
        riesgoPct:money(rotationRisk*100), unitsAtRisk,
        maxAplicaciones:Math.max(1, Math.floor(unitsAtRisk / 2)),
        avg30, avg90, dailyAverage, coverageDays, noMovement, overstock,
        motivo:'ALTO_RIESGO_2X1'
      };
    }
    if (enoughRisk3x2 && c3x2.rentable) {
      return {
        aplica:true, tipo:'X_POR_Y', compra:3, paga:2,
        porcentajeEquivalente:c3x2.descuentoEquivalente,
        precioGrupo:c3x2.ingreso, utilidadGrupo:c3x2.utilidad,
        margenSobreCostoPct:c3x2.margen, riesgo:rotationRisk,
        riesgoPct:money(rotationRisk*100), unitsAtRisk,
        maxAplicaciones:Math.max(1, Math.floor(unitsAtRisk / 3)),
        avg30, avg90, dailyAverage, coverageDays, noMovement, overstock,
        motivo:'RIESGO_3X2'
      };
    }

    const percent = smartExpiryOffer(input);
    if (!percent?.aplica) {
      return { ...percent, tipo:'NINGUNA', riesgo:rotationRisk, riesgoPct:money(rotationRisk*100), unitsAtRisk, avg30, avg90, dailyAverage, coverageDays, noMovement, overstock };
    }
    return {
      ...percent,
      tipo:'PORCENTAJE',
      riesgo:rotationRisk,
      riesgoPct:money(rotationRisk*100),
      unitsAtRisk,
      avg30, avg90, dailyAverage, coverageDays, noMovement, overstock,
      motivo:'DESCUENTO_RENTABLE'
    };
  }


  function isSanitaryRestrictedProduct(line = {}) {
    const item = normalizeProduct(line);
    const text = norm(`${item.departamento} ${line.clasificacion || ''} ${line.tipoMedicamento || ''}`);
    return /ANTIBIOT|ANTIMICROB|CONTROLADO|ESTUPEFAC|PSICOTROP/.test(text);
  }

  function promotionMinimumQuantity(input = {}) {
    const p = normalizePromotion(input);
    if (p.tipo === 'X_POR_Y') return Math.max(1, p.compra);
    if (p.tipo === 'PRECIO_CANTIDAD') return Math.max(1, p.cantidadPrecio);
    if (p.tipo === 'SEGUNDA_PIEZA') return 2;
    return 1;
  }
  function promotionOpportunity(input = {}, line = {}, when = new Date()) {
    const p = normalizePromotion(input);
    // Los combos requieren contexto del carrito completo y se evalúan en promotions-ui.
    if (p.tipo === 'COMBO_PORCENTAJE') return null;
    if (isSanitaryRestrictedProduct(line)) return null;
    if (!isScheduleActive(p, when) || !matchesProduct(p, line)) return null;
    if (p.tipo === 'X_POR_Y' && (p.compra <= 0 || p.paga >= p.compra)) return null;
    if (p.tipo === 'PORCENTAJE' && p.porcentaje <= 0) return null;
    if (p.tipo === 'PRECIO_CANTIDAD' && (p.cantidadPrecio <= 0 || p.precioEspecial < 0)) return null;
    if (p.tipo === 'SEGUNDA_PIEZA' && p.segundaPiezaPorcentaje <= 0) return null;
    const cantidad = Math.max(0, Number(line.cantidad ?? line.quantity ?? 0) || 0);
    const minimo = promotionMinimumQuantity(p);
    const faltan = Math.max(0, Math.ceil(minimo - cantidad));
    return {
      promo:p,
      cantidad,
      minimo,
      faltan,
      lista:cantidad >= minimo,
      detalle:promotionRuleText(p),
      etiqueta:`${p.nombre} · ${promotionRuleText(p)}`
    };
  }
  function bestPromotionOpportunity(promotions = [], line = {}, when = new Date()) {
    const candidates = (Array.isArray(promotions) ? promotions : [])
      .map(p => promotionOpportunity(p, line, when))
      .filter(Boolean);
    if (!candidates.length) return null;
    candidates.sort((a,b) => {
      if (a.faltan !== b.faltan) return a.faltan - b.faltan;
      if (b.promo.prioridad !== a.promo.prioridad) return b.promo.prioridad - a.promo.prioridad;
      return String(a.promo.nombre).localeCompare(String(b.promo.nombre), 'es');
    });
    return candidates[0];
  }
  function limitedGroups(groups, maxApplications) {
    const total = Math.max(0, Math.floor(Number(groups || 0) || 0));
    const max = Math.max(0, Math.floor(Number(maxApplications || 0) || 0));
    return max > 0 ? Math.min(total, max) : total;
  }
  function evaluatePromotion(input = {}, line = {}, when = new Date()) {
    const p = normalizePromotion(input);
    // Un combo no puede resolverse con una sola línea; promotions-ui lo evalúa
    // contra todas las líneas del carrito para exigir 1 pieza de cada producto.
    if (p.tipo === 'COMBO_PORCENTAJE') return { aplica:false, promo:p, motivo:'REQUIERE_CONTEXTO_CARRITO' };
    if (isSanitaryRestrictedProduct(line)) return { aplica:false, promo:p, motivo:'RESTRICCION_SANITARIA' };
    if (!isScheduleActive(p, when) || !matchesProduct(p, line)) return { aplica:false, promo:p, motivo:'NO_ELEGIBLE' };
    const cantidad = Math.max(0, Number(line.cantidad ?? line.quantity ?? 0) || 0);
    const precio = Math.max(0, Number(line.precio ?? line.unitPrice ?? 0) || 0);
    const manualPct = clamp(line.descuentoManual ?? line.manualDiscountPct ?? line.descuento ?? 0, 0, 100);
    if (cantidad <= 0 || precio <= 0) return { aplica:false, promo:p, motivo:'SIN_CANTIDAD_PRECIO' };
    const bruto = money(cantidad * precio);
    const manualNeto = money(bruto * (1 - manualPct / 100));
    const unitManual = precio * (1 - manualPct / 100);
    let candidato = manualNeto;
    let aplicaciones = 0;
    let piezasBonificadas = 0;
    let detalle = promotionRuleText(p);

    if (p.tipo === 'X_POR_Y') {
      if (p.compra <= 0 || p.paga >= p.compra || cantidad < p.compra) return { aplica:false, promo:p, motivo:'CANTIDAD_INSUFICIENTE' };
      aplicaciones = limitedGroups(Math.floor(cantidad / p.compra), p.maxAplicaciones);
      if (!aplicaciones) return { aplica:false, promo:p, motivo:'CANTIDAD_INSUFICIENTE' };
      const unidadesPromocion = aplicaciones * p.compra;
      const resto = cantidad - unidadesPromocion;
      const unit = p.acumulable ? unitManual : precio;
      candidato = money((aplicaciones * p.paga * unit) + (resto * unit));
      piezasBonificadas = aplicaciones * Math.max(0, p.compra - p.paga);
    } else if (p.tipo === 'PORCENTAJE') {
      if (p.porcentaje <= 0) return { aplica:false, promo:p, motivo:'PORCENTAJE_INVALIDO' };
      aplicaciones = 1;
      candidato = money((p.acumulable ? manualNeto : bruto) * (1 - p.porcentaje / 100));
    } else if (p.tipo === 'PRECIO_CANTIDAD') {
      if (p.cantidadPrecio <= 0 || p.precioEspecial < 0 || cantidad < p.cantidadPrecio) return { aplica:false, promo:p, motivo:'CANTIDAD_INSUFICIENTE' };
      aplicaciones = limitedGroups(Math.floor(cantidad / p.cantidadPrecio), p.maxAplicaciones);
      if (!aplicaciones) return { aplica:false, promo:p, motivo:'CANTIDAD_INSUFICIENTE' };
      const unidadesPromocion = aplicaciones * p.cantidadPrecio;
      const resto = cantidad - unidadesPromocion;
      // Un precio por paquete es absoluto: no se apila con el descuento manual.
      candidato = money((aplicaciones * p.precioEspecial) + (resto * precio));
    } else if (p.tipo === 'SEGUNDA_PIEZA') {
      if (p.segundaPiezaPorcentaje <= 0 || cantidad < 2) return { aplica:false, promo:p, motivo:'CANTIDAD_INSUFICIENTE' };
      aplicaciones = limitedGroups(Math.floor(cantidad / 2), p.maxAplicaciones);
      if (!aplicaciones) return { aplica:false, promo:p, motivo:'CANTIDAD_INSUFICIENTE' };
      const unit = p.acumulable ? unitManual : precio;
      const base = p.acumulable ? manualNeto : bruto;
      candidato = money(base - (aplicaciones * unit * (p.segundaPiezaPorcentaje / 100)));
      if (p.segundaPiezaPorcentaje >= 100) piezasBonificadas = aplicaciones;
    }

    let final = p.acumulable && p.tipo !== 'PRECIO_CANTIDAD'
      ? Math.min(manualNeto, candidato)
      : Math.min(manualNeto, candidato);
    if (p.autoCaducidad) {
      const costoUnitario = Math.max(0, Number(line.costo ?? line.unitCost ?? p.costoReferencia ?? 0) || 0);
      const margenMinimo = Math.max(0.01, Number(p.margenMinimoPct || 0) || 0.01);
      if (!(costoUnitario > 0)) return { aplica:false, promo:p, motivo:'AUTO_SIN_COSTO' };
      const pisoRentable = money(cantidad * costoUnitario * (1 + margenMinimo / 100));
      candidato = money(Math.max(candidato, pisoRentable));
      // Si un descuento manual ya dejó el total por debajo del piso, la oferta
      // automática no se adjudica ese descuento. La validación normal de venta
      // sigue evaluando el descuento manual por separado.
      if (manualNeto + 0.0001 < pisoRentable) return { aplica:false, promo:p, motivo:'MANUAL_BAJO_PISO_AUTO' };
      final = Math.min(manualNeto, candidato);
    }
    const ahorroVsManual = money(Math.max(0, manualNeto - final));
    const ahorroTotal = money(Math.max(0, bruto - final));
    // No marcar como promoción si el descuento manual ya es igual o mejor.
    if (ahorroVsManual <= 0.0001 && manualNeto <= candidato + 0.0001) return { aplica:false, promo:p, motivo:'DESCUENTO_EXISTENTE_MEJOR' };
    const descuentoManualAplicado = p.acumulable && p.tipo !== 'PRECIO_CANTIDAD'
      ? money(bruto - manualNeto)
      : (manualNeto < candidato - 0.0001 ? money(bruto - manualNeto) : 0);
    const descuentoPromocion = p.acumulable && p.tipo !== 'PRECIO_CANTIDAD'
      ? money(manualNeto - final)
      : (final < manualNeto - 0.0001 || candidato <= manualNeto + 0.0001 ? money(bruto - final - descuentoManualAplicado) : 0);
    return {
      aplica:true,
      promo:p,
      bruto,
      totalSinPromo:manualNeto,
      totalFinal:money(final),
      descuentoManual:money(Math.max(0, descuentoManualAplicado)),
      descuentoPromocion:money(Math.max(0, descuentoPromocion)),
      ahorroTotal,
      ahorroExtra:ahorroVsManual,
      aplicaciones,
      piezasBonificadas,
      detalle,
      etiqueta:`${p.nombre} · ${detalle}`
    };
  }
  function bestPromotion(promotions = [], line = {}, when = new Date()) {
    const candidates = (Array.isArray(promotions) ? promotions : [])
      .map(p => evaluatePromotion(p, line, when))
      .filter(r => r.aplica);
    if (!candidates.length) return null;
    candidates.sort((a,b) => {
      if (Math.abs(b.totalFinal - a.totalFinal) > 0.0001) return a.totalFinal - b.totalFinal;
      if (b.promo.prioridad !== a.promo.prioridad) return b.promo.prioridad - a.promo.prioridad;
      return String(a.promo.nombre).localeCompare(String(b.promo.nombre), 'es');
    });
    return candidates[0];
  }
  return Object.freeze({
    norm, money, dateISO, expiryDay, isExpired, normalizePromotion, normalizeProduct, normalizePromoProduct,
    promotionRuleText, promotionScheduleText, isScheduleActive, matchesProduct,
    isSanitaryRestrictedProduct, promotionMinimumQuantity, promotionOpportunity, bestPromotionOpportunity,
    smartExpiryOffer, smartExpiryPromotion, evaluatePromotion, bestPromotion
  });
});
