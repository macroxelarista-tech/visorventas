(() => {
  'use strict';

  const PROGRAM_PREFIX = 'macroxel:capacitacion_programa:v2:';
  const EXAM_PREFIX = 'macroxel:capacitacion_examen:v2:';
  const EXAM_ARCHIVE_PREFIX = 'macroxel:capacitacion_examen_archivo:v1:';
  const RELEASE_PREFIX = 'macroxel:capacitacion_liberacion_usuario:v1:';
  const MONTHS = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];

  const TOPICS = [
    {
      month: 1,
      title: 'MANEJO Y CONTROL DE MEDICAMENTOS Y DEMÁS INSUMOS PARA LA SALUD',
      objective: 'Aplicar recepción, conservación, trazabilidad, rotación y control de caducidades de los insumos para la salud.',
      facts: [
        ['RECEPCIÓN E IDENTIFICACIÓN', 'Al recibir un insumo se debe verificar identidad, integridad del empaque, lote, caducidad, condiciones de conservación y procedencia antes de incorporarlo a existencias.', [['identidad'],['lote'],['caducidad'],['procedencia','proveedor']]],
        ['TRAZABILIDAD', 'La documentación debe permitir rastrear el origen, recepción, movimientos y destino del medicamento o insumo.', [['origen','procedencia'],['recepcion','entrada'],['movimiento'],['destino','salida']]],
        ['ROTACIÓN PCPS/PEPS', 'Los productos deben rotarse priorizando primeras caducidades y, cuando corresponda, primeras entradas, evitando que el producto venza en anaquel.', [['primeras caducidades','pcps'],['primeras entradas','peps'],['vencimiento','caducidad']]],
        ['PRODUCTO NO APTO', 'Los productos caducos, deteriorados o no aptos deben separarse, identificarse y resguardarse para impedir su venta o suministro.', [['separar','aislar'],['identificar'],['no apto','caducado','deteriorado'],['no venta','no suministro']]],
        ['CONSERVACIÓN', 'La farmacia debe mantener las condiciones de almacenamiento indicadas para cada producto y vigilar temperatura, humedad, limpieza y protección de la luz cuando aplique.', [['almacenamiento','conservacion'],['temperatura'],['humedad'],['luz','limpieza']]]
      ]
    },
    {
      month: 2,
      title: 'SISTEMA INTEGRAL DE CAPACITACIÓN EN DISPENSACIÓN (SICAD) Y DISPENSACIÓN SEGURA',
      objective: 'Reforzar las competencias básicas de dispensación y el cumplimiento de la condición de venta de cada medicamento.',
      facts: [
        ['CAPACITACIÓN SICAD', 'El personal que dispensa debe contar con capacitación acorde con sus funciones y mantener actualizados sus conocimientos de dispensación.', [['capacitacion'],['funciones','puesto'],['dispensacion'],['actualizacion']]],
        ['CONDICIÓN DE VENTA', 'Antes de vender o suministrar un medicamento se debe respetar su condición de venta y exigir la receta cuando sea obligatoria.', [['condicion de venta'],['receta'],['obligatoria','requiere']]],
        ['VERIFICACIÓN DEL PRODUCTO', 'En la dispensación se debe comprobar que el producto entregado corresponda a lo solicitado o prescrito, en presentación, concentración y cantidad.', [['producto'],['presentacion'],['concentracion'],['cantidad']]],
        ['INFORMACIÓN AL USUARIO', 'El personal debe brindar únicamente la información permitida por su perfil y remitir al profesional de la salud cuando la consulta exceda sus atribuciones.', [['perfil','atribuciones'],['informacion'],['profesional de la salud','medico','farmaceutico']]],
        ['REGISTRO Y EVIDENCIA', 'Las actividades que por regulación deban documentarse deben registrarse de forma completa, legible y oportuna.', [['registrar','registro'],['completa'],['legible'],['oportuna','momento']]]
      ]
    },
    {
      month: 3,
      title: 'PROCEDIMIENTOS NORMALIZADOS DE OPERACIÓN (PNO) Y BUENAS PRÁCTICAS DE DOCUMENTACIÓN',
      objective: 'Aplicar PNO vigentes y documentar las actividades de forma trazable, legible y controlada.',
      facts: [
        ['PNO VIGENTE', 'Cada actividad regulada debe realizarse conforme al PNO vigente, autorizado y disponible para el personal que la ejecuta.', [['pno'],['vigente'],['autorizado'],['disponible']]],
        ['CONOCIMIENTO DEL PNO', 'El personal debe conocer y aplicar los PNO que correspondan a sus funciones y dejar evidencia de su capacitación.', [['conocer'],['aplicar'],['funciones'],['evidencia','capacitacion']]],
        ['REGISTRO OPORTUNO', 'Los registros deben hacerse al momento de realizar la actividad y respetar el orden cronológico.', [['momento','oportuno'],['actividad'],['cronologico','orden']]],
        ['CORRECCIONES', 'Una corrección documental debe conservar legible el dato original, indicar el dato correcto e identificar a quien corrige y la fecha, sin ocultar la trazabilidad.', [['dato original'],['dato correcto'],['fecha'],['firma','inicial','quien corrige']]],
        ['CONTROL DE CAMBIOS', 'Las modificaciones de documentos controlados deben registrarse, justificarse, revisarse y aprobarse según el procedimiento documental.', [['cambio','modificacion'],['justificar'],['revisar'],['aprobar']]]
      ]
    },
    {
      month: 4,
      title: 'NORMAS DE SEGURIDAD E HIGIENE',
      objective: 'Mantener condiciones seguras, higiénicas y ordenadas para el personal, usuarios y productos.',
      facts: [
        ['HIGIENE PERSONAL', 'El personal debe mantener higiene personal, ropa de trabajo limpia y el equipo de protección que corresponda a su actividad.', [['higiene'],['ropa limpia','indumentaria'],['equipo de proteccion','epp']]],
        ['ORDEN Y LIMPIEZA', 'Las áreas deben mantenerse limpias, ordenadas y con registros de las actividades programadas de limpieza.', [['limpieza'],['orden'],['registro'],['programa']]],
        ['ALIMENTOS Y BEBIDAS', 'No deben consumirse ni almacenarse alimentos o bebidas en áreas destinadas al manejo o almacenamiento de medicamentos e insumos.', [['no alimentos','prohibido'],['bebidas'],['almacenamiento','medicamentos']]],
        ['FAUNA NOCIVA', 'Debe existir control preventivo de fauna nociva y conservarse la evidencia del servicio o programa correspondiente.', [['fauna nociva','plagas'],['control'],['evidencia','constancia','programa']]],
        ['RIESGOS Y EMERGENCIAS', 'El personal debe conocer rutas de evacuación, ubicación de extintores, botiquín y acciones básicas ante emergencias.', [['evacuacion'],['extintor'],['botiquin'],['emergencia']]]
      ]
    },
    {
      month: 5,
      title: 'ATENCIÓN A USUARIOS Y PROVEEDORES SEGÚN LAS FUNCIONES ASIGNADAS',
      objective: 'Atender de forma segura y documentada a usuarios y proveedores dentro de las responsabilidades de cada puesto.',
      facts: [
        ['ATENCIÓN AL USUARIO', 'La atención debe ser respetuosa, clara y acorde con las funciones autorizadas para el puesto.', [['respeto','respetuosa'],['clara'],['funciones','puesto']]],
        ['PROVEEDORES AUTORIZADOS', 'Los insumos deben adquirirse de proveedores legalmente establecidos y con la documentación sanitaria que corresponda.', [['proveedor'],['legalmente establecido','autorizado'],['documentacion sanitaria','aviso','licencia']]],
        ['RECEPCIÓN DE QUEJAS', 'Las quejas deben registrarse, canalizarse y darles seguimiento conforme al PNO aplicable.', [['queja'],['registrar'],['seguimiento'],['pno']]],
        ['CONFIDENCIALIDAD', 'Los datos personales y de salud que se conozcan durante la atención deben manejarse con confidencialidad y sólo para el fin autorizado.', [['datos personales','datos de salud'],['confidencialidad','privacidad'],['fin autorizado']]],
        ['ESCALAMIENTO', 'Cuando una situación exceda las funciones del trabajador debe escalarse al Responsable Sanitario o al profesional competente.', [['excede','fuera'],['responsable sanitario'],['profesional','competente']]]
      ]
    },
    {
      month: 6,
      title: 'REGULACIÓN SANITARIA APLICABLE',
      objective: 'Reconocer la documentación legal y técnica aplicable a la farmacia y actuar dentro de las actividades autorizadas.',
      facts: [
        ['DOCUMENTACIÓN LEGAL', 'El establecimiento debe mantener vigente y disponible la documentación sanitaria que le corresponda, como aviso o licencia y responsable sanitario.', [['vigente'],['aviso','licencia'],['responsable sanitario'],['disponible']]],
        ['ACTIVIDADES AUTORIZADAS', 'Sólo deben realizarse las actividades declaradas o autorizadas para el establecimiento.', [['solo'],['actividades'],['declaradas','autorizadas']]],
        ['VENTA CON RECETA', 'No debe venderse un medicamento que requiere receta sin cumplir los requisitos de prescripción y retención cuando corresponda.', [['receta'],['requisito'],['retencion','retener']]],
        ['PROMOCIÓN INDEBIDA', 'No deben atribuirse propiedades terapéuticas no autorizadas ni realizar publicidad o promoción que contravenga la regulación sanitaria.', [['propiedades terapeuticas'],['no autorizadas'],['publicidad','promocion'],['regulacion']]],
        ['VISITA SANITARIA', 'Ante una visita sanitaria se debe verificar la identificación y orden correspondiente, facilitar la verificación y documentar las observaciones y acciones de seguimiento.', [['identificacion'],['orden'],['verificacion'],['seguimiento','observaciones']]]
      ]
    },
    {
      month: 7,
      title: 'RECETA MÉDICA Y ACCIONES ESENCIALES PARA LA SEGURIDAD DEL PACIENTE',
      objective: 'Verificar recetas y datos críticos para una dispensación segura y conforme a regulación.',
      facts: [
        ['DATOS DEL PRESCRIPTOR', 'La receta debe contener los datos exigibles del profesional que prescribe, incluyendo nombre, cédula profesional y firma cuando corresponda.', [['nombre'],['cedula'],['firma'],['prescriptor','medico']]],
        ['DATOS DEL MEDICAMENTO', 'La prescripción debe permitir identificar medicamento, dosis o concentración, presentación o forma farmacéutica, vía, frecuencia y duración cuando correspondan.', [['medicamento'],['dosis','concentracion'],['via'],['frecuencia','duracion']]],
        ['LEGIBILIDAD Y FECHA', 'La receta debe ser legible y contener la fecha de emisión; cualquier duda relevante debe aclararse antes de surtir.', [['legible'],['fecha'],['duda'],['antes de surtir','aclarar']]],
        ['SEGURIDAD DEL PACIENTE', 'Antes de dispensar deben revisarse datos disponibles que puedan afectar la seguridad, como alergias, duplicidades o indicaciones incompatibles, dentro de las atribuciones del personal.', [['alergia'],['duplicidad'],['seguridad'],['atribuciones']]],
        ['RETENCIÓN CUANDO APLIQUE', 'Las recetas que por regulación deban retenerse deben resguardarse y registrarse conforme al procedimiento aplicable.', [['retener','retencion'],['resguardar'],['registrar'],['regulacion','procedimiento']]]
      ]
    },
    {
      month: 8,
      title: 'MEDICAMENTOS ESTUPEFACIENTES Y PSICOTRÓPICOS (CUANDO APLIQUE)',
      objective: 'Aplicar controles reforzados de adquisición, guarda, custodia, dispensación y registro de medicamentos controlados.',
      facts: [
        ['AUTORIZACIÓN SANITARIA', 'El manejo de estupefacientes y psicotrópicos sólo debe realizarse cuando el establecimiento cuente con la autorización sanitaria aplicable.', [['autorizacion','licencia'],['establecimiento'],['controlados','estupefacientes','psicotropicos']]],
        ['GUARDA Y CUSTODIA', 'Los medicamentos controlados deben resguardarse bajo las medidas de seguridad y acceso restringido que correspondan.', [['resguardo','custodia'],['seguridad'],['acceso restringido','bajo llave']]],
        ['RECETA CONTROLADA', 'La receta debe cumplir los requisitos específicos del grupo de medicamento antes de su surtido.', [['receta'],['requisitos'],['grupo'],['antes','surtido']]],
        ['LIBROS O REGISTROS', 'Las entradas, salidas y existencias deben registrarse en los libros o sistemas autorizados que correspondan, manteniendo congruencia de saldos.', [['entrada'],['salida'],['existencia','saldo'],['libro','sistema']]],
        ['DOCUMENTACIÓN Y TRAZABILIDAD', 'La documentación que ampara adquisición, tenencia y dispensación debe conservarse y permitir la trazabilidad del medicamento controlado.', [['documentacion'],['adquisicion'],['dispensacion'],['trazabilidad']]]
      ]
    },
    {
      month: 9,
      title: 'MEDICAMENTOS MAGISTRALES Y OFICINALES (CUANDO APLIQUE)',
      objective: 'Reconocer los controles mínimos para preparación, acondicionamiento, etiquetado y documentación cuando el establecimiento esté autorizado.',
      facts: [
        ['PERSONAL CAPACITADO', 'La preparación debe estar a cargo de personal con el perfil, capacitación e indumentaria requeridos.', [['personal'],['perfil'],['capacitacion'],['indumentaria','proteccion']]],
        ['MATERIAS PRIMAS', 'Las materias primas deben ser de calidad farmacéutica, identificadas y acompañadas de la documentación de calidad correspondiente.', [['materia prima'],['calidad farmaceutica'],['identificada'],['certificado','documentacion']]],
        ['PRESCRIPCIÓN Y FÓRMULA', 'La preparación magistral debe corresponder a una prescripción válida y documentarse con la fórmula y cantidades utilizadas.', [['prescripcion','receta'],['formula'],['cantidad'],['documentar','registro']]],
        ['ETIQUETADO', 'El producto preparado debe etiquetarse con la información necesaria para su identificación, uso, conservación, fecha de preparación y caducidad.', [['etiqueta'],['identificacion'],['conservacion'],['caducidad','fecha de preparacion']]],
        ['REGISTRO DE PREPARACIÓN', 'Cada preparación debe quedar registrada con datos que permitan identificar qué se preparó, cuándo, con qué materias primas y quién la elaboró.', [['registro'],['cuando','fecha'],['materias primas'],['quien','elaboro']]]
      ]
    },
    {
      month: 10,
      title: 'FARMACOVIGILANCIA Y TECNOVIGILANCIA',
      objective: 'Detectar, documentar y canalizar sospechas de reacciones adversas e incidentes relacionados con medicamentos y dispositivos médicos.',
      facts: [
        ['SOSPECHA DE REACCIÓN ADVERSA', 'Una sospecha de reacción adversa debe documentarse y canalizarse conforme al procedimiento de farmacovigilancia, sin exigir certeza causal para iniciar el reporte.', [['sospecha'],['reaccion adversa'],['documentar','registrar'],['reportar','canalizar']]],
        ['INCIDENTE DE DISPOSITIVO', 'Los incidentes o riesgos relacionados con dispositivos médicos deben registrarse y gestionarse conforme al procedimiento de tecnovigilancia.', [['incidente','riesgo'],['dispositivo medico'],['registrar'],['tecnovigilancia']]],
        ['DATOS MÍNIMOS', 'El registro debe reunir la información disponible del paciente o usuario, producto, evento y reportante, protegiendo los datos personales.', [['paciente','usuario'],['producto'],['evento'],['reportante']]],
        ['TRAZABILIDAD DEL PRODUCTO', 'Cuando sea posible deben documentarse datos del producto como denominación, lote y caducidad para facilitar la investigación.', [['producto'],['lote'],['caducidad'],['investigacion','trazabilidad']]],
        ['SEGUIMIENTO', 'Las notificaciones deben conservar evidencia y dar seguimiento a solicitudes de información o acciones correctivas cuando correspondan.', [['evidencia'],['seguimiento'],['informacion'],['accion correctiva','acciones']]]
      ]
    },
    {
      month: 11,
      title: 'ACTIVIDADES INDEBIDAS EN LOS ESTABLECIMIENTOS',
      objective: 'Identificar y prevenir prácticas prohibidas, no autorizadas o que puedan representar un riesgo sanitario dentro de la farmacia.',
      facts: [
        ['ACTIVIDADES NO AUTORIZADAS', 'El personal y el establecimiento deben limitarse a las actividades sanitarias y comerciales legalmente autorizadas y a las funciones asignadas a cada puesto.', [['actividades'],['autorizadas'],['funciones','puesto'],['legalmente','regulacion']]],
        ['DISPENSACIÓN SIN REQUISITOS', 'No deben venderse o suministrarse medicamentos sujetos a receta cuando no se cumplan los requisitos legales de prescripción, retención o registro que correspondan.', [['receta'],['requisitos'],['retencion','registro'],['no vender','no suministrar']]],
        ['ALTERACIÓN DE DOCUMENTOS', 'Está prohibido falsear, ocultar o alterar recetas, registros, facturas, libros de control u otra evidencia sanitaria.', [['falsear','alterar'],['registro','receta'],['factura','libro'],['evidencia']]],
        ['PRODUCTO NO APTO O IRREGULAR', 'No debe comercializarse un producto caduco, deteriorado, falsificado, sin procedencia trazable o que haya perdido las condiciones de conservación.', [['caducado','deteriorado'],['falsificado'],['procedencia','trazabilidad'],['conservacion']]],
        ['PROMOCIÓN Y RECOMENDACIÓN INDEBIDA', 'El personal no debe atribuir propiedades no autorizadas, sustituir la valoración médica cuando no le corresponda ni realizar promoción contraria a la regulación sanitaria.', [['propiedades'],['no autorizadas'],['valoracion medica','medico'],['promocion','regulacion']]]
      ]
    },
    {
      month: 12,
      title: 'CONTROL DE ANTIMICROBIANOS, USO RACIONAL, AWARE Y RESISTENCIA ANTIMICROBIANA',
      objective: 'Cumplir los requisitos de receta y registro de antibióticos, promover su uso racional y reforzar la comprensión operativa de la clasificación AWaRe.',
      facts: [
        ['RECETA Y CONTROL DE ANTIMICROBIANOS', 'Los antimicrobianos sujetos a receta deben venderse o suministrarse únicamente contra receta válida y con los registros de adquisición y venta o suministro que correspondan.', [['antibiotico'],['receta'],['registro'],['adquisicion','venta','suministro']]],
        ['TRAZABILIDAD DEL SURTIDO', 'La cantidad surtida debe corresponder a la prescripción y quedar documentada, incluyendo los datos requeridos para relacionar el movimiento con el producto y la receta.', [['cantidad'],['prescripcion','receta'],['documentada','registro'],['producto','movimiento']]],
        ['USO RACIONAL', 'El antimicrobiano debe utilizarse sólo cuando esté indicado, con dosis, vía y duración adecuadas, evitando automedicación y uso innecesario.', [['indicado','indicacion'],['dosis'],['via'],['duracion']]],
        ['RESISTENCIA ANTIMICROBIANA', 'El uso inadecuado o innecesario de antimicrobianos favorece la selección y propagación de microorganismos resistentes.', [['uso inadecuado','innecesario'],['resistencia','resistente','resistentes'],['microorganismos','bacterias']]],
        ['CLASIFICACIÓN AWARE', 'La clasificación AWaRe organiza antimicrobianos en Acceso, Vigilancia y Reserva para apoyar el uso prudente y la vigilancia; la selección clínica corresponde al profesional de la salud.', [['acceso'],['vigilancia','watch'],['reserva','reserve'],['profesional','clinica']]]
      ]
    }
  ];


  const BANK_PREFIX = 'macroxel:capacitacion_banco:v3:';
  const DEFAULT_PNO_LINKS = Object.freeze({
    1:['05','06'], 2:['07','15'], 3:['01','02'], 4:['16','19','20'],
    5:['03','11','21'], 6:['10','13'], 7:['07','25','26'], 8:['26','07','02'],
    9:['05','07'], 10:['22'], 11:['16','18','07'], 12:['25','07']
  });

  function esc(value = '') {
    return String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  }
  function norm(value = '') {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function currentSession() {
    try { return JSON.parse(sessionStorage.getItem('macroxel:sesion_activa_v1') || 'null') || {}; } catch (_) { return {}; }
  }
  function currentUser() { return String(currentSession().usuario || 'ADMIN').trim().toUpperCase() || 'ADMIN'; }
  function isAdmin() {
    const s = currentSession();
    return String(s.usuario || '').trim().toLowerCase() === 'admin' || String(s.rol || '').toUpperCase().includes('ADMIN');
  }
  function currentMonthKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2,'0')}`; }
  function monthKey(year, month) { return `${Number(year)}-${String(Number(month)).padStart(2,'0')}`; }
  function programKey(year) { return PROGRAM_PREFIX + Number(year); }
  function bankKey(year, month) { return `${BANK_PREFIX}${monthKey(year, month)}`; }
  function userToken(user) { return norm(user).replace(/\s+/g,'_'); }
  function examKey(year, month, user) { return `${EXAM_PREFIX}${monthKey(year, month)}:${userToken(user)}`; }
  function releaseKey(year, month, user) { return `${RELEASE_PREFIX}${monthKey(year, month)}:${userToken(user)}`; }
  function archiveKey(record) { return `${EXAM_ARCHIVE_PREFIX}${monthKey(record.year, record.month)}:${userToken(record.user)}:${Date.now()}`; }
  function safeJSON(raw, fallback) { try { const v = JSON.parse(raw); return v ?? fallback; } catch (_) { return fallback; } }
  function clone(value) { return safeJSON(JSON.stringify(value), value); }
  function cfg() { try { return window.MacroxelConfigSanitaria?.leer?.() || {}; } catch (_) { return {}; } }
  function docFmt() { return window.MacroxelFormatoPNO || null; }

  function pharmacyData() {
    try { if (typeof window.obtenerDatosFarmaciaActuales === 'function') return window.obtenerDatosFarmaciaActuales(); } catch (_) {}
    return {
      nombre: document.querySelector?.('[data-farmacia-nombre-ui]')?.textContent || 'FARMACIA',
      sucursal: document.getElementById?.('pno-resumen-sucursal')?.textContent || '',
      responsable: document.getElementById?.('pno-resumen-responsable')?.textContent || ''
    };
  }
  function parsePnos(value) {
    if (docFmt()?.normalizePnos) return docFmt().normalizePnos(value);
    const src = Array.isArray(value) ? value : String(value || '').split(/[,;|\s]+/);
    const out=[]; src.forEach(v => { const n=String(v?.id ?? v ?? '').replace(/\D+/g,'').padStart(2,'0').slice(-2); if(n && !out.includes(n)) out.push(n); }); return out;
  }
  function pnoCode(id) { return docFmt()?.pnoCode?.(id) || `PNO-OPE-FFG-${String(id).padStart(2,'0')}`; }
  function pnoTitle(id) { return docFmt()?.PNO_TITLES?.[String(id).padStart(2,'0')] || `PNO ${String(id).padStart(2,'0')}`; }
  function pnoLinksHtml(value) {
    const ids=parsePnos(value);
    if (docFmt()?.linkButtonsHtml) return docFmt().linkButtonsHtml(ids);
    return ids.map(id => `<button class="sanitario-pno-chip" type="button" data-open-pno="${id}">${esc(pnoCode(id))} · ${esc(pnoTitle(id))}</button>`).join('');
  }

  function defaultProgram(year) {
    const responsable = String(pharmacyData().responsable || 'RESPONSABLE SANITARIO').toUpperCase();
    return TOPICS.map(topic => ({
      id: `BASE-${topic.month}`,
      month: topic.month,
      tema: topic.title,
      objetivo: topic.objective,
      modalidad: 'INTERNA',
      duracion: '2 HORAS',
      responsable,
      evidencia: 'LISTA DE ASISTENCIA Y EVALUACIÓN',
      pnos: (DEFAULT_PNO_LINKS[topic.month] || []).join(',')
    }));
  }
  function normalizeProgramRows(rows, year) {
    const base=defaultProgram(year);
    if (!Array.isArray(rows)) return base;
    if (!rows.length) return [];
    return rows.map((row, i) => {
      const fallback=base[Math.max(0, Math.min(base.length-1, i))] || {};
      const month=Math.max(1,Math.min(12,Number(row?.month || (i+1)) || 1));
      return {
        ...fallback,
        ...(row || {}),
        id:String(row?.id || `TEMA-${year}-${Date.now()}-${i}`),
        month
      };
    });
  }
  function loadProgram(year) {
    const saved = safeJSON(localStorage.getItem(programKey(year)), null);
    if (!Array.isArray(saved)) return defaultProgram(year);
    return normalizeProgramRows(saved, year);
  }
  function saveProgram(year, rows) {
    localStorage.setItem(programKey(year), JSON.stringify(rows));
    try { window.macroxelElectron?.guardarOperacion?.('programa-capacitacion'); } catch (_) {}
  }

  function topicForMonth(month) { return TOPICS[Math.max(0, Math.min(11, Number(month) - 1))]; }
  function genericDistractors(label) {
    return [
      `OMITIR EL REGISTRO SI LA ACTIVIDAD PARECE RUTINARIA (${label})`,
      `DEJAR LA DECISIÓN A CRITERIO PERSONAL SIN CONSULTAR EL PNO (${label})`,
      `REALIZAR LA ACTIVIDAD AUNQUE FALTEN LOS REQUISITOS DOCUMENTALES (${label})`
    ];
  }
  function rotate(array, amount) {
    const a = [...array];
    const n = ((amount % a.length) + a.length) % a.length;
    return a.slice(n).concat(a.slice(0,n));
  }
  function defaultQuestions(month) {
    const topic=topicForMonth(month); const open=[]; const choice=[];
    topic.facts.forEach((fact,index)=>{
      const [label,answer,keywords]=fact;
      open.push({ id:`A${index*2+1}`, type:'open', text:`Explique la práctica correcta relacionada con ${label}.`, answer, keywords:clone(keywords) });
      open.push({ id:`A${index*2+2}`, type:'open', text:`¿Qué debe verificarse o documentarse para cumplir correctamente con ${label}?`, answer, keywords:clone(keywords) });
      const distractors=genericDistractors(label);
      const opts1=rotate([answer,distractors[0],distractors[1],distractors[2]],index%4);
      const opts2=rotate([distractors[2],answer,distractors[0],distractors[1]],(index+1)%4);
      choice.push({ id:`O${index*2+1}`, type:'choice', text:`¿Cuál opción describe correctamente ${label}?`, options:opts1, correct:opts1.indexOf(answer), answer });
      choice.push({ id:`O${index*2+2}`, type:'choice', text:`Ante una revisión de ${label}, seleccione la conducta correcta.`, options:opts2, correct:opts2.indexOf(answer), answer });
    });
    return [...open,...choice];
  }
  function normalizeKeywords(value) {
    if (Array.isArray(value)) return value.map(group => (Array.isArray(group)?group:[group]).map(v=>String(v||'').trim()).filter(Boolean)).filter(g=>g.length);
    return String(value||'').split(';').map(group=>group.split('/').map(v=>v.trim()).filter(Boolean)).filter(g=>g.length);
  }
  function keywordsToText(groups=[]) { return normalizeKeywords(groups).map(g=>g.join('/')).join('; '); }
  function normalizeBankQuestions(questions=[]) {
    let a=0,o=0;
    return (Array.isArray(questions)?questions:[]).map(q=>{
      const type=q?.type==='choice'?'choice':'open';
      if(type==='open'){
        a+=1; return { id:`A${a}`, type, text:String(q.text||'').trim(), answer:String(q.answer||'').trim(), keywords:normalizeKeywords(q.keywords) };
      }
      o+=1; const options=Array.from({length:4},(_,i)=>String(q.options?.[i]||'').trim()); const correct=Math.max(0,Math.min(3,Number(q.correct)||0));
      return { id:`O${o}`, type, text:String(q.text||'').trim(), options, correct, answer:options[correct] || String(q.answer||'').trim() };
    });
  }
  function defaultBank(year,month) { return { version:3, year:Number(year), month:Number(month), questions:normalizeBankQuestions(defaultQuestions(month)) }; }
  function loadBank(year,month) {
    const raw=safeJSON(localStorage.getItem(bankKey(year,month)),null);
    const q=Array.isArray(raw)?raw:raw?.questions;
    if(!Array.isArray(q)) return defaultBank(year,month);
    return { version:3, year:Number(year), month:Number(month), questions:normalizeBankQuestions(q) };
  }
  function saveBank(year,month,bank) {
    const value={version:3,year:Number(year),month:Number(month),questions:normalizeBankQuestions(bank?.questions||bank||[])};
    localStorage.setItem(bankKey(year,month),JSON.stringify(value));
    try { window.macroxelElectron?.guardarOperacion?.('banco-preguntas-capacitacion'); } catch (_) {}
    return value;
  }
  function bankStats(year,month) {
    const q=loadBank(year,month).questions; const open=q.filter(x=>x.type==='open').length; const choice=q.filter(x=>x.type==='choice').length;
    return {open,choice,total:q.length,complete:open===10&&choice===10};
  }
  function buildExam(year, month) {
    const rows=loadProgram(year).filter(r=>Number(r.month)===Number(month));
    const bank=loadBank(year,month);
    const title=rows.map(r=>String(r.tema||'').trim()).filter(Boolean).join(' / ') || topicForMonth(month).title;
    const objective=rows.map(r=>String(r.objetivo||'').trim()).filter(Boolean).join(' | ') || topicForMonth(month).objective;
    const pnos=[]; rows.forEach(r=>pnos.push(...parsePnos(r.pnos||[])));
    return { year:Number(year), month:Number(month), title, objective, pnos:parsePnos(pnos), topics:clone(rows), questions:clone(bank.questions) };
  }
  function examForRecord(record) {
    if(record?.examSnapshot?.questions?.length) return clone(record.examSnapshot);
    return buildExam(record?.year,record?.month);
  }

  function loadReleaseOverride(year, month, user) {
    return safeJSON(localStorage.getItem(releaseKey(year,month,user)), null);
  }
  function setReleaseOverride(year, month, user, details = {}) {
    const value = { year:Number(year), month:Number(month), user:String(user||'').trim(), releasedAt:new Date().toISOString(), releasedBy:currentUser(), ...details };
    localStorage.setItem(releaseKey(year,month,user), JSON.stringify(value));
    try { window.macroxelElectron?.guardarOperacion?.('liberacion-examen-capacitacion'); } catch (_) {}
    return value;
  }
  function clearReleaseOverride(year, month, user) {
    localStorage.removeItem(releaseKey(year,month,user));
  }
  function archiveExamRecord(record, reason = 'RELIBERACIÓN ADMINISTRADOR') {
    if(!record) return null;
    const copy=clone(record);
    copy.archivedAt=new Date().toISOString();
    copy.archiveReason=reason;
    copy.originalStorageKey=record.storageKey || examKey(record.year,record.month,record.user);
    copy.storageKey=archiveKey(record);
    copy.isArchived=true;
    localStorage.setItem(copy.storageKey, JSON.stringify(copy));
    return copy;
  }

  function normalizeStoredExamRecord(record) {
    if (!record || typeof record !== 'object') return record;
    let changed = false;
    if (record.finalization === 'AUTOMÁTICA POR TIEMPO') {
      record.finalized = false;
      record.finalizedAt = '';
      record.score = null;
      delete record.points;
      delete record.breakdown;
      record.finalization = '';
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(record, 'deadlineAt')) { delete record.deadlineAt; changed = true; }
    if (Number(record.version || 0) < 4) { record.version = 4; changed = true; }
    if (changed && record.storageKey) localStorage.setItem(record.storageKey, JSON.stringify(record));
    return record;
  }
  function loadExamRecord(year, month, user) {
    return normalizeStoredExamRecord(safeJSON(localStorage.getItem(examKey(year, month, user)), null));
  }
  function saveExamRecord(record) {
    localStorage.setItem(record.storageKey, JSON.stringify(record));
    try { window.macroxelElectron?.guardarOperacion?.('examen-capacitacion'); } catch (_) {}
  }
  function activeUsersForTraining() {
    const raw = safeJSON(localStorage.getItem('macroxel:usuarios_sistema_v1'), []);
    const rows = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    return rows.map(u => ({
      usuario:String(u?.usuario || '').trim(),
      rol:String(u?.rol || 'VENDEDOR').trim().toUpperCase(),
      estado:String(u?.estado || 'ACTIVO').trim().toUpperCase()
    })).filter(u => {
      const key=norm(u.usuario);
      if(!u.usuario || seen.has(key) || u.estado !== 'ACTIVO' || u.rol === 'ADMINISTRADOR' || key === 'admin') return false;
      seen.add(key); return true;
    }).sort((a,b)=>a.usuario.localeCompare(b.usuario,'es'));
  }
  function releaseWindowInfo(year, month, date = new Date(), user = currentUser()) {
    const c=cfg();
    const key=monthKey(year,month);
    const nowKey=currentMonthKey(date);
    const from=String(c.capacitacionExamenMensualDesde || nowKey);
    const hasTopic=loadProgram(year).some(r=>Number(r.month)===Number(month));
    const complete=bankStats(year,month).complete;
    const record=loadExamRecord(year,month,user);
    const override=loadReleaseOverride(year,month,user);
    const day=Number(date.getDate());
    const firstWeek=key===nowKey && day>=1 && day<=7;
    const releasedByCalendar=key<=nowKey;
    const standardEligible=!!c.examenMensualCapacitacion && hasTopic && complete && key>=from && releasedByCalendar;
    const eligible=!!override || standardEligible;
    const pending=eligible && !record?.finalized;
    const carriedPending=pending && (key<nowKey || !firstWeek);
    return { key, nowKey, from, day, firstWeek, carriedPending, pending, eligible, standardEligible, override, record, hasTopic, complete, enabled:!!c.examenMensualCapacitacion };
  }
  function examReleased(year, month, date = new Date()) {
    if (isAdmin()) return true;
    const info=releaseWindowInfo(year,month,date,currentUser());
    return !!info.pending;
  }
  function pendingExamForUser(date=new Date(), user=currentUser()) {
    const c=cfg();
    if(!c.examenMensualCapacitacion) return null;
    const nowKey=currentMonthKey(date);
    const fromRaw=String(c.capacitacionExamenMensualDesde || nowKey);
    const match=/^(\d{4})-(\d{2})$/.exec(fromRaw);
    let y=match?Number(match[1]):date.getFullYear();
    let m=match?Number(match[2]):date.getMonth()+1;
    const endY=date.getFullYear(), endM=date.getMonth()+1;
    let guard=0;
    while((y<endY || (y===endY && m<=endM)) && guard<240){
      const info=releaseWindowInfo(y,m,date,user);
      if(info.pending) return { year:y, month:m, info };
      m+=1; if(m>12){m=1;y+=1;} guard+=1;
    }
    return null;
  }
  function trainingCompliance(year,month,date=new Date()) {
    const users=activeUsersForTraining();
    return users.map(u=>{
      const record=loadExamRecord(year,month,u.usuario);
      let status='PENDIENTE';
      if(record?.finalized) status='REALIZADO';
      else if(record?.startedAt) status='EN PROCESO';
      return { ...u, status, record, score:record?.finalized?Number(record.score||0):null };
    });
  }

  function keywordCoverage(answer, groups = []) {
    const text = norm(answer);
    if (!text || !groups.length) return 0;
    let matched = 0;
    groups.forEach(group => {
      const alternatives = Array.isArray(group) ? group : [group];
      if (alternatives.some(k => text.includes(norm(k)))) matched += 1;
    });
    return matched / groups.length;
  }
  function evaluate(record) {
    const exam = examForRecord(record);
    let points = 0; const breakdown = [];
    exam.questions.forEach(q => {
      const response = record.answers?.[q.id];
      if (q.type === 'choice') {
        const earned = Number(response) === Number(q.correct) ? 1 : 0;
        points += earned; breakdown.push({ id:q.id, earned, max:1 });
      } else {
        const respuestaNormalizada = norm(response); const respuestaModelo = norm(q.answer);
        const coverage = respuestaNormalizada && respuestaModelo && respuestaNormalizada.includes(respuestaModelo) ? 1 : keywordCoverage(response, q.keywords);
        const earned = Math.round(coverage * 100) / 100; points += earned; breakdown.push({ id:q.id, earned, max:1 });
      }
    });
    const total=exam.questions.length || 1;
    const score = Math.max(0, Math.min(100, Math.round((points / total) * 100)));
    return { points:Math.round(points * 100) / 100, total:exam.questions.length, score, breakdown };
  }

  let selectedYear = new Date().getFullYear();
  let selectedMonth = new Date().getMonth() + 1;
  let activeRecord = null;
  let adminReviewKey = '';
  let showAnswerKey = false;
  let programSaveTimer = null;
  let bankSaveTimer = null;
  let bankPanelOpen = false;
  let compliancePanelOpen = false;

  function selectMonth(month) {
    selectedMonth=Math.max(1,Math.min(12,Number(month)||1));
    const m=document.getElementById('capacitacion-mes-examen');
    if(m)m.value=String(selectedMonth);
  }
  function openBankPanel(month) {
    if(!isAdmin()) return;
    selectMonth(month);
    adminReviewKey=''; activeRecord=null; showAnswerKey=false;
    renderBank(); renderRelease(); renderExam(null,true); renderExamProgressStatus(null); renderExamRelations();
    const overlay=document.getElementById('capacitacion-banco-overlay');
    const title=document.getElementById('capacitacion-banco-mes-titulo');
    if(title) title.textContent=`BANCO DE PREGUNTAS · ${MONTHS[selectedMonth-1]} ${selectedYear}`;
    const temas=document.getElementById('capacitacion-banco-temas');
    if(temas){const rows=loadProgram(selectedYear).filter(r=>Number(r.month)===Number(selectedMonth));temas.textContent=rows.length?`TEMAS PROGRAMADOS: ${rows.map(r=>r.tema).filter(Boolean).join(' · ')}`:'SIN TEMA PROGRAMADO PARA ESTE MES';}
    if(overlay){overlay.hidden=false;bankPanelOpen=true;setTimeout(()=>overlay.querySelector('button,textarea,input,select')?.focus?.(),30);}
  }
  function closeBankPanel() {
    const overlay=document.getElementById('capacitacion-banco-overlay');
    if(overlay) overlay.hidden=true;
    bankPanelOpen=false;
  }

  function setupSelectors() {
    const year = document.getElementById('capacitacion-anio');
    const month = document.getElementById('capacitacion-mes-examen');
    if (year && !year.value) year.value = String(selectedYear);
    if (month && !month.options.length) month.innerHTML = MONTHS.map((m,i) => `<option value="${i+1}">${m}</option>`).join('');
    if (month) month.value = String(selectedMonth);
  }

  function renderProgram() {
    const table = document.getElementById('capacitacion-programa-body'); if (!table) return;
    const rows = loadProgram(selectedYear); const admin = isAdmin();
    table.innerHTML = rows.map((r, i) => `
      <tr data-program-row="${i}" data-topic-id="${esc(r.id||'')}">
        <td>${admin ? `<select data-field="month" class="cap-month-select">${MONTHS.map((m,mi)=>`<option value="${mi+1}" ${Number(r.month)===mi+1?'selected':''}>${m}</option>`).join('')}</select>` : `<strong>${MONTHS[(Number(r.month)||1)-1]}</strong>`}</td>
        <td><textarea data-field="tema" ${admin ? '' : 'readonly'}>${esc(r.tema)}</textarea></td>
        <td><textarea data-field="objetivo" ${admin ? '' : 'readonly'}>${esc(r.objetivo)}</textarea></td>
        <td><input data-field="modalidad" value="${esc(r.modalidad)}" ${admin ? '' : 'readonly'}></td>
        <td><input data-field="duracion" value="${esc(r.duracion)}" ${admin ? '' : 'readonly'}></td>
        <td><input data-field="responsable" value="${esc(r.responsable)}" ${admin ? '' : 'readonly'}></td>
        <td><input data-field="evidencia" value="${esc(r.evidencia)}" ${admin ? '' : 'readonly'}></td>
        <td><input data-field="pnos" value="${esc(r.pnos || '')}" ${admin ? '' : 'readonly'} placeholder="EJ. 05,06"><div class="cap-pno-links">${pnoLinksHtml(r.pnos)}</div></td>
        <td class="cap-program-actions"><button class="btn secondary cap-open-bank" type="button" data-cap-open-bank="${Number(r.month)||1}">${admin?'Preguntas':'Ver examen'}</button>${admin?`<button class="btn danger cap-delete-topic" type="button" data-cap-topic-delete="${i}">Eliminar tema</button>`:''}</td>
      </tr>`).join('') || '<tr><td colspan="9">NO HAY TEMAS PROGRAMADOS. EL ADMINISTRADOR PUEDE AGREGAR UNO.</td></tr>';
    document.getElementById('btn-capacitacion-restaurar')?.toggleAttribute('hidden', !admin);
    document.getElementById('btn-capacitacion-agregar-tema')?.toggleAttribute('hidden', !admin);
    const note = document.getElementById('capacitacion-programa-admin-note');
    if (note) note.textContent = admin ? 'ADMINISTRADOR: PUEDES AGREGAR, ELIMINAR, CAMBIAR DE MES Y EDITAR CADA TEMA. LAS PREGUNTAS SE ADMINISTRAN EN UN PANEL SEPARADO.' : 'PROGRAMA AUTORIZADO PARA CONSULTA. LA EDICIÓN ESTÁ RESERVADA AL ADMINISTRADOR.';
  }
  function programFromDOM() {
    return Array.from(document.querySelectorAll('#capacitacion-programa-body tr[data-program-row]')).map((tr, i) => {
      const get = f => String(tr.querySelector(`[data-field="${f}"]`)?.value || '').trim().toUpperCase();
      const month=Math.max(1,Math.min(12,Number(tr.querySelector('[data-field="month"]')?.value || loadProgram(selectedYear)[i]?.month || 1)||1));
      return { id:String(tr.dataset.topicId||`TEMA-${selectedYear}-${Date.now()}-${i}`), month, tema:get('tema'), objetivo:get('objetivo'), modalidad:get('modalidad'), duracion:get('duracion'), responsable:get('responsable'), evidencia:get('evidencia'), pnos:get('pnos') };
    });
  }
  function selectedRelatedPnos() {
    const rows=loadProgram(selectedYear).filter(r=>Number(r.month)===Number(selectedMonth));
    const all=[];
    rows.forEach(r=>all.push(...parsePnos(r.pnos || [])));
    if(!all.length) all.push(...parsePnos(DEFAULT_PNO_LINKS[selectedMonth] || []));
    return parsePnos(['15',...all]);
  }
  function renderExamRelations() {
    const box=document.getElementById('capacitacion-pnos-relacionados'); if(!box)return;
    const ids=selectedRelatedPnos();
    box.innerHTML=`<strong>PNO relacionados con esta capacitación:</strong>${pnoLinksHtml(ids)}`;
  }
  function addProgramTopic() {
    if(!isAdmin())return;
    const rows=loadProgram(selectedYear);
    const responsable=String(pharmacyData().responsable || 'RESPONSABLE SANITARIO').toUpperCase();
    rows.push({id:`TEMA-${selectedYear}-${Date.now()}`,month:selectedMonth,tema:'NUEVO TEMA DE CAPACITACIÓN',objetivo:'DESCRIBE EL OBJETIVO DE LA CAPACITACIÓN.',modalidad:'INTERNA',duracion:'2 HORAS',responsable,evidencia:'LISTA DE ASISTENCIA Y EVALUACIÓN',pnos:''});
    saveProgram(selectedYear,rows);renderProgram();
  }
  function deleteProgramTopic(index) {
    if(!isAdmin())return;
    const rows=loadProgram(selectedYear); const i=Number(index);
    if(!Number.isInteger(i)||!rows[i])return;
    if(!confirm(`¿ELIMINAR EL TEMA "${String(rows[i].tema||'').slice(0,80)}" DEL PROGRAMA?`))return;
    rows.splice(i,1);saveProgram(selectedYear,rows);renderProgram();renderExamRelations();
  }

  function bankQuestionHtml(q,index) {
    const label=q.type==='choice'?'OPCIÓN MÚLTIPLE':'PREGUNTA ABIERTA';
    const body=q.type==='open' ? `
      <div class="cap-bank-grid"><div class="field cap-bank-wide"><label>Pregunta</label><textarea data-bank-field="text">${esc(q.text)}</textarea></div><div class="field cap-bank-wide"><label>Respuesta modelo (solo ADMIN)</label><textarea data-bank-field="answer">${esc(q.answer)}</textarea></div><div class="field cap-bank-wide"><label>Conceptos clave para calificación automática</label><input data-bank-field="keywords" value="${esc(keywordsToText(q.keywords))}" placeholder="GRUPO 1/SINÓNIMO; GRUPO 2/SINÓNIMO"><small>Separa conceptos obligatorios con ; y sinónimos aceptables con /.</small></div></div>` : `
      <div class="cap-bank-grid"><div class="field cap-bank-wide"><label>Pregunta</label><textarea data-bank-field="text">${esc(q.text)}</textarea></div>${q.options.map((op,oi)=>`<div class="field"><label>Opción ${String.fromCharCode(65+oi)}</label><input data-bank-field="option" data-option-index="${oi}" value="${esc(op)}"></div>`).join('')}<div class="field"><label>Respuesta correcta</label><select data-bank-field="correct">${q.options.map((_,oi)=>`<option value="${oi}" ${Number(q.correct)===oi?'selected':''}>${String.fromCharCode(65+oi)}</option>`).join('')}</select></div></div>`;
    return `<article class="cap-bank-question" data-bank-index="${index}" data-bank-type="${q.type}"><div class="cap-bank-qhead"><div><span>${esc(q.id)}</span><strong>${label}</strong></div><button class="btn danger cap-bank-delete" data-bank-delete="${index}" type="button">Eliminar</button></div>${body}</article>`;
  }
  function renderBank() {
    const panel=document.getElementById('capacitacion-banco-panel'); if(!panel)return;
    const admin=isAdmin(); panel.hidden=!admin; if(!admin)return;
    const bank=loadBank(selectedYear,selectedMonth); const stats=bankStats(selectedYear,selectedMonth);
    const list=document.getElementById('capacitacion-banco-list'); if(list) list.innerHTML=bank.questions.map(bankQuestionHtml).join('') || '<div class="cap-bank-empty">BANCO VACÍO.</div>';
    const status=document.getElementById('capacitacion-banco-estado'); if(status){status.textContent=stats.complete?`COMPLETO · ${stats.open} ABIERTAS + ${stats.choice} OPCIÓN MÚLTIPLE`:`INCOMPLETO · ${stats.open}/10 ABIERTAS + ${stats.choice}/10 OPCIÓN MÚLTIPLE`;status.classList.toggle('ok',stats.complete);}
    const addOpen=document.getElementById('btn-capacitacion-agregar-abierta'); if(addOpen)addOpen.disabled=stats.open>=10;
    const addChoice=document.getElementById('btn-capacitacion-agregar-opcion'); if(addChoice)addChoice.disabled=stats.choice>=10;
  }
  function collectBankFromDOM() {
    const questions=[];
    document.querySelectorAll('#capacitacion-banco-list .cap-bank-question').forEach(card=>{
      const type=card.dataset.bankType==='choice'?'choice':'open'; const text=card.querySelector('[data-bank-field="text"]')?.value || '';
      if(type==='open') questions.push({type,text,answer:card.querySelector('[data-bank-field="answer"]')?.value||'',keywords:normalizeKeywords(card.querySelector('[data-bank-field="keywords"]')?.value||'')});
      else {
        const options=Array.from({length:4},(_,i)=>card.querySelector(`[data-bank-field="option"][data-option-index="${i}"]`)?.value||'');
        const correct=Number(card.querySelector('[data-bank-field="correct"]')?.value||0);
        questions.push({type,text,options,correct,answer:options[correct]||''});
      }
    });
    return {version:3,year:selectedYear,month:selectedMonth,questions:normalizeBankQuestions(questions)};
  }
  function saveBankFromDOM() {
    if(!isAdmin())return;
    saveBank(selectedYear,selectedMonth,collectBankFromDOM());
    renderBank(); renderRelease(); renderExam(activeRecord, !activeRecord || isAdmin()); renderExamRelations();
  }
  function addBankQuestion(type) {
    if(!isAdmin())return; const bank=loadBank(selectedYear,selectedMonth); const stats=bankStats(selectedYear,selectedMonth);
    if(type==='open' && stats.open>=10) return alert('YA EXISTEN 10 PREGUNTAS ABIERTAS. ELIMINA UNA ANTES DE AGREGAR OTRA.');
    if(type==='choice' && stats.choice>=10) return alert('YA EXISTEN 10 PREGUNTAS DE OPCIÓN MÚLTIPLE. ELIMINA UNA ANTES DE AGREGAR OTRA.');
    if(type==='choice') bank.questions.push({type:'choice',text:'NUEVA PREGUNTA DE OPCIÓN MÚLTIPLE',options:['OPCIÓN A','OPCIÓN B','OPCIÓN C','OPCIÓN D'],correct:0,answer:'OPCIÓN A'});
    else bank.questions.splice(stats.open,0,{type:'open',text:'NUEVA PREGUNTA ABIERTA',answer:'RESPUESTA MODELO',keywords:[['CONCEPTO CLAVE']]});
    saveBank(selectedYear,selectedMonth,bank); renderBank(); renderRelease(); renderExam(null,true);
  }
  function deleteBankQuestion(index) {
    if(!isAdmin())return; const bank=loadBank(selectedYear,selectedMonth); const i=Number(index); if(!Number.isInteger(i)||!bank.questions[i])return;
    if(!confirm('¿ELIMINAR ESTA PREGUNTA? EL EXAMEN NO SE LIBERARÁ SI QUEDA CON MENOS DE 10 PREGUNTAS DE CADA TIPO.'))return;
    bank.questions.splice(i,1); saveBank(selectedYear,selectedMonth,bank); renderBank(); renderRelease(); renderExam(null,true);
  }
  function restoreBank() {
    if(!isAdmin() || !confirm('¿RESTAURAR LAS 20 PREGUNTAS BASE DEL MES SELECCIONADO? SE REEMPLAZARÁN LOS CAMBIOS DEL BANCO DE ESTE MES.'))return;
    localStorage.removeItem(bankKey(selectedYear,selectedMonth)); renderBank(); renderRelease(); renderExam(null,true);
  }

  function statusLabel(record) {
    if (!record) return 'NO INICIADO';
    if (record.finalized) return `FINALIZADO · ${Number(record.score || 0)} / 100`;
    if (record.startedAt) return 'EN PROCESO';
    return 'NO INICIADO';
  }
  function ensureUserRecord(year, month) {
    const user = currentUser(); let record = loadExamRecord(year, month, user);
    if (!record) {
      if(!bankStats(year,month).complete) return null;
      const now = Date.now(); const snapshot=buildExam(year,month);
      record = { version:4, storageKey: examKey(year, month, user), year:Number(year), month:Number(month), user, role:String(currentSession().rol || ''), title:snapshot.title, examSnapshot:snapshot, startedAt:new Date(now).toISOString(), finalized:false, finalizedAt:'', score:null, answers:{} };
      saveExamRecord(record);
    } else if(!record.examSnapshot?.questions?.length) {
      record.examSnapshot=buildExam(year,month); record.version=4; saveExamRecord(record);
    }
    return record;
  }
  function finalizeRecord(record) {
    if (!record || record.finalized) return record;
    const result = evaluate(record); record.finalized = true; record.finalizedAt = new Date().toISOString(); record.score = result.score; record.points = result.points; record.breakdown = result.breakdown; record.finalization = 'USUARIO'; saveExamRecord(record); return record;
  }

  function renderExam(record = null, preview = false) {
    const host = document.getElementById('capacitacion-examen-preguntas'); if (!host) return;
    const exam = record ? examForRecord(record) : buildExam(selectedYear, selectedMonth); const admin = isAdmin(); const answers = record?.answers || {}; const locked = preview || !!record?.finalized;
    host.innerHTML = exam.questions.length ? exam.questions.map((q, index) => {
      const n=index+1;
      if(q.type==='open') return `<article class="cap-question" data-qid="${q.id}"><div class="cap-qhead"><span>${n}</span><strong>PREGUNTA ABIERTA</strong></div><p>${esc(q.text)}</p><textarea data-exam-answer="${q.id}" ${locked?'readonly':''} placeholder="ESCRIBE TU RESPUESTA...">${esc(answers[q.id]||'')}</textarea></article>`;
      return `<article class="cap-question" data-qid="${q.id}"><div class="cap-qhead"><span>${n}</span><strong>OPCIÓN MÚLTIPLE</strong></div><p>${esc(q.text)}</p><div class="cap-options">${q.options.map((op,oi)=>`<label><input type="radio" name="cap-${q.id}" value="${oi}" data-exam-answer="${q.id}" ${Number(answers[q.id])===oi?'checked':''} ${locked?'disabled':''}> <span>${esc(op)}</span></label>`).join('')}</div></article>`;
    }).join('') : '<div class="cap-bank-empty">NO HAY PREGUNTAS CONFIGURADAS PARA ESTE MES.</div>';
    const title=document.getElementById('capacitacion-examen-titulo'); if(title)title.textContent=`${MONTHS[selectedMonth-1]} ${selectedYear} · ${exam.title}`;
    const fin=document.getElementById('btn-capacitacion-finalizar'); if(fin)fin.disabled=preview||!record||!!record.finalized;
    const pdf=document.getElementById('btn-capacitacion-pdf-examen'); if(pdf)pdf.disabled=!record||!record.finalized;
    renderScore(record,preview); renderAnswerKey(exam,admin&&showAnswerKey); renderExamRelations();
  }
  function renderScore(record, preview = false) {
    const status=document.getElementById('capacitacion-examen-estado'); const score=document.getElementById('capacitacion-calificacion'); const started=document.getElementById('capacitacion-inicio'); const ended=document.getElementById('capacitacion-finalizado');
    const adminEditing=!!(isAdmin() && adminReviewKey && record?.finalized);
    if(status)status.textContent=adminEditing ? 'FINALIZADO · EN REVISIÓN ADMINISTRATIVA' : (preview?'VISTA PREVIA ADMINISTRADOR':statusLabel(record));
    if(score){score.value=record?.finalized?String(Number(record.score||0)):'PENDIENTE';score.readOnly=!adminEditing;score.type=adminEditing?'number':'text';if(adminEditing){score.min='0';score.max='100';score.step='1';}else{score.removeAttribute('min');score.removeAttribute('max');score.removeAttribute('step');}}
    const saveScore=document.getElementById('btn-capacitacion-guardar-calificacion'); if(saveScore)saveScore.hidden=!adminEditing;
    if(started)started.textContent=record?.startedAt?new Date(record.startedAt).toLocaleString('es-MX'):'—';
    if(ended)ended.textContent=record?.finalizedAt?new Date(record.finalizedAt).toLocaleString('es-MX'):'—';
  }
  function saveAdminScore() {
    if(!isAdmin() || !adminReviewKey || !activeRecord?.finalized) return false;
    const input=document.getElementById('capacitacion-calificacion');
    const value=Number(input?.value);
    if(!Number.isFinite(value) || value<0 || value>100){alert('CAPTURA UNA CALIFICACIÓN ENTRE 0 Y 100.');input?.focus?.();return false;}
    if(activeRecord.automaticScore===undefined || activeRecord.automaticScore===null) activeRecord.automaticScore=Number(activeRecord.score||0);
    activeRecord.score=Math.round(value);
    activeRecord.reviewedAt=new Date().toISOString();
    activeRecord.reviewedBy=currentUser();
    activeRecord.reviewType='REVISIÓN ADMINISTRATIVA';
    saveExamRecord(activeRecord);
    renderScore(activeRecord,true);renderHistory();renderCompliance();
    try{window.notificarSistema?.(`CALIFICACIÓN GUARDADA: ${activeRecord.score} / 100`,'Capacitación');}catch(_){}
    return true;
  }
  function renderAnswerKey(exam, visible) {
    const box=document.getElementById('capacitacion-respuestas-admin'); const btn=document.getElementById('btn-capacitacion-respuestas'); if(btn)btn.hidden=!isAdmin(); if(!box)return;
    box.hidden=!visible; if(!visible){box.innerHTML='';return;}
    box.innerHTML=`<h3>Respuestas correctas / criterios de evaluación</h3>${exam.questions.map((q,i)=>`<div class="cap-answer-key"><strong>${i+1}. ${esc(q.id)}</strong><span>${esc(q.type==='choice'?(q.options?.[q.correct]||q.answer):q.answer)}</span></div>`).join('')}`;
  }
  function renderRelease() {
    const c=cfg(); const stats=bankStats(selectedYear,selectedMonth); const released=examReleased(selectedYear,selectedMonth); const indicator=document.getElementById('capacitacion-liberacion-estado'); const open=document.getElementById('btn-capacitacion-abrir-examen'); const nowKey=currentMonthKey(); const selectedKey=monthKey(selectedYear,selectedMonth); let text='';
    const hasTopic=loadProgram(selectedYear).some(r=>Number(r.month)===Number(selectedMonth));
    const info=releaseWindowInfo(selectedYear,selectedMonth,new Date(),currentUser());
    if(isAdmin()) text=`ADMINISTRADOR · ${hasTopic?'TEMA PROGRAMADO':'SIN TEMA PROGRAMADO'} · BANCO ${stats.open}/10 ABIERTAS + ${stats.choice}/10 OPCIÓN MÚLTIPLE · CONTROL ${c.examenMensualCapacitacion?'ACTIVO':'DESACTIVADO'} · SE LIBERA EN LA PRIMERA SEMANA Y PERMANECE PENDIENTE HASTA FINALIZAR`;
    else if(!hasTopic) text='NO LIBERADO · NO HAY TEMA DE CAPACITACIÓN PROGRAMADO PARA ESTE MES';
    else if(!stats.complete) text=`NO LIBERADO · BANCO INCOMPLETO (${stats.open}/10 ABIERTAS + ${stats.choice}/10 OPCIÓN MÚLTIPLE)`;
    else if(!c.examenMensualCapacitacion) text='NO LIBERADO · EL CONTROL MENSUAL ESTÁ DESACTIVADO EN CONFIGURACIÓN';
    else if(selectedKey>nowKey) text='NO LIBERADO · MES FUTURO';
    else if(selectedKey<String(c.capacitacionExamenMensualDesde||nowKey)) text='NO LIBERADO · EL CONTROL SE ACTIVÓ DESPUÉS DE ESTE MES';
    else if(info.record?.finalized) text='REALIZADO · EL EXAMEN DE ESTE MES YA FUE FINALIZADO';
    else if(info.record?.startedAt) text='EN PROCESO · TU AVANCE ESTÁ GUARDADO · PUEDES CONTINUAR HASTA QUE DECIDAS FINALIZAR';
    else if(info.carriedPending) text='PENDIENTE · FUE LIBERADO EN SU PRIMERA SEMANA Y SEGUIRÁ DISPONIBLE HASTA QUE LO FINALICES';
    else text='LIBERADO · PRIMERA SEMANA DEL MES · SIN FECHA DE VENCIMIENTO HASTA FINALIZAR';
    if(indicator)indicator.textContent=text;
    if(open){open.disabled=!isAdmin()&&!released;open.textContent=isAdmin()?'Vista previa del examen':(loadExamRecord(selectedYear,selectedMonth,currentUser())?'Continuar examen':'Iniciar examen');}
  }

  function renderExamProgressStatus(record) {
    const el=document.getElementById('capacitacion-tiempo-restante'); if(!el)return;
    if(!record){el.textContent='SIN LÍMITE';return;}
    if(record.finalized){el.textContent='FINALIZADO';return;}
    const exam=examForRecord(record);
    const answered=exam.questions.reduce((total,q)=>{const v=record.answers?.[q.id];return total + ((v===0 || v==='0' || String(v??'').trim()!=='') ? 1 : 0);},0);
    el.textContent=`${answered} / ${exam.questions.length} GUARDADAS`;
  }

  function collectAnswer(target) {
    if (!activeRecord || activeRecord.finalized || isAdmin()) return; const qid=target?.dataset?.examAnswer;if(!qid)return;if(target.type==='radio'){if(!target.checked)return;activeRecord.answers[qid]=Number(target.value);}else activeRecord.answers[qid]=target.value;saveExamRecord(activeRecord); renderExamProgressStatus(activeRecord);
  }
  function allRecords() {
    const out=[];for(let i=0;i<localStorage.length;i+=1){const key=localStorage.key(i);if(!key||(!key.startsWith(EXAM_PREFIX)&&!key.startsWith(EXAM_ARCHIVE_PREFIX)))continue;const raw=safeJSON(localStorage.getItem(key),null);const record=key.startsWith(EXAM_ARCHIVE_PREFIX)?raw:normalizeStoredExamRecord(raw);if(record&&record.year)out.push(record);}return out.sort((a,b)=>String(b.startedAt||b.archivedAt||'').localeCompare(String(a.startedAt||a.archivedAt||'')));
  }
  function renderHistory() {
    const box=document.getElementById('capacitacion-historial');const tbody=document.getElementById('capacitacion-historial-body');if(!box||!tbody)return;const admin=isAdmin();box.hidden=false;const list = allRecords().filter(r => admin || String(r.user || '').toUpperCase() === currentUser());
    tbody.innerHTML=list.length?list.map(r=>`<tr><td>${esc(r.user)}</td><td>${esc(MONTHS[Number(r.month)-1]||r.month)} ${esc(r.year)}${r.isArchived?' · INTENTO ANTERIOR':''}</td><td>${esc(r.isArchived?'ARCHIVADO':(r.finalized?'FINALIZADO':'EN PROCESO'))}</td><td>${r.finalized?esc(String(r.score))+' / 100':'PENDIENTE'}</td><td>${esc(r.startedAt?new Date(r.startedAt).toLocaleString('es-MX'):'')}</td><td>${esc(r.finalizedAt?new Date(r.finalizedAt).toLocaleString('es-MX'):'')}</td><td>${admin ? `<button class="btn secondary cap-review" data-review-key="${esc(r.storageKey)}" type="button">Revisar</button>${r.finalized?` <button class="btn secondary cap-admin-pdf" data-review-key="${esc(r.storageKey)}" type="button">PDF</button>`:''}`:(r.finalized?`<button class="btn secondary cap-own-pdf" data-review-key="${esc(r.storageKey)}" type="button">PDF</button>`:'')}</td></tr>`).join(''):'<tr><td colspan="7">SIN EXÁMENES REGISTRADOS.</td></tr>';
  }

  function releaseExamForUser(year,month,user,{reset=false}={}) {
    if(!isAdmin())return false;
    if(!loadProgram(year).some(r=>Number(r.month)===Number(month))){alert('NO HAY TEMA PROGRAMADO PARA ESE MES.');return false;}
    if(!bankStats(year,month).complete){alert('EL BANCO DE PREGUNTAS DEL MES DEBE TENER 10 ABIERTAS Y 10 DE OPCIÓN MÚLTIPLE ANTES DE LIBERAR EL EXAMEN.');return false;}
    const key=examKey(year,month,user);
    const existing=loadExamRecord(year,month,user);
    if(existing && reset){archiveExamRecord(existing,'RELIBERACIÓN ADMINISTRADOR');localStorage.removeItem(key);}
    setReleaseOverride(year,month,user,{reset:!!reset,previousFinalized:!!existing?.finalized});
    try{window.macroxelElectron?.guardarOperacion?.('liberacion-examen-capacitacion');}catch(_){}
    return true;
  }
  async function adminReleaseUserExam(user,reset=false) {
    const existing=loadExamRecord(selectedYear,selectedMonth,user);
    const msg=reset && existing ? `¿VOLVER A LIBERAR EL EXAMEN DE ${MONTHS[selectedMonth-1]} ${selectedYear} A ${String(user).toUpperCase()}?\n\nEL INTENTO ACTUAL SE CONSERVARÁ EN EL HISTORIAL Y SE CREARÁ UN NUEVO INTENTO PENDIENTE.` : `¿LIBERAR EL EXAMEN DE ${MONTHS[selectedMonth-1]} ${selectedYear} A ${String(user).toUpperCase()}?`;
    const ok=typeof window.confirmarSistema==='function'?await window.confirmarSistema(msg,'Capacitación'):confirm(msg);
    if(!ok)return;
    if(releaseExamForUser(selectedYear,selectedMonth,user,{reset})){renderCompliance();renderHistory();try{window.notificarSistema?.(`EXAMEN LIBERADO A ${String(user).toUpperCase()}.`,'Capacitación');}catch(_){}}
  }
  function renderCompliance() {
    const panel=document.getElementById('capacitacion-cumplimiento-panel');
    const tbody=document.getElementById('capacitacion-cumplimiento-body');
    if(!panel||!tbody)return;
    const admin=isAdmin(); panel.hidden=!admin||!compliancePanelOpen; if(!admin)return;
    const monthSelect=document.getElementById('capacitacion-cumplimiento-mes');
    if(monthSelect && !monthSelect.options.length)monthSelect.innerHTML=MONTHS.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('');
    if(monthSelect)monthSelect.value=String(selectedMonth);
    const rows=trainingCompliance(selectedYear,selectedMonth);
    const done=rows.filter(r=>r.status==='REALIZADO').length;
    const progress=rows.filter(r=>r.status==='EN PROCESO').length;
    const pending=rows.filter(r=>r.status==='PENDIENTE').length;
    const summary=document.getElementById('capacitacion-cumplimiento-resumen');
    if(summary)summary.textContent=`${MONTHS[selectedMonth-1]} ${selectedYear} · USUARIOS ACTIVOS: ${rows.length} · REALIZADOS: ${done} · EN PROCESO: ${progress} · PENDIENTES: ${pending}`;
    tbody.innerHTML=rows.length?rows.map(r=>{
      const rec=r.record;
      let actions='';
      if(rec){
        actions=`<button class="btn secondary cap-review" data-review-key="${esc(rec.storageKey)}" type="button">${rec.finalized?'Evaluar / revisar':'Revisar avance'}</button>`;
        if(rec.finalized)actions+=` <button class="btn secondary cap-admin-pdf" data-review-key="${esc(rec.storageKey)}" type="button">PDF calificado</button>`;
        actions+=` <button class="btn warning cap-release-user" data-cap-user="${esc(r.usuario)}" data-cap-reset="1" type="button">Volver a liberar</button>`;
      }else{
        actions=`<button class="btn success cap-release-user" data-cap-user="${esc(r.usuario)}" data-cap-reset="0" type="button">Liberar examen</button>`;
      }
      return `<tr><td>${esc(r.usuario)}</td><td>${esc(r.rol)}</td><td><strong>${esc(r.status)}</strong></td><td>${r.score===null?'—':esc(String(r.score))+' / 100'}</td><td>${esc(rec?.startedAt?new Date(rec.startedAt).toLocaleString('es-MX'):'—')}</td><td>${esc(rec?.finalizedAt?new Date(rec.finalizedAt).toLocaleString('es-MX'):'—')}</td><td>${actions}</td></tr>`;
    }).join(''):'<tr><td colspan="7">NO HAY USUARIOS ACTIVOS PARA EVALUAR.</td></tr>';
  }
  function toggleCompliancePanel(force) {
    if(!isAdmin())return;
    compliancePanelOpen=typeof force==='boolean'?force:!compliancePanelOpen;
    renderCompliance();
    const panel=document.getElementById('capacitacion-cumplimiento-panel');
    const btn=document.getElementById('btn-capacitacion-examenes-realizados');
    if(btn)btn.textContent=compliancePanelOpen?'Cerrar exámenes realizados':'Exámenes realizados';
    if(compliancePanelOpen)panel?.scrollIntoView?.({behavior:'smooth',block:'start'});
  }

  function updateUserExamModuleAccess(date=new Date()) {
    const btn=document.querySelector?.('.nav-btn[data-module="programa-capacitacion"]');
    if(!btn)return false;
    if(isAdmin()){
      btn.innerHTML='🎓 Programa anual de capacitación <span>›</span>';
      btn.classList.remove('nav-oculto-permiso');
      return true;
    }
    const pending=pendingExamForUser(date,currentUser());
    const available=!!pending;
    btn.innerHTML='📝 Examen mensual <span>›</span>';
    btn.classList.toggle('nav-oculto-permiso',!available);
    const group=btn.closest?.('.nav-group');
    const key=group?.dataset?.groupPanel;
    if(available){
      group?.classList.remove('nav-oculto-permiso');
      if(key) document.querySelector?.(`.nav-category-toggle[data-group="${key}"]`)?.classList.remove('nav-oculto-permiso');
    }
    return available;
  }

  async function savePdfHtml(html, title, fileName, landscape = false) {
    if (typeof window.guardarPdfOrganizado === 'function') {
      const r = await window.guardarPdfOrganizado(html, 'Capacitación', { title, fileName, pageSize:'Letter', landscape, width:landscape?1200:900, height:1200, preferCSSPageSize:true });
      if (r?.ok || r?.canceled) return r;
    }
    if (window.macroxelElectron?.guardarPdfHtml) return window.macroxelElectron.guardarPdfHtml(html, { title, fileName, pageSize:'Letter', landscape, width:landscape?1200:900, height:1200, preferCSSPageSize:true });
    window.print?.(); return { ok:false, unsupported:true };
  }
  function fallbackPdfStyle(){return `<style>@page{size:Letter;margin:10mm}body{font-family:Arial,sans-serif;color:#111;font-size:9px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #777;padding:5px;vertical-align:top}th{background:#eee}</style>`;}
  function buildPnoStyleDocument(options) {
    if(docFmt()?.buildDocument)return docFmt().buildDocument(options);
    return `<!doctype html><html><head><meta charset="utf-8">${fallbackPdfStyle()}</head><body><h1>${esc(options.title)}</h1>${options.bodyHtml||''}</body></html>`;
  }
  function codeFor(parent,suffix,area='OPE') { return docFmt()?.formatCode?.(parent,suffix,area) || `FOR-${area}-FFG-${String(parent).padStart(2,'0')}-${suffix}`; }
  function pnoRefsText(ids) { return parsePnos(ids).map(id=>`${pnoCode(id)} · ${pnoTitle(id)}`).join(' | '); }

  async function exportProgramPdf() {
    const rows=loadProgram(selectedYear); const d=pharmacyData(); const code=codeFor('15','03');
    const body=`<table class="data-table"><thead><tr><th>MES</th><th>TEMA</th><th>OBJETIVO</th><th>MODALIDAD</th><th>DURACIÓN</th><th>RESPONSABLE</th><th>EVIDENCIA</th><th>PNO RELACIONADOS</th></tr></thead><tbody>${rows.map((r)=>`<tr><td>${MONTHS[(Number(r.month)||1)-1]}</td><td>${esc(r.tema)}</td><td>${esc(r.objetivo)}</td><td>${esc(r.modalidad)}</td><td>${esc(r.duracion)}</td><td>${esc(r.responsable)}</td><td>${esc(r.evidencia)}</td><td>${esc(pnoRefsText(['15',...parsePnos(r.pnos)]))}</td></tr>`).join('')}</tbody></table><div class="doc-sign"><div>ELABORÓ / IMPARTIÓ</div><div>RESPONSABLE SANITARIO</div></div>`;
    const html=buildPnoStyleDocument({title:`Programa anual de capacitación ${selectedYear}`,documentType:'FORMATO',code,relatedPnos:['15','02'],bodyHtml:body,landscape:true});
    return savePdfHtml(html,`Programa anual de capacitación ${selectedYear}`,`${code}_${selectedYear}.pdf`,true);
  }
  async function exportExamPdf(record) {
    if(!record?.finalized)return; const d=pharmacyData(); const exam=examForRecord(record); const code=codeFor('15','05'); const related=parsePnos(['15',...(exam.pnos||[])]);
    const meta=`<div class="doc-meta"><div><b>USUARIO EVALUADO</b>${esc(record.user)}</div><div><b>MES</b>${esc(MONTHS[record.month-1])} ${esc(record.year)}</div><div><b>INICIO</b>${esc(new Date(record.startedAt).toLocaleString('es-MX'))}</div><div><b>FINALIZACIÓN</b>${esc(new Date(record.finalizedAt).toLocaleString('es-MX'))}</div></div><div class="score-box">CALIFICACIÓN: ${esc(record.score)} / 100</div>`;
    const qBlocks=exam.questions.map((q,i)=>{const val=record.answers?.[q.id];const ans=q.type==='choice'?(q.options[Number(val)]||'SIN RESPUESTA'):String(val||'SIN RESPUESTA');return `<div class="question"><strong>${i+1}. ${esc(q.text)}</strong><div class="answer"><b>RESPUESTA DEL USUARIO:</b> ${esc(ans)}</div></div>`;});
    const html=buildPnoStyleDocument({title:`Evaluación de capacitación · ${exam.title}`,documentType:'FORMATO / EVALUACIÓN',code,relatedPnos:related,bodyBlocks:[`${meta}`,...qBlocks,`<div class="doc-sign"><div>USUARIO EVALUADO</div><div>RESPONSABLE SANITARIO / REVISÓ</div></div><div class="footnote">El PDF conserva las respuestas del usuario y su calificación; no expone la clave de respuestas al personal evaluado.</div>`],landscape:false});
    return savePdfHtml(html,`Examen de capacitación ${record.user}`,`${code}_${record.year}_${String(record.month).padStart(2,'0')}_${norm(record.user).replace(/\s+/g,'_').toUpperCase()}.pdf`,false);
  }

  function openSelectedExam() {
    adminReviewKey='';
    if(isAdmin()){activeRecord=null;renderExam(null,true);renderExamProgressStatus(null);showAnswerKey=false;renderAnswerKey(buildExam(selectedYear,selectedMonth),false);return;}
    if(!examReleased(selectedYear,selectedMonth))return;
    activeRecord=ensureUserRecord(selectedYear,selectedMonth); if(!activeRecord)return;
    renderExam(activeRecord,false);renderExamProgressStatus(activeRecord);renderHistory();renderRelease();
  }
  function reviewRecord(key) {
    const raw=safeJSON(localStorage.getItem(key),null);const record=key.startsWith(EXAM_ARCHIVE_PREFIX)?raw:normalizeStoredExamRecord(raw);if(!record)return;adminReviewKey=key;selectedYear=Number(record.year);selectMonth(Number(record.month));const y=document.getElementById('capacitacion-anio');if(y)y.value=String(selectedYear);activeRecord=record;renderBank();renderExam(record,true);renderExamProgressStatus(record);renderRelease();renderExamRelations();
    const panel=document.querySelector('.cap-exam-panel'); if(panel){panel.hidden=false;panel.scrollIntoView?.({behavior:'smooth',block:'start'});}
  }
  function render() {
    setupSelectors();
    const admin=isAdmin();
    if(!admin){const pending=pendingExamForUser(new Date(),currentUser());selectedYear=pending?.year || new Date().getFullYear();selectedMonth=pending?.month || new Date().getMonth()+1;const y=document.getElementById('capacitacion-anio');if(y)y.value=String(selectedYear);selectMonth(selectedMonth);}
    else {const yearEl=document.getElementById('capacitacion-anio');selectedYear=Math.max(2020,Math.min(2100,Number(yearEl?.value||selectedYear)||new Date().getFullYear()));const monthEl=document.getElementById('capacitacion-mes-examen');selectedMonth=Math.max(1,Math.min(12,Number(monthEl?.value||selectedMonth)||new Date().getMonth()+1));}
    renderProgram();renderBank();renderRelease();renderHistory();renderCompliance();activeRecord=null;renderExam(null,true);renderExamProgressStatus(null);renderExamRelations();document.querySelectorAll('[data-cap-admin-only]').forEach(el=>el.hidden=!admin);renderCompliance();
    const programPanel=document.getElementById('capacitacion-programa-panel'); if(programPanel)programPanel.hidden=!admin;
    const historyPanel=document.getElementById('capacitacion-historial-panel'); if(historyPanel)historyPanel.hidden=!admin;
    const annualActions=document.querySelector('.cap-module-header .header-actions-inline'); if(annualActions)annualActions.hidden=false;
    const title=document.querySelector('#programa-capacitacion .module-header h1'); if(title)title.textContent=admin?'Programa anual de capacitación':'Examen mensual de capacitación';
    const subtitle=document.querySelector('#programa-capacitacion .module-header p'); if(subtitle)subtitle.textContent=admin?'Programa, evaluaciones mensuales y evidencia documental de capacitación del personal.':'El examen se libera durante la primera semana del mes y permanece disponible hasta que lo finalices. Tu avance se guarda automáticamente para que puedas continuar después.';
    const examPanel=document.querySelector('.cap-exam-panel'); if(examPanel) examPanel.hidden=admin || !examReleased(selectedYear,selectedMonth);
    if(!admin){
      const existing=loadExamRecord(selectedYear,selectedMonth,currentUser());
      if(existing&&!existing.finalized){activeRecord=existing;renderExam(activeRecord,false);renderExamProgressStatus(activeRecord);} else {renderExam(null,true);renderExamProgressStatus(null);}
    }
    updateUserExamModuleAccess();
  }

  function prepare() {
    const root=document.getElementById('programa-capacitacion');if(!root||root.dataset.capPrepared==='1'){render();return;}root.dataset.capPrepared='1';setupSelectors();
    root.addEventListener('input',ev=>{
      if(ev.target.closest('#capacitacion-programa-body')&&isAdmin()){clearTimeout(programSaveTimer);programSaveTimer=setTimeout(()=>{saveProgram(selectedYear,programFromDOM());renderExamRelations();},250);}
      if(ev.target.closest('#capacitacion-banco-list')&&ev.target.matches('[data-bank-field]')&&isAdmin()){clearTimeout(bankSaveTimer);bankSaveTimer=setTimeout(saveBankFromDOM,300);}
      if(ev.target.matches('[data-exam-answer]'))collectAnswer(ev.target);
    });
    root.addEventListener('change',ev=>{
      if(ev.target.id==='capacitacion-anio'){selectedYear=Number(ev.target.value||new Date().getFullYear());closeBankPanel();render();}
      else if(ev.target.id==='capacitacion-mes-examen'){selectMonth(Number(ev.target.value||new Date().getMonth()+1));adminReviewKey='';activeRecord=null;renderBank();renderRelease();renderCompliance();renderExam(null,true);renderExamProgressStatus(null);renderExamRelations();}
      else if(ev.target.id==='capacitacion-cumplimiento-mes'&&isAdmin()){selectMonth(Number(ev.target.value||new Date().getMonth()+1));adminReviewKey='';activeRecord=null;renderBank();renderRelease();renderCompliance();renderExam(null,true);renderExamProgressStatus(null);renderExamRelations();}
      else if(ev.target.closest('#capacitacion-programa-body')&&ev.target.matches('[data-field]')&&isAdmin()){saveProgram(selectedYear,programFromDOM());if(ev.target.dataset.field==='month')renderProgram();renderExamRelations();}
      else if(ev.target.closest('#capacitacion-banco-list')&&ev.target.matches('[data-bank-field]')&&isAdmin())saveBankFromDOM();
      else if(ev.target.matches('[data-exam-answer]'))collectAnswer(ev.target);
    });
    root.addEventListener('click',async ev=>{
      if(ev.target?.id==='capacitacion-banco-overlay'){closeBankPanel();return;}
      const btn=ev.target.closest('button');if(!btn)return;
      if(btn.id==='btn-capacitacion-abrir-examen')openSelectedExam();
      else if(btn.id==='btn-capacitacion-agregar-tema')addProgramTopic();
      else if(btn.matches('[data-cap-topic-delete]'))deleteProgramTopic(btn.dataset.capTopicDelete);
      else if(btn.matches('[data-cap-open-bank]')){
        const month=Number(btn.dataset.capOpenBank||1);
        if(isAdmin()) openBankPanel(month);
        else {
          selectMonth(month); renderRelease(); renderExam(null,true); renderExamProgressStatus(null); renderExamRelations();
          const examPanel=document.querySelector('.cap-exam-panel'); if(examPanel){examPanel.hidden=false;examPanel.scrollIntoView?.({behavior:'smooth',block:'start'});}
        }
      }
      else if(btn.id==='btn-capacitacion-cerrar-banco')closeBankPanel();
      else if(btn.id==='btn-capacitacion-finalizar'){if (!activeRecord || activeRecord.finalized || isAdmin()) return;if(!confirm('¿FINALIZAR EL EXAMEN? AL FINALIZAR YA NO PODRÁS EDITAR TUS RESPUESTAS.'))return;activeRecord=finalizeRecord(activeRecord);renderExam(activeRecord,false);renderExamProgressStatus(activeRecord);renderHistory();renderCompliance();renderRelease();updateUserExamModuleAccess();try{window.notificarSistema?.(`EXAMEN FINALIZADO. CALIFICACIÓN: ${Number(activeRecord.score||0)} / 100`,'Capacitación');}catch(_){}setTimeout(()=>{try{window.showMainMenu?.();}catch(_){}},250);}
      else if(btn.id==='btn-capacitacion-pdf-examen'){if(activeRecord?.finalized)await exportExamPdf(activeRecord);}
      else if(btn.id==='btn-capacitacion-guardar-calificacion'&&isAdmin())saveAdminScore();
      else if(btn.id==='btn-capacitacion-examenes-realizados'&&isAdmin())toggleCompliancePanel();
      else if(btn.id==='btn-capacitacion-pdf-programa')await exportProgramPdf();
      else if(btn.id === 'btn-capacitacion-respuestas' && isAdmin()){showAnswerKey=!showAnswerKey;renderAnswerKey(activeRecord?examForRecord(activeRecord):buildExam(selectedYear,selectedMonth),showAnswerKey);btn.textContent=showAnswerKey?'Ocultar respuestas':'Ver respuestas';}
      else if(btn.id==='btn-capacitacion-restaurar'&&isAdmin()){if(!confirm('¿RESTAURAR EL PROGRAMA ANUAL BASE? SE REEMPLAZARÁN LOS CAMBIOS DEL AÑO SELECCIONADO.'))return;localStorage.removeItem(programKey(selectedYear));closeBankPanel();renderProgram();renderExamRelations();}
      else if(btn.id==='btn-capacitacion-agregar-abierta')addBankQuestion('open');
      else if(btn.id==='btn-capacitacion-agregar-opcion')addBankQuestion('choice');
      else if(btn.id==='btn-capacitacion-restaurar-banco')restoreBank();
      else if(btn.matches('[data-bank-delete]'))deleteBankQuestion(btn.dataset.bankDelete);
      else if(btn.classList.contains('cap-review')&&isAdmin())reviewRecord(btn.dataset.reviewKey||'');
      else if(btn.classList.contains('cap-admin-pdf')&&isAdmin()){const r=safeJSON(localStorage.getItem(btn.dataset.reviewKey||''),null);if(r?.finalized)await exportExamPdf(r);}
      else if(btn.classList.contains('cap-release-user')&&isAdmin())await adminReleaseUserExam(btn.dataset.capUser||'',btn.dataset.capReset==='1');
      else if(btn.classList.contains('cap-own-pdf')){const r=safeJSON(localStorage.getItem(btn.dataset.reviewKey||''),null);if(r?.finalized&&String(r.user||'').toUpperCase()===currentUser())await exportExamPdf(r);}
    });
    document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&bankPanelOpen)closeBankPanel();});
    render();
  }

  window.MacroxelCapacitacion=Object.freeze({
    VERSION:6, TOPICS, DEFAULT_PNO_LINKS, prepare, render, buildExam, evaluate, examReleased, releaseWindowInfo, pendingExamForUser, trainingCompliance, activeUsersForTraining, updateUserExamModuleAccess, releaseExamForUser, exportProgramPdf, exportExamPdf,
    loadBank, saveBank, bankStats, defaultBank, loadProgram, normalizeProgramRows
  });
  if(typeof document!=='undefined' && typeof document.addEventListener==='function') setInterval(()=>{try{updateUserExamModuleAccess();}catch(_){}},60000);
})();
