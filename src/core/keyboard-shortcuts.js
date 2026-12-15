'use strict';

(function iniciarMacroxelKeyboard(globalScope, factory) {
  const api = factory(globalScope || {});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.MacroxelKeyboard = api;
  if (globalScope && globalScope.document) {
    if (globalScope.document.readyState === 'loading') {
      globalScope.document.addEventListener('DOMContentLoaded', () => api.init(), { once: true });
    } else {
      api.init();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function crearMacroxelKeyboard(globalScope) {
  const STORAGE_KEY = 'macroxel_keyboard_shortcuts_v1';
  const DOUBLE_DELETE_MS = 650;
  const KEYS = Object.freeze(Array.from({ length: 12 }, (_, i) => `F${i + 1}`));
  const DEFAULT_SHORTCUTS = Object.freeze({
    F1: 'HELP',
    F2: 'FOCUS_PRODUCT_SEARCH',
    F3: 'SWITCH_CART_1',
    F4: 'SWITCH_CART_2',
    F5: 'OPEN_PRODUCT_CONSULTATION',
    F6: 'OPEN_SALE_ACTIONS',
    F7: 'REMOVE_SELECTED',
    F8: 'FINALIZE_CURRENT',
    F9: 'RETURN_MAIN_MENU',
    F10: 'DISCOUNT_ALL',
    F11: 'CLEAR_CURRENT_CART',
    F12: 'BUDGET'
  });

  const ACTIONS = Object.freeze({
    NONE: { label: 'Sin acción', description: 'La tecla queda libre.' },
    HELP: { label: 'Ayuda de teclado', description: 'Abre esta guía y permite editar F1 a F12.' },
    FOCUS_PRODUCT_SEARCH: { label: 'Enfocar buscador de producto', description: 'Coloca el cursor en el buscador del módulo activo.' },
    FOCUS_CLIENT: { label: 'Enfocar cliente / teléfono', description: 'Coloca el cursor en Cliente / teléfono dentro de Ventas.' },
    FINALIZE_CURRENT: { label: 'Finalizar operación actual', description: 'Abre Finalizar venta, Registrar entrada o Registrar salida según el módulo.' },
    BUDGET: { label: 'Generar presupuesto', description: 'Genera el presupuesto del carrito activo de Ventas.' },
    DISCOUNT_ALL: { label: 'Descuento a todo el carrito', description: 'Aplica el porcentaje configurado a todos los productos de Ventas.' },
    REMOVE_SELECTED: { label: 'Eliminar fila seleccionada', description: 'Elimina el producto seleccionado del carrito actual.' },
    CLEAR_CURRENT_CART: { label: 'Vaciar carrito actual', description: 'Vacía el carrito activo con confirmación cuando corresponde.' },
    SWITCH_CART_1: { label: 'Activar Carrito 1', description: 'Cambia al Carrito 1 de Ventas.' },
    SWITCH_CART_2: { label: 'Activar Carrito 2', description: 'Cambia al Carrito 2 de Ventas.' },
    OPEN_PRODUCT_CONSULTATION: { label: 'Consulta de productos', description: 'Abre la consulta por padecimiento, registros sanitarios e inventario.' },
    OPEN_SALE_ACTIONS: { label: 'Acciones de venta', description: 'Abre el panel de acciones del módulo Ventas.' },
    RETURN_MAIN_MENU: { label: 'Regresar al menú principal', description: 'Cierra el módulo actual y vuelve al menú.' },
    OPEN_VENTAS: { label: 'Abrir Ventas', description: 'Abre directamente el módulo Ventas.' },
    OPEN_ENTRADAS: { label: 'Abrir Entradas', description: 'Abre directamente el módulo Entradas.' },
    OPEN_SALIDAS: { label: 'Abrir Salidas', description: 'Abre directamente el módulo Salidas.' },
    OPEN_INVENTARIO: { label: 'Abrir Inventario', description: 'Abre directamente el módulo Inventario.' },
    OPEN_KARDEX: { label: 'Abrir Kardex', description: 'Abre directamente el módulo Kardex.' },
    OPEN_CORTE: { label: 'Abrir Corte de caja', description: 'Abre directamente el módulo Corte de caja.' },
    OPEN_TENDENCIAS: { label: 'Abrir Tendencias de ventas', description: 'Abre el análisis de tendencias generales y por producto.' },
    OPEN_CONFIGURACION: { label: 'Abrir Configuración', description: 'Abre directamente Configuración.' },
    NEW_INVENTORY_PRODUCT: { label: 'Agregar producto al Inventario', description: 'Abre Inventario y ejecuta Agregar producto.' }
  });

  const SEARCH_MAP = Object.freeze({
    'buscar-producto-venta': { results: 'resultados-producto-venta', module: 'venta', asyncRenderer: false },
    'buscar-producto-entrada': { results: 'resultados-producto-entrada', module: 'entrada', asyncRenderer: false },
    'buscar-producto-salida': { results: 'resultados-producto-salida', module: 'salida', asyncRenderer: false },
    'buscar-antibiotico': { results: 'resultados-producto-antibiotico', module: 'antibiotico', asyncRenderer: true },
    'venta-cliente-buscar': { results: 'resultados-cliente-venta', module: 'cliente', asyncRenderer: false },
    'buscar-registro-entrada': { results: 'resultados-registro-entrada', module: 'registro', asyncRenderer: true },
    'entrada-proveedor': { results: 'entrada-proveedor-opciones', module: 'proveedor', asyncRenderer: false },
    'salida-proveedor': { results: 'salida-proveedor-opciones', module: 'proveedor', asyncRenderer: false },
    'destruccion-proveedor': { results: 'destruccion-proveedor-opciones', module: 'proveedor', asyncRenderer: false }
  });

  const CARTS = Object.freeze({
    ventas: { table: 'tabla-ventas', selected: 'selected-row' },
    entradas: { table: 'tabla-entradas', selected: 'fila-seleccionada' },
    salidas: { table: 'tabla-salidas', selected: 'selected-row' }
  });

  let initialized = false;
  let shortcuts = { ...DEFAULT_SHORTCUTS };
  let lastDelete = { module: '', at: 0 };
  let toastTimer = null;
  let modalObserver = null;

  function normalizeAssignments(value) {
    const source = value && typeof value === 'object' ? value : {};
    const validActions = new Set(Object.keys(ACTIONS));
    const result = {};
    KEYS.forEach(key => {
      const action = String(source[key] || DEFAULT_SHORTCUTS[key] || 'NONE').toUpperCase();
      result[key] = validActions.has(action) ? action : (DEFAULT_SHORTCUTS[key] || 'NONE');
    });
    return result;
  }

  function nextIndex(current, direction, length) {
    const total = Math.max(0, Number(length) || 0);
    if (!total) return -1;
    const base = Number.isInteger(current) && current >= 0 ? current : (direction > 0 ? -1 : 0);
    return (base + (direction > 0 ? 1 : -1) + total) % total;
  }

  function isDoubleDelete(previous, moduleName, now, threshold = DOUBLE_DELETE_MS) {
    return !!previous && previous.module === moduleName && now - Number(previous.at || 0) <= threshold;
  }

  function storage() {
    try { return globalScope.localStorage || null; } catch (_) { return null; }
  }

  function loadAssignments() {
    try {
      const raw = storage()?.getItem(STORAGE_KEY);
      shortcuts = normalizeAssignments(raw ? JSON.parse(raw) : DEFAULT_SHORTCUTS);
    } catch (_) {
      shortcuts = { ...DEFAULT_SHORTCUTS };
    }
    return { ...shortcuts };
  }

  function saveAssignments(value) {
    shortcuts = normalizeAssignments(value);
    try { storage()?.setItem(STORAGE_KEY, JSON.stringify(shortcuts)); } catch (_) {}
    updateShortcutBadges();
    return { ...shortcuts };
  }

  function documentRef() { return globalScope.document || null; }

  function isVisible(element) {
    if (!element || !element.isConnected) return false;
    const style = globalScope.getComputedStyle ? globalScope.getComputedStyle(element) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0)) return false;
    if (element.hidden) return false;
    if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return false;
    return true;
  }

  function activeModuleId() {
    const doc = documentRef();
    return doc?.querySelector('.module.active')?.id || '';
  }

  function sessionIsOpen() {
    const doc = documentRef();
    if (!doc) return false;
    return !doc.body?.classList?.contains('login-bloqueado');
  }

  function criticalOperationLocked() {
    const doc = documentRef();
    return globalScope.__macroxelConfirmacionEnCurso === '1'
      || !!doc?.body?.classList?.contains('procesando-bloqueado');
  }

  function activeModal() {
    const doc = documentRef();
    if (!doc) return null;
    const candidates = Array.from(doc.querySelectorAll('[role="dialog"]')).filter(isVisible);
    return candidates.at(-1) || null;
  }

  function focusableElements(container) {
    if (!container) return [];
    const selector = [
      'button:not([disabled])',
      '[href]',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',');
    return Array.from(container.querySelectorAll(selector)).filter(isVisible);
  }

  function trapTab(event) {
    if (event.key !== 'Tab') return false;
    const modal = activeModal();
    if (!modal) return false;
    const focusables = focusableElements(modal);
    if (!focusables.length) {
      event.preventDefault();
      modal.setAttribute('tabindex', '-1');
      modal.focus();
      return true;
    }
    const current = documentRef().activeElement;
    const index = focusables.indexOf(current);
    if (index < 0) {
      event.preventDefault();
      (event.shiftKey ? focusables.at(-1) : focusables[0]).focus();
      return true;
    }
    if (!event.shiftKey && index === focusables.length - 1) {
      event.preventDefault();
      focusables[0].focus();
      return true;
    }
    if (event.shiftKey && index === 0) {
      event.preventDefault();
      focusables.at(-1).focus();
      return true;
    }
    return false;
  }

  function notify(message, kind = 'info') {
    const doc = documentRef();
    if (!doc) return;
    let toast = doc.getElementById('macroxel-keyboard-toast');
    if (!toast) {
      toast = doc.createElement('div');
      toast.id = 'macroxel-keyboard-toast';
      toast.setAttribute('role', 'status');
      doc.body.appendChild(toast);
    }
    toast.className = `macroxel-keyboard-toast ${kind}`;
    toast.textContent = String(message || '');
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2100);
  }

  function moduleButton(moduleId) {
    return documentRef()?.querySelector(`.nav-btn[data-module="${moduleId}"]`) || null;
  }

  function openModule(moduleId) {
    const button = moduleButton(moduleId);
    if (button) {
      button.click();
      return true;
    }
    if (typeof globalScope.showModule === 'function') {
      globalScope.showModule(moduleId, button);
      return true;
    }
    return false;
  }

  function clickElement(id, options = {}) {
    const element = documentRef()?.getElementById(id);
    if (!element || element.disabled) return false;
    if (!options.allowHidden && !isVisible(element)) return false;
    element.click();
    return true;
  }

  function focusProductSearch() {
    const moduleId = activeModuleId();
    const map = {
      ventas: 'buscar-producto-venta',
      entradas: 'buscar-producto-entrada',
      salidas: 'buscar-producto-salida',
      antibioticos: 'buscar-antibiotico',
      consulta: 'consulta-venta-texto'
    };
    const input = documentRef()?.getElementById(map[moduleId] || 'buscar-producto-venta');
    if (!input || input.disabled) {
      notify('El módulo actual no tiene buscador de producto.', 'warning');
      return false;
    }
    input.focus();
    if (typeof input.select === 'function') input.select();
    return true;
  }

  function finalizeCurrent() {
    const moduleId = activeModuleId();
    const map = {
      ventas: 'btn-finalizar-venta',
      entradas: 'btn-finalizar-entrada',
      salidas: 'btn-finalizar-salida',
      antibioticos: 'btn-registrar-antibioticos',
      destruccion: 'btn-registrar-destruccion'
    };
    const buttonId = map[moduleId];
    if (!buttonId || !clickElement(buttonId)) {
      notify('F8 no está disponible en este módulo.', 'warning');
      return false;
    }
    return true;
  }

  function budget() {
    if (activeModuleId() !== 'ventas') {
      notify('El presupuesto solo está disponible en Ventas.', 'warning');
      return false;
    }
    return clickElement('btn-presupuestos', { allowHidden: true });
  }

  function discountAll() {
    if (activeModuleId() !== 'ventas') {
      notify('El descuento general solo está disponible en Ventas.', 'warning');
      return false;
    }
    const checkbox = documentRef()?.getElementById('venta-aplicar-descuento-final');
    if (checkbox && isVisible(checkbox)) {
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
      notify('Descuento aplicado a todo el carrito.', 'success');
      return true;
    }
    if (typeof globalScope.aplicarDescuentoGlobalCarritoVenta === 'function') {
      globalScope.aplicarDescuentoGlobalCarritoVenta(true);
      notify('Descuento aplicado a todo el carrito.', 'success');
      return true;
    }
    notify('No se encontró la función de descuento general.', 'warning');
    return false;
  }

  function switchCart(number) {
    if (activeModuleId() !== 'ventas') {
      notify('Los dos carritos están disponibles únicamente en Ventas.', 'warning');
      return false;
    }
    const button = documentRef()?.querySelector(`.venta-carrito-btn[data-carrito="${number}"]`);
    if (!button) return false;
    button.click();
    focusProductSearch();
    return true;
  }

  function currentCartConfig() {
    const moduleId = activeModuleId();
    return { moduleId, config: CARTS[moduleId] || null };
  }

  function cartRows(moduleId, config) {
    if (!config) return [];
    return Array.from(documentRef()?.querySelectorAll(`#${config.table} tbody tr:not(.empty-row)`) || [])
      .filter(row => isVisible(row) && !/SIN PRODUCTOS|CARRITO .* VAC[IÍ]O/i.test(row.textContent || ''));
  }

  function selectedCartRow(moduleId, config, rows = cartRows(moduleId, config)) {
    const active = documentRef()?.activeElement?.closest?.('tr');
    if (active && rows.includes(active)) return active;
    return rows.find(row => row.classList.contains(config.selected)) || null;
  }

  function selectCartRow(moduleId, config, row, focus = true) {
    if (!row || !config) return false;
    if (moduleId === 'ventas' && typeof globalScope.seleccionarFilaVenta === 'function') {
      globalScope.seleccionarFilaVenta(row);
    } else if (moduleId === 'entradas' && typeof globalScope.seleccionarFilaEntrada === 'function') {
      globalScope.seleccionarFilaEntrada(row);
    } else {
      row.parentElement?.querySelectorAll(`tr.${config.selected}`).forEach(other => other.classList.remove(config.selected));
      row.classList.add(config.selected);
    }
    row.tabIndex = 0;
    row.setAttribute('aria-selected', 'true');
    if (focus) {
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return true;
  }

  function moveCartSelection(direction) {
    const { moduleId, config } = currentCartConfig();
    if (!config) return false;
    const rows = cartRows(moduleId, config);
    if (!rows.length) return false;
    const selected = selectedCartRow(moduleId, config, rows);
    const index = rows.indexOf(selected);
    return selectCartRow(moduleId, config, rows[nextIndex(index, direction, rows.length)]);
  }

  function removeSelected() {
    const { moduleId, config } = currentCartConfig();
    if (!config) {
      notify('No hay un carrito operativo activo.', 'warning');
      return false;
    }
    const rows = cartRows(moduleId, config);
    if (!rows.length) return false;
    const selected = selectedCartRow(moduleId, config, rows);
    if (!selected) {
      selectCartRow(moduleId, config, rows[0]);
      notify('Fila seleccionada. Presiona Suprimir otra vez para eliminarla.', 'info');
      return false;
    }
    if (moduleId === 'ventas' && typeof globalScope.eliminarProductoVentaSeleccionado === 'function') {
      globalScope.eliminarProductoVentaSeleccionado();
    } else if (moduleId === 'entradas' && typeof globalScope.eliminarFilaEntradaSeleccionada === 'function') {
      globalScope.eliminarFilaEntradaSeleccionada();
    } else if (moduleId === 'salidas' && typeof globalScope.eliminarFilaSalidaSeleccionada === 'function') {
      Promise.resolve(globalScope.eliminarFilaSalidaSeleccionada()).catch(() => {});
    } else {
      selected.remove();
    }
    return true;
  }

  async function clearCurrentCart() {
    const { moduleId, config } = currentCartConfig();
    if (!config || !cartRows(moduleId, config).length) return false;
    if (moduleId === 'ventas' && typeof globalScope.vaciarCarritoVentaActivo === 'function') {
      globalScope.vaciarCarritoVentaActivo();
      return true;
    }
    if (moduleId === 'entradas' && typeof globalScope.vaciarCarritoEntrada === 'function') {
      await Promise.resolve(globalScope.vaciarCarritoEntrada());
      return true;
    }
    if (moduleId === 'salidas') {
      const ok = typeof globalScope.confirmarSistema === 'function'
        ? await globalScope.confirmarSistema('¿DESEAS VACIAR TODO EL CARRITO DE SALIDAS?')
        : globalScope.confirm?.('¿DESEAS VACIAR TODO EL CARRITO DE SALIDAS?');
      if (!ok) return false;
      const tbody = documentRef()?.querySelector('#tabla-salidas tbody');
      if (tbody) tbody.innerHTML = '<tr class="empty-row"><td colspan="10">CARRITO DE SALIDAS VACÍO</td></tr>';
      if (typeof globalScope.recalcularTotalesSalida === 'function') globalScope.recalcularTotalesSalida();
      return true;
    }
    return false;
  }

  function returnMainMenu() {
    if (typeof globalScope.showMainMenu === 'function') {
      globalScope.showMainMenu();
      return true;
    }
    const back = documentRef()?.querySelector('.module.active .back-menu, .module.active [id*="regresar-menu"], .module.active [id*="volver-menu"]');
    if (back) { back.click(); return true; }
    return false;
  }

  function runAction(actionId) {
    switch (actionId) {
      case 'NONE': return false;
      case 'HELP': openHelp(); return true;
      case 'FOCUS_PRODUCT_SEARCH': return focusProductSearch();
      case 'FOCUS_CLIENT': {
        if (activeModuleId() !== 'ventas') openModule('ventas');
        const input = documentRef()?.getElementById('venta-cliente-buscar');
        input?.focus(); input?.select?.(); return !!input;
      }
      case 'FINALIZE_CURRENT': return finalizeCurrent();
      case 'BUDGET': return budget();
      case 'DISCOUNT_ALL': return discountAll();
      case 'REMOVE_SELECTED': return removeSelected();
      case 'CLEAR_CURRENT_CART': clearCurrentCart(); return true;
      case 'SWITCH_CART_1': return switchCart(1);
      case 'SWITCH_CART_2': return switchCart(2);
      case 'OPEN_PRODUCT_CONSULTATION': return clickElement('btn-consulta-venta') || openModule('consulta-venta');
      case 'OPEN_SALE_ACTIONS': return activeModuleId() === 'ventas' ? clickElement('btn-acciones-venta') : (openModule('ventas'), setTimeout(() => clickElement('btn-acciones-venta'), 40), true);
      case 'RETURN_MAIN_MENU': return returnMainMenu();
      case 'OPEN_VENTAS': return openModule('ventas');
      case 'OPEN_ENTRADAS': return openModule('entradas');
      case 'OPEN_SALIDAS': return openModule('salidas');
      case 'OPEN_INVENTARIO': return openModule('inventario');
      case 'OPEN_KARDEX': return openModule('kardex');
      case 'OPEN_CORTE': return openModule('corte');
      case 'OPEN_TENDENCIAS': return openModule('tendencias');
      case 'OPEN_CONFIGURACION': return openModule('configuracion');
      case 'NEW_INVENTORY_PRODUCT': {
        openModule('inventario');
        setTimeout(() => clickElement('btn-agregar-inventario'), 50);
        return true;
      }
      default: return false;
    }
  }

  function resultItems(container) {
    if (!container) return [];
    const selectors = [
      '.resultado-item:not(.sin-resultados)',
      '.entrada-proveedor-item',
      '[role="option"]',
      'button:not([disabled])',
      'tr:not(.empty-row)'
    ].join(',');
    const all = Array.from(container.querySelectorAll(selectors)).filter(isVisible);
    return all.filter((item, index) => all.indexOf(item) === index);
  }

  function visibleResultsForInput(input) {
    const meta = SEARCH_MAP[input?.id];
    if (!meta) return null;
    const container = documentRef()?.getElementById(meta.results);
    if (!container || !isVisible(container)) return null;
    return { input, container, meta, items: resultItems(container) };
  }

  function clearResultSelection(container) {
    container?.querySelectorAll('.macroxel-keyboard-selected').forEach(item => {
      item.classList.remove('macroxel-keyboard-selected');
      item.removeAttribute('aria-selected');
    });
  }

  function selectedResultIndex(container, items) {
    const selected = container?.querySelector('.macroxel-keyboard-selected');
    return items.indexOf(selected);
  }

  function selectResultItem(container, items, index) {
    if (!items.length || index < 0) return null;
    clearResultSelection(container);
    const item = items[index];
    item.classList.add('macroxel-keyboard-selected');
    item.setAttribute('aria-selected', 'true');
    item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return item;
  }

  function activateResultItem(item) {
    if (!item) return false;
    if (typeof item._macroxelActivarOpcion === 'function') {
      item._macroxelActivarOpcion();
      return true;
    }
    const clickable = item.matches('button,[role="option"]') ? item : item.querySelector('button:not([disabled])');
    if (clickable && clickable !== item) {
      clickable.click();
      return true;
    }
    if (item.classList.contains('resultado-producto-item') || item.closest('#resultados-registro-entrada')) {
      item.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: globalScope }));
      return true;
    }
    item.click();
    return true;
  }

  async function renderResultsNow(input, meta) {
    const container = documentRef()?.getElementById(meta.results);
    if (!container) return null;
    try {
      input._macroxelCancelarBusquedaPendiente?.();
      if (meta.module === 'antibiotico' && typeof globalScope.renderResultadosAntibiotico === 'function') {
        const vigente = await globalScope.renderResultadosAntibiotico(input, container);
        if (vigente === false) return null;
      } else if (meta.module === 'registro' && typeof globalScope.renderResultadosRegistroEntrada === 'function') {
        globalScope.renderResultadosRegistroEntrada();
        await new Promise(resolve => setTimeout(resolve, 190));
      } else if (['venta', 'entrada', 'salida'].includes(meta.module) && typeof globalScope.renderResultadosInventario === 'function') {
        globalScope.renderResultadosInventario(input, container, meta.module);
      }
    } catch (_) {}
    return container;
  }

  const searchKeyRevisions = new WeakMap();

  async function handleSearchKey(event) {
    const input = event.target?.closest?.('input');
    const meta = SEARCH_MAP[input?.id];
    if (!meta || event.defaultPrevented || event.isComposing || !['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return false;
    const texto = input.value;
    const modo = globalScope.__macroxelLibroSanitarioModo;
    const revision = (searchKeyRevisions.get(input) || 0) + 1;
    searchKeyRevisions.set(input, revision);
    let state = visibleResultsForInput(input);
    if ((!state || !state.items.length) && event.key === 'Enter') {
      if (!String(texto || '').trim()) return false;
      // Consumir Enter antes de consultar SQLite. El evento no debe activar
      // otro manejador mientras esperamos ni agregar una respuesta obsoleta.
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const container = await renderResultsNow(input, meta);
      if (!container || searchKeyRevisions.get(input) !== revision || input.value !== texto
          || (meta.module === 'antibiotico' && globalScope.__macroxelLibroSanitarioModo !== modo)) return false;
      state = visibleResultsForInput(input);
    }
    if (!state || !state.items.length) return false;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const current = selectedResultIndex(state.container, state.items);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      selectResultItem(state.container, state.items, nextIndex(current, event.key === 'ArrowDown' ? 1 : -1, state.items.length));
      return true;
    }
    const selected = current >= 0 ? state.items[current] : selectResultItem(state.container, state.items, 0);
    activateResultItem(selected);
    return true;
  }

  function closeVisibleResults() {
    const doc = documentRef();
    let closed = false;
    Object.values(SEARCH_MAP).forEach(meta => {
      const container = doc?.getElementById(meta.results);
      if (!container || !isVisible(container)) return;
      container.style.display = 'none';
      container.classList.remove('visible');
      clearResultSelection(container);
      closed = true;
    });
    return closed;
  }

  function cancelTopModal() {
    const modal = activeModal();
    if (!modal) return false;
    const candidates = Array.from(modal.querySelectorAll('button:not([disabled])'));
    const cancel = candidates.find(button => /CANCELAR|CERRAR|REGRESAR|NO$/i.test((button.textContent || '').trim())) || candidates.at(-1);
    if (cancel) {
      cancel.click();
      return true;
    }
    const overlay = modal.parentElement;
    overlay?.classList?.remove('open');
    return true;
  }

  function handleEscape(event) {
    if (event.key !== 'Escape') return false;
    if (criticalOperationLocked()) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    const help = documentRef()?.getElementById('macroxel-shortcuts-overlay');
    if (help?.classList.contains('open')) {
      event.preventDefault(); closeHelp(); return true;
    }
    if (!sessionIsOpen()) return false;
    if (cancelTopModal()) { event.preventDefault(); return true; }
    if (closeVisibleResults()) { event.preventDefault(); return true; }
    if (activeModuleId()) { event.preventDefault(); returnMainMenu(); return true; }
    return false;
  }

  function handleDelete(event) {
    if (!['Delete', 'Del'].includes(event.key) || event.repeat) return false;
    const target = event.target;
    if (target?.matches?.('input, textarea, select, [contenteditable="true"]')) return false;
    const { moduleId, config } = currentCartConfig();
    if (!config) return false;
    const now = Date.now();
    event.preventDefault();
    event.stopPropagation();
    if (isDoubleDelete(lastDelete, moduleId, now)) {
      lastDelete = { module: '', at: 0 };
      clearCurrentCart();
      notify('Comando para vaciar el carrito ejecutado.', 'success');
      return true;
    }
    lastDelete = { module: moduleId, at: now };
    removeSelected();
    return true;
  }

  function handleCartArrows(event) {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return false;
    const target = event.target;
    if (target?.matches?.('input, textarea, select, [contenteditable="true"]')) return false;
    const { config } = currentCartConfig();
    if (!config) return false;
    if (!cartRows(activeModuleId(), config).length) return false;
    event.preventDefault();
    moveCartSelection(event.key === 'ArrowDown' ? 1 : -1);
    return true;
  }

  function shortcutForAction(actionId) {
    return KEYS.find(key => shortcuts[key] === actionId) || '';
  }

  function decorateButton(id, actionId) {
    const element = documentRef()?.getElementById(id);
    if (!element) return;
    const key = shortcutForAction(actionId);
    if (key) element.dataset.shortcutKey = key;
    else delete element.dataset.shortcutKey;
  }

  function updateShortcutBadges() {
    decorateButton('btn-finalizar-venta', 'FINALIZE_CURRENT');
    decorateButton('btn-finalizar-entrada', 'FINALIZE_CURRENT');
    decorateButton('btn-finalizar-salida', 'FINALIZE_CURRENT');
    decorateButton('btn-presupuestos', 'BUDGET');
    decorateButton('btn-consulta-venta', 'OPEN_PRODUCT_CONSULTATION');
    decorateButton('btn-acciones-venta', 'OPEN_SALE_ACTIONS');
    const help = documentRef()?.getElementById('btn-ayuda-teclado');
    if (help) help.title = `${shortcutForAction('HELP') || '?'} · Ayuda y configuración de teclado`;
  }

  function actionOptions(selected) {
    return Object.entries(ACTIONS).map(([id, data]) => `<option value="${id}"${id === selected ? ' selected' : ''}>${escapeHtml(data.label)}</option>`).join('');
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function ensureHelpModal() {
    const doc = documentRef();
    let overlay = doc?.getElementById('macroxel-shortcuts-overlay');
    if (overlay) return overlay;
    overlay = doc.createElement('div');
    overlay.id = 'macroxel-shortcuts-overlay';
    overlay.className = 'macroxel-shortcuts-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `
      <div class="macroxel-shortcuts-card" role="dialog" aria-modal="true" aria-labelledby="macroxel-shortcuts-title">
        <header>
          <div><strong id="macroxel-shortcuts-title">Teclado rápido Macroxel</strong><span>Navegación profesional y atajos configurables</span></div>
          <button type="button" id="macroxel-shortcuts-close" aria-label="Cerrar ayuda">×</button>
        </header>
        <div class="macroxel-shortcuts-body">
          <section class="macroxel-keyboard-guide">
            <article><kbd>↑</kbd><kbd>↓</kbd><b>Opciones y carritos</b><span>Mueve la selección visible.</span></article>
            <article><kbd>Enter</kbd><b>Seleccionar</b><span>Agrega la opción marcada al carrito.</span></article>
            <article><kbd>Supr</kbd><b>Eliminar</b><span>Una vez elimina la fila; dos veces seguidas vacía el carrito.</span></article>
            <article><kbd>Tab</kbd><b>Ventanas</b><span>Recorre únicamente los controles de la ventana abierta.</span></article>
            <article><kbd>Esc</kbd><b>Cancelar o regresar</b><span>Cierra la ventana actual o vuelve al menú principal.</span></article>
          </section>
          <div class="macroxel-shortcuts-note">Asigna una acción diferente a cada tecla. La configuración se guarda en este equipo y usuario de Windows.</div>
          <div class="macroxel-shortcuts-grid" id="macroxel-shortcuts-grid"></div>
        </div>
        <footer>
          <button type="button" class="btn secondary" id="macroxel-shortcuts-defaults">Restaurar predeterminados</button>
          <button type="button" class="btn secondary" id="macroxel-shortcuts-cancel">Cerrar</button>
          <button type="button" class="btn success" id="macroxel-shortcuts-save">Guardar configuración</button>
        </footer>
      </div>`;
    doc.body.appendChild(overlay);
    overlay.querySelector('#macroxel-shortcuts-close')?.addEventListener('click', closeHelp);
    overlay.querySelector('#macroxel-shortcuts-cancel')?.addEventListener('click', closeHelp);
    overlay.querySelector('#macroxel-shortcuts-save')?.addEventListener('click', () => {
      const values = {};
      KEYS.forEach(key => { values[key] = overlay.querySelector(`[data-shortcut-select="${key}"]`)?.value || 'NONE'; });
      saveAssignments(values);
      renderShortcutRows();
      notify('Atajos de teclado guardados.', 'success');
      closeHelp();
    });
    overlay.querySelector('#macroxel-shortcuts-defaults')?.addEventListener('click', () => {
      shortcuts = { ...DEFAULT_SHORTCUTS };
      renderShortcutRows();
      notify('Asignaciones predeterminadas cargadas. Presiona Guardar.', 'info');
    });
    overlay.addEventListener('pointerdown', event => { if (event.target === overlay) closeHelp(); });
    return overlay;
  }

  function renderShortcutRows() {
    const overlay = ensureHelpModal();
    const grid = overlay.querySelector('#macroxel-shortcuts-grid');
    if (!grid) return;
    grid.innerHTML = KEYS.map(key => {
      const action = shortcuts[key] || 'NONE';
      const description = ACTIONS[action]?.description || '';
      return `<div class="macroxel-shortcut-row">
        <kbd>${key}</kbd>
        <label><span>Acción</span><select data-shortcut-select="${key}">${actionOptions(action)}</select></label>
        <p data-shortcut-description="${key}">${escapeHtml(description)}</p>
      </div>`;
    }).join('');
    grid.querySelectorAll('select[data-shortcut-select]').forEach(select => {
      select.addEventListener('change', () => {
        const key = select.dataset.shortcutSelect;
        const p = grid.querySelector(`[data-shortcut-description="${key}"]`);
        if (p) p.textContent = ACTIONS[select.value]?.description || '';
      });
    });
  }

  function openHelp() {
    loadAssignments();
    const overlay = ensureHelpModal();
    renderShortcutRows();
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    setTimeout(() => overlay.querySelector('select')?.focus(), 20);
  }

  function closeHelp() {
    const overlay = documentRef()?.getElementById('macroxel-shortcuts-overlay');
    overlay?.classList.remove('open');
    overlay?.setAttribute('aria-hidden', 'true');
    documentRef()?.getElementById('btn-ayuda-teclado')?.focus?.();
  }

  function ensureHelpButton() {
    const doc = documentRef();
    const top = doc?.querySelector('.top-actions');
    if (!top) return;
    // El menú de sesión coloca Cerrar sesión dentro de un contenedor: insertBefore
    // sólo acepta hijos DIRECTOS de top-actions. Esto provocaba que faltara el ?
    // y que se interrumpiera también el inicio de los atajos F1-F12.
    let button = doc.getElementById('btn-ayuda-teclado');
    if (!button) {
      button = doc.createElement('button');
      button.id = 'btn-ayuda-teclado';
    }
    button.type = 'button';
    button.classList.add('macroxel-help-button');
    button.textContent = '?';
    button.setAttribute('aria-label', 'Ayuda y configuración de teclado');
    if (button.dataset.macroxelKeyboardHelpBound !== '1') {
      button.addEventListener('click', openHelp);
      button.dataset.macroxelKeyboardHelpBound = '1';
    }
    const logout = doc.getElementById('btn-cerrar-sesion');
    const anchor = logout?.closest('.macroxel-sesion-menu') || logout;
    if (anchor?.parentElement === top) {
      if (button.parentElement !== top || button.nextElementSibling !== anchor) {
        top.insertBefore(button, anchor);
      }
    } else if (button.parentElement !== top) {
      top.appendChild(button);
    }
  }

  function injectStyles() {
    const doc = documentRef();
    if (!doc || doc.getElementById('macroxel-keyboard-styles')) return;
    const style = doc.createElement('style');
    style.id = 'macroxel-keyboard-styles';
    style.textContent = `
      .macroxel-help-button{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.34);background:rgba(255,255,255,.12);color:#fff;font-size:18px;font-weight:1000;cursor:pointer;display:inline-grid;place-items:center;box-shadow:0 5px 12px rgba(0,0,0,.12)}
      .macroxel-help-button:hover,.macroxel-help-button:focus-visible{background:#fff;color:#0b4d80;outline:3px solid rgba(255,255,255,.25)}
      [data-shortcut-key]::after{content:attr(data-shortcut-key);display:inline-flex;margin-left:8px;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.35);font-size:9px;font-weight:1000;line-height:1.1}
      .resultado-item.macroxel-keyboard-selected,.entrada-proveedor-item.macroxel-keyboard-selected,[role="option"].macroxel-keyboard-selected{background:#dceeff!important;outline:2px solid #1673bc!important;outline-offset:-2px;color:#082f52}
      #tabla-ventas tbody tr:focus,#tabla-entradas tbody tr:focus,#tabla-salidas tbody tr:focus{outline:3px solid #1673bc!important;outline-offset:-3px;background:#e9f5ff!important}
      .macroxel-keyboard-toast{position:fixed;right:22px;bottom:22px;z-index:2147483600;max-width:430px;padding:12px 16px;border-radius:12px;background:#173b5a;color:#fff;font-size:12px;font-weight:900;text-transform:uppercase;box-shadow:0 14px 35px rgba(0,0,0,.28);transform:translateY(20px);opacity:0;pointer-events:none;transition:.18s ease}
      .macroxel-keyboard-toast.visible{transform:translateY(0);opacity:1}.macroxel-keyboard-toast.success{background:#087443}.macroxel-keyboard-toast.warning{background:#9a5c00}
      .macroxel-shortcuts-overlay{position:fixed;inset:0;z-index:2147483500;background:rgba(3,20,38,.72);backdrop-filter:blur(5px);display:none;align-items:center;justify-content:center;padding:24px}
      .macroxel-shortcuts-overlay.open{display:flex}.macroxel-shortcuts-card{width:min(1050px,96vw);max-height:92vh;background:#f7fbff;border-radius:20px;overflow:hidden;box-shadow:0 28px 80px rgba(0,0,0,.38);display:flex;flex-direction:column;border:1px solid #9fc3df}
      .macroxel-shortcuts-card>header{display:flex;align-items:center;justify-content:space-between;gap:12px;background:linear-gradient(135deg,#0a4778,#2677d8);color:#fff;padding:16px 20px}
      .macroxel-shortcuts-card>header strong{display:block;font-size:20px;text-transform:uppercase}.macroxel-shortcuts-card>header span{display:block;font-size:11px;font-weight:800;margin-top:3px;opacity:.9;text-transform:uppercase}
      .macroxel-shortcuts-card>header button{width:36px;height:36px;border:1px solid rgba(255,255,255,.35);border-radius:10px;background:rgba(255,255,255,.12);color:#fff;font-size:24px;cursor:pointer}
      .macroxel-shortcuts-body{padding:16px 18px;overflow:auto}.macroxel-keyboard-guide{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px;margin-bottom:12px}
      .macroxel-keyboard-guide article{border:1px solid #cadae8;border-radius:12px;background:#fff;padding:10px;min-height:92px}.macroxel-keyboard-guide kbd,.macroxel-shortcut-row>kbd{display:inline-flex;min-width:34px;height:28px;align-items:center;justify-content:center;margin-right:4px;border-radius:7px;border:1px solid #91abc1;background:linear-gradient(#fff,#e8f0f7);box-shadow:0 2px 0 #91abc1;color:#103d61;font-size:11px;font-weight:1000}
      .macroxel-keyboard-guide b{display:block;margin-top:8px;color:#103d61;font-size:11px;text-transform:uppercase}.macroxel-keyboard-guide span{display:block;margin-top:3px;color:#5c7184;font-size:10px;font-weight:750;line-height:1.35;text-transform:uppercase}
      .macroxel-shortcuts-note{padding:10px 12px;border-radius:10px;background:#e8f4ff;border:1px solid #add0ec;color:#174b72;font-size:11px;font-weight:850;text-transform:uppercase;margin-bottom:11px}
      .macroxel-shortcuts-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.macroxel-shortcut-row{display:grid;grid-template-columns:52px minmax(210px,.9fr) 1.1fr;gap:9px;align-items:center;border:1px solid #d1dfe9;border-radius:11px;background:#fff;padding:9px 10px}
      .macroxel-shortcut-row label span{display:block;color:#607488;font-size:8px;font-weight:1000;text-transform:uppercase;margin-bottom:3px}.macroxel-shortcut-row select{width:100%;height:35px;border:1px solid #b7c9d8;border-radius:8px;background:#fff;color:#173b5a;font-weight:900;text-transform:uppercase;padding:5px 8px}
      .macroxel-shortcut-row p{margin:0;color:#607488;font-size:9px;font-weight:750;line-height:1.35;text-transform:uppercase}.macroxel-shortcuts-card>footer{display:flex;justify-content:flex-end;gap:9px;padding:13px 18px;border-top:1px solid #cddce8;background:#edf5fb}
      @media(max-width:900px){.macroxel-keyboard-guide{grid-template-columns:1fr 1fr}.macroxel-shortcuts-grid{grid-template-columns:1fr}.macroxel-shortcut-row{grid-template-columns:50px 1fr}.macroxel-shortcut-row p{grid-column:2}}
    `;
    doc.head.appendChild(style);
  }

  function focusPrimaryModalControl() {
    const modal = activeModal();
    if (!modal) return;
    const primary = modal.querySelector('#venta-metodo-pago-final, input:not([disabled]):not([type="hidden"]), select:not([disabled]), button:not([disabled])');
    if (primary && !modal.contains(documentRef().activeElement)) primary.focus();
  }

  function observeModals() {
    const doc = documentRef();
    if (!doc || typeof MutationObserver === 'undefined' || modalObserver) return;
    modalObserver = new MutationObserver(records => {
      if (!records.some(record => record.type === 'attributes' || record.addedNodes.length)) return;
      setTimeout(focusPrimaryModalControl, 20);
    });
    modalObserver.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-hidden'] });
  }

  function handleFunctionKey(event) {
    if (!/^F(?:[1-9]|1[0-2])$/.test(event.key) || event.altKey || event.ctrlKey || event.metaKey) return false;
    const action = shortcuts[event.key] || 'NONE';
    if (action === 'NONE') return false;
    if (!sessionIsOpen() && action !== 'HELP') return false;
    event.preventDefault();
    event.stopPropagation();
    runAction(action);
    return true;
  }

  function globalKeydown(event) {
    if (trapTab(event)) return;
    if (handleEscape(event)) return;
    if (handleFunctionKey(event)) return;
    if (!sessionIsOpen()) return;
    if (handleDelete(event)) return;
    const searchInput = event.target?.closest?.('input');
    if (SEARCH_MAP[searchInput?.id] && ['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
      void handleSearchKey(event);
      return;
    }
    handleCartArrows(event);
  }

  function globalClick(event) {
    const { moduleId, config } = currentCartConfig();
    if (!config) return;
    const row = event.target?.closest?.(`#${config.table} tbody tr:not(.empty-row)`);
    if (!row || event.target?.closest?.('input,select,textarea,button,a')) return;
    selectCartRow(moduleId, config, row, true);
  }

  function init() {
    if (initialized || !documentRef()) return false;
    initialized = true;
    loadAssignments();
    injectStyles();
    ensureHelpButton();
    ensureHelpModal();
    updateShortcutBadges();
    observeModals();
    documentRef().addEventListener('keydown', globalKeydown, true);
    documentRef().addEventListener('click', globalClick, true);
    documentRef().addEventListener('macroxel-disk-state-restored', () => setTimeout(updateShortcutBadges, 50));
    return true;
  }

  return Object.freeze({
    STORAGE_KEY,
    DOUBLE_DELETE_MS,
    KEYS,
    ACTIONS,
    DEFAULT_SHORTCUTS,
    normalizeAssignments,
    nextIndex,
    isDoubleDelete,
    loadAssignments,
    saveAssignments,
    runAction,
    init,
    openHelp,
    closeHelp
  });
});
