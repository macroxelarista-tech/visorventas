(() => {
  'use strict';

  const STORAGE_KEY = 'macroxel:configuracion_sanitaria';
  const VERSION = 11;
  const DEFAULTS = Object.freeze({
    tempMin: '15',
    tempMax: '30',
    alarmaLimpieza: 'CADA 3 HORAS',
    tomas: 3,
    horas: Object.freeze(['10:00','15:00','20:00','20:00']),
    alertasVoz: true,
    alertaAntibiotico: true,
    alertaTemperatura: true,
    alertaDescuentos: true,
    alertaIndicacionesMedicamentos: true,
    panelFlotante: true,
    folioAntibioticoConsecutivo: true,
    permitirNegativos: true,
    depurarCerosActivo: true,
    depurarCerosHoras: 24,
    fondoInicialAlInicio: false,
    capturaAntibioticoVenta: false,
    registroAntibioticoEntradaAutomatico: true,
    permitirReservaHospitalaria: false,
    mostrarPrecioMaximoPublico: true,
    mostrarExistenciaCarritoVentas: true,
    mostrarCerosNegativosBuscadorVentas: false,
    autoLoteFEFOGeneral: true,
    autoLoteFEFOAntibiotico: false,
    mostrarBotonEdicionInventario: true,
    mostrarBotonDepurarCerosNegativosInventario: true,
    mostrarBotonDepurarCaducadosInventario: true,
    examenMensualCapacitacion: false,
    capacitacionExamenMensualDesde: '',
  });

  function bool(valor, respaldo = true) {
    if (valor === undefined || valor === null || valor === '') return !!respaldo;
    if (typeof valor === 'boolean') return valor;
    if (typeof valor === 'number') return valor !== 0;
    const texto = String(valor).trim().toLowerCase();
    if (['false','0','no','off','apagado'].includes(texto)) return false;
    if (['true','1','si','sí','on','encendido'].includes(texto)) return true;
    return !!respaldo;
  }

  function hora(valor, respaldo) {
    const texto = String(valor || '').trim();
    return /^([01]\d|2[0-3]):([0-5]\d)$/.test(texto) ? texto : respaldo;
  }

  function migrar(raw = {}) {
    const actual = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
    let version = Math.max(0, Number(actual.defaultsVersion || 0) || 0);
    const migrada = { ...actual };

    if (version < 2) {
      if (migrada.alarmaLimpieza === undefined) migrada.alarmaLimpieza = DEFAULTS.alarmaLimpieza;
      if (migrada.tomas === undefined) migrada.tomas = DEFAULTS.tomas;
      if (!Array.isArray(migrada.horas)) migrada.horas = [...DEFAULTS.horas];
      if (migrada.folioAntibioticoConsecutivo === undefined) migrada.folioAntibioticoConsecutivo = DEFAULTS.folioAntibioticoConsecutivo;
      if (migrada.depurarCerosHoras === undefined) migrada.depurarCerosHoras = DEFAULTS.depurarCerosHoras;
      version = 2;
    }
    if (version < 3) {
      if (migrada.fondoInicialAlInicio === undefined) migrada.fondoInicialAlInicio = DEFAULTS.fondoInicialAlInicio;
      if (migrada.capturaAntibioticoVenta === undefined) migrada.capturaAntibioticoVenta = DEFAULTS.capturaAntibioticoVenta;
      version = 3;
    }
    if (version < 4) {
      if (migrada.mostrarExistenciasBuscadorVentas === undefined) migrada.mostrarExistenciasBuscadorVentas = true;
      if (migrada.mostrarBotonEdicionInventario === undefined) migrada.mostrarBotonEdicionInventario = DEFAULTS.mostrarBotonEdicionInventario;
      if (migrada.mostrarBotonDepurarCerosNegativosInventario === undefined) migrada.mostrarBotonDepurarCerosNegativosInventario = DEFAULTS.mostrarBotonDepurarCerosNegativosInventario;
      if (migrada.mostrarBotonDepurarCaducadosInventario === undefined) migrada.mostrarBotonDepurarCaducadosInventario = DEFAULTS.mostrarBotonDepurarCaducadosInventario;
      version = 4;
    }
    if (version < 5) {
      if (migrada.mostrarExistenciaCarritoVentas === undefined) {
        migrada.mostrarExistenciaCarritoVentas = migrada.mostrarExistenciasBuscadorVentas === undefined
          ? DEFAULTS.mostrarExistenciaCarritoVentas
          : bool(migrada.mostrarExistenciasBuscadorVentas, DEFAULTS.mostrarExistenciaCarritoVentas);
      }
      if (migrada.autoLoteFEFOGeneral === undefined) migrada.autoLoteFEFOGeneral = DEFAULTS.autoLoteFEFOGeneral;
      if (migrada.autoLoteFEFOAntibiotico === undefined) migrada.autoLoteFEFOAntibiotico = DEFAULTS.autoLoteFEFOAntibiotico;
      delete migrada.mostrarExistenciasBuscadorVentas;
      version = 5;
    }
    if (version < 6) {
      if (migrada.registroAntibioticoEntradaAutomatico === undefined) {
        migrada.registroAntibioticoEntradaAutomatico = DEFAULTS.registroAntibioticoEntradaAutomatico;
      }
      version = 6;
    }
    if (version < 7) {
      if (migrada.permitirReservaHospitalaria === undefined) migrada.permitirReservaHospitalaria = DEFAULTS.permitirReservaHospitalaria;
      version = 7;
    }
    if (version < 8) version = 8;
    if (version < 9) version = 9;
    if (version < 10) {
      // v10 vuelve a dejar este comportamiento bajo control del usuario.
      // Se conserva el valor existente; si nunca existió, usa el predeterminado.
      if (migrada.registroAntibioticoEntradaAutomatico === undefined) {
        migrada.registroAntibioticoEntradaAutomatico = DEFAULTS.registroAntibioticoEntradaAutomatico;
      }
      version = 10;
    }

    if (version < 11) {
      if (migrada.mostrarPrecioMaximoPublico === undefined) migrada.mostrarPrecioMaximoPublico = DEFAULTS.mostrarPrecioMaximoPublico;
      version = 11;
    }

    migrada.defaultsVersion = VERSION;
    return migrada;
  }

  function normalizar(raw = {}) {
    const migrada = migrar(raw);
    const tomas = Math.min(4, Math.max(3, Number(migrada.tomas || DEFAULTS.tomas)));
    const horasRaw = Array.isArray(migrada.horas) ? migrada.horas : DEFAULTS.horas;
    return {
      defaultsVersion: VERSION,
      tempMin: String(migrada.tempMin ?? DEFAULTS.tempMin),
      tempMax: String(migrada.tempMax ?? DEFAULTS.tempMax),
      alarmaLimpieza: String(migrada.alarmaLimpieza ?? DEFAULTS.alarmaLimpieza).toUpperCase(),
      tomas,
      horas: [0,1,2,3].map(i => hora(horasRaw[i], DEFAULTS.horas[i])),
      alertasVoz: bool(migrada.alertasVoz, DEFAULTS.alertasVoz),
      alertaAntibiotico: bool(migrada.alertaAntibiotico, DEFAULTS.alertaAntibiotico),
      alertaTemperatura: bool(migrada.alertaTemperatura, DEFAULTS.alertaTemperatura),
      alertaDescuentos: bool(migrada.alertaDescuentos, DEFAULTS.alertaDescuentos),
      alertaIndicacionesMedicamentos: bool(migrada.alertaIndicacionesMedicamentos, DEFAULTS.alertaIndicacionesMedicamentos),
      panelFlotante: bool(migrada.panelFlotante, DEFAULTS.panelFlotante),
      folioAntibioticoConsecutivo: bool(migrada.folioAntibioticoConsecutivo, DEFAULTS.folioAntibioticoConsecutivo),
      fondoInicialAlInicio: bool(migrada.fondoInicialAlInicio, DEFAULTS.fondoInicialAlInicio),
      capturaAntibioticoVenta: bool(migrada.capturaAntibioticoVenta, DEFAULTS.capturaAntibioticoVenta),
      registroAntibioticoEntradaAutomatico: bool(migrada.registroAntibioticoEntradaAutomatico, DEFAULTS.registroAntibioticoEntradaAutomatico),
      permitirReservaHospitalaria: bool(migrada.permitirReservaHospitalaria, DEFAULTS.permitirReservaHospitalaria),
      permitirNegativos: bool(migrada.permitirNegativos, DEFAULTS.permitirNegativos),
      depurarCerosActivo: bool(migrada.depurarCerosActivo, DEFAULTS.depurarCerosActivo),
      depurarCerosHoras: Math.max(1, Math.round(Number(migrada.depurarCerosHoras || DEFAULTS.depurarCerosHoras) || DEFAULTS.depurarCerosHoras)),
      mostrarPrecioMaximoPublico: bool(migrada.mostrarPrecioMaximoPublico, DEFAULTS.mostrarPrecioMaximoPublico),
      mostrarCerosNegativosBuscadorVentas: bool(migrada.mostrarCerosNegativosBuscadorVentas, DEFAULTS.mostrarCerosNegativosBuscadorVentas),
      mostrarExistenciaCarritoVentas: bool(migrada.mostrarExistenciaCarritoVentas, DEFAULTS.mostrarExistenciaCarritoVentas),
      autoLoteFEFOGeneral: bool(migrada.autoLoteFEFOGeneral, DEFAULTS.autoLoteFEFOGeneral),
      autoLoteFEFOAntibiotico: bool(migrada.autoLoteFEFOAntibiotico, DEFAULTS.autoLoteFEFOAntibiotico),
      mostrarBotonEdicionInventario: bool(migrada.mostrarBotonEdicionInventario, DEFAULTS.mostrarBotonEdicionInventario),
      mostrarBotonDepurarCerosNegativosInventario: bool(migrada.mostrarBotonDepurarCerosNegativosInventario, DEFAULTS.mostrarBotonDepurarCerosNegativosInventario),
      mostrarBotonDepurarCaducadosInventario: bool(migrada.mostrarBotonDepurarCaducadosInventario, DEFAULTS.mostrarBotonDepurarCaducadosInventario),
      examenMensualCapacitacion: bool(migrada.examenMensualCapacitacion, DEFAULTS.examenMensualCapacitacion),
      capacitacionExamenMensualDesde: /^\d{4}-\d{2}$/.test(String(migrada.capacitacionExamenMensualDesde || '')) ? String(migrada.capacitacionExamenMensualDesde) : ''
    };
  }

  function leer() {
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (_) { raw = {}; }
    const migrada = migrar(raw);
    const normalizada = normalizar(migrada);
    try {
      const serializada = JSON.stringify(normalizada);
      if (localStorage.getItem(STORAGE_KEY) !== serializada) localStorage.setItem(STORAGE_KEY, serializada);
    } catch (_) {}
    return normalizada;
  }

  function guardar(valor = {}) {
    const normalizada = normalizar(valor);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizada)); } catch (_) {}
    return normalizada;
  }

  window.MacroxelConfigSanitaria = Object.freeze({
    STORAGE_KEY,
    VERSION,
    DEFAULTS,
    bool,
    hora,
    migrar,
    normalizar,
    leer,
    guardar
  });
})();
