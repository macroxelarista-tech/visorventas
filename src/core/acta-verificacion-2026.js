/* Macroxel · Acta / autoverificación sanitaria AC-03 Rev. 9 · Marzo 2026 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'macroxel:acta_verificacion_sanitaria:v2';
  const LEGACY_KEY = 'macroxel:acta_verificacion_sanitaria_v1';
  const REVISION = 'COS-DESVS-P-01-M-01-AC-03 · REV. 9 / MARZO 2026';
  const SCORES = Object.freeze({
    '2': 'CUMPLE TOTALMENTE',
    '1': 'CUMPLE PARCIALMENTE',
    '0': 'NO CUMPLE',
    'NA': 'NO APLICA',
    '': 'PENDIENTE'
  });

  const P = (n, section, text, opts = {}) => Object.freeze({ n, section, text, ...opts });
  const POINTS = Object.freeze([
    P(1,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿Cuenta con Licencia Sanitaria o Aviso de Funcionamiento actualizado y en lugar visible?'),
    P(2,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿El giro corresponde con las actividades declaradas por el establecimiento?'),
    P(3,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','En caso de contar con Licencia Sanitaria, ¿cuenta con Aviso de Responsable Sanitario actualizado?'),
    P(4,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿El Responsable Sanitario cuenta con título profesional y la carrera corresponde con los requisitos aplicables?'),
    P(5,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿El Responsable Sanitario supervisa el cumplimiento de la regulación sanitaria en el manejo, selección, adquisición, conservación, distribución, control, preparación cuando aplique, dispensación e información de medicamentos y demás insumos para la salud?'),
    P(6,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿Las facturas o documentos amparan la tenencia legítima de los insumos e incluyen procedencia, cantidad, denominaciones, presentación, lote, caducidad y fecha de emisión?'),
    P(7,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','En caso de traspasos entre farmacias, ¿se realizan únicamente entre establecimientos de la misma razón social o filial y con justificación escrita?'),
    P(8,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿Cuenta con la edición vigente del Suplemento para establecimientos dedicados a la venta y suministro de medicamentos, dispositivos médicos y demás insumos para la salud?'),
    P(9,'I. DOCUMENTACIÓN LEGAL Y TÉCNICA','¿Cuenta con los PNO requeridos, vigentes y autorizados por el Responsable Sanitario, incluyendo adquisición, recepción, conservación, existencias, venta/suministro, devoluciones, auditorías, calibración, denuncias, destrucción, contingencias, desviaciones, limpieza, fauna nociva, quejas, farmacovigilancia/tecnovigilancia, mantenimiento, retiro de producto con simulacro y gestión de riesgos?'),

    P(10,'II. INFRAESTRUCTURA','¿El establecimiento es independiente de cualquier otro giro o casa habitación?'),
    P(11,'II. INFRAESTRUCTURA','En farmacias dentro de autoservicios o tiendas departamentales, ¿el área está separada físicamente de perecederos, bebidas alcohólicas y sustancias que puedan comprometer los insumos?'),
    P(12,'II. INFRAESTRUCTURA','¿Los medicamentos que requieren prescripción están separados físicamente de otros medicamentos y demás insumos para la salud?'),
    P(13,'II. INFRAESTRUCTURA','¿El establecimiento se observa limpio y en buenas condiciones de mantenimiento?'),
    P(14,'II. INFRAESTRUCTURA','¿Cuenta con termohigrómetro con calibración vigente trazable a patrón nacional o internacional y con su certificado?'),
    P(15,'II. INFRAESTRUCTURA','¿Cuenta con planta eléctrica o servicio alterno para mantener equipos críticos como refrigeración, congelación o sistema computacional?', {requires:'cold'}),
    P(16,'II. INFRAESTRUCTURA','Si no cuenta con planta eléctrica, ¿dispone de PNO para traslado de medicamentos refrigerados con configuración de contenedores isotérmicos, geles, producto, tiempo y ruta?', {requires:'cold'}),

    P(17,'III. PERSONAL','¿Cuenta con registros de capacitación del personal, incluida la evaluación de cada procedimiento que corresponda a sus actividades?'),
    P(18,'III. PERSONAL','¿El Responsable Sanitario se encuentra presente cuando corresponde y tiene auxiliares designados internamente, con evidencia y perfil adecuado?'),

    P(19,'IV. DISPENSACIÓN DE MEDICAMENTOS Y OTROS INSUMOS','¿Los medicamentos e insumos cuentan con registro sanitario o clave alfanumérica, lote y caducidad vigente impresos en caja y etiqueta?'),
    P(20,'IV. DISPENSACIÓN DE MEDICAMENTOS Y OTROS INSUMOS','¿No se comercializan insumos propiedad del Sector Salud, muestras médicas u originales de obsequio?'),
    P(21,'IV. DISPENSACIÓN DE MEDICAMENTOS Y OTROS INSUMOS','¿No se comercializan medicamentos fraccionados o fuera de su empaque original, salvo los casos expresamente permitidos por la regulación aplicable?'),
    P(22,'IV. DISPENSACIÓN DE MEDICAMENTOS Y OTROS INSUMOS','¿Los medicamentos e insumos para la salud cuentan con etiquetado en español?'),
    P(23,'IV. DISPENSACIÓN · PEDIDOS Y ENTREGA A DOMICILIO','¿Existe PNO para pedidos telefónicos, digitales o mediante aplicaciones que asegure la presentación o retención de la receta cuando sea requerida?', {requires:'delivery'}),
    P(24,'IV. DISPENSACIÓN · PEDIDOS Y ENTREGA A DOMICILIO','¿Los vehículos exclusivos para transporte y entrega garantizan y monitorean las condiciones de conservación indicadas en el etiquetado y cuentan con limpieza adecuada?', {requires:'delivery'}),
    P(25,'IV. DISPENSACIÓN · PEDIDOS Y ENTREGA A DOMICILIO','Cuando se utiliza transporte público o privado, ¿los insumos se encuentran envasados y empacados para conservar sus propiedades hasta la entrega?', {requires:'delivery'}),
    P(26,'IV. DISPENSACIÓN · PEDIDOS Y ENTREGA A DOMICILIO','Cuando se transportan medicamentos refrigerados, ¿existe PNO con configuración de contenedores isotérmicos, geles, producto, tiempo y ruta de traslado?', {requires:'deliveryCold'}),

    P(27,'V. CONSERVACIÓN DE LOS INSUMOS','¿Los insumos para la salud se encuentran colocados en anaqueles o mobiliario adecuado, sin contacto directo con piso, paredes o fuentes de contaminación?'),
    P(28,'V. CONSERVACIÓN DE LOS INSUMOS','¿Se aplica el sistema de Primeras Caducidades, Primeras Salidas (PCPS) y el personal conoce su aplicación?'),
    P(29,'V. CONSERVACIÓN DE LOS INSUMOS','¿Se conservan registros de temperatura y humedad relativa ambiental con la frecuencia establecida y dentro de los límites aplicables?'),
    P(30,'V. CONSERVACIÓN DE LOS INSUMOS','¿Los insumos para la salud están protegidos de exposición directa al sol y de condiciones que comprometan su estabilidad?'),
    P(31,'V. CONSERVACIÓN DE LOS INSUMOS','Cuando se manejan insumos de cadena fría, ¿el equipo de refrigeración/congelación es adecuado, exclusivo, limpio y ordenado?', {requires:'cold'}),
    P(32,'V. CONSERVACIÓN DE LOS INSUMOS','Cuando se manejan insumos de cadena fría, ¿se cuenta con registros de temperatura, mantenimiento y equipos de medición calibrados con evidencia documental?', {requires:'cold'}),

    P(33,'VI. CONTROL, SURTIDO Y REGISTRO DE ANTIBIÓTICOS','¿Los antibióticos se suministran únicamente mediante prescripción médica conforme a la regulación aplicable?', {requires:'antibiotics'}),
    P(34,'VI. CONTROL, SURTIDO Y REGISTRO DE ANTIBIÓTICOS','¿Existe un registro de adquisición y dispensación de antibióticos que permita trazabilidad por medicamento, presentación, cantidad, fecha y documento de entrada o salida?', {requires:'antibiotics'}),
    P(35,'VI. CONTROL, SURTIDO Y REGISTRO DE ANTIBIÓTICOS','¿El registro y la receta contienen la información requerida del médico y del surtimiento, incluyendo datos de identificación profesional y folio cuando corresponda?', {requires:'antibiotics'}),
    P(36,'VI. CONTROL, SURTIDO Y REGISTRO DE ANTIBIÓTICOS','En surtimientos parciales, ¿se registra o sella la cantidad surtida y la fecha, conservando la trazabilidad hasta completar el tratamiento?', {requires:'antibiotics'}),
    P(37,'VI. CONTROL, SURTIDO Y REGISTRO DE ANTIBIÓTICOS','Al completar el surtimiento, ¿la receta se retiene, registra y conserva conforme al periodo requerido, con su folio consecutivo?', {requires:'antibiotics'}),

    P(38,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿La recepción, registro, almacenamiento, manejo, vigilancia legal, prevención de desvíos, disponibilidad y control de estupefacientes y psicotrópicos son verificados por el Responsable Sanitario conforme al PNO?', {requires:'controlled'}),
    P(39,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Se implementan controles para adquisición, venta, suministro, dispensación, entradas y salidas, almacenamiento, inhabilitación/destrucción y medidas de seguridad de medicamentos de las fracciones I, II y III?', {requires:'controlled'}),
    P(40,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Cuenta con listado y copia de Licencia Sanitaria y Aviso de Responsable Sanitario de los proveedores de medicamentos controlados?', {requires:'controlled'}),
    P(41,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Cuenta con facturas o documentos de tenencia legítima de controlados y se conservan al menos tres años?', {requires:'controlled'}),
    P(42,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Existe gaveta o área de seguridad sólida, con cerradura/llave o área segregada, con acceso controlado y restringido?', {requires:'controlled'}),
    P(43,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','Si algún controlado requiere refrigeración, ¿el refrigerador cuenta con cerradura y llave?', {requires:'controlledCold'}),
    P(44,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Los libros de control por fracción están foliados, autorizados, actualizados, sin tachaduras o enmendaduras y firmados por el Responsable Sanitario?', {requires:'controlled'}),
    P(45,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Cuenta con sello que incluya razón social/denominación, domicilio, Responsable Sanitario con profesión y cédula, y fecha de surtido?', {requires:'controlled'}),
    P(46,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','En entrega domiciliaria de controlados, ¿la farmacia revisa y conserva la receta original, el personal está capacitado y la custodia permanece bajo responsabilidad de la farmacia hasta la entrega?', {requires:'controlledDelivery'}),
    P(47,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Está prohibida la entrega de medicamentos controlados por vía postal o paquetería?', {requires:'controlled'}),
    P(48,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿La destrucción o inhabilitación de medicamentos controlados se realiza conforme al procedimiento sanitario aplicable y, cuando corresponda, con verificador sanitario?', {requires:'controlled'}),
    P(49,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Cuenta con balance de estupefacientes o psicotrópicos y evidencia de la fecha/número del último balance?', {requires:'controlled'}),
    P(50,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','Para medicamentos de fracción I, ¿cuenta con aviso de previsiones de compra-venta con denominación genérica/distintiva, presentación y cantidad estimada para seis meses?', {requires:'controlled'}),
    P(51,'VII. MEDICAMENTOS CONTROLADOS: ESTUPEFACIENTES Y PSICOTRÓPICOS','¿Los medicamentos de fracción I se dispensan únicamente con recetas especiales emitidas por médicos autorizados conforme al mecanismo vigente?', {requires:'controlled'}),

    P(52,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Los magistrales se preparan conforme a fórmula prescrita y los oficinales conforme a la fórmula indicada en el Suplemento vigente?', {requires:'drugstore'}),
    P(53,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿La preparación y dispensación está a cargo de profesionales farmacéuticos o personal técnico químico-farmacéutico bajo supervisión, previo análisis de la prescripción?', {requires:'drugstore'}),
    P(54,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿La receta médica contiene los datos requeridos del prescriptor, paciente, prescripción, indicaciones/posología, fecha y firma?', {requires:'drugstore'}),
    P(55,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿En las áreas de preparación el personal evita comer, fumar, mascar goma, guardar alimentos u otras prácticas que comprometan calidad, identidad o seguridad?', {requires:'drugstore'}),
    P(56,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Se realiza examen médico al personal al menos una vez al año y después de ausencias por enfermedades transmisibles, excluyendo de preparación a personal con enfermedades infecciosas o lesiones expuestas?', {requires:'drugstore'}),
    P(57,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Se dispone, según aplique, de las ediciones vigentes de FEUM, Herbolaria, Homeopática y Suplemento, además de la receta médica?', {requires:'drugstore'}),
    P(58,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Los principios activos y materias primas son de calidad farmacéutica, con certificado de análisis, lote y caducidad/reanálisis, y provienen de proveedores autorizados?', {requires:'drugstore'}),
    P(59,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','Si maneja materias primas controladas, ¿presenta previsiones anuales y, en caso de importación, cuenta con el permiso sanitario correspondiente?', {requires:'drugstore'}),
    P(60,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿No se preparan medicamentos magistrales estériles?', {requires:'drugstore'}),
    P(61,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿La preparación con fármacos de alto riesgo se realiza en instalaciones dedicadas y autocontenidas diseñadas para ese fin?', {requires:'drugstore'}),
    P(62,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿El uso de remanentes no estériles considera caducidad, tiempo de uso una vez abierto y condiciones adecuadas de almacenamiento?', {requires:'drugstore'}),
    P(63,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Los reanálisis de principios activos y materias primas se realizan de forma completa conforme a FEUM al llegar a la fecha indicada por el fabricante?', {requires:'drugstore'}),
    P(64,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','Cuando se preparan lotes o cantidades mayores a una prescripción individual, ¿se documentan y controlan las condiciones de preparación, estabilidad, conservación y fecha de caducidad?', {requires:'drugstore'}),
    P(65,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Existen medidas documentadas para prevenir contaminación y contaminación cruzada durante la preparación?', {requires:'drugstore'}),
    P(66,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿La preparación, acondicionamiento y liberación se realizan conforme a buenas prácticas, con supervisión y controles de calidad definidos?', {requires:'drugstore'}),
    P(67,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿El profesional farmacéutico establece y documenta las condiciones de estabilidad, conservación y caducidad del preparado?', {requires:'drugstore'}),
    P(68,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Los envases utilizados para acondicionamiento cumplen las especificaciones aplicables?', {requires:'drugstore'}),
    P(69,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿La etiqueta en español incluye los datos necesarios del preparado, fechas, conservación, establecimiento, Responsable Sanitario, advertencias y código interno?', {requires:'drugstore'}),
    P(70,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Cada preparación magistral se registra en libro de control de recetas foliado/identificado y en el formato de preparación correspondiente?', {requires:'drugstore'}),
    P(71,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿El libro de control contiene fecha, médico y cédula, consecutivo de receta, fórmula, forma farmacéutica, material de acondicionamiento y persona que preparó?', {requires:'drugstore'}),
    P(72,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Las recetas reciben número consecutivo y se registran los datos mínimos de preparación y acondicionamiento?', {requires:'drugstore'}),
    P(73,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿El libro de recetas permite trazabilidad; si es electrónico, el sistema está validado, y al llenarse se archiva/conserva al menos un año?', {requires:'drugstore'}),
    P(74,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿La preparación de medicamentos oficinales se documenta en libro foliado o sistema electrónico validado y recibe número consecutivo?', {requires:'drugstore'}),
    P(75,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿El profesional farmacéutico y el personal técnico cuentan con bitácora personal para los cálculos?', {requires:'drugstore'}),
    P(76,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','Cuando se utilizan estupefacientes o psicotrópicos, ¿las recetas se registran en libros o sistema electrónico autorizado?', {requires:'drugstore'}),
    P(77,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','¿Cuenta con PNO para registro/preparación/acondicionamiento/etiquetado, prevención de contaminación cruzada, EPP y limpieza/sanitización de área y equipo?', {requires:'drugstore'}),
    P(78,'VIII. MEDICAMENTOS MAGISTRALES Y OFICINALES','Si utiliza tinturas madre o materias primas farmacéuticas, ¿cuenta con certificado de análisis, lote, caducidad/reanálisis y proveedor autorizado?', {requires:'drugstore'}),

    P(79,'IX. GESTIÓN INTEGRAL DE RESIDUOS','¿Los residuos generados se encuentran en área o contenedores específicos, separados, identificados y con control de acceso hasta su envío a destrucción?'),
    P(80,'IX. GESTIÓN INTEGRAL DE RESIDUOS','¿Cuenta con registro ante SEMARNAT como generador de residuos peligrosos cuando corresponda?'),
    P(81,'IX. GESTIÓN INTEGRAL DE RESIDUOS','Para la inactivación, ¿el personal usa EPP adecuado y se emplean contenedores específicos e identificados conforme a la caracterización CRETIB?'),
    P(82,'IX. GESTIÓN INTEGRAL DE RESIDUOS','¿La destrucción de residuos peligrosos se realiza mediante empresa autorizada y se conservan los manifiestos de entrega, transporte y recepción correspondientes?')
  ]);

  const STATE = { prepared:false, saveTimer:0 };
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
  const today = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

  function pharmacy(){
    try { return typeof global.obtenerDatosFarmaciaActuales === 'function' ? (global.obtenerDatosFarmaciaActuales() || {}) : {}; }
    catch (_) { return {}; }
  }
  function userName(){
    try { return String(typeof global.usuarioActivo === 'function' ? global.usuarioActivo() : 'ADMIN').toUpperCase(); }
    catch (_) { return 'ADMIN'; }
  }
  function defaultData(){
    const f=pharmacy();
    return {
      revision:REVISION, fecha:today(), numero:'', tipoEstablecimiento:'FARMACIA',
      establecimiento:String(f.nombre||''), responsable:String(f.responsable||''), propietario:'', director:'', diasLaborales:'', horario:'',
      insumosVenta:'', lineasAutorizadas:'', revisor:'', comentarios:'', manejaAntibioticos:true, entregaDomicilio:false, cadenaFria:false,
      usuario:userName(), items:{}
    };
  }
  function normalizeScore(v){ const s=String(v??'').toUpperCase(); return ['2','1','0','NA'].includes(s)?s:''; }
  function normalizeData(raw={}){
    const d={...defaultData(), ...(raw&&typeof raw==='object'?raw:{})};
    d.tipoEstablecimiento=['FARMACIA','BOTICA','FARMACIA_CONTROLADOS','DROGUERIA'].includes(String(d.tipoEstablecimiento||''))?d.tipoEstablecimiento:'FARMACIA';
    d.manejaAntibioticos=d.manejaAntibioticos!==false;
    d.entregaDomicilio=!!d.entregaDomicilio;
    d.cadenaFria=!!d.cadenaFria;
    d.items=d.items&&typeof d.items==='object'?d.items:{};
    Object.keys(d.items).forEach(k=>{ const it=d.items[k]||{}; d.items[k]={score:normalizeScore(it.score), observacion:String(it.observacion||'')}; });
    return d;
  }
  function migrateLegacy(){
    try {
      const legacy=JSON.parse(localStorage.getItem(LEGACY_KEY)||'null');
      if(!legacy||typeof legacy!=='object') return null;
      return normalizeData({
        fecha:legacy.fecha||today(), numero:legacy.numero||'', establecimiento:legacy.establecimiento||pharmacy().nombre||'', responsable:legacy.responsable||pharmacy().responsable||'',
        revisor:legacy.revisor||'', comentarios:legacy.comentarios||'', legacyMigrated:true, items:{}
      });
    } catch(_){ return null; }
  }
  function loadData(){
    try {
      const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
      if(parsed) return normalizeData(parsed);
    } catch(_){}
    const migrated=migrateLegacy();
    if(migrated){ try{localStorage.setItem(STORAGE_KEY,JSON.stringify(migrated));}catch(_){} return migrated; }
    return defaultData();
  }
  function fieldValue(id){ return $(id)?.value ?? ''; }
  function checked(id){ return !!$(id)?.checked; }
  function collectData(){
    const prev=loadData();
    const d=normalizeData({
      ...prev,
      fecha:fieldValue('acta-verificacion-fecha')||today(), tipoEstablecimiento:fieldValue('acta-tipo-establecimiento')||'FARMACIA', numero:fieldValue('acta-verificacion-numero'),
      establecimiento:fieldValue('acta-verificacion-establecimiento'), responsable:fieldValue('acta-verificacion-responsable'), propietario:fieldValue('acta-propietario'),
      director:fieldValue('acta-director'), diasLaborales:fieldValue('acta-dias-laborales'), horario:fieldValue('acta-horario'),
      insumosVenta:fieldValue('acta-insumos-venta'), lineasAutorizadas:fieldValue('acta-lineas-autorizadas'), revisor:fieldValue('acta-verificacion-revisor'), comentarios:fieldValue('acta-verificacion-comentarios'),
      manejaAntibioticos:checked('acta-maneja-antibioticos'), entregaDomicilio:checked('acta-entrega-domicilio'), cadenaFria:checked('acta-cadena-fria'), usuario:userName(), items:{...prev.items}
    });
    document.querySelectorAll('#acta-verificacion-lista .acta-fila[data-point]').forEach(row=>{
      const n=String(row.dataset.point||'');
      d.items[n]={score:normalizeScore(row.querySelector('[data-acta-score]')?.value), observacion:String(row.querySelector('[data-acta-observacion]')?.value||'')};
    });
    return d;
  }
  function saveData(notify=false){
    const d=collectData();
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(d)); global.guardarEstadoElectronDebounced?.(); } catch(_){}
    if(notify){ try{global.notificarSistema?.('ACTA DE AUTOVERIFICACIÓN GUARDADA CORRECTAMENTE.','Acta sanitaria');}catch(_){} }
    return d;
  }
  function saveDebounced(wait=180){ clearTimeout(STATE.saveTimer); STATE.saveTimer=setTimeout(()=>{STATE.saveTimer=0;saveData(false);},Math.max(0,Number(wait)||0)); }

  function context(d=collectData()){
    const controlled=d.tipoEstablecimiento==='FARMACIA_CONTROLADOS';
    const drugstore=d.tipoEstablecimiento==='DROGUERIA';
    return {controlled, drugstore, antibiotics:!!d.manejaAntibioticos, delivery:!!d.entregaDomicilio, cold:!!d.cadenaFria};
  }
  function applies(point,d){
    const c=context(d), r=point.requires;
    if(!r) return true;
    if(r==='controlled') return c.controlled;
    if(r==='drugstore') return c.drugstore;
    if(r==='antibiotics') return c.antibiotics;
    if(r==='delivery') return c.delivery;
    if(r==='cold') return c.cold;
    if(r==='deliveryCold') return c.delivery && c.cold;
    if(r==='controlledCold') return c.controlled && c.cold;
    if(r==='controlledDelivery') return c.controlled && c.delivery;
    return true;
  }
  function applicablePoints(d=collectData()){ return POINTS.filter(p=>applies(p,d)); }
  function groupBySection(points){
    const map=new Map(); points.forEach(p=>{ if(!map.has(p.section))map.set(p.section,[]); map.get(p.section).push(p); }); return map;
  }
  function scoreOptions(value=''){
    return [['','PENDIENTE'],['2','2 · CUMPLE TOTALMENTE'],['1','1 · CUMPLE PARCIALMENTE'],['0','0 · NO CUMPLE'],['NA','— · NO APLICA']]
      .map(([v,l])=>`<option value="${v}"${v===value?' selected':''}>${l}</option>`).join('');
  }
  function updateSelectClass(el){
    if(!el)return; el.classList.remove('score-2','score-1','score-0','score-na');
    const v=String(el.value||'').toLowerCase(); if(v) el.classList.add(v==='na'?'score-na':`score-${v}`);
  }
  function renderList(){
    const d=collectData();
    const list=$('acta-verificacion-lista'); if(!list)return;
    const groups=groupBySection(applicablePoints(d));
    list.innerHTML=Array.from(groups.entries()).map(([section,points])=>`<section class="acta-seccion" data-acta-section="${esc(section)}"><div class="acta-seccion-titulo"><span>${esc(section)}</span><small>${points[0].n}–${points[points.length-1].n}</small></div><div class="acta-filas">${points.map(p=>{
      const it=d.items[String(p.n)]||{score:'',observacion:''};
      const cls=it.score==='2'?' cumplido':'';
      return `<div class="acta-fila${cls}" data-point="${p.n}" data-section="${esc(section)}"><div class="acta-numero">${p.n}</div><div class="acta-punto">${esc(p.text)}</div><div class="acta-cumple acta-estado-box"><select class="acta-calificacion" data-acta-score="${p.n}">${scoreOptions(it.score)}</select></div><div class="acta-observacion"><textarea data-acta-observacion="${p.n}" placeholder="OBSERVACIONES / EVIDENCIA">${esc(it.observacion)}</textarea></div></div>`;
    }).join('')}</div></section>`).join('');
    list.querySelectorAll('[data-acta-score]').forEach(sel=>{updateSelectClass(sel);sel.addEventListener('change',()=>{updateSelectClass(sel);sel.closest('.acta-fila')?.classList.toggle('cumplido',sel.value==='2');saveData(false);updateSummary();filterRows();});});
    list.querySelectorAll('[data-acta-observacion]').forEach(t=>{t.addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase();saveDebounced();});t.addEventListener('change',()=>saveData(false));});
    populateSectionFilter(groups);
    updateSummary(); filterRows();
  }
  function populateSectionFilter(groups){
    const sel=$('filtro-acta-seccion'); if(!sel)return; const old=sel.value;
    sel.innerHTML='<option value="">TODAS LAS SECCIONES</option>'+Array.from(groups.keys()).map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
    if(Array.from(sel.options).some(o=>o.value===old))sel.value=old;
  }
  function updateSummary(){
    const d=collectData(), pts=applicablePoints(d); let full=0, partial=0, na=0, pending=0;
    pts.forEach(p=>{const s=normalizeScore(d.items[String(p.n)]?.score); if(s==='2')full++; else if(s==='1')partial++; else if(s==='NA')na++; else if(s==='')pending++;});
    const evaluable=Math.max(0,pts.length-na); const pct=evaluable?Math.round(((full*2+partial)/(evaluable*2))*100):0;
    if($('acta-total-puntos'))$('acta-total-puntos').textContent=String(pts.length);
    if($('acta-total-cumplidos'))$('acta-total-cumplidos').textContent=String(full);
    if($('acta-total-pendientes'))$('acta-total-pendientes').textContent=String(pending);
    if($('acta-porcentaje'))$('acta-porcentaje').textContent=`${pct}%`;
    if($('acta-progreso-barra'))$('acta-progreso-barra').style.width=`${pct}%`;
    const cards=document.querySelectorAll('#acta-verificacion .acta-kpi span');
    if(cards[0])cards[0].textContent='Puntos aplicables'; if(cards[1])cards[1].textContent='Cumple totalmente'; if(cards[2])cards[2].textContent='Pendientes'; if(cards[3])cards[3].textContent='Avance ponderado';
    return {total:pts.length,full,partial,na,pending,evaluable,pct};
  }
  function statusForRow(row){ const s=normalizeScore(row.querySelector('[data-acta-score]')?.value); return s||'PENDIENTE'; }
  function filterRows(){
    const q=norm(fieldValue('buscar-acta-verificacion')), sec=fieldValue('filtro-acta-seccion'), status=fieldValue('filtro-acta-estado');
    let shown=0;
    document.querySelectorAll('#acta-verificacion-lista .acta-seccion').forEach(group=>{
      let groupShown=0;
      group.querySelectorAll('.acta-fila').forEach(row=>{
        const matchesSection=!sec||row.dataset.section===sec;
        const hay=!q||norm(`${row.dataset.point} ${row.dataset.section} ${row.querySelector('.acta-punto')?.textContent||''} ${row.querySelector('[data-acta-observacion]')?.value||''}`).includes(q);
        const matchesStatus=!status||statusForRow(row)===status;
        const visible=matchesSection&&hay&&matchesStatus; row.classList.toggle('oculta',!visible); if(visible){groupShown++;shown++;}
      });
      group.classList.toggle('oculta',groupShown===0);
    });
    $('acta-verificacion-vacio')?.classList.toggle('visible',shown===0);
  }
  function markVisible(score='2'){
    document.querySelectorAll('#acta-verificacion-lista .acta-fila:not(.oculta) [data-acta-score]').forEach(sel=>{sel.value=score;updateSelectClass(sel);sel.closest('.acta-fila')?.classList.toggle('cumplido',score==='2');});
    saveData(false);updateSummary();filterRows();
  }
  function fillForm(d){
    const map={
      'acta-verificacion-fecha':d.fecha,'acta-tipo-establecimiento':d.tipoEstablecimiento,'acta-verificacion-numero':d.numero,'acta-verificacion-establecimiento':d.establecimiento,
      'acta-verificacion-responsable':d.responsable,'acta-propietario':d.propietario,'acta-director':d.director,'acta-dias-laborales':d.diasLaborales,'acta-horario':d.horario,
      'acta-insumos-venta':d.insumosVenta,'acta-lineas-autorizadas':d.lineasAutorizadas,'acta-verificacion-revisor':d.revisor,'acta-verificacion-comentarios':d.comentarios
    };
    Object.entries(map).forEach(([id,v])=>{if($(id))$(id).value=v||'';});
    if($('acta-maneja-antibioticos'))$('acta-maneja-antibioticos').checked=!!d.manejaAntibioticos;
    if($('acta-entrega-domicilio'))$('acta-entrega-domicilio').checked=!!d.entregaDomicilio;
    if($('acta-cadena-fria'))$('acta-cadena-fria').checked=!!d.cadenaFria;
  }
  function render(){ fillForm(loadData()); renderList(); }

  function scoreLabel(s){ return SCORES[normalizeScore(s)]||'PENDIENTE'; }
  function buildPdfHtml(d=collectData()){
    const helper=global.MacroxelFormatoPNO, pts=applicablePoints(d), groups=groupBySection(pts), summary=updateSummary();
    const typeLabels={FARMACIA:'FARMACIA',BOTICA:'BOTICA',FARMACIA_CONTROLADOS:'FARMACIA · MANEJA MEDICAMENTOS CONTROLADOS',DROGUERIA:'DROGUERÍA'};
    const admin=`<div class="acta-pdf-admin"><div><b>FECHA DE REVISIÓN</b>${esc(d.fecha||'')}</div><div><b>REFERENCIA DEL ACTA</b>${esc(d.numero||'SIN FOLIO')}</div><div><b>TIPO DE ESTABLECIMIENTO</b>${esc(typeLabels[d.tipoEstablecimiento]||d.tipoEstablecimiento)}</div><div><b>REVISOR INTERNO</b>${esc(d.revisor||'PENDIENTE')}</div><div><b>PROPIETARIO / REPRESENTANTE</b>${esc(d.propietario||'PENDIENTE')}</div><div><b>PERSONA QUE DIRIGE / CARGO</b>${esc(d.director||'PENDIENTE')}</div><div><b>DÍAS LABORALES</b>${esc(d.diasLaborales||'NO CAPTURADO')}</div><div><b>HORARIO</b>${esc(d.horario||'NO CAPTURADO')}</div>${d.insumosVenta?`<div class="wide"><b>INSUMOS A LA VENTA</b>${esc(d.insumosVenta)}</div>`:''}${d.lineasAutorizadas?`<div class="wide"><b>LÍNEAS AUTORIZADAS / SOLICITADAS</b>${esc(d.lineasAutorizadas)}</div>`:''}</div>`;
    const resume=`<div class="acta-pdf-summary"><div><b>PUNTOS APLICABLES</b>${summary.total}</div><div><b>CUMPLE TOTALMENTE</b>${summary.full}</div><div><b>CUMPLE PARCIALMENTE</b>${summary.partial}</div><div><b>NO APLICA</b>${summary.na}</div><div><b>PENDIENTES</b>${summary.pending}</div><div><b>AVANCE PONDERADO</b>${summary.pct}%</div></div>`;
    const tables=Array.from(groups.entries()).map(([section,arr])=>`<section class="acta-pdf-section"><h2>${esc(section)}</h2><table class="data-table acta-pdf-table"><thead><tr><th>No.</th><th>Punto a verificar</th><th>Valor</th><th>Observaciones / evidencia</th></tr></thead><tbody>${arr.map(p=>{const it=d.items[String(p.n)]||{};return `<tr><td>${p.n}</td><td>${esc(p.text)}</td><td>${esc(scoreLabel(it.score))}</td><td>${esc(it.observacion||'')}</td></tr>`;}).join('')}</tbody></table></section>`).join('');
    const note=`<div class="acta-pdf-note"><b>REFERENCIA:</b> Lista interna de autoverificación alineada al ${esc(REVISION)} y a la guía de autoverificación de COFEPRIS para farmacias, boticas y droguerías. Este documento no sustituye el acta oficial emitida por la autoridad sanitaria.</div>`;
    const comments=d.comentarios?`<div class="acta-pdf-comments"><b>OBSERVACIONES GENERALES</b><p>${esc(d.comentarios)}</p></div>`:'';
    const signs=`<div class="acta-pdf-sign"><div>REVISÓ<br><b>${esc(d.revisor||'')}</b></div><div>RESPONSABLE SANITARIO<br><b>${esc(d.responsable||pharmacy().responsable||'')}</b></div></div>`;
    const body=`${note}${admin}${resume}${tables}${comments}${signs}`;
    const css=`.acta-pdf-note{border:1px solid #8ea8c0;background:#f7fbff;padding:5px 7px;margin-bottom:6px;font-size:6.8pt}.acta-pdf-admin{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;margin-bottom:6px}.acta-pdf-admin>div{border:1px solid #999;padding:4px;min-height:28px;font-size:6.5pt}.acta-pdf-admin b,.acta-pdf-summary b{display:block;color:#555;font-size:5.9pt;margin-bottom:2px}.acta-pdf-admin .wide{grid-column:span 2}.acta-pdf-summary{display:grid;grid-template-columns:repeat(6,1fr);gap:3px;margin-bottom:7px}.acta-pdf-summary>div{border:1px solid #999;padding:4px;text-align:center;font-weight:900}.acta-pdf-section{margin:0 0 8px;break-inside:auto}.acta-pdf-section h2{background:#0b4d86;color:#fff;padding:4px 6px;margin:0;font-size:8pt}.acta-pdf-table{font-size:6.2pt}.acta-pdf-table th:first-child,.acta-pdf-table td:first-child{width:28px;text-align:center}.acta-pdf-table th:nth-child(3),.acta-pdf-table td:nth-child(3){width:88px;text-align:center}.acta-pdf-table th:nth-child(4),.acta-pdf-table td:nth-child(4){width:150px}.acta-pdf-comments{border:1px solid #888;padding:6px;margin-top:6px;min-height:55px}.acta-pdf-comments p{white-space:pre-wrap}.acta-pdf-sign{display:grid;grid-template-columns:1fr 1fr;gap:36px;margin-top:22px;break-inside:avoid}.acta-pdf-sign>div{border-top:1px solid #222;padding-top:5px;text-align:center;min-height:32px}`;
    if(!helper?.buildDocument) return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;
    const code=helper.formatCode?.('10','04','OPE')||'FOR-OPE-FFP-10-04';
    return helper.buildDocument({title:'ACTA / LISTA DE AUTOVERIFICACIÓN SANITARIA',documentType:'FORMATO / AUTOVERIFICACIÓN',code,relatedPnos:['10','02'],validFrom:today(),version:'01',landscape:false,bodyHtml:body,extraCss:css});
  }
  async function exportPdf(){
    const d=saveData(false), html=buildPdfHtml(d), helper=global.MacroxelFormatoPNO, code=helper?.formatCode?.('10','04','OPE')||'FOR-OPE-FFP-10-04';
    if(typeof global.guardarPdfOrganizado==='function'){
      const r=await global.guardarPdfOrganizado(html,'Acta de verificación',{title:'Acta / Lista de autoverificación sanitaria',fileName:`${code}_AUTOVERIFICACION_${d.tipoEstablecimiento}_${d.fecha||today()}.pdf`,pageSize:'Letter',landscape:false,width:900,height:1200,preferCSSPageSize:true});
      if(r?.ok)global.notificarSistema?.('PDF DE AUTOVERIFICACIÓN GUARDADO CORRECTAMENTE.','Acta sanitaria');
      else if(!r?.canceled)global.notificarSistema?.(`NO SE PUDO GUARDAR EL PDF. ${String(r?.error||'')}`,'Acta sanitaria');
      return r;
    }
    return {ok:false,unsupported:true};
  }
  function printActa(){
    const html=buildPdfHtml(saveData(false)); const win=global.open?.('','_blank'); if(!win)return;
    win.document.open();win.document.write(html.replace('</body>','<script>window.onload=()=>setTimeout(()=>window.print(),250);<\/script></body>'));win.document.close();
  }
  async function resetActa(){
    let ok=true; try{ok=typeof global.confirmarSistema==='function'?await global.confirmarSistema('¿REINICIAR LA AUTOVERIFICACIÓN ACTUAL? SE CONSERVARÁ LA CONFIGURACIÓN DE LA FARMACIA.','Acta sanitaria'):confirm('¿Reiniciar acta?');}catch(_){}
    if(!ok)return;
    const keep=collectData(); const fresh=defaultData(); fresh.tipoEstablecimiento=keep.tipoEstablecimiento;fresh.manejaAntibioticos=keep.manejaAntibioticos;fresh.entregaDomicilio=keep.entregaDomicilio;fresh.cadenaFria=keep.cadenaFria;fresh.propietario=keep.propietario;fresh.director=keep.director;fresh.diasLaborales=keep.diasLaborales;fresh.horario=keep.horario;fresh.insumosVenta=keep.insumosVenta;fresh.lineasAutorizadas=keep.lineasAutorizadas;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(fresh));}catch(_){} render();
  }
  function applyTypeRules(){
    const type=fieldValue('acta-tipo-establecimiento');
    if(type==='FARMACIA_CONTROLADOS' && $('acta-maneja-antibioticos') && !$('acta-maneja-antibioticos').checked){ /* no force */ }
    renderList();saveData(false);
  }
  function prepare(){
    if(!$('acta-verificacion'))return;
    if(STATE.prepared){render();return;} STATE.prepared=true;
    const f=pharmacy(); let d=loadData(); if(!d.establecimiento&&f.nombre)d.establecimiento=f.nombre;if(!d.responsable&&f.responsable)d.responsable=f.responsable;fillForm(d);
    const filterStatus=$('filtro-acta-estado'); if(filterStatus)filterStatus.innerHTML='<option value="">TODOS</option><option value="2">CUMPLE TOTALMENTE</option><option value="1">CUMPLE PARCIALMENTE</option><option value="0">NO CUMPLE</option><option value="NA">NO APLICA</option><option value="PENDIENTE">PENDIENTE</option>';
    ['acta-verificacion-numero','acta-verificacion-establecimiento','acta-verificacion-responsable','acta-propietario','acta-director','acta-dias-laborales','acta-horario','acta-insumos-venta','acta-lineas-autorizadas','acta-verificacion-revisor','acta-verificacion-comentarios'].forEach(id=>{const el=$(id);if(!el)return;el.addEventListener('input',e=>{if(e.target.type!=='date')e.target.value=e.target.value.toUpperCase();saveDebounced();});el.addEventListener('change',()=>saveData(false));});
    $('acta-verificacion-fecha')?.addEventListener('change',()=>saveData(false));
    $('acta-tipo-establecimiento')?.addEventListener('change',applyTypeRules);
    ['acta-maneja-antibioticos','acta-entrega-domicilio','acta-cadena-fria'].forEach(id=>$(id)?.addEventListener('change',applyTypeRules));
    $('buscar-acta-verificacion')?.addEventListener('input',filterRows);$('filtro-acta-seccion')?.addEventListener('change',filterRows);$('filtro-acta-estado')?.addEventListener('change',filterRows);
    $('btn-marcar-acta-visibles')?.addEventListener('click',()=>markVisible('2'));$('btn-desmarcar-acta-visibles')?.addEventListener('click',()=>markVisible(''));
    $('btn-guardar-acta-verificacion')?.addEventListener('click',()=>saveData(true));$('btn-pdf-acta-verificacion')?.addEventListener('click',exportPdf);$('btn-imprimir-acta-verificacion')?.addEventListener('click',printActa);$('btn-reiniciar-acta-verificacion')?.addEventListener('click',resetActa);
    renderList();
  }

  global.prepararActaVerificacionSanitaria=prepare;
  global.renderActaVerificacionSanitaria=render;
  global.guardarActaVerificacionSanitaria=saveData;
  global.guardarActaVerificacionDebounced=saveDebounced;
  global.actualizarResumenActaVerificacion=updateSummary;
  global.filtrarActaVerificacion=filterRows;
  global.marcarActaVisibles=markVisible;
  global.reiniciarActaVerificacionSanitaria=resetActa;
  global.exportarActaVerificacionPDF=exportPdf;
  global.imprimirActaVerificacionSanitaria=printActa;
  global.MacroxelActaVerificacion2026=Object.freeze({VERSION:2,REVISION,POINTS,SCORES,applies,normalizeData,applicablePoints});
  if(typeof module!=='undefined'&&module.exports)module.exports={VERSION:2,REVISION,POINTS,SCORES,applies,normalizeData,applicablePoints};
})(typeof window!=='undefined'?window:globalThis);
