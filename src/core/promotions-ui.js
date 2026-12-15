'use strict';

(function initMacroxelPromotionsUI() {
  const Core = window.MacroxelPromotionsCore;
  if (!Core) {
    console.error('MacroxelPromotionsCore no está disponible.');
    return;
  }

  const TABLE_ID = 'tabla-promociones';
  const CACHE_KEY = 'macroxel:promociones_cache_v1';
  const MAX_PROMOS = 5000;
  const state = {
    promos: [],
    loaded: false,
    loading: null,
    loadSequence: 0,
    selectedProducts: [],
    excludedProducts: [],
    editingId: '',
    draftOrigin: '',
    inventoryTimer: null,
    inventorySearchSequence: 0,
    autoExpiryTimer: null,
    autoExpirySync: null,
    comboRevision: 0,
    ultimaFirmaCombo: null,
    ultimasFilasCombo: [],
    comboAplicadoAnteriormente: false,
    initialized: false
  };

  const $ = id => document.getElementById(id);
  const text = value => String(value ?? '').trim();
  const html = value => text(value).replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
  const moneyText = value => {
    try { return new Intl.NumberFormat('es-MX', { style:'currency', currency:'MXN' }).format(Number(value || 0) || 0); }
    catch (_) { return `$${(Number(value || 0) || 0).toFixed(2)}`; }
  };
  const today = () => Core.dateISO(new Date());
  const uid = () => `PROMO-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
  const safeJson = (value, fallback = null) => { try { return JSON.parse(value); } catch (_) { return fallback; } };

  // Prioridad comprensible para el usuario. Se conservan números sólo como
  // detalle interno para desempatar promociones con el mismo total final.
  const PRIORIDAD_PROMO = Object.freeze({ ALTA:200, MEDIA:100, BAJA:50 });
  function prioridadNivelDesdeValor(valor) {
    const n = Number(valor) || PRIORIDAD_PROMO.MEDIA;
    if (n >= 200) return 'ALTA';
    if (n >= 75) return 'MEDIA';
    return 'BAJA';
  }
  function prioridadValorDesdeNivel(valor) {
    const t = text(valor).toUpperCase();
    if (t === 'ALTA') return PRIORIDAD_PROMO.ALTA;
    if (t === 'BAJA') return PRIORIDAD_PROMO.BAJA;
    const n = Number(valor);
    if (Number.isFinite(n)) {
      if (n >= 200) return PRIORIDAD_PROMO.ALTA;
      if (n < 75) return PRIORIDAD_PROMO.BAJA;
    }
    return PRIORIDAD_PROMO.MEDIA;
  }
  function prioridadEtiqueta(valor) { return prioridadNivelDesdeValor(valor); }

  function cacheLoad() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
      if (Array.isArray(parsed)) state.promos = parsed.map(Core.normalizePromotion).filter(p => p.id);
    } catch (_) {}
  }
  function cacheSave() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.promos)); } catch (_) {}
  }

  async function waitDb(retries = 30, delay = 180) {
    for (let i = 0; i < retries; i += 1) {
      try {
        if (window.macroxelLocalDB) {
          const status = await window.macroxelLocalDB.status();
          if (status?.ok && status?.available !== false && !status?.restoring) return status;
        }
      } catch (_) {}
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    throw new Error('LA BASE LOCAL SQLITE NO ESTÁ DISPONIBLE PARA PROMOCIONES.');
  }

  function rowToPromo(row) {
    const raw = row?.attrs?.dataset?.mxPromoJson || row?.attrs?.dataset?.promoJson || '';
    const parsed = safeJson(raw, null);
    if (parsed && typeof parsed === 'object') return Core.normalizePromotion(parsed);
    const c = Array.isArray(row?.cells) ? row.cells : [];
    if (!c.length) return null;
    return Core.normalizePromotion({ id:text(row?.key).replace(/^PROMO\|/i,''), nombre:c[1] || c[0] || 'PROMOCIÓN', activo:String(c[0] || '').toUpperCase().includes('ACTIVA') });
  }

  function promoToRow(promo) {
    const p = Core.normalizePromotion(promo);
    const apply = p.tipo === 'COMBO_PORCENTAJE'
      ? `COMBO: ${p.productos.length} PRODUCTOS`
      : (p.alcance === 'TODOS' ? 'TODOS LOS PRODUCTOS'
        : p.alcance === 'DEPARTAMENTO'
          ? `DEPARTAMENTO: ${p.departamento || '-'}`
          : `${p.productos.length} PRODUCTO${p.productos.length === 1 ? '' : 'S'}`);
    const days = p.dias.length && p.dias.length < 7
      ? p.dias.map(d => ['DOM','LUN','MAR','MIÉ','JUE','VIE','SÁB'][d]).join(', ')
      : 'TODOS';
    const vigencia = p.fechaInicio || p.fechaFin ? `${p.fechaInicio || '—'} → ${p.fechaFin || '—'}` : 'SIN LÍMITE';
    const horario = p.horaInicio || p.horaFin ? `${p.horaInicio || '00:00'}–${p.horaFin || '23:59'}` : 'TODO EL DÍA';
    const cells = [
      p.activo ? 'ACTIVA' : 'SUSPENDIDA',
      p.nombre,
      Core.promotionRuleText(p),
      apply,
      vigencia,
      days,
      horario,
      String(p.prioridad),
      p.acumulable ? 'SÍ' : 'NO'
    ];
    return {
      key: `PROMO|${p.id}`,
      orderIndex: Number(String(p.actualizadoEn || '').replace(/\D/g,'').slice(0,14)) || Date.now(),
      cells,
      htmlCells: cells,
      rowClass: p.activo ? 'promo-db-row' : 'promo-db-row promo-suspendida',
      attrs: { dataset: { mxPromoJson: JSON.stringify(p), promoId:p.id } }
    };
  }

  async function cargar(force = false) {
    if (state.loading && !force) return state.loading;
    const loadSequence = ++state.loadSequence;
    state.loading = (async () => {
      try {
        await waitDb();
        const result = await window.macroxelLocalDB.query({ tableId:TABLE_ID, page:1, pageSize:MAX_PROMOS, includeTotal:true });
        if (!result?.ok) throw new Error(result?.error || 'NO SE PUDIERON LEER LAS PROMOCIONES.');
        // Eliminar o guardar puede suceder mientras SQLite responde: nunca
        // restaurar una instantánea anterior a la modificación del usuario.
        if (loadSequence !== state.loadSequence) return { ok:true, descartada:true };
        state.promos = (result.rows || []).map(rowToPromo).filter(p => p?.id);
        state.comboRevision += 1;
        state.loaded = true;
        cacheSave();
        renderAll();
        recalcularVentaCompleta();
        return { ok:true, total:state.promos.length };
      } catch (error) {
        if (loadSequence !== state.loadSequence) return { ok:true, descartada:true };
        console.warn('Promociones: se usará caché local temporalmente:', error);
        state.loaded = false;
        renderAll();
        return { ok:false, error:error?.message || String(error) };
      } finally {
        if (loadSequence === state.loadSequence) state.loading = null;
      }
    })();
    return state.loading;
  }

  function activeNowCount() {
    return state.promos.filter(p => Core.isScheduleActive(p, new Date())).length;
  }
  function renderMetrics() {
    const all = state.promos;
    if ($('promo-metrica-total')) $('promo-metrica-total').textContent = String(all.length);
    if ($('promo-metrica-activas')) $('promo-metrica-activas').textContent = String(activeNowCount());
    if ($('promo-metrica-programadas')) $('promo-metrica-programadas').textContent = String(all.filter(p => p.activo && !Core.isScheduleActive(p,new Date())).length);
    const productCount = new Set(all.flatMap(p => (p.productos || []).map(x => x.codigo || x.clave).filter(Boolean))).size;
    if ($('promo-metrica-productos')) $('promo-metrica-productos').textContent = all.some(p => p.alcance === 'TODOS') ? 'TODOS' : String(productCount);
    const status = $('promociones-db-status');
    if (status) {
      status.textContent = state.loaded ? '● SQLite sincronizado' : '◐ Caché local / sincronizando';
      status.classList.toggle('ok', state.loaded);
    }
  }

  function renderTable() {
    const tbody = $('tabla-promociones')?.tBodies?.[0];
    if (!tbody) return;
    const q = Core.norm($('promo-filtro-buscar')?.value || '');
    const estado = $('promo-filtro-estado')?.value || 'TODAS';
    const items = state.promos
      .filter(p => estado === 'TODAS' || (estado === 'ACTIVAS' ? p.activo : !p.activo))
      .filter(p => !q || Core.norm(`${p.nombre} ${Core.promotionRuleText(p)} ${p.departamento} ${(p.productos || []).map(x=>`${x.codigo} ${x.nombre}`).join(' ')}`).includes(q))
      .sort((a,b) => Number(b.activo)-Number(a.activo) || b.prioridad-a.prioridad || a.nombre.localeCompare(b.nombre,'es'));
    const observadoresSilenciadosPrevio = !!window.__macroxelSilenciarObservadoresSQLite;
    window.__macroxelSilenciarObservadoresSQLite = true;
    try {
      tbody.innerHTML = items.length ? items.map(p => {
        const rule = Core.promotionRuleText(p);
        const scope = p.tipo === 'COMBO_PORCENTAJE'
          ? `COMBO · ${p.productos.length} PRODUCTOS`
          : (p.alcance === 'TODOS' ? 'TODOS LOS PRODUCTOS' : (p.alcance === 'DEPARTAMENTO' ? p.departamento : `${p.productos.length} producto${p.productos.length===1?'':'s'}`));
        return `<tr data-promo-id="${html(p.id)}" data-sqlite-guardado-directo="1" class="${p.activo?'':'promo-suspendida'}">
          <td><span class="promo-status ${p.activo?'active':'off'}">${p.activo?'ACTIVA':'SUSPENDIDA'}</span></td>
          <td><strong>${html(p.nombre)}</strong><small>${html(p.nota || '')}</small></td>
          <td><span class="promo-rule-pill">${html(rule)}</span></td>
          <td>${html(scope || '-')}</td>
          <td>${html(p.fechaInicio || 'SIN INICIO')}<br><small>hasta ${html(p.fechaFin || 'SIN FIN')}</small></td>
          <td>${html(p.dias.length && p.dias.length<7 ? p.dias.map(d=>['DOM','LUN','MAR','MIÉ','JUE','VIE','SÁB'][d]).join(', ') : 'TODOS')}</td>
          <td>${html(p.horaInicio || '00:00')} – ${html(p.horaFin || '23:59')}</td>
          <td><span class="promo-rule-pill">${html(prioridadEtiqueta(p.prioridad))}</span></td>
          <td>${p.acumulable?'SÍ':'NO'}</td>
        </tr>`;
      }).join('') : '<tr class="empty-row"><td colspan="9">SIN PROMOCIONES REGISTRADAS</td></tr>';
    } finally {
      setTimeout(() => { window.__macroxelSilenciarObservadoresSQLite = observadoresSilenciadosPrevio; }, 0);
    }
    tbody.querySelectorAll('tr[data-promo-id]').forEach(tr => tr.addEventListener('click', () => edit(tr.dataset.promoId)));
  }

  function renderSelectedProducts() {
    const box = $('promo-productos-seleccionados');
    if (!box) return;
    const esCombo = ($('promo-tipo')?.value || '') === 'COMBO_PORCENTAJE';
    const porLote = ['SEMAFORO_ROJO','AUTO_CADUCIDAD'].includes(Core.norm(state.draftOrigin));
    const detalleSeleccion = p => [p.presentacion, ...(porLote
      ? [p.lote ? `LOTE ${p.lote}` : '', p.caducidad ? `CAD ${p.caducidad}` : '']
      : ['TODOS LOS LOTES'])].filter(Boolean).join(' · ');
    box.classList.toggle('combo-mode', esCombo);
    if (!state.selectedProducts.length) {
      box.innerHTML = `<div class="promo-empty-selection">${esCombo ? 'Agrega 2 o más productos para armar el combo.' : 'Busca y agrega uno o varios productos.'}</div>`;
      return;
    }
    box.innerHTML = esCombo
      ? state.selectedProducts.map((p,i) => `<div class="promo-combo-item"><span class="combo-num">${i+1}</span><b>${html(p.codigo || '')}</b><span class="combo-info"><strong>${html(p.nombre || '')}</strong><small>${html(detalleSeleccion(p))}</small></span><button type="button" data-remove-promo-product="${i}" title="Quitar">×</button></div>`).join('') + `<div class="promo-combo-summary">COMBO ARMADO: ${state.selectedProducts.length} PRODUCTOS · SE REQUIERE 1 PIEZA DE CADA UNO</div>`
      : state.selectedProducts.map((p,i) => `<span class="promo-product-chip"><b>${html(p.codigo || '')}</b><span>${html(p.nombre || '')}</span><small>${html(detalleSeleccion(p))}</small><button type="button" data-remove-promo-product="${i}" title="Quitar">×</button></span>`).join('');
    box.querySelectorAll('[data-remove-promo-product]').forEach(btn => btn.addEventListener('click', () => {
      state.selectedProducts.splice(Number(btn.dataset.removePromoProduct),1);
      renderSelectedProducts();
      renderPreview();
    }));
  }

  function renderExcludedProducts() {
    const box = $('promo-productos-excluidos');
    if (!box) return;
    box.innerHTML = state.excludedProducts.length
      ? state.excludedProducts.map((p,i) => `<span class="promo-product-chip"><b>${html(p.codigo)}</b><span>${html(p.nombre)}</span><small>${html(p.presentacion)}</small><button type="button" data-remove-promo-excluded="${i}" title="Volver a incluir en la promoción">×</button></span>`).join('')
      : '<div class="promo-empty-selection">Sin exclusiones: se incluyen todos los productos permitidos del alcance seleccionado.</div>';
    box.querySelectorAll('[data-remove-promo-excluded]').forEach(btn => btn.addEventListener('click', () => {
      state.excludedProducts.splice(Number(btn.dataset.removePromoExcluded), 1);
      renderExcludedProducts(); renderPreview();
    }));
  }

  function getDays() {
    return Array.from(document.querySelectorAll('#promo-dias input[type="checkbox"]:checked')).map(el => Number(el.value)).filter(Number.isInteger);
  }
  function setDays(days) {
    const set = new Set((Array.isArray(days) && days.length ? days : [0,1,2,3,4,5,6]).map(Number));
    document.querySelectorAll('#promo-dias input[type="checkbox"]').forEach(el => { el.checked = set.has(Number(el.value)); });
  }
  function formPromo() {
    const tipo = $('promo-tipo')?.value || 'X_POR_Y';
    const alcance = $('promo-alcance')?.value || 'PRODUCTOS';
    return Core.normalizePromotion({
      id: state.editingId || uid(),
      origen: state.draftOrigin || state.promos.find(p => p.id === state.editingId)?.origen || '',
      nombre: $('promo-nombre')?.value || 'PROMOCIÓN',
      tipo,
      activo: !!$('promo-activa')?.checked,
      alcance,
      departamento: $('promo-departamento')?.value || '',
      productos: state.selectedProducts,
      productosExcluidos: state.excludedProducts,
      compra: $('promo-compra')?.value || 3,
      paga: $('promo-paga')?.value || 2,
      porcentaje: tipo === 'COMBO_PORCENTAJE' ? ($('promo-combo-porcentaje')?.value || 0) : ($('promo-porcentaje')?.value || 0),
      cantidadPrecio: $('promo-cantidad-precio')?.value || 2,
      precioEspecial: $('promo-precio-especial')?.value || 0,
      segundaPiezaPorcentaje: $('promo-segunda-porcentaje')?.value || 50,
      fechaInicio: $('promo-fecha-inicio')?.value || '',
      fechaFin: $('promo-fecha-fin')?.value || '',
      dias: getDays(),
      horaInicio: $('promo-hora-inicio')?.value || '',
      horaFin: $('promo-hora-fin')?.value || '',
      maxAplicaciones: $('promo-max-aplicaciones')?.value || 0,
      acumulable: !!$('promo-acumulable')?.checked,
      prioridad: prioridadValorDesdeNivel($('promo-prioridad')?.value || 'MEDIA'),
      nota: $('promo-nota')?.value || '',
      creadoEn: state.editingId ? (state.promos.find(x=>x.id===state.editingId)?.creadoEn || new Date().toISOString()) : new Date().toISOString(),
      actualizadoEn: new Date().toISOString()
    });
  }

  function validatePromo(p) {
    if (!text(p.nombre)) return 'ESCRIBE UN NOMBRE PARA LA PROMOCIÓN.';
    if (p.alcance === 'PRODUCTOS' && !p.productos.length) return 'AGREGA AL MENOS UN PRODUCTO.';
    if (p.alcance === 'DEPARTAMENTO' && !p.departamento) return 'SELECCIONA UN DEPARTAMENTO.';
    if (p.tipo === 'COMBO_PORCENTAJE' && p.alcance !== 'PRODUCTOS') return 'EL COMBO REQUIERE PRODUCTOS ESPECÍFICOS.';
    if (p.fechaInicio && p.fechaFin && p.fechaFin < p.fechaInicio) return 'LA FECHA FINAL NO PUEDE SER ANTERIOR A LA FECHA INICIAL.';
    if (p.tipo === 'X_POR_Y' && (p.compra < 2 || p.paga < 0 || p.paga >= p.compra)) return 'EN X POR Y, LA CANTIDAD QUE SE PAGA DEBE SER MENOR QUE LA CANTIDAD QUE SE LLEVA.';
    if (p.tipo === 'PORCENTAJE' && !(p.porcentaje > 0 && p.porcentaje <= 100)) return 'CAPTURA UN PORCENTAJE ENTRE 0.01 Y 100.';
    if (p.tipo === 'COMBO_PORCENTAJE' && p.productos.length < 2) return 'EL COMBO DEBE TENER AL MENOS 2 PRODUCTOS.';
    if (p.tipo === 'COMBO_PORCENTAJE' && !(p.porcentaje > 0 && p.porcentaje <= 100)) return 'CAPTURA EL PORCENTAJE DE DESCUENTO DEL COMBO ENTRE 0.01 Y 100.';
    if (p.tipo === 'PRECIO_CANTIDAD' && (p.cantidadPrecio < 1 || p.precioEspecial < 0)) return 'REVISA CANTIDAD Y PRECIO ESPECIAL.';
    if (p.tipo === 'SEGUNDA_PIEZA' && !(p.segundaPiezaPorcentaje > 0 && p.segundaPiezaPorcentaje <= 100)) return 'CAPTURA EL DESCUENTO DE LA SEGUNDA PIEZA.';
    if (!p.dias.length) return 'SELECCIONA AL MENOS UN DÍA DE APLICACIÓN.';
    return '';
  }

  function updateTypeVisibility() {
    const t = $('promo-tipo')?.value || 'X_POR_Y';
    const esCombo = t === 'COMBO_PORCENTAJE';
    document.querySelectorAll('[data-promo-type]').forEach(el => { el.hidden = el.dataset.promoType !== t; });
    const alcanceEl = $('promo-alcance');
    if (esCombo && alcanceEl) alcanceEl.value = 'PRODUCTOS';
    if (alcanceEl) alcanceEl.disabled = esCombo;
    const scope = esCombo ? 'PRODUCTOS' : ($('promo-alcance')?.value || 'PRODUCTOS');
    if ($('promo-scope-productos')) $('promo-scope-productos').hidden = scope !== 'PRODUCTOS';
    if ($('promo-scope-departamento')) $('promo-scope-departamento').hidden = esCombo || scope !== 'DEPARTAMENTO';
    if ($('promo-scope-todos')) $('promo-scope-todos').hidden = esCombo || scope !== 'TODOS';
    if ($('promo-scope-exclusiones')) $('promo-scope-exclusiones').hidden = esCombo || !['TODOS','DEPARTAMENTO'].includes(scope);
    // Limpiar búsquedas pendientes al cambiar de alcance.
    cancelInventorySearch();
    if ($('promo-combo-banner')) $('promo-combo-banner').hidden = !esCombo;
    if ($('promo-buscar-producto-label')) $('promo-buscar-producto-label').textContent = esCombo ? 'Agregar productos al combo' : 'Buscar producto en Inventario';
    if ($('promo-max-aplicaciones')) {
      const label = $('promo-max-aplicaciones').closest('.field')?.querySelector('label');
      const small = $('promo-max-aplicaciones').closest('.field')?.querySelector('small');
      if (label) label.textContent = esCombo ? 'Máximo de combos por ticket' : 'Máximo de aplicaciones por producto/ticket';
      if (small) small.textContent = esCombo ? '0 = sin límite; cada combo usa 1 pieza de cada producto.' : '0 = sin límite';
    }
    renderSelectedProducts();
    renderExcludedProducts();
    renderPreview();
  }

  function renderPreview() {
    const el = $('promo-preview');
    if (!el) return;
    const p = formPromo();
    const esCombo = p.tipo === 'COMBO_PORCENTAJE';
    el.classList.toggle('combo', esCombo);
    const alcance = esCombo
      ? `${p.productos.length} productos · 1 pieza de cada uno`
      : (p.alcance === 'TODOS' ? 'TODOS LOS PRODUCTOS DEL INVENTARIO'
        : p.alcance === 'DEPARTAMENTO' ? `Departamento ${p.departamento || 'sin seleccionar'}`
        : `${p.productos.length} producto${p.productos.length===1?'':'s'}`);
    const exclusions = ['TODOS','DEPARTAMENTO'].includes(p.alcance) && p.productosExcluidos.length ? ` · ${p.productosExcluidos.length} excluido${p.productosExcluidos.length===1?'':'s'}` : '';
    const limit = p.maxAplicaciones > 0
      ? ` · máximo ${p.maxAplicaciones} ${esCombo ? 'combo' : 'aplicación'}${p.maxAplicaciones===1?'':'s'} por ticket`
      : '';
    const detalle = esCombo
      ? `COMBO COMPLETO · ${p.porcentaje.toFixed(2).replace(/\.00$/,'')}% DE DESCUENTO`
      : Core.promotionRuleText(p);
    el.innerHTML = `<div class="promo-preview-icon">${esCombo ? '🧺' : '🏷️'}</div><div><small>${esCombo ? 'VISTA PREVIA DEL COMBO' : 'VISTA PREVIA'}</small><strong>${html(p.nombre || (esCombo ? 'COMBO PROMOCIONAL' : 'PROMOCIÓN'))}</strong><span>${html(detalle)} · ${html(alcance)}${html(exclusions)}${html(limit)}</span><em>${html(Core.promotionScheduleText(p))}</em></div>`;
  }

  function blankForm() {
    const banner = $('promo-lotes-importados');
    if (banner) banner.hidden = true;
    cancelInventorySearch();
    if ($('promo-buscar-producto')) $('promo-buscar-producto').value = '';
    state.editingId = '';
    state.draftOrigin = '';
    state.selectedProducts = [];
    state.excludedProducts = [];
    if ($('promo-excluir-buscar')) $('promo-excluir-buscar').value = '';
    if ($('promo-form-title')) $('promo-form-title').textContent = 'Nueva promoción';
    if ($('promo-nombre')) $('promo-nombre').value = '';
    if ($('promo-tipo')) $('promo-tipo').value = 'X_POR_Y';
    if ($('promo-alcance')) $('promo-alcance').value = 'PRODUCTOS';
    if ($('promo-departamento')) $('promo-departamento').value = '';
    if ($('promo-compra')) $('promo-compra').value = '3';
    if ($('promo-paga')) $('promo-paga').value = '2';
    if ($('promo-porcentaje')) $('promo-porcentaje').value = '10';
    if ($('promo-combo-porcentaje')) $('promo-combo-porcentaje').value = '10';
    if ($('promo-cantidad-precio')) $('promo-cantidad-precio').value = '2';
    if ($('promo-precio-especial')) $('promo-precio-especial').value = '';
    if ($('promo-segunda-porcentaje')) $('promo-segunda-porcentaje').value = '50';
    if ($('promo-fecha-inicio')) $('promo-fecha-inicio').value = today();
    if ($('promo-fecha-fin')) $('promo-fecha-fin').value = '';
    if ($('promo-hora-inicio')) $('promo-hora-inicio').value = '';
    if ($('promo-hora-fin')) $('promo-hora-fin').value = '';
    if ($('promo-max-aplicaciones')) $('promo-max-aplicaciones').value = '0';
    if ($('promo-prioridad')) $('promo-prioridad').value = String(PRIORIDAD_PROMO.MEDIA);
    if ($('promo-activa')) $('promo-activa').checked = true;
    if ($('promo-acumulable')) $('promo-acumulable').checked = false;
    if ($('promo-nota')) $('promo-nota').value = '';
    setDays([0,1,2,3,4,5,6]);
    renderSelectedProducts();
    renderExcludedProducts();
    updateTypeVisibility();
    clearSearchResults();
  }

  function fillForm(promo) {
    cancelInventorySearch();
    if ($('promo-buscar-producto')) $('promo-buscar-producto').value = '';
    const p = Core.normalizePromotion(promo);
    state.editingId = p.id;
    state.draftOrigin = p.origen || '';
    // Al editar ofertas comerciales antiguas con varios lotes del mismo código,
    // mostrar una sola referencia sin lote; no se reescribe SQLite hasta Guardar.
    const porLote = ['SEMAFORO_ROJO','AUTO_CADUCIDAD'].includes(p.origen);
    const yaAgregados = new Set();
    state.selectedProducts = (p.productos || []).map(Core.normalizePromoProduct).filter(producto => {
      const clave = porLote
        ? [Core.norm(producto.codigo || producto.clave),Core.norm(producto.lote),Core.expiryDay(producto.caducidad)].join('|')
        : Core.norm(producto.codigo || producto.clave);
      if (yaAgregados.has(clave)) return false;
      yaAgregados.add(clave);
      if (!porLote) { producto.lote = ''; producto.caducidad = ''; }
      return true;
    });
    state.excludedProducts = (p.productosExcluidos || []).map(Core.normalizePromoProduct);
    if ($('promo-excluir-buscar')) $('promo-excluir-buscar').value = '';
    if ($('promo-form-title')) $('promo-form-title').textContent = `Editar · ${p.nombre}`;
    $('promo-nombre').value = p.nombre;
    $('promo-tipo').value = p.tipo;
    $('promo-alcance').value = p.alcance;
    $('promo-departamento').value = p.departamento || '';
    $('promo-compra').value = String(p.compra);
    $('promo-paga').value = String(p.paga);
    $('promo-porcentaje').value = String(p.porcentaje);
    if ($('promo-combo-porcentaje')) $('promo-combo-porcentaje').value = String(p.porcentaje);
    $('promo-cantidad-precio').value = String(p.cantidadPrecio);
    $('promo-precio-especial').value = String(p.precioEspecial || '');
    $('promo-segunda-porcentaje').value = String(p.segundaPiezaPorcentaje);
    $('promo-fecha-inicio').value = p.fechaInicio || '';
    $('promo-fecha-fin').value = p.fechaFin || '';
    $('promo-hora-inicio').value = p.horaInicio || '';
    $('promo-hora-fin').value = p.horaFin || '';
    $('promo-max-aplicaciones').value = String(p.maxAplicaciones || 0);
    $('promo-prioridad').value = String(prioridadValorDesdeNivel(prioridadNivelDesdeValor(p.prioridad)));
    $('promo-activa').checked = !!p.activo;
    $('promo-acumulable').checked = !!p.acumulable;
    $('promo-nota').value = p.nota || '';
    setDays(p.dias.length ? p.dias : [0,1,2,3,4,5,6]);
    renderSelectedProducts();
    renderExcludedProducts();
    updateTypeVisibility();
    $('promo-editor-card')?.scrollIntoView({ behavior:'smooth', block:'start' });
  }

  function edit(id) {
    const p = state.promos.find(x => x.id === id);
    if (p) fillForm(p);
  }

  async function save() {
    const p = formPromo();
    const error = validatePromo(p);
    if (error) { await notify(error, 'Promociones'); return false; }
    try {
      await waitDb();
      const result = await window.macroxelLocalDB.upsertRows({ tableId:TABLE_ID, rows:[promoToRow(p)], flushNow:true });
      if (!result?.ok) throw new Error(result?.error || 'NO SE PUDO GUARDAR LA PROMOCIÓN.');
      const idx = state.promos.findIndex(x => x.id === p.id);
      if (idx >= 0) state.promos[idx] = p; else state.promos.push(p);
      state.editingId = p.id;
      state.loadSequence += 1; // invalida lecturas iniciadas antes del guardado
      state.loading = null;
      state.comboRevision += 1;
      cacheSave();
      renderAll();
      recalcularVentaCompleta();
      syncStorefrontSoon();
      const banner = $('promo-lotes-importados');
      const alcanceGuardado = ['SEMAFORO_ROJO','AUTO_CADUCIDAD'].includes(p.origen)
        ? 'A LOS LOTES Y FECHAS ELEGIBLES'
        : 'AL MISMO CÓDIGO EN TODOS SUS LOTES, DURANTE LA VIGENCIA';
      if (banner && !banner.hidden) {
        banner.textContent = p.activo
          ? `PROMOCIÓN ACTIVA Y GUARDADA: ${p.porcentaje}% DE DESCUENTO, ${alcanceGuardado}.`
          : `PROMOCIÓN GUARDADA COMO SUSPENDIDA. PARA QUE APLIQUE EN VENTAS, MARCA «ACTIVA» Y VUELVE A GUARDAR.`;
      }
      await notify(p.activo
        ? `PROMOCIÓN ${p.nombre} GUARDADA Y ACTIVA. SE APLICARÁ EN VENTAS ${alcanceGuardado}.`
        : `PROMOCIÓN ${p.nombre} GUARDADA, PERO ESTÁ SUSPENDIDA. MARCA LA CASILLA «ACTIVA» Y GUARDA NUEVAMENTE PARA QUE EL DESCUENTO APAREZCA EN VENTAS.`, 'Promociones');
      return true;
    } catch (err) {
      await notify(`NO SE PUDO GUARDAR LA PROMOCIÓN.\n\n${err?.message || err}`, 'Promociones');
      return false;
    }
  }

  async function remove() {
    // Eliminación transaccional: un diálogo HTML asíncrono no interrumpe el
    // foco de Chromium/Electron. Nunca utilizar una confirmación nativa aquí.
    const id = state.editingId;
    if (state.deletingId) return;
    if (!id) {
      await notify('SELECCIONA PRIMERO UNA PROMOCIÓN REGISTRADA.', 'Promociones');
      return;
    }
    if (typeof window.confirmarSistema !== 'function') {
      await notify('NO SE PUEDE ABRIR LA CONFIRMACIÓN SEGURA. NO SE ELIMINÓ LA PROMOCIÓN.', 'Promociones');
      return;
    }
    const promo = state.promos.find(item => item.id === id);
    if (!promo) {
      await notify('LA PROMOCIÓN YA NO ESTÁ EN LA LISTA. ACTUALIZA LAS PROMOCIONES.', 'Promociones');
      return;
    }
    state.deletingId = id;
    try {
      const autorizado = await window.confirmarSistema(
        `¿ELIMINAR DEFINITIVAMENTE LA PROMOCIÓN "${promo.nombre || id}"?\n\nLas ventas históricas conservarán el nombre y descuento aplicado.`,
        'Eliminar promoción'
      );
      if (!autorizado) return;
      // Invalidar lecturas en curso para que una consulta anterior no pueda
      // reintroducir el registro mientras SQLite ejecuta la eliminación.
      state.loadSequence += 1;
      state.loading = null;
      await waitDb();
      const result = await window.macroxelLocalDB.deleteRows(TABLE_ID, [`PROMO|${id}`], true);
      if (!result?.ok) throw new Error(result?.error || 'NO SE PUDO ELIMINAR.');
      state.promos = state.promos.filter(item => item.id !== id);
      state.loaded = true;
      state.comboRevision += 1;
      cacheSave();
      // Si el usuario cambió de promoción mientras se esperaba SQLite, no
      // alterar su nuevo formulario ni la búsqueda que esté escribiendo.
      const sigueEditandoBorrada = state.editingId === id;
      if (sigueEditandoBorrada) blankForm();
      renderAll();
      recalcularVentaCompleta();
      syncStorefrontSoon();
      // Dejar un campo real con foco (no un botón de un diálogo ya oculto).
      const modulo = $('promociones');
      if (sigueEditandoBorrada && modulo?.classList?.contains('active')) {
        const buscador = $('promo-filtro-buscar');
        if (buscador && !buscador.disabled) buscador.focus({ preventScroll:true });
      }
    } catch (err) {
      await notify(`NO SE PUDO ELIMINAR.\n\n${err?.message || err}`, 'Promociones');
    } finally {
      state.deletingId = '';
    }
  }

  async function toggleActive() {
    const id = state.editingId;
    const p = state.promos.find(x => x.id === id);
    if (!p) { await notify('SELECCIONA UNA PROMOCIÓN REGISTRADA.', 'Promociones'); return; }
    fillForm({ ...p, activo:!p.activo });
    await save();
  }

  function duplicate() {
    if (!state.editingId) return;
    const p = state.promos.find(x => x.id === state.editingId);
    if (!p) return;
    fillForm({ ...p, id:'', nombre:`${p.nombre} COPIA`, activo:false, creadoEn:'', actualizadoEn:'' });
    state.editingId = '';
    if ($('promo-form-title')) $('promo-form-title').textContent = 'Nueva promoción (copia)';
  }

  function productFromInventoryRow(row) {
    if (!row) return null;
    let c = [];
    try { c = Array.isArray(row.cells) ? row.cells : (typeof window.leerCeldasFila === 'function' ? window.leerCeldasFila(row) : Array.from(row.children || []).map(td=>text(td.dataset?.valor || td.textContent))); }
    catch (_) { c = Array.from(row.children || []).map(td=>text(td.textContent)); }
    const codigo = text(c[0]);
    if (!codigo) return null;
    const generica = text(c[1]);
    const distintiva = text(c[2]);
    const nombre = `${generica} ${distintiva}`.trim() || codigo;
    return { codigo, nombre, generica, distintiva, presentacion:text(c[3]), lote:text(c[4]), caducidad:text(c[5]), departamento:text(c[8]), clave:`${codigo}|${generica}|${distintiva}|${text(c[3])}` };
  }

  function clearSearchResults() {
    for (const id of ['promo-producto-resultados', 'promo-excluir-resultados']) {
      const box = $(id);
      if (box) { box.innerHTML=''; box.hidden=true; }
    }
  }

  function cancelInventorySearch() {
    clearTimeout(state.inventoryTimer);
    state.inventoryTimer = null;
    state.inventorySearchSequence += 1;
    clearSearchResults();
  }

  async function searchInventory() {
    return searchInventoryMode('include');
  }

  async function searchInventoryMode(mode = 'include') {
    const exclusion = mode === 'exclude';
    const input = $(exclusion ? 'promo-excluir-buscar' : 'promo-buscar-producto');
    const box = $(exclusion ? 'promo-excluir-resultados' : 'promo-producto-resultados');
    if (!input || !box) return;
    const q = text(input.value);
    const requestId = ++state.inventorySearchSequence;
    if (q.length < 2) { clearSearchResults(); return; }
    // Ofertas debe buscar en la fuente persistente y NO en las filas DOM de
    // Inventario: esa tabla sólo se pagina/carga después de abrir su módulo.
    box.hidden = false;
    box.innerHTML = '<div class="promo-search-empty">Buscando productos...</div>';
    let rows;
    try {
      const db = window.macroxelLocalDB;
      if (!db?.query) throw new Error('El inventario todavía no está disponible.');
      let result;
      for (let intento = 0; intento < 3; intento += 1) {
        result = await db.query({
          tableId: 'tabla-inventario', page: 1, pageSize: 120,
          search: q, filters: [], fastInventorySearch: true, includeTotal: false
        });
        if (result?.ok || !(result?.busy || result?.restoring)) break;
        await new Promise(resolve => setTimeout(resolve, 160));
      }
      if (!result?.ok) throw new Error(result?.error || 'No fue posible consultar inventario.');
      rows = result.rows || [];
    } catch (error) {
      if (requestId !== state.inventorySearchSequence || text(input.value) !== q) return;
      box.hidden = false;
      box.innerHTML = `<div class="promo-search-empty">${html(error?.message || 'Error de búsqueda')}. Vuelve a intentar.</div>`;
      return;
    }
    // Una consulta anterior nunca debe reemplazar los resultados de la actual,
    // sobre todo después de editar/eliminar una promoción o cambiar de módulo.
    if (requestId !== state.inventorySearchSequence || text(input.value) !== q) return;
    const products = [];
    const seen = new Set();
    const qNorm = Core.norm(q);
    const priorizadas = rows.map(row => {
      const c = Array.isArray(row?.cells) ? row.cells : [];
      const codigo = Core.norm(c[0]);
      const lote = Core.norm(c[4]);
      const descripcion = Core.norm(`${c[1] || ''} ${c[2] || ''} ${c[3] || ''}`);
      const score = codigo === qNorm ? 100 : codigo.startsWith(qNorm) ? 90 : codigo.includes(qNorm) ? 75
        : lote === qNorm ? 70 : lote.startsWith(qNorm) ? 60 : lote.includes(qNorm) ? 50
        : descripcion.startsWith(qNorm) ? 30 : 10;
      return { row, score };
    }).sort((a,b) => b.score - a.score);
    priorizadas.forEach(({row}) => {
      if (products.length >= 15) return;
      const p = productFromInventoryRow(row);
      const key = `${p?.codigo}|${Core.norm(p?.presentacion)}|${Core.norm(p?.lote)}|${Core.expiryDay(p?.caducidad) || ''}`;
      if (p && !seen.has(key)) { seen.add(key); products.push(p); }
    });
    box.hidden = false;
    box.innerHTML = products.length ? products.map((p,i)=>`<button type="button" data-promo-search-index="${i}"><b>${html(p.codigo)}</b><span>${html(p.nombre)}</span><small>${html([p.presentacion, p.lote ? `LOTE ${p.lote}` : '', p.caducidad ? `CAD ${p.caducidad}` : '', p.departamento].filter(Boolean).join(' · '))}</small></button>`).join('') : '<div class="promo-search-empty">Sin coincidencias.</div>';
    box.querySelectorAll('[data-promo-search-index]').forEach(btn => btn.addEventListener('click', () => {
      const p = products[Number(btn.dataset.promoSearchIndex)];
      if (!p) return;
      if (exclusion) {
        // Las exclusiones corresponden a un producto/presentación, no al lote.
        const key = x => `${Core.norm(x.codigo)}|${Core.norm(x.presentacion)}`;
        if (!state.excludedProducts.some(x => key(x) === key(p))) state.excludedProducts.push(Core.normalizePromoProduct(p));
        input.value=''; cancelInventorySearch(); renderExcludedProducts(); renderPreview();
      } else {
        // Promociones habituales: un solo registro por código, no uno por lote.
        // Las ofertas de caducidad siguen distinguiendo lotes para seguridad.
        const porLote = ['SEMAFORO_ROJO','AUTO_CADUCIDAD'].includes(Core.norm(state.draftOrigin));
        const identidad = x => porLote
          ? [Core.norm(x.codigo || x.clave),Core.norm(x.lote),Core.expiryDay(x.caducidad)].join('|')
          : Core.norm(x.codigo || x.clave);
        if (!state.selectedProducts.some(x => identidad(x) === identidad(p))) {
          const seleccionado = Core.normalizePromoProduct(p);
          if (!porLote) { seleccionado.lote = ''; seleccionado.caducidad = ''; }
          state.selectedProducts.push(seleccionado);
        }
        input.value=''; cancelInventorySearch(); renderSelectedProducts(); renderPreview();
      }
    }));
  }

  function renderAll() { renderMetrics(); renderTable(); renderSelectedProducts(); renderExcludedProducts(); renderPreview(); }

  function lineFromSaleRow(row) {
    if (!row || row.classList?.contains('empty-row')) return null;
    const cells = Array.from(row.children || []);
    const value = index => text(cells[index]?.dataset?.valor || cells[index]?.textContent || '');
    const quantity = Number(row.querySelector('.venta-cantidad')?.value || value(8) || 0) || 0;
    let unitPrice = Number(row.dataset?.unitPrice || 0) || 0;
    try { if (typeof window.precioUnitarioFilaVenta === 'function') unitPrice = Number(window.precioUnitarioFilaVenta(row) || unitPrice) || 0; }
    catch (_) {}
    const manual = Math.min(100, Math.max(0, Number(row.querySelector('.venta-descuento')?.value || 0) || 0));
    return {
      codigo:value(0),
      nombre:value(1),
      presentacion:value(2),
      lote:value(3),
      caducidad:value(4),
      departamento:value(5),
      cantidad:quantity,
      precio:unitPrice,
      costo:Number(row.dataset?.unitCost || 0) || 0,
      descuentoManual:manual,
      clave:`${value(0)}|${value(1)}|${value(2)}`
    };
  }

  // En la celda Desc. % se muestra el porcentaje de la OFERTA seleccionada,
  // pero el input .venta-descuento original sigue siendo el descuento MANUAL.
  // No reemplazar su valor: eso duplicaría el descuento en ticket, Kardex y cortes.
  function mostrarDescuentoPromocionalEnVenta(row, percent, nombre = '') {
    const manualInput = row?.querySelector?.('.venta-descuento');
    if (!manualInput) return;
    const td = manualInput.closest('td');
    if (!td) return;
    const porcentaje = Number(percent || 0);
    let indicador = td.querySelector('.venta-descuento-promo-visible');
    if (!(porcentaje > 0)) {
      manualInput.classList.remove('venta-descuento-promo-oculto');
      if (indicador) indicador.remove();
      return;
    }
    if (!indicador) {
      indicador = document.createElement('input');
      indicador.type = 'text';
      indicador.readOnly = true;
      indicador.tabIndex = -1;
      indicador.className = 'venta-descuento-promo-visible';
      td.appendChild(indicador);
    }
    indicador.value = Number(porcentaje.toFixed(2)).toString();
    indicador.title = `OFERTA AUTOMÁTICA: ${nombre || 'PROMOCIÓN'} (${indicador.value}%). DESCUENTO MANUAL CONSERVADO POR SEPARADO.`;
    indicador.setAttribute('aria-label', `Descuento de promoción ${indicador.value} por ciento`);
    manualInput.classList.add('venta-descuento-promo-oculto');
  }

  // Mostrar el realce del lote y la caducidad SÓLO si una promoción
  // vigente realmente redujo el total de esta partida. La verificación de
  // código/presentación/lote/caducidad se realiza en bestPromotion().
  function actualizarResaltadoLoteCaducidadPromo(row) {
    if (!row) return;
    const descuentoAplicado = Number(row.dataset?.ventaPromocionDescuentoLinea || 0);
    const promocionAplicada = Boolean(row.dataset?.ventaPromocionId) && Number.isFinite(descuentoAplicado) && descuentoAplicado > 0;
    const datoValido = el => {
      const valor = String(el?.textContent || '').trim();
      return !!valor && !/^(?:-|S\/?F|SIN FECHA|SIN CAPTURAR)$/i.test(valor);
    };
    const lote = row.children?.[3];
    const caducidad = row.children?.[4];
    lote?.classList?.toggle('venta-lote-destacado', promocionAplicada && datoValido(lote));
    caducidad?.classList?.toggle('venta-caducidad-destacada', promocionAplicada && datoValido(caducidad));
    // Los avisos de caducidad de Inventario son independientes; en el carrito
    // estas celdas ya no se pintan por sólo tener fecha o semáforo rojo.
    caducidad?.classList?.remove('venta-caducidad-roja');
  }

  function clearRowPromo(row) {
    ['ventaPromocionId','ventaPromocionNombre','ventaPromocionTipo','ventaPromocionDescuentoLinea','ventaPromocionDetalle','ventaPromocionAplicaciones','ventaPromocionPiezasBonificadas','ventaPromocionAhorroTotal','ventaPromocionAviso'].forEach(k => { try { delete row.dataset[k]; } catch (_) {} });
    actualizarResaltadoLoteCaducidadPromo(row);
  }

  function offerMessage(opportunity) {
    if (!opportunity?.promo) return '';
    if (opportunity.faltan > 0) {
      const pieza = opportunity.faltan === 1 ? 'PIEZA' : 'PIEZAS';
      return `${opportunity.promo.nombre} · ${opportunity.detalle} · AGREGA ${opportunity.faltan} ${pieza} MÁS PARA ACTIVARLA`;
    }
    return `${opportunity.promo.nombre} · ${opportunity.detalle}`;
  }

  function actualizarAvisoSuperiorVenta() {
    try {
      if (typeof window.actualizarAvisoDescuentosVenta === 'function') window.actualizarAvisoDescuentosVenta();
    } catch (_) {}
  }

  function placeBadge(row, result, opportunity = null) {
    if (!row) return;
    // La presentación de promociones en Ventas se centraliza en el contenedor superior.
    // No se insertan chips/badges junto al nombre del producto para mantener el carrito limpio.
    row.querySelectorAll('.venta-promo-badge').forEach(el => el.remove());
    if (result?.aplica) {
      row.dataset.ventaPromocionAviso = `${result.promo.nombre} · ${result.detalle} · PROMOCIÓN APLICADA`;
    } else if (opportunity?.promo) {
      row.dataset.ventaPromocionAviso = `PRODUCTO CON OFERTA · ${offerMessage(opportunity)}`;
    } else {
      delete row.dataset.ventaPromocionAviso;
    }
    actualizarAvisoSuperiorVenta();
  }

  function aplicarAFilaVenta(row) {
    const line = lineFromSaleRow(row);
    if (!line || line.cantidad <= 0 || line.precio < 0) return { handled:false, aplica:false };
    const gross = Core.money(line.cantidad * line.precio);
    const manualTotal = Core.money(gross * (1 - line.descuentoManual / 100));
    const now = new Date();
    // Se evalúan solo las promociones del producto/departamento actual.
    // bestPromotion y bestPromotionOpportunity vuelven a normalizar cada
    // promoción; con miles de ofertas esto bloqueaba el hilo al escanear.
    const candidatas = (row.dataset?.shopGoogleExpiryDiscount==='15'||row.dataset?.shopGoogleWholesale==='1') ? [] : state.promos.filter(p => Core.matchesProduct(p, line));
    const best = Core.bestPromotion(candidatas, line, now);
    const opportunity = Core.bestPromotionOpportunity?.(candidatas, line, now) || null;
    clearRowPromo(row);
    let finalTotal = manualTotal;
    let manualDiscount = Core.money(gross - manualTotal);
    let promoDiscount = 0;
    if (best?.aplica) {
      finalTotal = Core.money(best.totalFinal);
      manualDiscount = Core.money(best.descuentoManual || 0);
      promoDiscount = Core.money(best.descuentoPromocion || 0);
      row.dataset.ventaPromocionId = best.promo.id;
      row.dataset.ventaPromocionNombre = best.promo.nombre;
      row.dataset.ventaPromocionTipo = best.promo.tipo;
      row.dataset.ventaPromocionDescuentoLinea = promoDiscount.toFixed(2);
      row.dataset.ventaPromocionDetalle = best.detalle;
      row.dataset.ventaPromocionAplicaciones = String(best.aplicaciones || 0);
      row.dataset.ventaPromocionPiezasBonificadas = String(best.piezasBonificadas || 0);
      row.dataset.ventaPromocionAhorroTotal = Number(best.ahorroTotal || 0).toFixed(2);
      placeBadge(row,best,opportunity);
    } else {
      placeBadge(row,null,opportunity);
    }
    const promoAvisable = best?.promo || opportunity?.promo || null;
    if (promoAvisable && typeof window.alertarPromocionVentaUnaVez === 'function') {
      try {
        window.alertarPromocionVentaUnaVez(row, {
          id: promoAvisable.id,
          nombre: promoAvisable.nombre,
          tipo: promoAvisable.tipo,
          detalle: row.dataset.ventaPromocionAviso || promoAvisable.nombre,
          aplica: !!best?.aplica
        });
      } catch (_) {}
    }
    mostrarDescuentoPromocionalEnVenta(row,
      best?.aplica && best.promo?.tipo === 'PORCENTAJE' && promoDiscount > 0 ? best.promo.porcentaje : 0,
      best?.promo?.nombre || '');
    row.dataset.ventaDescuentoManualLinea = Number(manualDiscount || 0).toFixed(2);
    row.dataset.ventaImporteBrutoLinea = Number(gross || 0).toFixed(2);
    const precioEl = row.querySelector('.venta-precio-fila');
    if (precioEl) {
      // La promoción puede modificar el TOTAL de la partida, nunca el PRECIO unitario mostrado.
      precioEl.textContent = moneyText(Math.max(0, line.precio));
      precioEl.title = 'PRECIO UNITARIO DEL PRODUCTO';
    }
    const totalEl = row.querySelector('.venta-total-fila, .venta-total');
    if (totalEl) totalEl.textContent = moneyText(Math.max(0,finalTotal));
    actualizarResaltadoLoteCaducidadPromo(row);
    return { handled:true, aplica:!!best?.aplica, result:best, opportunity, bruto:gross, totalFinal:finalTotal, descuentoManual:manualDiscount, descuentoPromocion:promoDiscount };
  }

  function saleRows() {
    return Array.from(document.querySelectorAll('#tabla-ventas tbody tr:not(.empty-row)')).filter(row => row.querySelector('.venta-cantidad'));
  }

  function comboProductMatchesLine(product = {}, line = {}) {
    const pr = Core.normalizePromoProduct(product);
    const ln = Core.normalizeProduct(line);
    if (pr.codigo && ln.codigo) return Core.matchesProduct({ tipo:'COMBO_PORCENTAJE', alcance:'PRODUCTOS', productos:[pr] }, ln);
    if (pr.clave && ln.clave) return Core.norm(pr.clave) === Core.norm(ln.clave);
    const target = Core.norm(`${pr.nombre || ''} ${pr.presentacion || ''}`);
    const source = Core.norm(`${ln.nombre || ''} ${ln.generica || ''} ${ln.distintiva || ''} ${ln.presentacion || ''}`);
    return !!target && source.includes(target);
  }

  function evaluarComboCarrito(promo, rows, when = new Date()) {
    const p = Core.normalizePromotion(promo);
    if (p.tipo !== 'COMBO_PORCENTAJE' || !Core.isScheduleActive(p, when) || p.productos.length < 2 || !(p.porcentaje > 0)) return null;
    const rowData = rows.map(row => ({ row, line:lineFromSaleRow(row) })).filter(x => x.line && x.line.cantidad > 0 && x.line.precio > 0);
    const gruposPorProducto = [];
    for (const product of p.productos) {
      const matches = rowData.filter(x => comboProductMatchesLine(product, x.line));
      if (!matches.length) return null;
      const cantidad = matches.reduce((sum,x) => sum + Math.max(0, Number(x.line.cantidad || 0)), 0);
      if (cantidad < 1) return null;
      gruposPorProducto.push({ product, matches, cantidad });
    }
    let aplicaciones = Math.floor(Math.min(...gruposPorProducto.map(x => x.cantidad)));
    if (p.maxAplicaciones > 0) aplicaciones = Math.min(aplicaciones, p.maxAplicaciones);
    if (aplicaciones < 1) return null;
    const restringidos = gruposPorProducto.flatMap(grupo => grupo.matches.filter(x => Core.isSanitaryRestrictedProduct(x.line)));

    // Los medicamentos sanitariamente restringidos pueden completar el
    // requisito de compra, pero NUNCA reciben rebaja automática.
    const asignadas = new Map();
    gruposPorProducto.forEach(grupo => {
      if (grupo.matches.some(x => Core.isSanitaryRestrictedProduct?.(x.line))) return;
      let faltan = aplicaciones;
      grupo.matches.forEach(x => {
        if (faltan <= 0) return;
        const disponibles = Math.max(0, Number(x.line.cantidad || 0));
        const usar = Math.min(disponibles, faltan);
        if (usar > 0) asignadas.set(x.row, (asignadas.get(x.row) || 0) + usar);
        faltan -= usar;
      });
    });

    if (!asignadas.size) return null; // todos los artículos están restringidos
    let actual = 0;
    let candidato = 0;
    const detalles = [];
    for (const [row, unidadesCombo] of asignadas.entries()) {
      const line = lineFromSaleRow(row);
      if (!line) continue;
      const bruto = Core.money(line.cantidad * line.precio);
      const manualPct = Math.max(0, Math.min(100, Number(line.descuentoManual || 0) || 0));
      const manualBruto = Core.money(bruto * manualPct / 100);
      const promoActual = Math.max(0, Number(row.dataset.ventaPromocionDescuentoLinea || 0) || 0);
      const manualActual = Math.max(0, Number(row.dataset.ventaDescuentoManualLinea || 0) || 0);
      const totalActual = Core.money(Math.max(0, bruto - manualActual - promoActual));
      let manualNuevo = manualBruto;
      let promoNuevo = 0;
      if (p.acumulable) {
        const baseUnidad = line.precio * (1 - manualPct / 100);
        promoNuevo = Core.money(unidadesCombo * baseUnidad * (p.porcentaje / 100));
      } else {
        const descuentoComboBruto = Core.money(unidadesCombo * line.precio * (p.porcentaje / 100));
        if (descuentoComboBruto > manualBruto + 0.0001) {
          manualNuevo = 0;
          promoNuevo = descuentoComboBruto;
        }
      }
      const totalNuevo = Core.money(Math.max(0, bruto - manualNuevo - promoNuevo));
      actual += totalActual;
      candidato += totalNuevo;
      detalles.push({ row, line, unidadesCombo, bruto, manualNuevo, promoNuevo, totalNuevo });
    }
    actual = Core.money(actual);
    candidato = Core.money(candidato);
    const ahorro = Core.money(Math.max(0, actual - candidato));
    if (ahorro <= 0.0001) return null;
    return { promo:p, aplicaciones, detalles, restringidos, actual, candidato, ahorro };
  }

  function aplicarMejorComboCarrito(rows = []) {
    rows = rows.filter(row => row.dataset?.shopGoogleExpiryDiscount !== '15' && row.dataset?.shopGoogleWholesale !== '1');
    const when = new Date();
    const candidatos = state.promos
      .filter(p => Core.normalizePromotion(p).tipo === 'COMBO_PORCENTAJE')
      .map(p => evaluarComboCarrito(p, rows, when))
      .filter(Boolean)
      .sort((a,b) => b.ahorro - a.ahorro || b.promo.prioridad - a.promo.prioridad || a.promo.nombre.localeCompare(b.promo.nombre,'es'));
    const best = candidatos[0];
    if (!best) return null;
    let primera = true;
    best.detalles.forEach(det => {
      const row = det.row;
      clearRowPromo(row);
      row.dataset.ventaDescuentoManualLinea = Number(det.manualNuevo || 0).toFixed(2);
      row.dataset.ventaImporteBrutoLinea = Number(det.bruto || 0).toFixed(2);
      row.dataset.ventaPromocionId = best.promo.id;
      row.dataset.ventaPromocionNombre = best.promo.nombre;
      row.dataset.ventaPromocionTipo = best.promo.tipo;
      row.dataset.ventaPromocionDescuentoLinea = Number(det.promoNuevo || 0).toFixed(2);
      row.dataset.ventaPromocionDetalle = Core.promotionRuleText(best.promo);
      row.dataset.ventaPromocionAplicaciones = primera ? String(best.aplicaciones || 0) : '0';
      row.dataset.ventaPromocionPiezasBonificadas = '0';
      row.dataset.ventaPromocionAhorroTotal = Number(det.promoNuevo || 0).toFixed(2);
      row.dataset.ventaPromocionAviso = `${best.promo.nombre} · ${Core.promotionRuleText(best.promo)} · COMBO APLICADO`;
      const precioEl = row.querySelector('.venta-precio-fila');
      if (precioEl) { precioEl.textContent = moneyText(Math.max(0, det.line.precio)); precioEl.title = 'PRECIO UNITARIO DEL PRODUCTO'; }
      const totalEl = row.querySelector('.venta-total-fila, .venta-total');
      if (totalEl) totalEl.textContent = moneyText(Math.max(0,det.totalNuevo));
      actualizarResaltadoLoteCaducidadPromo(row);
      primera = false;
    });
    (best.restringidos || []).forEach(({ row }) => {
      if (!row.dataset.ventaPromocionId) {
        row.dataset.ventaPromocionAviso = `${best.promo.nombre} · EL ARTÍCULO RESTRINGIDO CUENTA PARA EL COMBO PERO SE COBRA SIN DESCUENTO`;
      }
    });
    actualizarAvisoSuperiorVenta();
    const primeraFila = best.detalles[0]?.row;
    if (primeraFila && typeof window.alertarPromocionVentaUnaVez === 'function') {
      try { window.alertarPromocionVentaUnaVez(primeraFila,{ id:best.promo.id,nombre:best.promo.nombre,tipo:best.promo.tipo,detalle:`${Core.promotionRuleText(best.promo)} · COMBO APLICADO`,aplica:true }); } catch (_) {}
    }
    return best;
  }

  // Se ejecuta antes de sumar importes en Ventas. El cálculo normal por fila
  // no puede decidir combos porque necesita conocer el carrito completo.
  // Se omite el trabajo si no cambiaron cantidad, precio, descuento o promociones.
  function sincronizarCombosCarritoSinTotales(forzar = false) {
    const rows = saleRows();
    const when = new Date();
    const minuto = `${Core.dateISO(when)}-${when.getHours()}-${when.getMinutes()}`;
    const firma = JSON.stringify([
      state.comboRevision, minuto,
      ...rows.map(row => {
        const l = lineFromSaleRow(row);
        return [l?.codigo, l?.presentacion, l?.lote, l?.caducidad, l?.departamento,
          l?.cantidad, l?.precio, l?.descuentoManual];
      })
    ]);
    const mismasFilas = rows.length === state.ultimasFilasCombo.length
      && rows.every((row, i) => row === state.ultimasFilasCombo[i]);
    if (!forzar && mismasFilas && firma === state.ultimaFirmaCombo) return;
    state.ultimaFirmaCombo = firma;
    state.ultimasFilasCombo = rows;
    const tieneCombos = state.promos.some(p => p.tipo === 'COMBO_PORCENTAJE' && p.activo);
    if (!tieneCombos && !state.comboAplicadoAnteriormente && !forzar) return;
    // Restablecer los importes base antes de buscar el mejor combo evita que
    // sobrevivan descuentos de un combo borrado o al quitar su tercer producto.
    rows.forEach(row => aplicarAFilaVenta(row));
    const best = tieneCombos ? aplicarMejorComboCarrito(rows) : null;
    state.comboAplicadoAnteriormente = !!best;
    if (!best && tieneCombos) avisarComboNoAplicable(rows, when);
    actualizarAvisoSuperiorVenta();
  }

  function avisarComboNoAplicable(rows, when) {
    const lineas = rows.map(row => ({ row, line:lineFromSaleRow(row) }))
      .filter(x => x.line && x.line.cantidad > 0);
    if (!lineas.length) return;
    const diagnosticos = [];
    for (const p of state.promos) {
      if (p.tipo !== 'COMBO_PORCENTAJE' || !Core.isScheduleActive(p, when)) continue;
      const grupos = p.productos.map(product => lineas.filter(x => comboProductMatchesLine(product, x.line)));
      const presentes = grupos.filter(matches => matches.length);
      if (!presentes.length) continue;
      const restringidos = grupos.flat().filter(x => Core.isSanitaryRestrictedProduct(x.line));
      let mensaje = '';
      if (restringidos.length) {
        mensaje = `COMBO ${p.nombre}: ANTIBIÓTICOS Y CONTROLADOS SE COBRAN SIN DESCUENTO; EL COMBO SÓLO REBAJA ARTÍCULOS PERMITIDOS.`;
      } else if (presentes.length < p.productos.length) {
        const faltantes = p.productos.filter((_, i) => !grupos[i].length)
          .map(product => product.nombre || product.codigo).filter(Boolean).slice(0,3);
        mensaje = `COMBO ${p.nombre}: FALTA${faltantes.length === 1 ? '' : 'N'} ${faltantes.join(', ')} PARA ACTIVAR EL DESCUENTO.`;
      }
      if (mensaje) diagnosticos.push({ encontrados: presentes.length, mensaje, row:presentes[0][0].row });
    }
    diagnosticos.sort((a,b) => b.encontrados-a.encontrados);
    const aviso = diagnosticos[0];
    if (aviso && !aviso.row.dataset.ventaPromocionAviso) aviso.row.dataset.ventaPromocionAviso = aviso.mensaje;
  }

  function recalcularVentaCompleta() {
    state.ultimaFirmaCombo = null;
    sincronizarCombosCarritoSinTotales(true);
    try { if (typeof window.recalcularTotalesVentaMonedero === 'function') window.recalcularTotalesVentaMonedero(); } catch (_) {}
  }
  function resumenCarrito() {
    return saleRows().reduce((acc,row) => {
      const bruto = Number(row.dataset.ventaImporteBrutoLinea || 0) || 0;
      const manual = Number(row.dataset.ventaDescuentoManualLinea || 0) || 0;
      const promo = Number(row.dataset.ventaPromocionDescuentoLinea || 0) || 0;
      acc.bruto += bruto;
      acc.descuentoManual += manual;
      acc.descuentoPromocion += promo;
      if (promo > 0) {
        acc.lineasPromocion += 1;
        acc.piezasBonificadas += Number(row.dataset.ventaPromocionPiezasBonificadas || 0) || 0;
      }
      return acc;
    }, { bruto:0, descuentoManual:0, descuentoPromocion:0, lineasPromocion:0, piezasBonificadas:0 });
  }
  function promocionesAplicadasCarrito() {
    const map = new Map();
    saleRows().forEach(row => {
      const id = row.dataset.ventaPromocionId;
      if (!id) return;
      const name = row.dataset.ventaPromocionNombre || id;
      const prev = map.get(id) || { id, nombre:name, tipo:row.dataset.ventaPromocionTipo || '', detalle:row.dataset.ventaPromocionDetalle || '', descuento:0, aplicaciones:0, piezasBonificadas:0 };
      prev.descuento += Number(row.dataset.ventaPromocionDescuentoLinea || 0) || 0;
      prev.aplicaciones += Number(row.dataset.ventaPromocionAplicaciones || 0) || 0;
      prev.piezasBonificadas += Number(row.dataset.ventaPromocionPiezasBonificadas || 0) || 0;
      map.set(id,prev);
    });
    return Array.from(map.values()).map(x => ({ ...x, descuento:Core.money(x.descuento) }));
  }
  function promoTextCarrito() {
    return promocionesAplicadasCarrito().map(p => `${p.nombre} (${p.detalle}) -${moneyText(p.descuento)}`).join('; ');
  }

  function autoExpiryConfig() {
    try {
      const cfg = typeof window.leerConfiguracionDescuentosCaducidad === 'function'
        ? window.leerConfiguracionDescuentosCaducidad()
        : null;
      return cfg || { cercana:{dias:15}, preventiva:{dias:30,accion:'DESCUENTO',porcentaje:25}, ofertasAutomaticas:{activo:false,margenMinimo:10} };
    } catch (_) {
      return { cercana:{dias:15}, preventiva:{dias:30,accion:'DESCUENTO',porcentaje:25}, ofertasAutomaticas:{activo:false,margenMinimo:10} };
    }
  }

  function parseExpiry(value) {
    const raw = text(value);
    let m = raw.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})$/);
    if (!m) return null;
    let y = Number(m[3]); if (y < 100) y += 2000;
    const d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (d.getFullYear() !== y || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[1])) return null;
    d.setHours(0,0,0,0);
    return d;
  }
  function daysToExpiry(value) {
    const d = parseExpiry(value); if (!d) return null;
    const now = new Date(); now.setHours(0,0,0,0);
    return Math.ceil((d.getTime() - now.getTime()) / 86400000);
  }
  function shiftDateISO(date, deltaDays) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + Number(deltaDays || 0));
    return Core.dateISO(d);
  }
  function hashAuto(textValue) {
    let h = 2166136261; const value = String(textValue || '');
    for (let i=0;i<value.length;i+=1) { h ^= value.charCodeAt(i); h = Math.imul(h,16777619); }
    return (h >>> 0).toString(36).toUpperCase();
  }
  function autoPromoIdFromCells(cells = []) {
    return `AUTO-CAD-${hashAuto(`${text(cells[0])}|${text(cells[4])}|${text(cells[5])}`)}`;
  }
  function autoPromotionSignature(promo) {
    const p = Core.normalizePromotion(promo);
    return JSON.stringify({
      activo:p.activo,nombre:p.nombre,tipo:p.tipo,productos:p.productos,
      compra:p.compra,paga:p.paga,porcentaje:p.porcentaje,maxAplicaciones:p.maxAplicaciones,
      fechaInicio:p.fechaInicio,fechaFin:p.fechaFin,prioridad:p.prioridad,nota:p.nota,
      origen:p.origen,autoCaducidad:p.autoCaducidad,margenMinimoPct:p.margenMinimoPct,
      stockReferencia:p.stockReferencia,costoReferencia:p.costoReferencia,precioReferencia:p.precioReferencia,
      diasCaducidadReferencia:p.diasCaducidadReferencia,rotacion30Referencia:p.rotacion30Referencia,
      rotacion90Referencia:p.rotacion90Referencia,coberturaReferencia:p.coberturaReferencia,
      riesgoCaducidadPct:p.riesgoCaducidadPct,unidadesRiesgo:p.unidadesRiesgo
    });
  }
  async function profitabilityRiskForCodes(codes = []) {
    const unique = Array.from(new Set((Array.isArray(codes) ? codes : []).map(x => text(x).toUpperCase()).filter(Boolean)));
    if (!unique.length || !window.macroxelLocalDB?.profitabilitySnapshot) return new Map();
    try {
      const result = await window.macroxelLocalDB.profitabilitySnapshot({ codes:unique, force:false, view:'TODOS' });
      if (!result?.ok) return new Map();
      return new Map((result.rows || []).map(row => [Core.norm(row.codigo), row]));
    } catch (error) {
      console.warn('Ofertas: no se pudo consultar rotación de inventario; se usará stock/caducidad.', error);
      return new Map();
    }
  }

  function buildLotRiskContexts(rows = [], riskByCode = new Map()) {
    const groups = new Map();
    (Array.isArray(rows) ? rows : []).forEach(row => {
      const c = Array.isArray(row?.cells) ? row.cells : [];
      const codigo = Core.norm(c[0]);
      const stock = Math.max(0, Number(c[7] || 0) || 0);
      const dias = daysToExpiry(c[5]);
      if (!codigo || !(stock > 0) || dias === null || dias < 0) return;
      if (!groups.has(codigo)) groups.set(codigo, []);
      groups.get(codigo).push({ row, codigo, stock, dias, caducidad:text(c[5]), lote:text(c[4]) });
    });
    const contexts = new WeakMap();
    groups.forEach((lots, codigo) => {
      lots.sort((a,b) => a.dias-b.dias || String(a.lote).localeCompare(String(b.lote),'es'));
      const risk = riskByCode.get(codigo) || {};
      const daily = Math.max(0, Number(risk.dailyAverage ?? Math.max(Number(risk.avg7||0),Number(risk.avg30||0),Number(risk.avg90||0))) || 0);
      let priorStock = 0;
      lots.forEach(lot => {
        // FEFO: la demanda normal consume primero los lotes anteriores. Para el
        // lote actual sólo cuenta la demanda que queda después de ese stock.
        const totalDemandBeforeExpiry = daily > 0 ? daily * Math.max(0, lot.dias) : 0;
        const availableDemandForLot = Math.max(0, totalDemandBeforeExpiry - priorStock);
        const expectedSell = Math.min(lot.stock, availableDemandForLot);
        const unitsAtRisk = Math.max(0, lot.stock - expectedSell);
        contexts.set(lot.row, {
          avg7:Math.max(0,Number(risk.avg7||0)||0),
          avg30:Math.max(0,Number(risk.avg30||0)||0),
          avg90:Math.max(0,Number(risk.avg90||0)||0),
          dailyAverage:daily,
          coverageDays:risk.coverageDays === null || risk.coverageDays === undefined ? (daily>0 ? lot.stock/daily : null) : Math.max(0,Number(risk.coverageDays)||0),
          noMovement:Boolean(risk.noMovement) || daily <= 0.000001,
          overstock:Boolean(risk.overstock),
          unitsAtRisk,
          expectedSell,
          priorFefoStock:priorStock
        });
        priorStock += lot.stock;
      });
    });
    return contexts;
  }

  function buildAutoPromotion(row, cfg, existing = null, riskContext = {}) {
    const c = Array.isArray(row?.cells) ? row.cells : [];
    const codigo = text(c[0]); const generica = text(c[1]); const distintiva = text(c[2]); const presentacion = text(c[3]);
    const lote = text(c[4]); const caducidad = text(c[5]); const stock = Math.max(0, Number(c[7] || 0) || 0);
    const costo = Math.max(0, Number(c[10] || 0) || 0); const precio = Math.max(0, Number(c[11] || 0) || 0);
    const dias = daysToExpiry(caducidad);
    if (!codigo || dias === null) return null;
    const inteligente = Core.smartExpiryPromotion({
      costo, precio, stock, dias,
      diasVentana:cfg.preventiva.dias, diasCercana:cfg.cercana.dias,
      descuentoMaximo:cfg.preventiva.porcentaje, margenMinimoPct:cfg.ofertasAutomaticas.margenMinimo,
      avg7:riskContext.avg7, avg30:riskContext.avg30, avg90:riskContext.avg90,
      dailyAverage:riskContext.dailyAverage, coverageDays:riskContext.coverageDays,
      noMovement:riskContext.noMovement, overstock:riskContext.overstock,
      unitsAtRisk:riskContext.unitsAtRisk
    });
    if (!inteligente?.aplica) return null;
    const expiryDate = parseExpiry(caducidad); if (!expiryDate) return null;
    const endDate = shiftDateISO(expiryDate, -(Math.max(0, Number(cfg.cercana.dias || 0)) + 1));
    if (endDate < today()) return null;
    const nombreProducto = `${generica} ${distintiva}`.trim() || codigo;
    const isCombo = inteligente.tipo === 'X_POR_Y';
    const reglaNombre = isCombo ? `${inteligente.compra}X${inteligente.paga}` : `${Number(inteligente.porcentaje||0).toFixed(2)}%`;
    const rotacionTxt = Number(inteligente.avg30 || 0) > 0
      ? `${Number(inteligente.avg30).toFixed(2)} PZA/DÍA (30D)`
      : (inteligente.noMovement ? 'SIN MOVIMIENTO 90D' : 'ROTACIÓN BAJA');
    const riesgoPct = Number(inteligente.riesgoPct || 0) || 0;
    const unitsRisk = Math.max(0, Number(inteligente.unitsAtRisk || 0) || 0);
    const promo = {
      id:autoPromoIdFromCells(c),
      nombre:`OFERTA CADUCIDAD ${reglaNombre} · ${nombreProducto}`,
      tipo:isCombo ? 'X_POR_Y' : 'PORCENTAJE', activo:true, alcance:'PRODUCTOS',
      productos:[{ codigo, nombre:nombreProducto, generica, distintiva, presentacion, lote, caducidad, clave:`${codigo}|${generica}|${distintiva}|${presentacion}` }],
      compra:isCombo ? inteligente.compra : 3,
      paga:isCombo ? inteligente.paga : 2,
      porcentaje:isCombo ? 0 : Number(inteligente.porcentaje || 0),
      fechaInicio:today(), fechaFin:endDate, dias:[0,1,2,3,4,5,6],
      maxAplicaciones:isCombo ? Math.max(1, Number(inteligente.maxAplicaciones || 1)) : 0,
      acumulable:false, prioridad:isCombo ? PRIORIDAD_PROMO.ALTA : PRIORIDAD_PROMO.MEDIA,
      nota:`AUTO CADUCIDAD · ${reglaNombre} · STOCK ${stock} · RIESGO ${riesgoPct.toFixed(1)}% (${unitsRisk.toFixed(1)} PZA) · ${rotacionTxt} · ${dias} DÍA(S) · COSTO ${moneyText(costo)} · VENTA ${moneyText(precio)} · MARGEN PROMO ${Number(inteligente.margenSobreCostoPct || 0).toFixed(2)}%`,
      origen:'AUTO_CADUCIDAD', autoCaducidad:true,
      margenMinimoPct:cfg.ofertasAutomaticas.margenMinimo,
      stockReferencia:stock,costoReferencia:costo,precioReferencia:precio,diasCaducidadReferencia:dias,
      rotacion30Referencia:Number(inteligente.avg30 || 0), rotacion90Referencia:Number(inteligente.avg90 || 0),
      coberturaReferencia:inteligente.coverageDays === null || inteligente.coverageDays === undefined ? null : Number(inteligente.coverageDays || 0),
      riesgoCaducidadPct:riesgoPct, unidadesRiesgo:unitsRisk,
      creadoEn:existing?.creadoEn || new Date().toISOString(),
      actualizadoEn:existing?.actualizadoEn || new Date().toISOString()
    };
    return Core.normalizePromotion(promo);
  }

  async function inventoryRowsForAutoOffers(codes = null) {
    const uniqueCodes = Array.from(new Set((Array.isArray(codes) ? codes : []).map(x=>text(x).toUpperCase()).filter(Boolean)));
    if (uniqueCodes.length) {
      const rows=[];
      for (const codigo of uniqueCodes) {
        const r=await window.macroxelLocalDB.query({tableId:'tabla-inventario',page:1,pageSize:500,includeTotal:false,filters:[{index:0,value:codigo,match:'equals'}]});
        if (r?.ok) rows.push(...(r.rows||[]));
      }
      return rows;
    }
    const pageSize=2000; let page=1,total=0,rows=[];
    do {
      const r=await window.macroxelLocalDB.query({tableId:'tabla-inventario',page,pageSize,includeTotal:page===1});
      if (!r?.ok) throw new Error(r?.error || 'NO SE PUDO LEER INVENTARIO PARA OFERTAS AUTOMÁTICAS.');
      rows.push(...(r.rows||[]));
      if (page===1) total=Math.max(rows.length,Number(r.total||0)||0);
      page+=1;
      if ((page % 3) === 0) await new Promise(resolve=>setTimeout(resolve,0));
    } while (rows.length < total && page < 1000);
    return rows;
  }

  async function sincronizarOfertasCaducidad(opciones = {}) {
    // Nunca ejecutar dos recalculos automáticos en paralelo. Si Configuración cambia
    // mientras hay uno activo, el recalculo nuevo espera y vuelve a leer la configuración
    // más reciente. Esto evita que una oferta vieja (ej. 10%) sobrescriba la nueva (25%).
    if (state.autoExpirySync) {
      const enCurso = state.autoExpirySync;
      if (!opciones.force) return enCurso;
      try { await enCurso; } catch (_) {}
    }
    state.autoExpirySync=(async()=>{
      try {
        await waitDb();
        if (!state.loaded) await cargar(true);
        const cfg=autoExpiryConfig();
        const autoActuales=state.promos.filter(p=>Core.normalizePromotion(p).autoCaducidad || Core.normalizePromotion(p).origen==='AUTO_CADUCIDAD');
        const codigos=Array.isArray(opciones.codes)?opciones.codes:null;
        const limitarCodigos=new Set((codigos||[]).map(x=>Core.norm(x)).filter(Boolean));
        if (!cfg.ofertasAutomaticas?.activo || Core.norm(cfg.preventiva?.accion||'')!=='DESCUENTO') {
          const apagar=autoActuales.filter(p=>p.activo && (!limitarCodigos.size || (p.productos||[]).some(x=>limitarCodigos.has(Core.norm(x.codigo))))).map(p=>Core.normalizePromotion({...p,activo:false,actualizadoEn:new Date().toISOString()}));
          if (apagar.length) await persistAutoPromotions(apagar);
          return {ok:true,active:false,updated:apagar.length};
        }
        const inventoryRows=await inventoryRowsForAutoOffers(codigos);
        const candidateCodes=Array.from(new Set(inventoryRows.map(row=>{
          const c=Array.isArray(row?.cells)?row.cells:[];
          const dias=daysToExpiry(c[5]); const stock=Math.max(0,Number(c[7]||0)||0);
          return dias!==null && dias>Number(cfg.cercana?.dias||0) && dias<=Number(cfg.preventiva?.dias||0) && stock>0 ? text(c[0]).toUpperCase() : '';
        }).filter(Boolean)));
        const riskByCode=await profitabilityRiskForCodes(candidateCodes);
        const riskContexts=buildLotRiskContexts(inventoryRows,riskByCode);
        const existingMap=new Map(autoActuales.map(p=>[p.id,Core.normalizePromotion(p)]));
        const desired=new Map();
        inventoryRows.forEach(row=>{
          const id=autoPromoIdFromCells(row.cells||[]); const prev=existingMap.get(id)||null;
          const p=buildAutoPromotion(row,cfg,prev,riskContexts.get(row)||{}); if (p) desired.set(p.id,p);
        });
        const updates=[];
        desired.forEach((p,id)=>{
          const prev=existingMap.get(id);
          if (!prev || autoPromotionSignature(prev)!==autoPromotionSignature(p)) updates.push(Core.normalizePromotion({...p,actualizadoEn:new Date().toISOString()}));
        });
        autoActuales.forEach(prev=>{
          const appliesToCodes=!limitarCodigos.size || (prev.productos||[]).some(x=>limitarCodigos.has(Core.norm(x.codigo)));
          if (appliesToCodes && !desired.has(prev.id) && prev.activo) updates.push(Core.normalizePromotion({...prev,activo:false,actualizadoEn:new Date().toISOString()}));
        });
        if (updates.length) await persistAutoPromotions(updates);
        return {ok:true,active:true,updated:updates.length,eligible:desired.size};
      } catch(error) {
        console.warn('No se pudieron sincronizar ofertas automáticas por caducidad:',error);
        return {ok:false,error:error?.message||String(error)};
      } finally { state.autoExpirySync=null; }
    })();
    return state.autoExpirySync;
  }

  async function persistAutoPromotions(promos=[]) {
    const list=Array.isArray(promos)?promos:[]; if (!list.length) return {ok:true,updated:0};
    const chunks=[]; for(let i=0;i<list.length;i+=150) chunks.push(list.slice(i,i+150));
    for(const chunk of chunks){
      const r=await window.macroxelLocalDB.upsertRows({tableId:TABLE_ID,rows:chunk.map(promoToRow),flushNow:false});
      if(!r?.ok) throw new Error(r?.error||'NO SE PUDIERON GUARDAR OFERTAS AUTOMÁTICAS.');
    }
    await window.macroxelLocalDB.flush?.(TABLE_ID);
    const map=new Map(state.promos.map(p=>[p.id,p])); list.forEach(p=>map.set(p.id,Core.normalizePromotion(p))); state.promos=Array.from(map.values());
    state.comboRevision += 1;
    cacheSave(); renderAll(); recalcularVentaCompleta(); syncStorefrontSoon();
    return {ok:true,updated:list.length};
  }

  function programarSincronizacionOfertasCaducidad(codes=[]) {
    const cfg=autoExpiryConfig(); if(!cfg.ofertasAutomaticas?.activo) return;
    const normalized=Array.from(new Set((Array.isArray(codes)?codes:[]).map(x=>text(x).toUpperCase()).filter(Boolean)));
    if(!normalized.length) return;
    clearTimeout(state.autoExpiryTimer);
    state.autoExpiryTimer=setTimeout(()=>sincronizarOfertasCaducidad({codes:normalized,force:true,motivo:'OPERACION'}).catch(()=>{}),450);
  }

  async function sincronizarAntesDeVenta() {
    const result = await cargar(true);
    if (!result?.ok) throw new Error(result?.error || 'NO SE PUDIERON CONFIRMAR LAS PROMOCIONES VIGENTES EN SQLITE.');
    recalcularVentaCompleta();
    return result;
  }

  function syncStorefrontSoon(delay=350) {
    try {
      if (typeof window.marcarPromocionesMiFarmaciaSucias === 'function') window.marcarPromocionesMiFarmaciaSucias();
      if (typeof window.programarSincronizacionMiFarmacia === 'function') window.programarSincronizacionMiFarmacia(delay);
    } catch (_) {}
  }

  function notify(message, title='Macroxel') {
    try {
      if (typeof window.notificarSistema === 'function') return window.notificarSistema(message,title);
    } catch (_) {}
    window.alert(message);
    return Promise.resolve();
  }

  function initEvents() {
    if (state.initialized) return;
    state.initialized = true;
    $('btn-promo-nueva')?.addEventListener('click', blankForm);
    $('btn-promo-guardar')?.addEventListener('click', save);
    $('btn-promo-eliminar')?.addEventListener('click', remove);
    $('btn-promo-toggle')?.addEventListener('click', toggleActive);
    $('btn-promo-duplicar')?.addEventListener('click', duplicate);
    $('btn-promo-recargar')?.addEventListener('click', () => cargar(true));
    $('promo-tipo')?.addEventListener('change', updateTypeVisibility);
    $('promo-alcance')?.addEventListener('change', updateTypeVisibility);
    // Delegación: los campos continúan operando aunque restaurar/redibujar
    // Ofertas sustituya físicamente los nodos del formulario.
    document.addEventListener('input', event => {
      const id = event.target?.id;
      if (id === 'promo-filtro-buscar') { renderTable(); return; }
      if (!['promo-buscar-producto','promo-excluir-buscar'].includes(id)) return;
      clearTimeout(state.inventoryTimer);
      state.inventorySearchSequence += 1;
      state.inventoryTimer = setTimeout(() => {
        (id === 'promo-excluir-buscar' ? searchInventoryMode('exclude') : searchInventory()).catch(error => console.warn('Ofertas: error al buscar inventario', error));
      }, 130);
    });
    document.addEventListener('change', event => {
      if (event.target?.id === 'promo-filtro-estado') renderTable();
    });
    document.addEventListener('focusin', event => {
      if (!['promo-buscar-producto','promo-excluir-buscar'].includes(event.target?.id)) return;
      const mode = event.target.id === 'promo-excluir-buscar' ? 'exclude' : 'include';
      if (text(event.target.value).length >= 2) {
        clearTimeout(state.inventoryTimer);
        state.inventoryTimer = setTimeout(() => { (mode === 'exclude' ? searchInventoryMode('exclude') : searchInventory()).catch(()=>{}); }, 80);
      }
    });
    document.addEventListener('keydown', event => {
      if (!['promo-buscar-producto','promo-excluir-buscar'].includes(event.target?.id) || event.key !== 'Enter') return;
      event.preventDefault();
      clearTimeout(state.inventoryTimer);
      (event.target.id === 'promo-excluir-buscar' ? searchInventoryMode('exclude') : searchInventory()).catch(error => console.warn('Ofertas: error al buscar inventario', error));
    });
    document.querySelectorAll('#promociones input, #promociones select, #promociones textarea').forEach(el => {
      if (['promo-filtro-buscar','promo-filtro-estado','promo-buscar-producto','promo-excluir-buscar'].includes(el.id)) return;
      el.addEventListener('input', renderPreview);
      el.addEventListener('change', renderPreview);
    });
    document.addEventListener('click', ev => {
      if (!ev.target.closest('#promo-buscar-producto, #promo-producto-resultados, #promo-excluir-buscar, #promo-excluir-resultados')) cancelInventorySearch();
    });
    document.addEventListener('macroxel-disk-state-restored', () => {
      if (document.getElementById('promociones')?.classList?.contains('active')) setTimeout(()=>cargar(true),500);
    });
  }

  function abrirVentas() {
    // No requiere que el cajero visite antes Ofertas: leer las promociones
    // persistidas de SQLite sin bloquear la entrada al módulo de ventas.
    recalcularVentaCompleta(); // vista inmediata con las ofertas en memoria
    cargar(true).catch(error => console.warn('Ventas: no se pudieron actualizar ofertas', error));
  }

  // Inventario transfiere lotes concretos, NO toda la clave de producto.
  // No se guarda ni activa la oferta sin revisión del responsable.
  function prepararBorradorDesdeInventario(items = [], opciones = {}) {
    const products = (Array.isArray(items) ? items : []).map(Core.normalizePromoProduct)
      .filter(p => p.codigo && p.lote && Core.expiryDay(p.caducidad) && !Core.isExpired(p.caducidad));
    if (!products.length) return false;
    blankForm();
    state.draftOrigin = 'SEMAFORO_ROJO';
    const unique = new Set();
    state.selectedProducts = products.filter(p => {
      const key = [Core.norm(p.codigo),Core.norm(p.presentacion),Core.norm(p.lote),Core.expiryDay(p.caducidad)].join('|');
      if (unique.has(key)) return false;
      unique.add(key); return true;
    });
    $('promo-tipo').value = 'PORCENTAJE';
    $('promo-alcance').value = 'PRODUCTOS';
    $('promo-nombre').value = 'PRÓXIMOS A CADUCAR · ' + today();
    $('promo-porcentaje').value = '10';
    $('promo-activa').checked = false; // Suspender hasta que responsable revise y active.
    // La campaña termina antes de que venza el primer lote seleccionado.
    const fechas = state.selectedProducts.map(p => Core.expiryDay(p.caducidad)).filter(Boolean).sort();
    if (fechas.length) $('promo-fecha-fin').value = fechas[0];
    $('promo-nota').value = `ORIGEN: INVENTARIO, SEMÁFORO ROJO. ${state.selectedProducts.length} LOTE(S) SELECCIONADOS. Verificar aptitud sanitaria y existencia antes de activar.`;
    updateTypeVisibility();
    renderSelectedProducts(); renderPreview();
    const banner = $('promo-lotes-importados');
    if (banner) {
      banner.hidden = false;
      banner.textContent = `${state.selectedProducts.length} lote(s) precargados desde semáforo rojo · ${Number(opciones.vencidos || 0)} vencidos y ${Number(opciones.sinExistencia || 0)} sin existencia omitidos. OFERTA SUSPENDIDA: revisa descuento, lotes y fechas; marca «Activa» y pulsa Guardar promoción para que funcione en Ventas.`;
    }
    $('promo-editor-card')?.scrollIntoView?.({behavior:'smooth',block:'start'});
    return true;
  }

  function abrirModulo() {
    renderAll();
    cargar(false).then(() => sincronizarOfertasCaducidad({ force:true, motivo:'ABRIR_OFERTAS' })).catch(()=>{});
  }

  cacheLoad();
  initEvents();
  blankForm();
  renderAll();
  // No se abre SQLite por temporizador durante el arranque. Promociones se
  // sincroniza al abrir el módulo o justo antes de confirmar una venta.

  window.MacroxelPromotionsUI = Object.freeze({
    cargar,
    abrirModulo,
    prepararBorradorDesdeInventario,
    abrirVentas,
    sincronizarCombosCarritoSinTotales,
    aplicarAFilaVenta,
    recalcularVentaCompleta,
    resumenCarrito,
    promocionesAplicadasCarrito,
    promoTextCarrito,
    sincronizarAntesDeVenta,
    sincronizarOfertasCaducidad,
    programarSincronizacionOfertasCaducidad,
    get promotions() { return state.promos.slice(); }
  });
})();
