'use strict';

(function iniciarMacroxelAwareCore(globalScope, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.MacroxelAwareCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function crearMacroxelAwareCore() {
  const TOKENS_IGNORADOS = new Set([
    'DE','DEL','LA','LAS','LOS','EL','PARA','EN','POR','VIA','USO',
    'INY','INJ','INYECTABLE','INYECCION','SOL','SOLUCION','SUSP','SUSPENSION',
    'TAB','TABLETA','TABLETAS','CAP','CAPS','CAPSULA','CAPSULAS','CREMA','GEL',
    'UNGUENTO','POMADA','JARABE','GOTAS','AMPOLLETA','AMPOLLETAS','AMPULA',
    'AMPULAS','FRASCO','FCO','ENVASE','CAJA','SOBRE','SOBRES','VIAL','VIALES',
    'IM','OFTALMICA','OFTALMICO','TOPICA','TOPICO','VAGINAL','DERMICA',
    'DERMICO','PEDIATRICA','PEDIATRICO','INFANTIL','ADULTO','ADULTOS',
    'G','MG','MCG','UG','ML','L','UI','IU','PORCIENTO','DOSIS',
    'SODICO','SODICA','SODIO','POTASICO','POTASICA','POTASIO','CLORHIDRATO','HIDROCLORURO',
    'FOSFATO','SULFATO','NITRATO','ACETATO','MALEATO','MESILATO','BESILATO',
    'TARTRATO','CITRATO','HIDRATO','HIDRATADA','HIDRATADO','ANHIDRO',
    'ANHIDRA','MONOHIDRATO','MONOHIDRATADA','DIHIDRATO','DIHIDRATADA',
    'TRIHIDRATO','TRIHIDRATADA','BASE'
  ]);

  const TOKENS_UNIDAD = new Set([
    'G','MG','MCG','UG','ML','L','UI','IU','MEQ','MMOL','MOL','PORCIENTO'
  ]);

  const TOKENS_UNA_LETRA_MEDICAMENTO = new Set(['B','G','V']);

  const ALIAS_TOKENS = Object.freeze({
    AC: ['ACIDO'],
    ACID: ['ACIDO'],
    CLAVULANATO: ['ACIDO', 'CLAVULANICO'],
    CLAVULANICA: ['CLAVULANICO'],
    TRIMETOPRIM: ['TRIMETOPRIMA'],
    SULFAMETOXASOL: 'SULFAMETOXAZOL',
    COAMOXICLAV: ['AMOXICILINA', 'ACIDO', 'CLAVULANICO'],
    CIPROFLOXACINA: ['CIPROFLOXACINO'],
    OFLOXACINA: ['OFLOXACINO'],
    IV: ['INTRAVENOSA']
  });

  const TOKENS_RUTA_AWARE = new Set(['ORAL', 'INTRAVENOSA']);

  const ETIQUETAS_ANTIBIOTICO_ABREVIADAS = new Set([
    'ANT','ANTI','ANTIB','ANTIBI','ANTIBIO','ANTIBIOT','ANTIBIOTI',
    'ANTIBIOTIC','ANTIBIOTICO','ANTIBIOTICOS','ATB'
  ]);

  function normalizarTexto(valor) {
    return String(valor || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokenCanonico(token) {
    const limpio = normalizarTexto(token);
    const expansion = ALIAS_TOKENS[limpio];
    if (Array.isArray(expansion)) return expansion.join(' ');
    return expansion || limpio;
  }

  function expandirToken(token) {
    const limpio = normalizarTexto(token);
    const expansion = ALIAS_TOKENS[limpio];
    if (Array.isArray(expansion)) return expansion;
    if (typeof expansion === 'string') return expansion.split(' ').filter(Boolean);
    return [limpio];
  }

  function tokensCanonicos(valor) {
    const crudos = normalizarTexto(valor).split(' ').filter(Boolean);
    const salida = [];
    let anteriorNumerico = false;

    for (const crudo of crudos) {
      const contieneNumero = /\d/.test(crudo);
      if (contieneNumero) {
        anteriorNumerico = true;
        continue;
      }

      if (anteriorNumerico && TOKENS_UNIDAD.has(crudo)) {
        anteriorNumerico = false;
        continue;
      }
      anteriorNumerico = false;

      for (const token of expandirToken(crudo)) {
        if (!token || TOKENS_IGNORADOS.has(token)) continue;
        if (token.length === 1 && !TOKENS_UNA_LETRA_MEDICAMENTO.has(token)) continue;
        salida.push(token);
      }
    }

    if (salida.includes('CLAVULANICO')) {
      const sinAcidoDuplicado = salida.filter(token => token !== 'ACIDO');
      const posicion = sinAcidoDuplicado.indexOf('CLAVULANICO');
      sinAcidoDuplicado.splice(posicion, 0, 'ACIDO');
      return sinAcidoDuplicado;
    }

    return salida;
  }

  function conteoTokens(tokens = []) {
    const mapa = new Map();
    for (const token of tokens) mapa.set(token, (mapa.get(token) || 0) + 1);
    return mapa;
  }

  function todosLosTokensCoinciden(origen = [], destino = []) {
    const disponibles = conteoTokens(destino);
    for (const token of origen) {
      const cantidad = disponibles.get(token) || 0;
      if (cantidad < 1) return false;
      disponibles.set(token, cantidad - 1);
    }
    return true;
  }

  function firmasTokensIguales(a = [], b = []) {
    if (a.length !== b.length) return false;
    return todosLosTokensCoinciden(a, b) && todosLosTokensCoinciden(b, a);
  }

  function componentesCoincidenExacto(a, b) {
    const ta = tokensCanonicos(a);
    const tb = tokensCanonicos(b);
    if (!ta.length || !tb.length) return normalizarTexto(a) === normalizarTexto(b);
    return firmasTokensIguales(ta, tb);
  }

  const TOKENS_IGNORADOS_EXCEPCION = new Set([
    'DE','DEL','LA','LAS','LOS','EL','PARA','EN','POR','VIA','USO',
    'G','MG','MCG','UG','ML','L','UI','IU','PORCIENTO','DOSIS'
  ]);

  function tokensExcepcion(valor) {
    const salida = [];
    for (const token of normalizarTexto(valor).split(' ').filter(Boolean)) {
      if (/\d/.test(token)) continue;
      for (const expandido of expandirToken(token)) {
        if (!expandido || TOKENS_IGNORADOS_EXCEPCION.has(expandido)) continue;
        if (expandido.length === 1 && !TOKENS_UNA_LETRA_MEDICAMENTO.has(expandido)) continue;
        salida.push(expandido);
      }
    }
    return salida;
  }

  function patronExcepcionContenidoEnTexto(texto, patron) {
    const tokensTexto = tokensExcepcion(texto);
    const tokensPatron = tokensExcepcion(patron);
    return !!tokensPatron.length && todosLosTokensCoinciden(tokensPatron, tokensTexto);
  }

  function quitarComasNumericas(valor) {
    let texto = String(valor || '');
    let anterior;
    do {
      anterior = texto;
      texto = texto.replace(/(\d),(?=\d)/g, '$1');
    } while (texto !== anterior);
    return texto;
  }

  function prepararTextoSeparadores(valor) {
    return quitarComasNumericas(valor)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\r?\n/g, ' ')
      .replace(/[;,]+/g, '|')
      .replace(/\s*\+\s*/g, '|')
      .replace(/\b(?:Y|CON)\b/g, '|')
      .replace(/([A-Z])\s*\/\s*(?=[A-Z])/g, '$1|')
      .replace(/\|+/g, '|');
  }

  function separarPrincipiosActivos(valor) {
    return prepararTextoSeparadores(valor)
      .split('|')
      .map(parte => normalizarTexto(parte))
      .filter(parte => tokensCanonicos(parte).length > 0);
  }

  function esCombinacionExplicita(valor) {
    return separarPrincipiosActivos(valor).length > 1;
  }

  function combinacionesCoincidenExacto(producto = [], catalogo = []) {
    if (producto.length !== catalogo.length || producto.length < 2) return false;
    const usados = new Set();
    for (const esperado of catalogo) {
      let encontrado = -1;
      for (let i = 0; i < producto.length; i += 1) {
        if (usados.has(i)) continue;
        if (componentesCoincidenExacto(producto[i], esperado)) {
          encontrado = i;
          break;
        }
      }
      if (encontrado < 0) return false;
      usados.add(encontrado);
    }
    return usados.size === producto.length;
  }

  function firmaPlana(valor) {
    return tokensCanonicos(valor);
  }

  function firmasCombinacionSinSeparadorCoinciden(producto, catalogoPartes) {
    const productoTokens = firmaPlana(producto);
    const catalogoTokens = catalogoPartes.flatMap(firmaPlana);
    return !!productoTokens.length && firmasTokensIguales(productoTokens, catalogoTokens);
  }

  function resultadoRegla(valor) {
    const texto = normalizarTexto(valor);
    if (texto.includes('NO ANTIBIOTICO') || texto.includes('NO CONSIDERAR')) {
      return { esAntibiotico: false, grupo: '', motivo: 'EXCEPCION AWARE' };
    }
    if (texto.includes('RESERVA')) return { esAntibiotico: true, grupo: 'RESERVA', motivo: 'EXCEPCION AWARE' };
    if (texto.includes('VIGILANCIA')) return { esAntibiotico: true, grupo: 'VIGILANCIA', motivo: 'EXCEPCION AWARE' };
    if (texto.includes('ACCESO')) return { esAntibiotico: true, grupo: 'ACCESO', motivo: 'EXCEPCION AWARE' };
    if (texto.includes('ANTIBIOTICO')) return { esAntibiotico: true, grupo: '', motivo: 'ANTIBIOTICO SIN GRUPO AWARE' };
    return null;
  }

  function normalizarEntrada(valor) {
    if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
      return {
        generica: String(valor.generica || valor.principioActivo || valor.producto || ''),
        distintiva: String(valor.distintiva || ''),
        presentacion: String(valor.presentacion || ''),
        departamento: String(valor.departamento || valor.clasificacion || '')
      };
    }
    return {
      generica: Array.isArray(valor) ? valor.filter(Boolean).join(' ') : String(valor || ''),
      distintiva: '',
      presentacion: '',
      departamento: ''
    };
  }

  function listaGrupos(datos = {}) {
    return [
      ['ACCESO', Array.isArray(datos.grupos?.acceso) ? datos.grupos.acceso : []],
      ['VIGILANCIA', Array.isArray(datos.grupos?.vigilancia) ? datos.grupos.vigilancia : []],
      ['RESERVA', Array.isArray(datos.grupos?.reserva) ? datos.grupos.reserva : []],
      ['', Array.isArray(datos.grupos?.antibioticos) ? datos.grupos.antibioticos : []]
    ];
  }

  function respuestaBase(entrada, adicionales = {}) {
    const principiosActivos = separarPrincipiosActivos(entrada.generica);
    const evaluado = tokensCanonicos(entrada.generica).length > 0;
    return {
      esAntibiotico: false,
      grupo: '',
      motivo: evaluado ? 'SIN COINCIDENCIA EXACTA AWARE' : 'SIN NOMBRE GENERICO',
      esCombinacion: principiosActivos.length > 1,
      combinacionRegistrada: false,
      principiosActivos,
      nombreCoincidente: '',
      evaluado,
      ...adicionales
    };
  }

  function catalogoRequiereRuta(nombre) {
    return tokensCanonicos(nombre).some(token => TOKENS_RUTA_AWARE.has(token));
  }

  function textoParaCompararEntrada(entrada, nombreCatalogo) {
    if (catalogoRequiereRuta(nombreCatalogo)) {
      return [entrada.generica, entrada.presentacion].filter(Boolean).join(' ');
    }
    return entrada.generica;
  }

  function coincidenciaPermitidaPorPresentacion(grupo, nombreCatalogo, entrada) {
    // FEUM 7.0: Linezolid aparece en el grupo Reserva sin restricción de vía.
    // Solo se exige ruta cuando el propio nombre del catálogo la especifica, como Fosfomicina intravenosa.
    return true;
  }

  function componentesCoincidenCatalogoExacto(textoEntrada, nombreCatalogo) {
    let tokensEntrada = tokensCanonicos(textoEntrada);
    const tokensCatalogo = tokensCanonicos(nombreCatalogo);
    const catalogoTieneRuta = tokensCatalogo.some(token => TOKENS_RUTA_AWARE.has(token));
    if (!catalogoTieneRuta) {
      tokensEntrada = tokensEntrada.filter(token => !TOKENS_RUTA_AWARE.has(token));
    }
    return !!tokensEntrada.length && firmasTokensIguales(tokensEntrada, tokensCatalogo);
  }

  function clasificar(valor, datos = {}) {
    const entrada = normalizarEntrada(valor);
    const base = respuestaBase(entrada);
    if (!base.evaluado) return base;

    const textoContexto = [entrada.generica, entrada.presentacion, entrada.departamento].filter(Boolean).join(' ');

    for (const regla of Array.isArray(datos.excepciones) ? datos.excepciones : []) {
      const resultado = resultadoRegla(regla?.resultado);
      if (!resultado || !regla?.texto) continue;
      const reglaPartes = separarPrincipiosActivos(regla.texto);
      const coincide = base.esCombinacion
        ? (reglaPartes.length > 1 && combinacionesCoincidenExacto(base.principiosActivos, reglaPartes))
        : patronExcepcionContenidoEnTexto(textoContexto, regla.texto);
      if (coincide) {
        return {
          ...base,
          ...resultado,
          combinacionRegistrada: resultado.esAntibiotico && base.esCombinacion,
          nombreCoincidente: String(regla.texto || '')
        };
      }
    }

    const grupos = listaGrupos(datos);

    if (base.esCombinacion) {
      for (const [grupo, lista] of grupos) {
        for (const nombre of lista) {
          if (!coincidenciaPermitidaPorPresentacion(grupo, nombre, entrada)) continue;
          const componentesCatalogo = separarPrincipiosActivos(nombre);
          if (componentesCatalogo.length < 2) continue;
          if (combinacionesCoincidenExacto(base.principiosActivos, componentesCatalogo)) {
            return {
              ...base,
              esAntibiotico: true,
              grupo,
              motivo: grupo ? 'COMBINACION AWARE REGISTRADA' : 'ANTIBIOTICO SIN GRUPO AWARE',
              combinacionRegistrada: true,
              nombreCoincidente: String(nombre || '')
            };
          }
        }
      }
      return { ...base, motivo: 'COMBINACION NO REGISTRADA EN AWARE' };
    }

    for (const [grupo, lista] of grupos) {
      for (const nombre of lista) {
        if (!coincidenciaPermitidaPorPresentacion(grupo, nombre, entrada)) continue;
        const componentesCatalogo = separarPrincipiosActivos(nombre);
        if (componentesCatalogo.length < 2) continue;
        if (firmasCombinacionSinSeparadorCoinciden(entrada.generica, componentesCatalogo)) {
          return {
            ...base,
            esAntibiotico: true,
            grupo,
            motivo: grupo ? 'COMBINACION AWARE REGISTRADA' : 'ANTIBIOTICO SIN GRUPO AWARE',
            esCombinacion: true,
            combinacionRegistrada: true,
            principiosActivos: componentesCatalogo,
            nombreCoincidente: String(nombre || '')
          };
        }
      }
    }

    for (const [grupo, lista] of grupos) {
      for (const nombre of lista) {
        if (!coincidenciaPermitidaPorPresentacion(grupo, nombre, entrada)) continue;
        if (separarPrincipiosActivos(nombre).length > 1) continue;
        const textoEntrada = textoParaCompararEntrada(entrada, nombre);
        if (componentesCoincidenCatalogoExacto(textoEntrada, nombre)) {
          return {
            ...base,
            esAntibiotico: true,
            grupo,
            motivo: grupo ? 'AWARE PRINCIPIO ACTIVO EXACTO' : 'ANTIBIOTICO SIN GRUPO AWARE',
            nombreCoincidente: String(nombre || '')
          };
        }
      }
    }

    return base;
  }

  function analizarDepartamentoAntibiotico(valor) {
    const texto = normalizarTexto(valor);
    if (!texto) return { esAntibiotico: false, grupo: '', texto };

    const tokens = texto.split(' ').filter(Boolean);
    const grupo = tokens.includes('RESERVA')
      ? 'RESERVA'
      : (tokens.includes('VIGILANCIA') ? 'VIGILANCIA' : (tokens.includes('ACCESO') ? 'ACCESO' : ''));
    const tieneEtiqueta = tokens.some(token => ETIQUETAS_ANTIBIOTICO_ABREVIADAS.has(token));
    const soloGrupo = tokens.length === 1 && !!grupo;
    const tokensPermitidos = tokens.every(token => ETIQUETAS_ANTIBIOTICO_ABREVIADAS.has(token) || ['ACCESO','VIGILANCIA','RESERVA'].includes(token));

    return {
      esAntibiotico: soloGrupo || (tieneEtiqueta && tokensPermitidos),
      grupo,
      texto
    };
  }

  function esDepartamentoAntibiotico(valor) {
    return analizarDepartamentoAntibiotico(valor).esAntibiotico;
  }

  function exclusionAntibioticoDefinitiva(clasificacion) {
    if (!clasificacion || clasificacion.esAntibiotico) return false;
    if (clasificacion.motivo === 'EXCEPCION AWARE') return true;
    return clasificacion.esCombinacion === true && clasificacion.combinacionRegistrada !== true;
  }

  function normalizarDepartamentoInventario(clasificacion, valorActual = 'GENÉRICO') {
    const analisisDepartamento = analizarDepartamentoAntibiotico(valorActual);
    if (clasificacion?.esAntibiotico) {
      const grupo = String(clasificacion.grupo || '').trim().toUpperCase();
      return grupo ? `ANTIBIÓTICO / ${grupo}` : 'ANTIBIÓTICO';
    }
    if (exclusionAntibioticoDefinitiva(clasificacion)) return 'GENÉRICO';
    if (clasificacion?.evaluado && analisisDepartamento.esAntibiotico) return 'GENÉRICO';
    return String(valorActual || 'GENÉRICO').trim().replace(/\s+/g, ' ').toUpperCase() || 'GENÉRICO';
  }

  function normalizarDepartamentoOperativo(clasificacion, valorActual = 'GENÉRICO') {
    const analisisDepartamento = analizarDepartamentoAntibiotico(valorActual);
    if (clasificacion?.esAntibiotico) {
      const grupo = String(clasificacion.grupo || '').trim().toUpperCase();
      return grupo ? `ANTIBIÓTICO / ${grupo}` : 'ANTIBIÓTICO';
    }
    // La clasificación manual del usuario es operativa y autoritativa. Esto permite
    // corregir productos combinados que el catálogo AWARE no reconoce por nombre.
    if (analisisDepartamento.esAntibiotico) {
      return analisisDepartamento.grupo ? `ANTIBIÓTICO / ${analisisDepartamento.grupo}` : 'ANTIBIÓTICO';
    }
    if (exclusionAntibioticoDefinitiva(clasificacion)) return 'GENÉRICO';
    return String(valorActual || 'GENÉRICO').trim().replace(/\s+/g, ' ').toUpperCase() || 'GENÉRICO';
  }

  function resolverEsAntibiotico(clasificacion, departamento = '') {
    if (clasificacion?.esAntibiotico) return true;
    // Si el usuario lo clasificó expresamente como antibiótico/antimicrobiano,
    // esa decisión debe sobrevivir aunque sea una combinación no listada en AWARE.
    if (esDepartamentoAntibiotico(departamento)) return true;
    if (exclusionAntibioticoDefinitiva(clasificacion)) return false;
    return false;
  }

  return Object.freeze({
    normalizarTexto,
    tokenCanonico,
    tokensCanonicos,
    separarPrincipiosActivos,
    esCombinacionExplicita,
    componentesCoincidenExacto,
    combinacionesCoincidenExacto,
    resultadoRegla,
    clasificar,
    analizarDepartamentoAntibiotico,
    esDepartamentoAntibiotico,
    exclusionAntibioticoDefinitiva,
    normalizarDepartamentoInventario,
    normalizarDepartamentoOperativo,
    resolverEsAntibiotico
  });
});
