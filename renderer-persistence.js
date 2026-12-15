// Este archivo se ejecuta en el contexto normal de la interfaz. El acceso a
// Electron está limitado por el puente seguro definido en preload.js.
const ipcRenderer = (() => {
  const bridge = window.macroxelIPC;
  if (!bridge) throw new Error('El puente seguro de Macroxel no está disponible.');
  return {
    invoke(channel, ...args) { return bridge.invoke(channel, ...args); },
    send(channel, ...args) { return bridge.send(channel, ...args); },
    sendSync(channel, ...args) { return bridge.sendSync(channel, ...args); },
    on(channel, listener) {
      if (typeof listener !== 'function') return () => {};
      return bridge.on(channel, (...args) => listener({ sender: null }, ...args));
    }
  };
})();

(function iniciarPersistenciaDiscoMacroxelOptimizada() {
  // La ventana principal permanece oculta hasta que esta restauración inicial
  // termine. Evita mostrar al cliente un DOM a medio reconstruir.
  window.__macroxelPersistenceRestored = false;
  const CANAL_CARGA = 'macroxel-store-load';
  const CANAL_GUARDAR_SYNC = 'macroxel-store-save-sync';
  const CANAL_TITULO = 'macroxel-window-title';

  let restaurandoLocal = false;
  let restaurandoDom = false;
  let domListo = false;
  let saveTimer = null;
  let saveDomTimer = null;
  let saveRetryTimer = null;
  let saveFailureCount = 0;
  let ultimoAviso = 0;
  let rutasDisco = null;
  let estadoInicial = null;
  let ultimoHashDatos = '';
  const observers = [];
  const tablasSucias = new Set();
  const guardadosClavesCriticas = new Map();
  const localStorageDirtyKeys = new Set();
  const localStorageRemovedKeys = new Set();
  let localStorageClearPending = false;
  let localStorageClearRevision = 0;
  let ultimoDomStateCache = null;
  const LIMITE_FILAS_TABLA_PESADA = 5000;
  // Copias históricas que ya fueron sustituidas por SQLite/catálogos canónicos.
  // Algunas instalaciones conservan decenas de MB en estas claves. Ni siquiera
  // llamamos getItem() sobre ellas al construir el estado de arranque/respaldo,
  // para que una PC lenta no tenga que copiar cadenas gigantes al renderer.
  const FAST_STARTUP_LEGACY_KEYS = new Set([
    'macroxel-datos-respaldo', 'movimientos', '__MX_DISABLED_DB_V1__',
    'ventas', 'entradas', 'settings', 'baseglobal', '__mx_bg_backup__',
    'inventario', 'inventory', 'salida', 'salidas'
  ]);
  // Estado estrictamente local de ESTA terminal. Nunca viaja en respaldos ni
  // se restaura desde otra PC. Las URL reales además viven cifradas en main.js.
  const LOCAL_DEVICE_STORAGE_KEYS = new Set([
    'macroxel:conexion_url',
    'macroxel:firebase_cliente_config_v2',
    'macroxel:github_cliente_config_v1',
    'macroxel:espejo_firebase_activo_v1',
    'macroxel:espejo_firebase_activo_v2'
  ]);
  const LOCAL_DEVICE_CONTROL_IDS = new Set([
    'shop-url','shop-token','shop-search','shop-approval',
    'conexion-url',
    'conexion-firebase-api-key',
    'conexion-firebase-auth-email',
    'conexion-firebase-auth-password',
    'conexion-espejo-activo',
    'conexion-equipo-numero',
    'conexion-equipo-nombre',
    'conexion-github-url'
  ]);
  const TABLAS_SQLITE_LOCAL = new Set(['tabla-inventario','tabla-kardex','tabla-baseglobal','tabla-antibioticos-historial','tabla-antibioticos-carrito','tabla-registros-sanitarios','tabla-promociones']);
  // Las copias HTML antiguas de tablas SQLite pueden contener miles de filas.
  // Ya no se inyectan durante el arranque: se guardan temporalmente y sólo se
  // materializan si SQLite confirma después que esa tabla todavía está vacía.
  // Así una actualización conserva la ruta de migración sin penalizar cada inicio.
  const snapshotsSqliteLegacyPendientes = new Map();
  // Estas tablas tienen una fuente de verdad propia y nunca deben restaurarse desde HTML viejo.
  // Usuarios se reconstruye desde localStorage/disco; restaurar su HTML podía regresar permisos anteriores.
  const TABLAS_CON_FUENTE_CANONICA = new Set(['tabla-usuarios','tabla-medicos','tabla-proveedores','tabla-resurtido','grid-ordenes-compra','grid-inventario-fisico','tabla-facturacion-historial','tabla-facturacion-clientes']);

  const TABLAS_CRITICAS = [
    'tabla-ventas','tabla-inventario','tabla-entradas','tabla-salidas','tabla-antibioticos-carrito','tabla-antibioticos-historial',
    'tabla-destruccion-carrito','tabla-bitacora-limpieza','tabla-temperatura','tabla-resumen-servicios','tabla-resumen-usuarios',
    'tabla-cortes','tabla-reportes','tabla-gastos','tabla-config-gastos','tabla-servicios-consultorio',
    'tabla-servicios-paqueteria','tabla-servicios-recargas','tabla-servicios-cobroservicios','tabla-config-exportaciones',
    'tabla-medicos','tabla-proveedores','tabla-aware-excepciones','tabla-baseglobal','tabla-registros-sanitarios','tabla-kardex',
    'tabla-anomalias','tabla-promociones','tabla-medios-pago-cuentas','tabla-medios-pago-claves','tabla-dashboard-gastos','tabla-monedero'
  ];

  const CONTENEDORES_CRITICOS = ['lista-servicios-venta','dashboard-calendario','dashboard-top-productos','dashboard-barras'];

  function snapshotLocalStorage() {
    const datos = {};
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const clave = window.localStorage.key(i);
        if (clave === null || FAST_STARTUP_LEGACY_KEYS.has(String(clave)) || LOCAL_DEVICE_STORAGE_KEYS.has(String(clave))) continue;
        datos[clave] = window.localStorage.getItem(clave);
      }
    } catch (_) {}
    return datos;
  }

  function snapshotLocalStoragePatch() {
    const datos = {};
    try {
      localStorageDirtyKeys.forEach(clave => {
        if (FAST_STARTUP_LEGACY_KEYS.has(String(clave)) || LOCAL_DEVICE_STORAGE_KEYS.has(String(clave))) return;
        const valor = window.localStorage.getItem(clave);
        if (valor !== null) datos[clave] = valor;
      });
    } catch (_) {}
    return datos;
  }

  function limpiarSeguimientoLocalStorage(payload = {}) {
    const datosEnviados = payload.data || {};
    Object.keys(datosEnviados).forEach(clave => {
      try {
        if (window.localStorage.getItem(clave) === String(datosEnviados[clave])) localStorageDirtyKeys.delete(clave);
      } catch (_) {}
    });
    (payload.removedKeys || []).forEach(clave => {
      try {
        if (window.localStorage.getItem(clave) === null) localStorageRemovedKeys.delete(clave);
      } catch (_) {}
    });
    if (payload.clearData && Number(payload.clearRevision || 0) === localStorageClearRevision) {
      localStorageClearPending = false;
    }
  }

  function hashDatos(datos, removedKeys = [], clearData = false) {
    try {
      let hash = 2166136261;
      const alimentar = texto => {
        const str = String(texto ?? '');
        for (let i = 0; i < str.length; i += 1) {
          hash ^= str.charCodeAt(i);
          hash = Math.imul(hash, 16777619);
        }
      };
      const keys = Object.keys(datos || {}).sort();
      keys.forEach(k => { alimentar(k); alimentar('\0'); alimentar(datos[k]); alimentar('\x01'); });
      [...(removedKeys || [])].sort().forEach(k => { alimentar('DEL:'); alimentar(k); });
      if (clearData) alimentar('CLEAR');
      return `${keys.length}:${removedKeys.length}:${hash >>> 0}`;
    } catch (_) { return String(Date.now()); }
  }

  function aplicarDatosLocalStorage(datos) {
    if (!datos || typeof datos !== 'object') return;
    restaurandoLocal = true;
    try {
      Object.keys(datos).forEach(clave => {
        const valor = datos[clave];
        if (valor === undefined || valor === null) return;
        window.localStorage.setItem(clave, String(valor));
      });
    } finally { restaurandoLocal = false; }
  }


  function reemplazarDatosLocalStorage(datos) {
    restaurandoLocal = true;
    try {
      const localesActuales = {};
      LOCAL_DEVICE_STORAGE_KEYS.forEach(clave => {
        const valor = window.localStorage.getItem(clave);
        if (valor !== null) localesActuales[clave] = valor;
      });
      window.localStorage.clear();
      Object.keys(datos && typeof datos === 'object' ? datos : {}).forEach(clave => {
        if (LOCAL_DEVICE_STORAGE_KEYS.has(String(clave))) return;
        const valor = datos[clave];
        if (valor === undefined || valor === null) return;
        window.localStorage.setItem(clave, String(valor));
      });
      Object.entries(localesActuales).forEach(([clave, valor]) => window.localStorage.setItem(clave, valor));
      localStorageDirtyKeys.clear();
      localStorageRemovedKeys.clear();
      localStorageClearPending = false;
    } finally { restaurandoLocal = false; }
  }

  function valorControl(el) {
    if (!el || el.type === 'file') return '';
    if (el.type === 'checkbox' || el.type === 'radio') return !!el.checked;
    if (el.tagName === 'SELECT') {
      return { value: el.value, selectedIndex: el.selectedIndex, selectedValues: Array.from(el.options || []).filter(o => o.selected).map(o => o.value) };
    }
    return el.value;
  }

  function aplicarValorControl(el, valor) {
    if (!el || el.type === 'file') return;
    try {
      if (el.type === 'checkbox' || el.type === 'radio') {
        el.checked = !!valor;
      } else if (el.tagName === 'SELECT') {
        if (valor && typeof valor === 'object') {
          if (Array.isArray(valor.selectedValues) && valor.selectedValues.length) {
            Array.from(el.options || []).forEach(o => { o.selected = valor.selectedValues.includes(o.value); });
          } else if (valor.value !== undefined) el.value = valor.value;
          if (el.value === '' && Number.isInteger(valor.selectedIndex) && valor.selectedIndex >= 0 && valor.selectedIndex < el.options.length) el.selectedIndex = valor.selectedIndex;
        } else el.value = valor ?? '';
      } else el.value = valor ?? '';
      sincronizarAtributoControl(el);
      // No disparar input/change durante restauración: evita eventos duplicados y arranque lento.
    } catch (_) {}
  }

  function sincronizarAtributoControl(el) {
    if (!el || el.type === 'file' || el.closest?.('#shop-google')) return;
    try {
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (el.checked) el.setAttribute('checked', 'checked');
        else el.removeAttribute('checked');
        return;
      }
      if (el.tagName === 'SELECT') {
        Array.from(el.options || []).forEach(op => {
          if (op.selected) op.setAttribute('selected', 'selected');
          else op.removeAttribute('selected');
        });
        return;
      }
      el.setAttribute('value', String(el.value ?? ''));
    } catch (_) {}
  }

  function marcarTablaSuciaDesdeNodo(nodo) {
    try {
      const tabla = nodo?.closest?.('table[id]');
      if (tabla?.id) tablasSucias.add(tabla.id);
    } catch (_) {}
  }

  function snapshotControls(root) {
    const controles = [];
    try {
      root.querySelectorAll('input, select, textarea').forEach((el, index) => {
        if (el.type === 'file') return;
        controles.push({ index, id: el.id || '', name: el.name || '', tag: el.tagName, type: el.type || '', value: valorControl(el), disabled: !!el.disabled, readOnly: !!el.readOnly });
      });
    } catch (_) {}
    return controles;
  }

  function restaurarControls(root, controles = []) {
    if (!root || !Array.isArray(controles)) return;
    try {
      const actuales = Array.from(root.querySelectorAll('input, select, textarea'));
      controles.forEach(item => {
        let el = null;
        if (item.id && window.CSS && CSS.escape) el = root.querySelector(`#${CSS.escape(item.id)}`);
        if (!el && Number.isInteger(item.index)) el = actuales[item.index];
        if (!el || el.type === 'file') return;
        aplicarValorControl(el, item.value);
        try { el.disabled = !!item.disabled; } catch (_) {}
        try { el.readOnly = !!item.readOnly; } catch (_) {}
      });
    } catch (_) {}
  }

  function tablaTieneDatos(tabla) {
    try { return !!tabla && !!tabla.tBodies[0] && Array.from(tabla.tBodies[0].rows).some(r => !r.classList.contains('empty-row')); } catch (_) { return false; }
  }

  function snapshotTabla(tabla) {
    if (!tabla || !tabla.id) return null;
    // Las tablas visuales de Antimicrobianos también se reutilizan para mostrar
    // Controlados. Si Controlados está activo, nunca fotografiamos ese DOM bajo
    // los IDs de Antimicrobianos: sus datos viven en su clave local independiente.
    if ((tabla.id === 'tabla-antibioticos-historial' || tabla.id === 'tabla-antibioticos-carrito')
        && String(window.__macroxelLibroSanitarioModo || '').toUpperCase() === 'CONTROLADOS') {
      return { id: tabla.id, dbManaged: true, html: '', controles: [], pesada: true, filas: 0, scrollTop: tabla.scrollTop || 0, scrollLeft: tabla.scrollLeft || 0, libroSanitarioAislado: 'CONTROLADOS' };
    }
    if (!tablaTieneDatos(tabla) && !tabla.querySelector('input, select, textarea')) return null;
    const filas = tabla.tBodies?.[0]?.rows?.length || 0;
    const dbActiva = !!(TABLAS_SQLITE_LOCAL.has(tabla.id) && window.__macroxelSQLiteTablasActivas && window.__macroxelSQLiteTablasActivas[tabla.id]);
    if (dbActiva) {
      // Cuando SQLite local está activo, NO guardar 100,000 filas como HTML.
      // La tabla solo conserva encabezados/estado ligero y los datos viven en macroxel_local.sqlite.
      return { id: tabla.id, dbManaged: true, html: '', controles: [], pesada: true, filas, scrollTop: tabla.scrollTop || 0, scrollLeft: tabla.scrollLeft || 0 };
    }
    const pesada = filas > LIMITE_FILAS_TABLA_PESADA;
    // En tablas muy grandes no guardamos un arreglo adicional de cada control.
    // Los valores se sincronizan a atributos value/selected/checked en cada input/change.
    return { id: tabla.id, html: tabla.innerHTML, controles: pesada ? [] : snapshotControls(tabla), pesada, filas, scrollTop: tabla.scrollTop || 0, scrollLeft: tabla.scrollLeft || 0 };
  }

  function restaurarTabla(tabla, estado) {
    if (tabla?.id === 'tabla-entradas' && window.localStorage.getItem('macroxel:entradas:borrador_local_v1') !== null) return;
    if (!tabla || !estado) return;
    if (estado.dbManaged) {
      // No restaurar HTML pesado de tablas administradas por SQLite.
      // El renderer las carga por páginas desde la DB local.
      try { tabla.dataset.sqlitePendiente = '1'; } catch (_) {}
      return;
    }
    if (TABLAS_SQLITE_LOCAL.has(tabla.id) && typeof estado.html === 'string' && estado.html.length) {
      // Compatibilidad de migración: conservar la fotografía antigua sin parsear
      // miles de nodos en el login. iniciarSQLiteAltoVolumen la solicitará sólo
      // cuando la base nativa realmente no tenga registros de esa tabla.
      snapshotsSqliteLegacyPendientes.set(tabla.id, estado);
      try {
        tabla.dataset.sqliteLegacySnapshotPendiente = '1';
        tabla.dataset.sqlitePendiente = '1';
      } catch (_) {}
      return;
    }
    if (typeof estado.html !== 'string') return;
    try {
      tabla.innerHTML = estado.html;
      restaurarControls(tabla, estado.controles || []);
      tabla.scrollTop = estado.scrollTop || 0;
      tabla.scrollLeft = estado.scrollLeft || 0;
    } catch (error) { console.error('No se pudo restaurar tabla', tabla.id, error); }
  }

  window.macroxelRestaurarSnapshotSQLiteLegacy = function macroxelRestaurarSnapshotSQLiteLegacy(tablaId = '') {
    const id = String(tablaId || '').trim();
    const estado = snapshotsSqliteLegacyPendientes.get(id);
    const tabla = id ? document.getElementById(id) : null;
    if (!estado || !tabla || typeof estado.html !== 'string') return false;
    snapshotsSqliteLegacyPendientes.delete(id);
    try {
      tabla.innerHTML = estado.html;
      restaurarControls(tabla, estado.controles || []);
      tabla.scrollTop = estado.scrollTop || 0;
      tabla.scrollLeft = estado.scrollLeft || 0;
      delete tabla.dataset.sqliteLegacySnapshotPendiente;
      return true;
    } catch (error) {
      console.error('No se pudo materializar la fotografía SQLite legacy', id, error);
      return false;
    }
  };

  window.macroxelDescartarSnapshotSQLiteLegacy = function macroxelDescartarSnapshotSQLiteLegacy(tablaId = '') {
    const id = String(tablaId || '').trim();
    if (!id) return false;
    const existia = snapshotsSqliteLegacyPendientes.delete(id);
    const tabla = document.getElementById(id);
    if (tabla?.dataset) delete tabla.dataset.sqliteLegacySnapshotPendiente;
    return existia;
  };

  function snapshotDomState(motivo = '') {
    const base = ultimoDomStateCache && typeof ultimoDomStateCache === 'object' ? ultimoDomStateCache : {};
    const tablas = { ...(base.tablas || {}) };
    const guardarTodo = /^(manual|export|after-import)/i.test(String(motivo || ''));
    const idsTablas = (guardarTodo ? TABLAS_CRITICAS : TABLAS_CRITICAS.filter(id => tablasSucias.has(id)))
      .filter(id => !TABLAS_CON_FUENTE_CANONICA.has(id));

    TABLAS_CON_FUENTE_CANONICA.forEach(id => { delete tablas[id]; });
    idsTablas.forEach(id => {
      const tabla = document.getElementById(id);
      const snap = snapshotTabla(tabla);
      if (snap) tablas[id] = snap;
      else if (tablasSucias.has(id)) delete tablas[id];
    });

    const contenedores = { ...(base.contenedores || {}) };
    CONTENEDORES_CRITICOS.forEach(id => {
      const el = document.getElementById(id);
      if (el && el.innerHTML.trim()) contenedores[id] = { html: el.innerHTML, scrollTop: el.scrollTop || 0, scrollLeft: el.scrollLeft || 0 };
    });

    const controlesGlobales = [];
    try {
      document.querySelectorAll('input[id], select[id], textarea[id]').forEach(el => {
        if (el.type === 'file' || el.closest('table') || LOCAL_DEVICE_CONTROL_IDS.has(String(el.id || '')) || /^(login-password|login-usuario)$/i.test(el.id || '')) return;
        controlesGlobales.push({ id: el.id, tag: el.tagName, type: el.type || '', value: valorControl(el), disabled: !!el.disabled, readOnly: !!el.readOnly });
      });
    } catch (_) {}

    const estado = { version: 4, savedAt: new Date().toISOString(), tablas, contenedores, controlesGlobales, activeModule: document.querySelector('.module.active')?.id || '', scroll: { x: window.scrollX || 0, y: window.scrollY || 0 } };
    ultimoDomStateCache = estado;
    tablasSucias.clear();
    return estado;
  }


  function reactivarSistemaDespuesDeRestaurar() {
    // El arranque ya usa inicialización por módulo. Aquí sólo se refresca la
    // fuente mínima de usuarios y se marcan las tablas grandes como pendientes;
    // no se recorren tablas ni se instalan todos los módulos de golpe.
    try { if (typeof window.cargarUsuariosSistema === 'function') window.cargarUsuariosSistema(); } catch (_) {}
    ['tabla-inventario','tabla-kardex','tabla-baseglobal','tabla-antibioticos-historial','tabla-antibioticos-carrito','tabla-registros-sanitarios'].forEach(tablaId => {
      try { if (typeof window.marcarPaginacionPendiente === 'function') window.marcarPaginacionPendiente(tablaId); } catch (_) {}
    });
  }

  const cederRestauracionUI = () => new Promise(resolve => setTimeout(resolve, 0));
  let cargaDomDiferidaPromise = null;
  let domDiferidoAplicado = false;

  async function aplicarDomStateIncremental(estado) {
    if (!estado || typeof estado !== 'object' || domDiferidoAplicado) return false;
    ultimoDomStateCache = estado;
    restaurandoDom = true;
    try {
      const tablas = Object.entries(estado.tablas || {});
      for (let i = 0; i < tablas.length; i += 1) {
        const [id, dato] = tablas[i];
        if (!TABLAS_CON_FUENTE_CANONICA.has(id)) restaurarTabla(document.getElementById(id), dato);
        if (i % 2 === 1) await cederRestauracionUI();
      }

      const contenedores = Object.entries(estado.contenedores || {});
      for (let i = 0; i < contenedores.length; i += 1) {
        const [id, dato] = contenedores[i];
        const el = document.getElementById(id);
        if (el && dato && typeof dato.html === 'string' && !el.closest?.('.module.active')) {
          el.innerHTML = dato.html;
          el.scrollTop = dato.scrollTop || 0;
          el.scrollLeft = dato.scrollLeft || 0;
        }
        await cederRestauracionUI();
      }

      const controles = Array.isArray(estado.controlesGlobales) ? estado.controlesGlobales : [];
      for (let i = 0; i < controles.length; i += 40) {
        controles.slice(i, i + 40).forEach(item => {
          const el = item && item.id ? document.getElementById(item.id) : null;
          if (!el || el.type === 'file' || LOCAL_DEVICE_CONTROL_IDS.has(String(el.id || '')) || /^(login-password|login-usuario)$/i.test(el.id || '')) return;
          // No sobreescribir un control que el usuario ya esté editando.
          if (document.activeElement === el) return;
          if (['entrada-factura','entrada-monto-factura','entrada-proveedor'].includes(el.id) && window.localStorage.getItem('macroxel:entradas:borrador_local_v1') !== null) return;
          aplicarValorControl(el, item.value);
          try { el.disabled = !!item.disabled; } catch (_) {}
          try { el.readOnly = !!item.readOnly; } catch (_) {}
        });
        await cederRestauracionUI();
      }

      try { window.scrollTo(estado.scroll?.x || 0, estado.scroll?.y || 0); } catch (_) {}
      reactivarSistemaDespuesDeRestaurar();
      domDiferidoAplicado = true;
      document.dispatchEvent(new CustomEvent('macroxel-disk-state-restored', { detail: { ok: true, deferred: true } }));
      return true;
    } catch (error) {
      console.error('No se pudo restaurar el estado visual diferido de Macroxel:', error);
      return false;
    } finally {
      restaurandoDom = false;
    }
  }

  async function cargarDomStateDiferido() {
    if (domDiferidoAplicado) return { ok: true, cached: true };
    if (cargaDomDiferidaPromise) return cargaDomDiferidaPromise;
    cargaDomDiferidaPromise = (async () => {
      try {
        const respuesta = await ipcRenderer.invoke('macroxel-store-load-dom-state');
        if (!respuesta?.ok || !respuesta.domState) {
          domDiferidoAplicado = true;
          return respuesta || { ok: true, empty: true };
        }
        await aplicarDomStateIncremental(respuesta.domState);
        return { ok: true, restored: true };
      } catch (error) {
        return { ok: false, error: error.message };
      } finally {
        cargaDomDiferidaPromise = null;
      }
    })();
    return cargaDomDiferidaPromise;
  }
  window.macroxelCargarDomDiferido = cargarDomStateDiferido;

  function construirPayload(motivo, incluirDom = false) {
    const reason = String(motivo || 'auto');
    // Un cierre inesperado debe guardar SOLO cambios pendientes, no recorrer
    // todo localStorage (que puede contener catálogos históricos pesados).
    // Exportar conserva el DOM solicitado y solo guarda cambios pendientes para no
    // sustituir los datos compartidos de otras sesiones por una foto local.
    const reemplazoCompleto = /^(?:manual(?!-(?:beforeunload|pagehide)(?:-|$))|after-import)/i.test(reason);
    const data = reemplazoCompleto ? snapshotLocalStorage() : snapshotLocalStoragePatch();
    return {
      reason,
      data,
      dataMode: reemplazoCompleto ? 'replace' : 'patch',
      removedKeys: reemplazoCompleto ? [] : Array.from(localStorageRemovedKeys),
      clearData: reemplazoCompleto ? false : localStorageClearPending,
      clearRevision: localStorageClearRevision,
      domState: incluirDom && document.readyState !== 'loading' ? snapshotDomState(reason) : undefined,
      modo: incluirDom ? 'dom-incremental-alto-volumen' : 'localStorage-rapido'
    };
  }

  async function guardarAsync(motivo, incluirDom = false) {
    if (restaurandoLocal || restaurandoDom) return { ok: false, skipped: true };
    try {
      const payload = construirPayload(motivo, incluirDom);
      const hash = hashDatos(payload.data, payload.removedKeys, payload.clearData) + (incluirDom ? ':dom' : '');
      const tieneCambiosDatos = payload.dataMode === 'replace' || Object.keys(payload.data || {}).length > 0 || (payload.removedKeys || []).length > 0 || payload.clearData;
      if (!incluirDom && !tieneCambiosDatos && !/^manual|export|import/i.test(String(motivo || ''))) return { ok: true, skipped: true };
      if (!incluirDom && hash === ultimoHashDatos && !/^manual|export|import/i.test(String(motivo || ''))) return { ok: true, skipped: true };

      // No se considera guardado hasta que el proceso principal confirma la
      // escritura real. La versión anterior limpiaba las claves sucias apenas
      // enviaba un IPC diferido; un cierre inesperado dentro de esa ventana podía
      // dejar el archivo persistente un paso atrás aunque la interfaz ya mostrara
      // el dato nuevo.
      const respuesta = await ipcRenderer.invoke('macroxel-store-save-now', payload);
      if (!respuesta?.ok) return respuesta || { ok: false, error: 'NO SE PUDO CONFIRMAR EL GUARDADO EN DISCO.' };
      ultimoHashDatos = hash;
      limpiarSeguimientoLocalStorage(payload);
      saveFailureCount = 0;
      if (saveRetryTimer) { clearTimeout(saveRetryTimer); saveRetryTimer = null; }
      return respuesta;
    } catch (error) {
      console.error('No se pudo confirmar el guardado automático de Macroxel:', error);
      return { ok: false, error: error?.message || String(error) };
    }
  }

  function guardarDebounced(motivo, incluirDom = false, delay = 900) {
    if (restaurandoLocal || restaurandoDom) return;
    clearTimeout(incluirDom ? saveDomTimer : saveTimer);
    const setter = () => {
      guardarAsync(motivo || 'debounced', incluirDom).then(resultado => {
        if (resultado?.ok === false && !resultado?.skipped) {
          // Mantener las claves como pendientes y volver a intentar sin bloquear
          // la operación que originó el cambio.
          // Una unidad llena o un disco lento no debe originar decenas de
          // escrituras simultáneas. Conservar las claves sucias y reintentar
          // con espera creciente, sin declarar el guardado confirmado.
          if (!saveRetryTimer) {
            const espera = Math.min(60000, 2000 * Math.pow(2, Math.min(saveFailureCount, 5)));
            saveFailureCount += 1;
            saveRetryTimer = setTimeout(() => {
              saveRetryTimer = null;
              guardarDebounced(`reintento-${String(motivo || 'debounced')}`, incluirDom, 350);
            }, espera);
          }
        }
      }).catch(error => console.error('Error en guardado diferido Macroxel:', error));
    };
    if (incluirDom) saveDomTimer = setTimeout(() => { saveDomTimer = null; setter(); }, delay);
    else saveTimer = setTimeout(() => { saveTimer = null; setter(); }, delay);
  }

  function guardarSync(motivo, incluirDom = true) {
    if (restaurandoLocal || restaurandoDom) return { ok: false, skipped: true };
    try {
      const payload = construirPayload(motivo || 'sync', incluirDom);
      const respuesta = ipcRenderer.sendSync(CANAL_GUARDAR_SYNC, payload);
      if (respuesta?.ok) limpiarSeguimientoLocalStorage(payload);
      return respuesta;
    } catch (error) { return { ok: false, error: error.message }; }
  }

  function mostrarAvisoDisco(texto) {
    const ahora = Date.now();
    if (ahora - ultimoAviso < 800) return;
    ultimoAviso = ahora;
    try {
      let aviso = document.getElementById('macroxel-electron-disk-toast');
      if (!aviso) {
        aviso = document.createElement('div');
        aviso.id = 'macroxel-electron-disk-toast';
        aviso.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:999999;background:#07345c;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,.18);font:700 12px Arial;opacity:0;transform:translateY(8px);transition:.2s;max-width:380px;';
        document.documentElement.appendChild(aviso);
      }
      aviso.textContent = texto;
      requestAnimationFrame(() => { aviso.style.opacity = '1'; aviso.style.transform = 'translateY(0)'; });
      setTimeout(() => { aviso.style.opacity = '0'; aviso.style.transform = 'translateY(8px)'; }, 2200);
    } catch (_) {}
  }


  let progresoImportacionRespaldoActivo = false;

  async function mostrarProgresoImportacionRespaldo() {
    progresoImportacionRespaldoActivo = true;
    try {
      if (typeof window.iniciarProcesoPesado === 'function') {
        await window.iniciarProcesoPesado('IMPORTANDO RESPALDO COMPLETO', 'SELECCIONA EL ARCHIVO DE RESPALDO...', 100);
        return;
      }
    } catch (_) {}
    try {
      const overlay = document.getElementById('overlay-procesando');
      const titulo = document.getElementById('procesando-titulo');
      const texto = document.getElementById('procesando-texto');
      const subtexto = document.getElementById('procesando-subtexto');
      const barra = document.getElementById('procesando-barra-avance');
      const porcentaje = document.getElementById('procesando-porcentaje');
      if (titulo) titulo.textContent = 'IMPORTANDO RESPALDO COMPLETO';
      if (texto) texto.textContent = 'SELECCIONA EL ARCHIVO DE RESPALDO...';
      if (subtexto) subtexto.textContent = '0 DE 100 ETAPAS COMPLETADAS. NO CIERRES EL SISTEMA.';
      if (barra) barra.style.width = '0%';
      if (porcentaje) porcentaje.textContent = '0%';
      document.body.classList.add('procesando-bloqueado');
      overlay?.classList.add('activo');
      overlay?.setAttribute('aria-hidden', 'false');
    } catch (_) {}
  }

  function actualizarProgresoImportacionRespaldo(porcentaje = 0, texto = '') {
    if (!progresoImportacionRespaldoActivo) return;
    const valor = Math.max(0, Math.min(100, Number(porcentaje || 0)));
    try {
      if (typeof window.actualizarProcesando === 'function') {
        window.actualizarProcesando(valor, 100, texto || 'IMPORTANDO RESPALDO...');
        return;
      }
    } catch (_) {}
    try {
      const t = document.getElementById('procesando-texto');
      const sub = document.getElementById('procesando-subtexto');
      const barra = document.getElementById('procesando-barra-avance');
      const pct = document.getElementById('procesando-porcentaje');
      if (texto && t) t.textContent = texto;
      if (sub) sub.textContent = `${valor} DE 100 ETAPAS COMPLETADAS. NO CIERRES EL SISTEMA.`;
      if (barra) barra.style.width = `${valor}%`;
      if (pct) pct.textContent = `${valor}%`;
    } catch (_) {}
  }

  async function cerrarProgresoImportacionRespaldo() {
    if (!progresoImportacionRespaldoActivo) return;
    progresoImportacionRespaldoActivo = false;
    try {
      if (typeof window.cerrarProcesoPesado === 'function') {
        await window.cerrarProcesoPesado();
        return;
      }
    } catch (_) {}
    try {
      document.body.classList.remove('procesando-bloqueado');
      const overlay = document.getElementById('overlay-procesando');
      overlay?.classList.remove('activo');
      overlay?.setAttribute('aria-hidden', 'true');
    } catch (_) {}
  }

  function iniciarObservadoresDomLigeros() {
    if (domListo) return;
    domListo = true;
    try {
      // En operación normal se persisten datos estructurados (localStorage/SQLite),
      // nunca fotografías HTML completas. Serializar tablas grandes en cada cambio
      // podía bloquear el renderer durante segundos en equipos rezagados.
      TABLAS_CRITICAS.forEach(id => {
        const tbody = document.getElementById(id)?.tBodies?.[0];
        if (!tbody) return;
        const obs = new MutationObserver(() => {
          tablasSucias.add(id); // sólo para respaldo manual explícito
          guardarDebounced('tabla-cambio-local', false, 1800);
        });
        obs.observe(tbody, { childList: true, subtree: false });
        observers.push(obs);
      });
      document.addEventListener('change', (ev) => {
        if (ev.target?.closest?.('#shop-google')) return;
        sincronizarAtributoControl(ev.target);
        marcarTablaSuciaDesdeNodo(ev.target);
        guardarDebounced('change-local', false, 250);
      }, true);
      document.addEventListener('input', (ev) => {
        if (ev.target?.closest?.('#shop-google')) return;
        sincronizarAtributoControl(ev.target);
        marcarTablaSuciaDesdeNodo(ev.target);
        guardarDebounced('input-local', false, 650);
      }, true);
    } catch (_) {}
  }

  const esVentanaSecundariaArranque = (() => {
    try { return ipcRenderer.sendSync('macroxel-session-context-sync')?.slot === 2; }
    catch (_) { return false; }
  })();
  try {
    // Si Chromium ya conserva estado local, el proceso principal puede omitir la
    // lectura síncrona del archivo histórico grande y devolver sólo la caché
    // compacta. Esto libera el login incluso en equipos de CPU/disco modestos.
    let hasBrowserState = false;
    try { hasBrowserState = window.localStorage.length > 0; } catch (_) {}
    const respuesta = ipcRenderer.sendSync(CANAL_CARGA, { hasBrowserState });
    estadoInicial = respuesta || null;
    if (respuesta && respuesta.paths) rutasDisco = respuesta.paths;
    if (!esVentanaSecundariaArranque && respuesta && respuesta.ok && respuesta.data && Object.keys(respuesta.data).length) aplicarDatosLocalStorage(respuesta.data);
  } catch (_) {}

  // Primera ejecución después de actualizar una instalación antigua: Chromium
  // ya tiene la configuración útil, pero en disco puede quedar un espejo legacy
  // de 40-60 MB. Reemplazamos ese espejo en segundo plano con una fotografía
  // compacta ANTES de que el primer cambio normal intente leer el archivo viejo.
  // El IPC es asíncrono y no retrasa el login.
  // La segunda ventana lee el mismo localStorage de Chromium. Nunca debe
  // reconstruir/reemplazar la copia completa que está guardando la primera.
  if (!esVentanaSecundariaArranque && ['browser-localstorage', 'fast-cache', 'compatibility-fallback'].includes(String(estadoInicial?.source || ''))) {
    try {
      const datosCompactos = snapshotLocalStorage();
      ipcRenderer.invoke('macroxel-store-save-now', {
        reason: 'bootstrap-inicio-rapido',
        dataMode: 'replace',
        data: datosCompactos,
        removedKeys: [],
        clearData: false,
        bootstrapFast: true,
        domState: undefined,
        modo: 'bootstrap-localstorage-compacto'
      }).then(resultado => {
        if (resultado?.ok) ultimoHashDatos = hashDatos(datosCompactos, [], false);
      }).catch(() => {});
    } catch (_) {}
  }

  try {
    const setItemOriginal = Storage.prototype.setItem;
    const getItemOriginal = Storage.prototype.getItem;
    const removeItemOriginal = Storage.prototype.removeItem;
    const clearOriginal = Storage.prototype.clear;
    Storage.prototype.setItem = function macroxelSetItem(clave, valor) {
      // No reiniciar el autoguardado cuando la configuración no ha cambiado.
      // Se ejecuta setItem igualmente para conservar validación y errores nativos.
      let sameValue = false;
      if (typeof clave === 'string' && typeof valor === 'string' && typeof getItemOriginal === 'function') {
        try { sameValue = getItemOriginal.call(this, clave) === valor; } catch (_) {}
      }
      const resultado = setItemOriginal.apply(this, arguments);
      if (sameValue) return resultado;
      if (this === window.localStorage && !restaurandoLocal) {
        const key = String(clave);
        // Datos heredados y configuración local de la PC no pertenecen al
        // espejo persistido: no programar guardados que siempre serían vacíos.
        if (FAST_STARTUP_LEGACY_KEYS.has(key) || LOCAL_DEVICE_STORAGE_KEYS.has(key)) return resultado;
        localStorageDirtyKeys.add(key);
        localStorageRemovedKeys.delete(key);
        guardarDebounced(`set:${key}`, false, 900);
      }
      return resultado;
    };
    Storage.prototype.removeItem = function macroxelRemoveItem(clave) {
      const resultado = removeItemOriginal.apply(this, arguments);
      if (this === window.localStorage && !restaurandoLocal) {
        const key = String(clave);
        if (FAST_STARTUP_LEGACY_KEYS.has(key) || LOCAL_DEVICE_STORAGE_KEYS.has(key)) return resultado;
        localStorageDirtyKeys.delete(key);
        localStorageRemovedKeys.add(key);
        guardarDebounced(`remove:${key}`, false, 900);
      }
      return resultado;
    };
    Storage.prototype.clear = function macroxelClear() {
      const resultado = clearOriginal.apply(this, arguments);
      if (this === window.localStorage && !restaurandoLocal) {
        localStorageDirtyKeys.clear();
        localStorageRemovedKeys.clear();
        localStorageClearPending = true;
        localStorageClearRevision += 1;
        guardarDebounced('clear', false, 300);
      }
      return resultado;
    };
  } catch (_) {}

  function iniciar() {
    // Arranque determinista: sólo localStorage ligero. El estado HTML histórico no
    // se lee ni se aplica automáticamente; es una ruta de compatibilidad reservada
    // para una restauración explícita de respaldo. Esto elimina JSON.parse e
    // innerHTML masivos pocos segundos después de abrir la aplicación.
    window.__macroxelPersistenceRestored = true;
    document.dispatchEvent(new CustomEvent('macroxel-persistence-ready', { detail: { ok: true, fast: true, deferredDomState: false } }));
    setTimeout(iniciarObservadoresDomLigeros, 1200);
    try {
      if (window.localStorage.getItem('macroxel_restore_dom_once') === '1' || window.__mxWebHasDomSnapshot === true) {
        window.localStorage.removeItem('macroxel_restore_dom_once');
        const restaurarUnaVez = () => cargarDomStateDiferido().catch(() => {});
        if (typeof requestIdleCallback === 'function') requestIdleCallback(restaurarUnaVez, { timeout: 8000 });
        else setTimeout(restaurarUnaVez, 5000);
      }
    } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true });
  else iniciar();

  window.addEventListener('beforeunload', () => {
    // Si el proceso principal ya confirmó estado + SQLite, no repetir un guardado
    // síncrono pesado durante destroy(). El fallback se conserva para cierres no coordinados.
    if (window.__macroxelCierreConfirmado === true) return;
    // El cierre coordinado ya confirmó SQLite y localStorage. En caída de
    // renderer solo forzamos el parche que todavía no llegó a disco.
    if (localStorageDirtyKeys.size || localStorageRemovedKeys.size || localStorageClearPending)
      guardarSync('manual-beforeunload-datos', false);
  });
  window.addEventListener('pagehide', () => {
    if (window.__macroxelCierreConfirmado === true) return;
    // beforeunload pudo confirmar los mismos cambios: no repetir escritura.
    // Si el primer intento falló, las claves permanecen sucias y se reintenta.
    if (localStorageDirtyKeys.size || localStorageRemovedKeys.size || localStorageClearPending)
      guardarSync('manual-pagehide-datos', false);
  });
  window.addEventListener('blur', () => guardarDebounced('blur-local', false, 1200));
  setInterval(() => { guardarAsync('interval-5min', false).catch(error => console.error('Error en guardado periódico:', error)); }, 5 * 60 * 1000);

  window.macroxelElectron = {
    async guardarAhora() {
      try {
        const payload = construirPayload('manual', true);
        const r = await ipcRenderer.invoke('macroxel-store-save-now', payload);
        if (r?.ok) limpiarSeguimientoLocalStorage(payload);
        mostrarAvisoDisco(r && r.ok ? 'Información guardada en disco.' : 'No se pudo guardar en disco.');
        return r;
      } catch (error) { return { ok: false, error: error.message }; }
    },
    guardarSilencioso() { guardarDebounced('manual-silencioso-rapido', false, 300); return { ok: true, queued: true, modo: 'localStorage-rapido' }; },
    guardarClaveCriticaAhora(clave, motivo = 'dato-critico') {
      const key = String(clave || '').trim();
      if (!key) return Promise.resolve({ ok:false, error:'Clave vacía.' });
      const actual = guardadosClavesCriticas.get(key);
      if (actual) { actual.pendiente = true; return actual.promise; }
      const trabajo = { pendiente: true, promise: null };
      guardadosClavesCriticas.set(key, trabajo);
      trabajo.promise = (async () => {
        let respuesta = { ok:true };
        while (trabajo.pendiente) {
          trabajo.pendiente = false;
          const valor = window.localStorage.getItem(key);
          const payload = { reason:`critico-async-${String(motivo || 'dato')}`, dataMode:'patch',
            data:valor === null ? {} : { [key]:valor }, removedKeys:valor === null ? [key] : [], clearData:false };
          respuesta = await ipcRenderer.invoke('macroxel-store-save-now', payload);
          if (!respuesta?.ok) { guardarDebounced('reintento-clave-critica', false, 300); return respuesta || { ok:false }; }
          limpiarSeguimientoLocalStorage(payload);
          if (window.localStorage.getItem(key) !== valor) trabajo.pendiente = true;
        }
        return respuesta;
      })().catch(error => ({ ok:false, error:error.message })).finally(() => guardadosClavesCriticas.delete(key));
      return trabajo.promise;
    },
    guardarClaveCriticaSync(clave, motivo = 'dato-critico') {
      const key = String(clave || '').trim();
      if (!key) return { ok:false, error:'Clave vacía.' };
      try {
        const valor = window.localStorage.getItem(key);
        const payload = {
          reason: `critico-${String(motivo || 'dato')}`,
          dataMode: 'patch',
          data: valor === null ? {} : { [key]: valor },
          removedKeys: valor === null ? [key] : [],
          clearData: false,
          modo: 'clave-critica-sync'
        };
        const respuesta = ipcRenderer.sendSync(CANAL_GUARDAR_SYNC, payload) || { ok:false };
        if (!respuesta.ok) return respuesta;
        const verificacion = ipcRenderer.sendSync(CANAL_CARGA, { hasBrowserState: true }) || {};
        const guardado = verificacion?.data?.[key];
        const coincide = valor === null ? guardado === undefined : String(guardado) === String(valor);
        return { ...respuesta, verified: coincide, key };
      } catch (error) { return { ok:false, verified:false, key, error:error.message }; }
    },
    guardarTodoSync(motivo = 'estado-completo') {
      return guardarSync(`manual-sync-${String(motivo || 'estado-completo')}`, false);
    },
    guardarTodoPronto(motivo = 'estado-completo') {
      guardarDebounced(`datos-${String(motivo || 'estado-completo')}`, false, 350);
      return { ok:true, queued:true };
    },
    async guardarOperacion(motivo = 'operacion') {
      try {
        // Guardado inmediato solo de estado/localStorage. Se usa entre el commit
        // SQLite y la finalización de una operación crítica (por ejemplo Monedero).
        const payload = construirPayload(`manual-operacion-${String(motivo || 'operacion')}`, false);
        const r = await ipcRenderer.invoke('macroxel-store-save-now', payload);
        if (r?.ok) {
          limpiarSeguimientoLocalStorage(payload);
          try { window.programarPublicacionEspejoWebPrincipal?.(`OPERACION_${String(motivo || 'LOCAL').toUpperCase()}`, { inmediato:true }); } catch (_) {}
        }
        return r;
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async prepararCierre(estricto = false) {
      try {
        // Si hay una operación crítica activa, no competir con su transacción.
        // Es preferible informar de inmediato que esperar hasta agotar un timeout.
        if (window.__macroxelConfirmacionEnCurso === '1') {
          return { ok: false, busy: true, error: 'HAY UNA OPERACIÓN EN PROCESO. TERMINA LA VENTA, ENTRADA O SALIDA ANTES DE CERRAR.' };
        }

        // Materializa únicamente ediciones que siguen en debounce. Esta función ya
        // espera sus upserts concretos; NO espera toda la base ni hace checkpoint.
        // El proceso principal realizará una sola espera global después.
        if (window.__macroxelSqliteConfigReady === true && typeof window.macroxelConfirmarEdicionesSQLitePendientes === 'function') {
          const pendientes = await window.macroxelConfirmarEdicionesSQLitePendientes();
          if (pendientes && pendientes.ok === false) throw new Error(pendientes.error || 'NO SE PUDIERON CONFIRMAR LAS EDICIONES PENDIENTES.');
        }

        if (estricto) {
          const resultados = await Promise.all(Array.from(guardadosClavesCriticas.values(), trabajo => trabajo.promise));
          if (resultados.some(r => !r?.ok)) throw new Error('No se confirmó el guardado de datos críticos.');
        }

        // Guardado ligero de cierre: solo escribe localStorage si realmente cambió.
        // Antes se forzaba un guardado completo aun sin cambios y eso podía leer y
        // reescribir el antiguo snapshot DOM de varios MB.
        const payload = construirPayload('before-close-fast', false);
        const tieneCambios = payload.dataMode === 'replace'
          || Object.keys(payload.data || {}).length > 0
          || (payload.removedKeys || []).length > 0
          || payload.clearData;
        if (!tieneCambios && !estricto) {
          return { ok: true, skipped: true, sqlitePendingRowsConfirmed: true, sqliteFlushDelegated: true };
        }
        const r = await ipcRenderer.invoke('macroxel-store-save-now', payload);
        if (!r?.ok) return r || { ok: false, error: 'NO SE PUDO GUARDAR EL ESTADO LOCAL ANTES DE CERRAR.' };
        limpiarSeguimientoLocalStorage(payload);
        return { ...r, sqlitePendingRowsConfirmed: true, sqliteFlushDelegated: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    actualizarTitulo(nombreFarmacia) { try { ipcRenderer.send(CANAL_TITULO, String(nombreFarmacia || '').trim()); } catch (_) {} },
    rutas() { return rutasDisco; },
    estadoInicial() { return estadoInicial; },
    async abrirCarpetaDatos() { return ipcRenderer.invoke('macroxel-open-data-folder'); },
    async abrirCarpetaDocumentos(pharmacyName = '') { return ipcRenderer.invoke('macroxel-open-documents-folder', { pharmacyName: String(pharmacyName || '') }); },
    async appInfo() { return ipcRenderer.invoke('macroxel-app-info'); },
    appInfoSync() { try { return ipcRenderer.sendSync('macroxel-app-info-sync'); } catch (error) { return { ok:false, version:'', error:error.message }; } },
    async identidadEquipo() { return ipcRenderer.invoke('macroxel-device-identity'); },
    identidadEquipoSync() { try { return ipcRenderer.sendSync('macroxel-device-identity-sync'); } catch (error) { return { ok:false, id:'', hardwareBound:false, bindingValid:false, error:error.message }; } },
    clasificarUrlFirebaseSync(baseUrl = '') { try { return ipcRenderer.sendSync('macroxel-firebase-url-classify-sync', { baseUrl:String(baseUrl || '').trim() }); } catch (error) { return { ok:false, reservedLicense:false, error:error.message }; } },
    cargarConexionesCifradasSync() { try { return ipcRenderer.sendSync('macroxel-connections-load-sync'); } catch (error) { return { ok:false, error:error.message }; } },
    guardarConexionCifradaSync(type = '', value = '') { try { return ipcRenderer.sendSync('macroxel-connections-save-sync', { type:String(type || ''), value:String(value || '') }); } catch (error) { return { ok:false, error:error.message }; } },
    borrarConexionCifradaSync(type = '') { try { return ipcRenderer.sendSync('macroxel-connections-clear-sync', { type:String(type || '') }); } catch (error) { return { ok:false, error:error.message }; } },
    async firebaseRequest(payload = {}) { return ipcRenderer.invoke('macroxel-firebase-request', payload || {}); },
    async bootstrapLicencia(payload = {}) { return ipcRenderer.invoke('macroxel-license-bootstrap', payload || {}); },
    async guardarAccesoFirebase(payload = {}) { return ipcRenderer.invoke('macroxel-firebase-auth-save', payload || {}); },
    async estadoAccesoFirebase() { return ipcRenderer.invoke('macroxel-firebase-auth-status'); },
    async borrarAccesoFirebase() { return ipcRenderer.invoke('macroxel-firebase-auth-clear'); },
    async validarLicenciaOffline(deviceId = '') { return ipcRenderer.invoke('macroxel-license-offline-check', { deviceId:String(deviceId || '').trim().toUpperCase() }); },
    async limpiarLicenciaOffline() { return ipcRenderer.invoke('macroxel-license-offline-clear'); },
    async auditarSeguridadFirebase(baseUrl = '') { return ipcRenderer.invoke('macroxel-firebase-security-audit', { baseUrl:String(baseUrl || '') }); },
    async configurarEspejoFirebase(payload = {}) { return ipcRenderer.invoke('macroxel-mirror-configure', payload || {}); },
    async sincronizarEspejoFirebase() { return ipcRenderer.invoke('macroxel-mirror-sync-now'); },
    async estadoEspejoFirebase() { return ipcRenderer.invoke('macroxel-mirror-status'); },
    async cajaCompartidaFirebase(payload = {}) { return ipcRenderer.invoke('macroxel-mirror-cash-session', payload || {}); },
    async resetearEspejoFirebase(payload = {}) { return ipcRenderer.invoke('macroxel-mirror-reset-shared', payload || {}); },
    async actualizarMenuSesion(payload = {}) { return ipcRenderer.invoke('macroxel-menu-session', payload || {}); },
    async contextoSesionParalela() { return ipcRenderer.invoke('macroxel-session-context'); },
    async reclamarSesionParalela(username = '', role = '', modulos = '') { return ipcRenderer.invoke('macroxel-session-claim', {username:String(username || ''),role:String(role || ''),modulos:String(modulos || '')}); },
    async liberarSesionParalela() { return ipcRenderer.invoke('macroxel-session-release'); },
    async finalizarSesionParalela(reason = 'cierre-sesion') { return ipcRenderer.invoke('macroxel-session-finish', {reason:String(reason || 'cierre-sesion')}); },
    async abrirOtroUsuario() { return ipcRenderer.invoke('macroxel-session-open-window'); },
    async reservarFolioLocal(prefix = '', localMax = 0) { return ipcRenderer.invoke('macroxel-session-reserve-local-folio', {prefix:String(prefix || ''),localMax:Math.max(0,Number(localMax || 0)||0)}); },
    async observarFolioCompartido(prefix = '', number = 0) { return ipcRenderer.invoke('macroxel-session-observe-folio', {prefix:String(prefix || ''),number:Number(number || 0)}); },
    async reservarFolioEspejo(prefix = '', localMax = 0) { return ipcRenderer.invoke('macroxel-mirror-reserve-folio', { prefix:String(prefix || '').trim().toUpperCase(), localMax:Math.max(0, Number(localMax || 0) || 0) }); },
    async imprimirHtml(html, opciones = {}) { return ipcRenderer.invoke('macroxel-print-html', { ...(opciones || {}), html: String(html || '') }); },
    async listarImpresoras(opciones = {}) { return ipcRenderer.invoke('macroxel-printer-list', opciones || {}); },
    async probarImpresora(deviceName = '') { return ipcRenderer.invoke('macroxel-printer-test', { deviceName: String(deviceName || '').trim() }); },
    async guardarPdfHtml(html, opciones = {}) { return ipcRenderer.invoke('macroxel-save-html-pdf', { ...(opciones || {}), html: String(html || '') }); },
    async guardarWordHtml(html, opciones = {}) { return ipcRenderer.invoke('macroxel-save-word-html', { ...(opciones || {}), html: String(html || '') }); },
    async exportarRespaldo() {
      const payload = construirPayload('export', true);
      const r = await ipcRenderer.invoke('macroxel-store-export', payload);
      if (r && r.ok) {
        limpiarSeguimientoLocalStorage(payload);
        mostrarAvisoDisco(`Respaldo completo verificado: ${Number(r?.summary?.components || 0)} componentes guardados.`);
      } else if (r && !r.canceled) {
        mostrarAvisoDisco(`No se pudo exportar el respaldo: ${r.error || 'error desconocido'}`);
      }
      return r;
    },
    async importarRespaldo() {
      await mostrarProgresoImportacionRespaldo();
      actualizarProgresoImportacionRespaldo(1, 'ABRIENDO SELECTOR DE RESPALDO...');
      let r = null;
      try {
        r = await ipcRenderer.invoke('macroxel-store-import');
        if (r?.canceled) {
          await cerrarProgresoImportacionRespaldo();
          mostrarAvisoDisco('Importación cancelada.');
          return r;
        }
        if (!r?.ok) {
          actualizarProgresoImportacionRespaldo(100, 'NO SE PUDO IMPORTAR EL RESPALDO.');
          await new Promise(resolve => setTimeout(resolve, 350));
          await cerrarProgresoImportacionRespaldo();
          const mensaje = r?.error || 'Error desconocido al importar el respaldo.';
          mostrarAvisoDisco(`No se pudo importar: ${mensaje}`);
          try { window.alert(`NO SE PUDO IMPORTAR EL RESPALDO.

${mensaje}`); } catch (_) {}
          return r;
        }

        reemplazarDatosLocalStorage(r.data || {});
        if (r.domState) { try { window.localStorage.setItem('macroxel_restore_dom_once', '1'); } catch (_) {} }
        actualizarProgresoImportacionRespaldo(100, 'RESPALDO RESTAURADO. RECARGANDO EL SISTEMA...');
        mostrarAvisoDisco(r.fullBackup ? 'Respaldo completo verificado y restaurado.' : 'Respaldo anterior importado.');
        if (r.warning) {
          try { window.alert(r.warning); } catch (_) {}
        }
        setTimeout(() => window.location.reload(), 900);
        return r;
      } catch (error) {
        actualizarProgresoImportacionRespaldo(100, 'ERROR AL IMPORTAR EL RESPALDO.');
        await new Promise(resolve => setTimeout(resolve, 350));
        await cerrarProgresoImportacionRespaldo();
        mostrarAvisoDisco(`No se pudo importar: ${error.message}`);
        try { window.alert(`NO SE PUDO IMPORTAR EL RESPALDO.

${error.message}`); } catch (_) {}
        return { ok: false, error: error.message };
      }
    }
  };


  window.macroxelCatalogos = {
    async cargar() {
      try { return await ipcRenderer.invoke('macroxel-catalogos-load'); }
      catch (error) { return { ok: false, error: error.message, medicos: [], proveedores: [] }; }
    },
    async guardar(payload = {}) {
      try { return await ipcRenderer.invoke('macroxel-catalogos-save', payload || {}); }
      catch (error) { return { ok: false, error: error.message }; }
    },
    async resetTotal(payload = {}) {
      try { return await ipcRenderer.invoke('macroxel-catalogos-reset-total', payload || {}); }
      catch (error) { return { ok: false, error: error.message }; }
    }
  };
  window.macroxelElectron.catalogos = window.macroxelCatalogos;


  window.macroxelLocalDB = {
    async status() { return ipcRenderer.invoke('macroxel-db-status'); },
    async awaitIdle(tableId = 'operativo') { return ipcRenderer.invoke('macroxel-db-await-idle', { tableId: String(tableId || 'operativo') }); },
    statusSync() { try { return ipcRenderer.sendSync('macroxel-db-status-sync'); } catch (error) { return { ok:false, error:error.message }; } },
    async importRows(payload) { return ipcRenderer.invoke('macroxel-db-import-rows', payload || {}); },
    async upsertRows(payload) { return ipcRenderer.invoke('macroxel-db-upsert-rows', payload || {}); },
    async commitOperation(payload) { return ipcRenderer.invoke('macroxel-db-commit-operation', payload || {}); },
    async finalizeOperation(token) { return ipcRenderer.invoke('macroxel-db-finalize-operation', { token: String(token || '') }); },
    async rollbackOperation(token) { return ipcRenderer.invoke('macroxel-db-rollback-operation', { token: String(token || '') }); },
    async baseGlobalUpsertUnique(payload) { return ipcRenderer.invoke('macroxel-db-baseglobal-upsert-unique', payload || {}); },
    async query(payload) { return ipcRenderer.invoke('macroxel-db-query', payload || {}); },
    async kardexRows(payload) { return ipcRenderer.invoke('macroxel-db-kardex-rows', payload || {}); },
    async rowsByDataset(payload) { return ipcRenderer.invoke('macroxel-db-rows-by-dataset', payload || {}); },
    async inventoryResupplyZeroProducts(payload) { return ipcRenderer.invoke('macroxel-db-inventory-resupply-zero-products', payload || {}); },
    async profitabilitySnapshot(payload) { return ipcRenderer.invoke('macroxel-db-profitability-snapshot', payload || {}); },
    async profitabilitySettings(payload) { return ipcRenderer.invoke('macroxel-db-profitability-settings', payload || {}); },
    async profitabilityPolicySave(payload) { return ipcRenderer.invoke('macroxel-db-profitability-policy-save', payload || {}); },
    async profitabilityOrderQtySave(payload) { return ipcRenderer.invoke('macroxel-db-profitability-order-qty-save', payload || {}); },
    async profitabilityExcludeProduct(payload) { return ipcRenderer.invoke('macroxel-db-profitability-exclude-product', payload || {}); },
    async profitabilityPriceHistory(payload) { return ipcRenderer.invoke('macroxel-db-profitability-price-history', payload || {}); },
    async profitabilitySupplierComparison(payload) { return ipcRenderer.invoke('macroxel-db-profitability-supplier-comparison', payload || {}); },
    async profitabilityRegisterEntry(payload) { return ipcRenderer.invoke('macroxel-db-profitability-register-entry', payload || {}); },
    async purchaseOrdersCreate(payload) { return ipcRenderer.invoke('macroxel-db-purchase-orders-create', payload || {}); },
    async purchaseOrdersList(payload) { return ipcRenderer.invoke('macroxel-db-purchase-orders-list', payload || {}); },
    async purchaseOrderDetail(payload) { return ipcRenderer.invoke('macroxel-db-purchase-order-detail', payload || {}); },
    async purchaseOrderUpdate(payload) { return ipcRenderer.invoke('macroxel-db-purchase-order-update', payload || {}); },
    async purchaseOrderDelete(payload) { return ipcRenderer.invoke('macroxel-db-purchase-order-delete', payload || {}); },
    async purchaseOrderStatus(payload) { return ipcRenderer.invoke('macroxel-db-purchase-order-status', payload || {}); },
    async stockCountDepartments() { return ipcRenderer.invoke('macroxel-db-stock-count-departments'); },
    async stockCountStart(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-start', payload || {}); },
    async stockCountList(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-list', payload || {}); },
    async stockCountLines(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-lines', payload || {}); },
    async stockCountUpdateLine(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-update-line', payload || {}); },
    async stockCountScan(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-scan', payload || {}); },
    async stockCountCancel(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-cancel', payload || {}); },
    async stockCountRepair(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-repair', payload || {}); },
    async stockCountFinalize(payload) { return ipcRenderer.invoke('macroxel-db-stock-count-finalize', payload || {}); },
    async dashboardInventoryStats(payload) { return ipcRenderer.invoke('macroxel-db-dashboard-inventory-stats', payload || {}); },
    async salesTrends(payload) { return ipcRenderer.invoke('macroxel-db-sales-trends', payload || {}); },
    async maintainInventoryZero(payload) { return ipcRenderer.invoke('macroxel-db-maintain-inventory-zero', payload || {}); },
    async maxFolios() { return ipcRenderer.invoke('macroxel-db-max-folios'); },
    async sortTable(tableId, mode = 'inventario-alpha', flushNow = true) { return ipcRenderer.invoke('macroxel-db-sort-table', { tableId, mode, flushNow }); },
    querySync(payload) { try { return ipcRenderer.sendSync('macroxel-db-query-sync', payload || {}); } catch (error) { return { ok:false, rows:[], total:0, error:error.message }; } },
    kardexRowsSync(payload) { try { return ipcRenderer.sendSync('macroxel-db-kardex-rows-sync', payload || {}); } catch (error) { return { ok:false, rows:[], total:0, error:error.message }; } },
    maxFoliosSync() { try { return ipcRenderer.sendSync('macroxel-db-max-folios-sync'); } catch (error) { return { ok:false, folios:{VE:0,EN:0,SA:0,CV:0,CL:0}, error:error.message }; } },
    distinctColumnSync(payload) { try { return ipcRenderer.sendSync('macroxel-db-distinct-column-sync', payload || {}); } catch (error) { return { ok:false, values:[], error:error.message }; } },
    async clearTable(tableId, flushNow = true) { return ipcRenderer.invoke('macroxel-db-clear-table', { tableId, flushNow }); },
    async clearTables(tableIds, flushNow = true) { return ipcRenderer.invoke('macroxel-db-clear-tables', { tableIds: Array.isArray(tableIds) ? tableIds : [], flushNow }); },
    async deleteRows(tableId, keys, flushNow = true) { return ipcRenderer.invoke('macroxel-db-delete-rows', { tableId, keys, flushNow }); },
    async flush(tableId = '*') { return ipcRenderer.invoke('macroxel-db-flush', { tableId: String(tableId || '*') }); }
  };
  window.macroxelElectron.db = window.macroxelLocalDB;

  window.guardarEstadoElectronDebounced = function guardarEstadoElectronDebouncedMacroxel() {
    guardarDebounced('manual-debounced-rapido', false, 900);
    guardarDebounced('manual-debounced-dom-ligero', true, 15000);
    try { window.programarPublicacionEspejoWebPrincipal?.('CAMBIO_OPERATIVO_LOCAL', { inmediato:false }); } catch (_) {}
  };
  window.guardarEstadoElectronAhora = function guardarEstadoElectronAhoraMacroxel() {
    guardarAsync('manual-forzado-rapido', false);
    try { window.programarPublicacionEspejoWebPrincipal?.('CAMBIO_OPERATIVO_LOCAL_FORZADO', { inmediato:true }); } catch (_) {}
    return { ok: true, queued: true };
  };

  ipcRenderer.on('macroxel-store-import-progress', (_event, detalle = {}) => {
    actualizarProgresoImportacionRespaldo(detalle.porcentaje || 0, detalle.texto || 'IMPORTANDO RESPALDO...');
  });

  ipcRenderer.on('macroxel-mirror-status', (_event, detalle = {}) => {
    try { window.dispatchEvent(new CustomEvent('macroxel-mirror-status', { detail: detalle || {} })); } catch (_) {}
  });

  ipcRenderer.on('macroxel-mirror-store-patch', (_event, patch = {}) => {
    restaurandoLocal = true;
    try {
      Object.entries(patch?.data || {}).forEach(([clave, valor]) => {
        if (valor !== undefined && valor !== null) window.localStorage.setItem(String(clave), String(valor));
      });
      (Array.isArray(patch?.removedKeys) ? patch.removedKeys : []).forEach(clave => window.localStorage.removeItem(String(clave)));
      localStorageDirtyKeys.clear();
      localStorageRemovedKeys.clear();
      localStorageClearPending = false;
    } finally { restaurandoLocal = false; }
    try { window.dispatchEvent(new CustomEvent('macroxel-mirror-store-applied', { detail: patch || {} })); } catch (_) {}
  });

  ipcRenderer.on('macroxel-session-data-changed', (_event, detalle = {}) => {
    try { window.dispatchEvent(new CustomEvent('macroxel-session-data-changed', {detail: detalle || {}})); } catch (_) {}
  });

  ipcRenderer.on('macroxel-mirror-data-changed', (_event, detalle = {}) => {
    try { window.dispatchEvent(new CustomEvent('macroxel-mirror-data-changed', { detail: detalle || {} })); } catch (_) {}
  });

  ipcRenderer.on('macroxel-web-message-received', (_event, detalle = {}) => {
    const payload = detalle && typeof detalle === 'object' ? detalle : {};
    try {
      if (window.__macroxelWebMessageUiReady === true) {
        window.dispatchEvent(new CustomEvent('macroxel-web-message-received', { detail: payload }));
      } else {
        const pendientes = Array.isArray(window.__macroxelWebMessagesPendientes) ? window.__macroxelWebMessagesPendientes : [];
        pendientes.push(payload);
        window.__macroxelWebMessagesPendientes = pendientes.slice(-100);
      }
    } catch (_) {}
  });

  ipcRenderer.on('macroxel-mirror-bootstrap-applied', (_event, detalle = {}) => {
    // La carga dirigida ya actualiza SQLite y localStorage mediante sus eventos.
    // No se recarga Electron: recargar durante el login podía destruir/recrear el
    // bridge de preload y dejar el mensaje "puente seguro no disponible".
    try { window.dispatchEvent(new CustomEvent('macroxel-mirror-bootstrap-applied', { detail: detalle || {} })); } catch (_) {}
  });

  ipcRenderer.on('macroxel-mirror-shared-reset', (_event, detalle = {}) => {
    try { window.dispatchEvent(new CustomEvent('macroxel-mirror-shared-reset', { detail: detalle || {} })); } catch (_) {}
  });

  ipcRenderer.on('macroxel-menu-save-now', () => window.macroxelElectron.guardarAhora());
  ipcRenderer.on('macroxel-before-close', () => { window.macroxelElectron.prepararCierre().catch(() => {}); });
  ipcRenderer.on('macroxel-menu-export-backup', () => window.macroxelElectron.exportarRespaldo());
  ipcRenderer.on('macroxel-menu-import-backup', () => window.macroxelElectron.importarRespaldo());
})();
