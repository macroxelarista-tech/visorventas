'use strict';

(function initTherapeuticIndicationMatcher(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MacroxelTherapeuticMatch = api;
})(typeof window !== 'undefined' ? window : globalThis, function therapeuticIndicationFactory() {
  const MINIMUM_SIMILARITY = 0.75;
  const PREFERRED_SIMILARITY = 0.80;

  const EMPTY_TOKENS = new Set([
    'DE','DEL','LA','LAS','EL','LOS','Y','E','CON','SIN','PARA','POR','EN','UN','UNA'
  ]);
  const PRESENTATION_TOKENS = new Set([
    'MG','MCG','UG','G','GR','KG','ML','L','LT','UI','U','MEQ','MMOL','PORCIENTO',
    'TABLETA','TABLETAS','TAB','TABS','CAPSULA','CAPSULAS','CAP','CAPS','COMPRIMIDO','COMPRIMIDOS',
    'SOLUCION','SUSPENSION','JARABE','GOTAS','GOTA','CREMA','UNGÜENTO','UNGUENTO','GEL','SPRAY',
    'AMPOLLETA','AMPOLLETAS','AMP','VIAL','FRASCO','CAJA','SOBRE','SOBRES','POMADA','LOCION',
    'INYECTABLE','ORAL','OFTALMICA','OFTALMICO','NASAL','TOPICA','TOPICO','RECTAL','VAGINAL',
    'LIBERACION','PROLONGADA','RECUBIERTA','EFERVESCENTE','MASTICABLE','DOSIS','PZ','PZS'
  ]);

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/%/g, ' PORCIENTO ')
      .replace(/\bAC\.?\s+/g, 'ACIDO ')
      .replace(/[^A-Z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokens(value) {
    return normalize(value).split(' ').filter(Boolean);
  }

  function coreTokens(value) {
    return tokens(value).filter(token => {
      if (EMPTY_TOKENS.has(token) || PRESENTATION_TOKENS.has(token)) return false;
      if (/^\d+(?:\.\d+)?$/.test(token)) return false;
      return token.length >= 3;
    });
  }

  function unique(items) {
    return [...new Set(items)];
  }

  function bigrams(value) {
    const text = normalize(value).replace(/\s+/g, ' ');
    if (!text) return [];
    if (text.length === 1) return [text];
    const result = [];
    for (let i = 0; i < text.length - 1; i += 1) result.push(text.slice(i, i + 2));
    return result;
  }

  function multisetDice(left, right) {
    const a = bigrams(left);
    const b = bigrams(right);
    if (!a.length || !b.length) return 0;
    const counts = new Map();
    b.forEach(item => counts.set(item, (counts.get(item) || 0) + 1));
    let shared = 0;
    a.forEach(item => {
      const count = counts.get(item) || 0;
      if (count > 0) {
        shared += 1;
        counts.set(item, count - 1);
      }
    });
    return (2 * shared) / (a.length + b.length);
  }

  function tokenDice(left, right) {
    const a = unique(coreTokens(left));
    const b = unique(coreTokens(right));
    if (!a.length || !b.length) return 0;
    const bSet = new Set(b);
    const shared = a.filter(token => bSet.has(token)).length;
    return (2 * shared) / (a.length + b.length);
  }

  function concentrations(value) {
    const normalized = normalize(value);
    const found = [];
    const pattern = /\b(\d+(?:\.\d+)?)\s*(PORCIENTO|MG|MCG|UG|G|GR|ML|L|LT|UI|U|MEQ|MMOL)\b/g;
    let match = null;
    while ((match = pattern.exec(normalized))) {
      found.push(`${Number(match[1])}:${match[2]}`);
    }
    return unique(found);
  }

  function concentrationCompatible(left, right) {
    const a = concentrations(left);
    const b = concentrations(right);
    if (!a.length || !b.length) return true;
    return a.some(value => b.includes(value));
  }

  function similarity(left, right) {
    const a = normalize(left);
    const b = normalize(right);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const aCore = unique(coreTokens(a));
    const bCore = unique(coreTokens(b));
    if (!aCore.length || !bCore.length) return 0;
    const coreDice = tokenDice(a, b);
    const charDice = multisetDice(a, b);
    const exactCore = aCore.length === bCore.length && aCore.every(token => bCore.includes(token));
    if (exactCore) return Math.max(0.92, charDice);
    // Compartir una sola palabra no autoriza ingredientes adicionales. Evita,
    // por ejemplo, ALCOHOL 50% -> ALCOHOL POLIVINÍLICO.
    const shared = aCore.filter(token => bCore.includes(token)).length;
    if (shared === 1 && (aCore.length === 1 || bCore.length === 1) && aCore.length !== bCore.length) {
      return Math.min(0.70, (coreDice * 0.65) + (charDice * 0.35));
    }
    return Math.min(1, (coreDice * 0.70) + (charDice * 0.30));
  }

  function recordFields(record = []) {
    return {
      registration: normalize(record?.[0] || ''),
      generic: record?.[1] || '',
      distinctive: record?.[2] || '',
      presentation: record?.[3] || '',
      indication: record?.[6] || ''
    };
  }

  function productFields(product = {}) {
    return {
      registration: normalize(product.registroSanitario || product.registration || ''),
      generic: product.generica || product.generic || '',
      distinctive: product.distintiva || product.distinctive || '',
      presentation: product.presentacion || product.presentation || ''
    };
  }

  function evaluate(product = {}, record = []) {
    const p = productFields(product);
    const r = recordFields(record);
    const exactRegistration = !!p.registration && p.registration === r.registration;
    if (exactRegistration) {
      return { accepted: true, exactRegistration: true, score: 1, preferred: true, reason: 'REGISTRO_EXACTO' };
    }

    const genericScore = similarity(p.generic, r.generic);
    const distinctiveScore = similarity(p.distinctive, r.distinctive);
    const combinedScore = similarity(`${p.generic} ${p.distinctive}`, `${r.generic} ${r.distinctive}`);
    const genericPresent = !!normalize(p.generic) && !!normalize(r.generic);
    const concentrationOk = concentrationCompatible(`${p.generic} ${p.presentation}`, `${r.generic} ${r.presentation}`);
    const genericConflict = genericPresent && genericScore < 0.45;
    const nameScore = Math.max(genericScore, distinctiveScore * 0.97, combinedScore * 0.95);
    const presentationScore = similarity(p.presentation, r.presentation);
    const score = Math.min(1, nameScore + (presentationScore >= PREFERRED_SIMILARITY ? 0.02 : 0));
    const acceptedByGeneric = genericScore >= MINIMUM_SIMILARITY;
    const acceptedByDistinctive = distinctiveScore >= PREFERRED_SIMILARITY && !genericConflict;
    const accepted = concentrationOk && score >= MINIMUM_SIMILARITY && (acceptedByGeneric || acceptedByDistinctive);

    return {
      accepted,
      exactRegistration: false,
      score,
      preferred: score >= PREFERRED_SIMILARITY,
      genericScore,
      distinctiveScore,
      combinedScore,
      presentationScore,
      concentrationCompatible: concentrationOk,
      reason: !concentrationOk ? 'CONCENTRACION_DISTINTA' : (accepted ? 'SIMILITUD_CONTROLADA' : 'SIMILITUD_INSUFICIENTE')
    };
  }

  function bestMatch(product = {}, records = []) {
    const evaluated = (Array.isArray(records) ? records : [])
      .map((record, index) => ({ record, index, ...evaluate(product, record) }))
      .filter(item => item.accepted)
      .sort((a, b) => {
        if (a.exactRegistration !== b.exactRegistration) return a.exactRegistration ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        if (b.genericScore !== a.genericScore) return b.genericScore - a.genericScore;
        return a.index - b.index;
      });
    return evaluated[0] || null;
  }

  function searchTerms(product = {}) {
    const p = productFields(product);
    const terms = [];
    const distinctive = normalize(p.distinctive);
    if (distinctive && coreTokens(distinctive).length) terms.push(distinctive);
    coreTokens(p.generic).sort((a, b) => b.length - a.length).forEach(token => terms.push(token));
    return unique(terms).slice(0, 4);
  }

  return {
    MINIMUM_SIMILARITY,
    PREFERRED_SIMILARITY,
    normalize,
    coreTokens,
    concentrations,
    concentrationCompatible,
    similarity,
    evaluate,
    bestMatch,
    searchTerms
  };
});
