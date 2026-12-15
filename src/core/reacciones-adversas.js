/* Macroxel · Acta/Aviso editable de sospecha de reacción adversa a medicamentos */
(() => {
  'use strict';

  const STORAGE_KEY = 'macroxel:reacciones_adversas:v1';
  const DRAFT_KEY = 'macroxel:reacciones_adversas:borrador:v1';
  const MAX_REPORTS = 500;
  const state = { prepared:false, currentId:'', timer:0, concomitantes:[] };

  const byId = id => typeof document === 'undefined' ? null : document.getElementById(id);
  const text = v => String(v ?? '').trim();
  const upper = v => text(v).toUpperCase();
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today = () => new Date().toISOString().slice(0,10);
  const clone = v => JSON.parse(JSON.stringify(v));

  function pharmacy(){
    try { return typeof window.obtenerDatosFarmaciaActuales === 'function' ? (window.obtenerDatosFarmaciaActuales() || {}) : {}; }
    catch (_) { return {}; }
  }
  function helper(){ return window.MacroxelFormatoPNO || null; }
  function notify(msg, title='Reacciones adversas'){
    try { if(typeof window.notificarSistema === 'function') return window.notificarSistema(msg, title); } catch (_) {}
    try { alert(msg); } catch (_) {}
  }
  function confirmAction(msg, title='Reacciones adversas'){
    try {
      if(typeof window.confirmarSistema === 'function') return window.confirmarSistema(msg, title);
    } catch (_) {}
    return Promise.resolve(confirm(msg));
  }
  function loadReports(){
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, MAX_REPORTS) : [];
    } catch (_) { return []; }
  }
  function saveReports(items){
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify((items || []).slice(0, MAX_REPORTS)));
      try { window.guardarEstadoElectronDebounced?.(); } catch (_) {}
      return true;
    } catch (_) { return false; }
  }
  function loadDraft(){
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) { return null; }
  }
  function saveDraft(data){
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
      try { window.guardarEstadoElectronDebounced?.(); } catch (_) {}
    } catch (_) {}
  }
  function nextFolio(){
    const prefix = `RAM-${today().replace(/-/g,'')}-`;
    const nums = loadReports().map(r => text(r.folio)).filter(f => f.startsWith(prefix)).map(f => Number(f.slice(prefix.length)) || 0);
    return prefix + String((Math.max(0, ...nums) + 1)).padStart(3,'0');
  }
  function emptyConcomitant(){
    return { medicamento:'', dosis:'', via:'', inicio:'', termino:'', motivo:'' };
  }
  function defaultData(){
    const f = pharmacy();
    return {
      id:'', folio:nextFolio(), fechaCaptura:today(), tipoInforme:'INICIAL', origen:'PACIENTE',
      notificacionOrigen:'', notificacionGeneral:'', notificacionLaboratorio:'',
      pacienteIniciales:'', pacienteNacimiento:'', pacienteEdad:'', pacienteEdadUnidad:'AÑOS', pacienteSexo:'', pacienteEstatura:'', pacientePeso:'',
      reaccionInicio:'', reaccionDescripcion:'', reaccionTratamiento:'', consecuencia:'NO SE SABE',
      medGenerico:'', medDistintivo:'', medLaboratorio:'', medLote:'', medCaducidad:'', medVia:'', medDosis:'', medMotivo:'', medInicio:'', medFin:'',
      retirado:'NO SABE', desaparecio:'NO SABE', disminuyoDosis:'NO', nuevaDosis:'', cambioFarmacoterapia:'NO', nuevaFarmacoterapia:'', reaparecio:'NO SABE', persistio:'NO SABE',
      concomitantes:[emptyConcomitant()], historiaClinica:'',
      fechaRecepcionLaboratorio:'', informadoPeriodo:'NO APLICA', informadoLaboratorio:'NO APLICA',
      informanteTipo:'PERSONA FÍSICA', informanteRfc:text(f.rfc), informanteCurp:'', informanteNombre:'', informanteApellido1:'', informanteApellido2:'', informanteRazonSocial:text(f.nombre), informanteTelefono:text(f.telefono), informanteCorreo:'', informanteDomicilio:text(f.direccion),
      observaciones:'', reviso:text(f.reviso), autorizo:text(f.responsable),
      createdAt:'', updatedAt:''
    };
  }
  const FIELD_IDS = {
    folio:'ram-folio', fechaCaptura:'ram-fecha-captura', tipoInforme:'ram-tipo-informe', origen:'ram-origen',
    notificacionOrigen:'ram-notif-origen', notificacionGeneral:'ram-notif-general', notificacionLaboratorio:'ram-notif-laboratorio',
    pacienteIniciales:'ram-paciente-iniciales', pacienteNacimiento:'ram-paciente-nacimiento', pacienteEdad:'ram-paciente-edad', pacienteEdadUnidad:'ram-paciente-edad-unidad', pacienteSexo:'ram-paciente-sexo', pacienteEstatura:'ram-paciente-estatura', pacientePeso:'ram-paciente-peso',
    reaccionInicio:'ram-reaccion-inicio', reaccionDescripcion:'ram-reaccion-descripcion', reaccionTratamiento:'ram-reaccion-tratamiento', consecuencia:'ram-consecuencia',
    medGenerico:'ram-med-generico', medDistintivo:'ram-med-distintivo', medLaboratorio:'ram-med-laboratorio', medLote:'ram-med-lote', medCaducidad:'ram-med-caducidad', medVia:'ram-med-via', medDosis:'ram-med-dosis', medMotivo:'ram-med-motivo', medInicio:'ram-med-inicio', medFin:'ram-med-fin',
    retirado:'ram-retirado', desaparecio:'ram-desaparecio', disminuyoDosis:'ram-disminuyo-dosis', nuevaDosis:'ram-nueva-dosis', cambioFarmacoterapia:'ram-cambio-farmacoterapia', nuevaFarmacoterapia:'ram-nueva-farmacoterapia', reaparecio:'ram-reaparecio', persistio:'ram-persistio',
    historiaClinica:'ram-historia-clinica', fechaRecepcionLaboratorio:'ram-fecha-recepcion-lab', informadoPeriodo:'ram-informado-periodo', informadoLaboratorio:'ram-informado-laboratorio',
    informanteTipo:'ram-informante-tipo', informanteRfc:'ram-informante-rfc', informanteCurp:'ram-informante-curp', informanteNombre:'ram-informante-nombre', informanteApellido1:'ram-informante-apellido1', informanteApellido2:'ram-informante-apellido2', informanteRazonSocial:'ram-informante-razon-social', informanteTelefono:'ram-informante-telefono', informanteCorreo:'ram-informante-correo', informanteDomicilio:'ram-informante-domicilio',
    observaciones:'ram-observaciones', reviso:'ram-reviso', autorizo:'ram-autorizo'
  };

  function collectConcomitants(){
    return Array.from(document.querySelectorAll('#ram-concomitantes-body tr[data-ram-concomitante]')).map(tr => ({
      medicamento: tr.querySelector('[data-field="medicamento"]')?.value || '',
      dosis: tr.querySelector('[data-field="dosis"]')?.value || '',
      via: tr.querySelector('[data-field="via"]')?.value || '',
      inicio: tr.querySelector('[data-field="inicio"]')?.value || '',
      termino: tr.querySelector('[data-field="termino"]')?.value || '',
      motivo: tr.querySelector('[data-field="motivo"]')?.value || ''
    })).filter(x => Object.values(x).some(v => text(v)));
  }
  function readForm(){
    const base = defaultData();
    const data = { ...base, id:state.currentId || '' };
    Object.entries(FIELD_IDS).forEach(([key,id]) => {
      const el = byId(id);
      if(el) data[key] = el.value;
    });
    data.concomitantes = collectConcomitants();
    data.updatedAt = new Date().toISOString();
    return data;
  }
  function setForm(data){
    const d = { ...defaultData(), ...(data || {}) };
    state.currentId = d.id || '';
    Object.entries(FIELD_IDS).forEach(([key,id]) => {
      const el = byId(id);
      if(el) el.value = d[key] ?? '';
    });
    state.concomitantes = Array.isArray(d.concomitantes) && d.concomitantes.length ? clone(d.concomitantes) : [emptyConcomitant()];
    renderConcomitants();
    renderPreview();
    updateSelectedLabel();
  }
  function renderConcomitants(){
    const body = byId('ram-concomitantes-body');
    if(!body) return;
    body.innerHTML = state.concomitantes.map((item, i) => `<tr data-ram-concomitante="${i}"><td><input data-field="medicamento" value="${esc(item.medicamento)}"></td><td><input data-field="dosis" value="${esc(item.dosis)}"></td><td><input data-field="via" value="${esc(item.via)}"></td><td><input data-field="inicio" type="date" value="${esc(item.inicio)}"></td><td><input data-field="termino" type="date" value="${esc(item.termino)}"></td><td><input data-field="motivo" value="${esc(item.motivo)}"></td><td><button class="btn danger ram-delete-concomitante" type="button" data-index="${i}">Eliminar</button></td></tr>`).join('');
  }
  function syncConcomitantsToState(){
    state.concomitantes = collectConcomitants();
    if(!state.concomitantes.length) state.concomitantes = [emptyConcomitant()];
  }
  function addConcomitant(){
    syncConcomitantsToState();
    if(state.concomitantes.length >= 12) return notify('EL REPORTE ADMITE HASTA 12 MEDICAMENTOS CONCOMITANTES.');
    state.concomitantes.push(emptyConcomitant());
    renderConcomitants();
    schedulePreview();
  }
  function deleteConcomitant(index){
    syncConcomitantsToState();
    state.concomitantes.splice(Number(index),1);
    if(!state.concomitantes.length) state.concomitantes.push(emptyConcomitant());
    renderConcomitants();
    schedulePreview();
  }
  function validate(data){
    const required = [
      ['INICIALES DEL PACIENTE', data.pacienteIniciales],
      ['FECHA DE INICIO DE LA REACCIÓN', data.reaccionInicio],
      ['DESCRIPCIÓN DE LA SOSPECHA', data.reaccionDescripcion],
      ['MEDICAMENTO SOSPECHOSO / NOMBRE GENÉRICO', data.medGenerico]
    ];
    const missing = required.filter(([,v]) => !text(v)).map(([k])=>k);
    if(missing.length){ notify(`FALTA CAPTURAR: ${missing.join(', ')}.`); return false; }
    return true;
  }
  function saveCurrent(showNotice=true){
    const data = readForm();
    if(!validate(data)) return null;
    const now = new Date().toISOString();
    if(!data.id) data.id = `RAM-${Date.now()}`;
    if(!data.createdAt) data.createdAt = now;
    data.updatedAt = now;
    state.currentId = data.id;
    const reports = loadReports();
    const idx = reports.findIndex(r => r.id === data.id);
    if(idx >= 0) reports[idx] = data; else reports.unshift(data);
    saveReports(reports);
    saveDraft(data);
    renderHistory();
    updateSelectedLabel();
    renderPreview();
    if(showNotice) notify('REPORTE DE REACCIÓN ADVERSA GUARDADO.');
    return data;
  }
  function saveDraftDebounced(){
    clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      const d = readForm();
      saveDraft(d);
      renderPreview();
    }, 260);
  }
  function newReport(){
    const d = defaultData();
    localStorage.removeItem(DRAFT_KEY);
    setForm(d);
    byId('ram-paciente-iniciales')?.focus?.();
  }
  async function deleteCurrent(){
    if(!state.currentId) return notify('NO HAY UN REPORTE GUARDADO SELECCIONADO.');
    const ok = await confirmAction('¿ELIMINAR EL REPORTE SELECCIONADO? ESTA ACCIÓN NO MODIFICA VENTAS, INVENTARIO NI OTROS MÓDULOS.');
    if(!ok) return;
    saveReports(loadReports().filter(r => r.id !== state.currentId));
    newReport();
    renderHistory();
    notify('REPORTE ELIMINADO.');
  }
  function loadReport(id){
    const r = loadReports().find(x => x.id === id);
    if(!r) return;
    setForm(r);
    saveDraft(r);
  }
  function updateSelectedLabel(){
    const el = byId('ram-seleccion-label');
    if(!el) return;
    el.textContent = state.currentId ? `REPORTE SELECCIONADO · ${byId('ram-folio')?.value || state.currentId}` : 'BORRADOR NUEVO';
  }
  function renderHistory(){
    const body = byId('ram-historial-body');
    if(!body) return;
    const q = upper(byId('ram-historial-buscar')?.value || '');
    const reports = loadReports().filter(r => {
      if(!q) return true;
      const hay = [r.folio,r.pacienteIniciales,r.medGenerico,r.medDistintivo,r.reaccionDescripcion,r.informanteNombre,r.informanteRazonSocial].map(upper).join(' | ');
      return hay.includes(q);
    });
    body.innerHTML = reports.length ? reports.map(r => `<tr data-ram-id="${esc(r.id)}" class="${r.id===state.currentId?'selected-row':''}"><td>${esc(r.folio||'')}</td><td>${esc(r.fechaCaptura||'')}</td><td>${esc(upper(r.pacienteIniciales))}</td><td>${esc(upper(r.medGenerico))}</td><td>${esc(upper(r.medDistintivo))}</td><td>${esc(upper(r.consecuencia))}</td><td>${esc(upper(r.tipoInforme))}</td><td>${esc(upper(r.origen))}</td></tr>`).join('') : '<tr class="empty-row"><td colspan="8">SIN REPORTES GUARDADOS</td></tr>';
  }
  function yesNo(v){ return `<span class="ram-answer">${esc(upper(v || 'NO SABE'))}</span>`; }
  function tableConcomitants(items){
    const rows = (items || []).filter(x => Object.values(x).some(v => text(v)));
    if(!rows.length) return '<p class="ram-empty">SIN FARMACOTERAPIA CONCOMITANTE CAPTURADA.</p>';
    return `<table class="ram-pdf-table"><thead><tr><th>Medicamento</th><th>Dosis</th><th>Vía</th><th>Inicio</th><th>Término</th><th>Motivo de prescripción</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(upper(x.medicamento))}</td><td>${esc(upper(x.dosis))}</td><td>${esc(upper(x.via))}</td><td>${esc(x.inicio)}</td><td>${esc(x.termino)}</td><td>${esc(upper(x.motivo))}</td></tr>`).join('')}</tbody></table>`;
  }
  function section(title, inner){ return `<section class="ram-section"><h2>${esc(title)}</h2>${inner}</section>`; }
  function kv(items){ return `<div class="ram-kv">${items.map(([k,v])=>`<div><b>${esc(k)}</b><span>${esc(upper(v) || '—')}</span></div>`).join('')}</div>`; }
  function buildBody(data){
    const farm = pharmacy();
    const legal = `<div class="ram-regulatory"><b>REFERENCIA REGULATORIA:</b> NOM-220-SSA1-2016 y modificación vigente; trámite COFEPRIS-04-017; formato vigente FF-COFEPRIS-11. Documento interno vinculado al PNO 22. Verificar en COFEPRIS el medio vigente de notificación antes del envío oficial.</div>`;
    const patient = kv([
      ['Iniciales',data.pacienteIniciales],['Fecha de nacimiento',data.pacienteNacimiento],['Edad',`${data.pacienteEdad||''} ${data.pacienteEdadUnidad||''}`],['Sexo',data.pacienteSexo],['Estatura (cm)',data.pacienteEstatura],['Peso (kg)',data.pacientePeso]
    ]);
    const reaction = kv([['Fecha de inicio',data.reaccionInicio],['Consecuencia',data.consecuencia]]) + `<div class="ram-text"><b>Descripción de la sospecha de reacción adversa</b><p>${esc(upper(data.reaccionDescripcion)||'—')}</p></div><div class="ram-text"><b>Tratamiento utilizado para la reacción</b><p>${esc(upper(data.reaccionTratamiento)||'—')}</p></div>`;
    const medicine = kv([
      ['Nombre genérico',data.medGenerico],['Denominación distintiva',data.medDistintivo],['Laboratorio productor',data.medLaboratorio],['Lote',data.medLote],['Caducidad',data.medCaducidad],['Vía de administración',data.medVia],['Dosis',data.medDosis],['Motivo de prescripción',data.medMotivo],['Administración inicial',data.medInicio],['Administración final',data.medFin]
    ]) + `<div class="ram-questions"><div><b>¿Se retiró el medicamento?</b>${yesNo(data.retirado)}</div><div><b>¿Desapareció la reacción al suspenderlo?</b>${yesNo(data.desaparecio)}</div><div><b>¿Se disminuyó la dosis?</b>${yesNo(data.disminuyoDosis)} ${esc(upper(data.nuevaDosis))}</div><div><b>¿Se cambió la farmacoterapia?</b>${yesNo(data.cambioFarmacoterapia)} ${esc(upper(data.nuevaFarmacoterapia))}</div><div><b>¿Reapareció al readministrar?</b>${yesNo(data.reaparecio)}</div><div><b>Si no se retiró, ¿persistió la reacción?</b>${yesNo(data.persistio)}</div></div>`;
    const history = `<div class="ram-text"><p>${esc(upper(data.historiaClinica)||'SIN DATOS IMPORTANTES CAPTURADOS.')}</p></div>`;
    const source = kv([
      ['Tipo de informe',data.tipoInforme],['Origen',data.origen],['Fecha recepción laboratorio',data.fechaRecepcionLaboratorio],['Informado en período estipulado',data.informadoPeriodo],['Informó al laboratorio productor',data.informadoLaboratorio]
    ]);
    const informant = kv([
      ['Tipo de informante',data.informanteTipo],['RFC',data.informanteRfc],['CURP',data.informanteCurp],['Nombre(s)',data.informanteNombre],['Primer apellido',data.informanteApellido1],['Segundo apellido',data.informanteApellido2],['Razón social',data.informanteRazonSocial],['Teléfono',data.informanteTelefono],['Correo electrónico',data.informanteCorreo],['Domicilio',data.informanteDomicilio]
    ]);
    const sign = `<div class="ram-signatures"><div><span>Elaboró / Notificador</span><i></i><b>${esc(upper(data.informanteNombre || data.informanteRazonSocial || ''))}</b></div><div><span>Revisó</span><i></i><b>${esc(upper(data.reviso||''))}</b></div><div><span>Autorizó / Responsable Sanitario</span><i></i><b>${esc(upper(data.autorizo || farm.responsable || ''))}</b></div></div>`;
    return `<div class="ram-doc"><h1>AVISO DE SOSPECHA DE REACCIÓN ADVERSA DE MEDICAMENTOS</h1><div class="ram-sub">REGISTRO INTERNO EDITABLE · BASADO EN COFEPRIS-04-017 / FF-COFEPRIS-11</div>${legal}${section('1. Identificación de la notificación',kv([['Folio interno',data.folio],['Fecha de captura',data.fechaCaptura],['No. notificación de acuerdo a origen',data.notificacionOrigen],['No. notificación general',data.notificacionGeneral],['No. notificación laboratorio',data.notificacionLaboratorio]]))}${section('2. Datos del paciente',patient)}${section('3. Datos de la sospecha de reacción adversa',reaction)}${section('4. Información sobre el medicamento sospechoso',medicine)}${section('5. Farmacoterapia concomitante',tableConcomitants(data.concomitantes))}${section('6. Datos importantes de la historia clínica',history)}${section('7. Procedencia de la información',source)}${section('8. Datos del informante',informant)}${section('Observaciones internas',`<div class="ram-text"><p>${esc(upper(data.observaciones)||'SIN OBSERVACIONES.')}</p></div>`)}${sign}<div class="ram-footnote">Este registro interno no sustituye la notificación oficial al Centro Nacional de Farmacovigilancia/COFEPRIS ni a la Unidad de Farmacovigilancia que corresponda.</div></div>`;
  }
  function extraCss(){
    return `.ram-doc{font-size:7.6pt;color:#111}.ram-doc>h1{font-size:12pt;margin:0 0 2px;text-align:center;color:#0b3b79}.ram-sub{text-align:center;font-size:7pt;font-weight:900;margin-bottom:5px}.ram-regulatory{border:1px solid #8aa6c5;background:#f4f9fd;padding:5px 7px;margin:5px 0 7px;line-height:1.25}.ram-section{margin:0 0 7px;page-break-inside:auto}.ram-section h2{font-size:8.4pt;color:#0b3b79;background:#eaf3fa;border:1px solid #8aa6c5;padding:4px 6px;margin:0 0 4px}.ram-kv{display:grid;grid-template-columns:repeat(3,1fr);gap:3px}.ram-kv>div{border:1px solid #aaa;min-height:32px;padding:4px;overflow-wrap:anywhere}.ram-kv b{display:block;font-size:6.2pt;color:#555;margin-bottom:2px}.ram-kv span{font-weight:800}.ram-text{border:1px solid #aaa;padding:5px;margin:4px 0}.ram-text b{display:block;color:#555;font-size:6.3pt}.ram-text p{margin:3px 0;white-space:pre-wrap}.ram-questions{display:grid;grid-template-columns:repeat(2,1fr);gap:3px;margin-top:4px}.ram-questions>div{border:1px solid #aaa;min-height:30px;padding:4px}.ram-questions b{display:block;font-size:6.2pt;color:#555}.ram-answer{font-weight:900;color:#0b3b79}.ram-pdf-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:6.6pt}.ram-pdf-table th,.ram-pdf-table td{border:1px solid #888;padding:3px;vertical-align:top;word-break:break-word}.ram-pdf-table th{background:#eee}.ram-empty{border:1px solid #aaa;padding:5px}.ram-signatures{display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px;margin-top:24px;page-break-inside:avoid}.ram-signatures>div{text-align:center;min-height:66px}.ram-signatures span{display:block;font-weight:800;margin-bottom:27px}.ram-signatures i{display:block;border-top:1px solid #222;margin:0 0 4px}.ram-signatures b{display:block;font-size:6.7pt}.ram-footnote{border-top:1px solid #999;margin-top:9px;padding-top:4px;font-size:6.2pt;color:#555}`;
  }
  function buildDocument(data=readForm()){
    const h = helper();
    const body = buildBody(data);
    if(!h?.buildDocument) return `<!doctype html><html><head><meta charset="utf-8"><style>${extraCss()}</style></head><body>${body}</body></html>`;
    const code = h.formatCode?.('22','01','OPE') || 'FOR-OPE-FAR-22-01';
    return h.buildDocument({
      title:'AVISO DE SOSPECHA DE REACCIÓN ADVERSA DE MEDICAMENTOS',
      documentType:'FORMATO / FARMACOVIGILANCIA',
      code,
      relatedPnos:['22','02'],
      version:'01', approval:false, landscape:false,
      bodyHtml:body, extraCss:extraCss()
    });
  }
  function renderPreview(){
    const frame = byId('ram-preview-frame');
    if(!frame) return;
    try { frame.srcdoc = buildDocument(readForm()); } catch (_) {}
    const info = byId('ram-preview-info');
    if(info) info.textContent = `${byId('ram-folio')?.value || 'BORRADOR'} · CARTA · FORMATO PNO`;
  }
  function schedulePreview(){
    clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      syncConcomitantsToState();
      const data = readForm();
      saveDraft(data);
      renderPreview();
    }, 220);
  }
  async function exportPdf(){
    const data = saveCurrent(false);
    if(!data) return;
    const html = buildDocument(data);
    const code = helper()?.formatCode?.('22','01','OPE') || 'FOR-OPE-FAR-22-01';
    const fileName = `${code}_${(data.folio || 'RAM').replace(/[^A-Z0-9_-]+/gi,'_')}_${today()}.pdf`;
    if(typeof window.guardarPdfOrganizado === 'function'){
      const result = await window.guardarPdfOrganizado(html, 'Farmacovigilancia', { title:'Aviso de sospecha de reacción adversa', fileName, pageSize:'Letter', landscape:false, width:900, height:1200, preferCSSPageSize:true });
      if(result?.ok) notify('PDF DEL REPORTE DE REACCIÓN ADVERSA GUARDADO CORRECTAMENTE.');
      else if(!result?.canceled) notify(`NO SE PUDO GUARDAR EL PDF. ${text(result?.error)}`);
      return result;
    }
    const win = window.open('', '_blank');
    if(!win) return notify('NO SE PUDO ABRIR LA VENTANA DE IMPRESIÓN.');
    win.document.open(); win.document.write(html.replace('</body>','<script>window.onload=()=>setTimeout(()=>window.print(),250);<\/script></body>')); win.document.close();
    return {ok:true,fallback:true};
  }
  function refreshFromConfig(){
    const f = pharmacy();
    if(byId('ram-informante-razon-social') && !text(byId('ram-informante-razon-social').value)) byId('ram-informante-razon-social').value = f.nombre || '';
    if(byId('ram-informante-rfc') && !text(byId('ram-informante-rfc').value)) byId('ram-informante-rfc').value = f.rfc || '';
    if(byId('ram-informante-telefono') && !text(byId('ram-informante-telefono').value)) byId('ram-informante-telefono').value = f.telefono || '';
    if(byId('ram-informante-domicilio') && !text(byId('ram-informante-domicilio').value)) byId('ram-informante-domicilio').value = f.direccion || '';
    if(byId('ram-reviso') && !text(byId('ram-reviso').value)) byId('ram-reviso').value = f.reviso || '';
    if(byId('ram-autorizo')) byId('ram-autorizo').value = f.responsable || byId('ram-autorizo').value || '';
    schedulePreview();
  }
  function injectStyles(){
    if(byId('macroxel-ram-style')) return;
    const style = document.createElement('style');
    style.id = 'macroxel-ram-style';
    style.textContent = `.ram-grid{display:grid;grid-template-columns:minmax(570px,1.05fr) minmax(520px,.95fr);gap:14px;align-items:start}.ram-card{background:#fff;border:1px solid #c8d9e8;border-radius:14px;padding:12px;box-shadow:0 3px 12px rgba(15,55,90,.06)}.ram-card h3{margin:0 0 8px;color:#0b3b68}.ram-form-section{border:1px solid #d3e0eb;border-radius:10px;margin:0 0 10px;overflow:hidden}.ram-form-section>summary{cursor:pointer;list-style:none;background:#eaf4fb;color:#0b416f;font-weight:900;padding:8px 10px}.ram-form-section>summary::-webkit-details-marker{display:none}.ram-form-section-body{padding:10px}.ram-fields{display:grid;grid-template-columns:repeat(3,minmax(150px,1fr));gap:8px}.ram-fields .wide{grid-column:1/-1}.ram-fields .span2{grid-column:span 2}.ram-fields textarea{min-height:74px;resize:vertical}.ram-three-state{display:grid;grid-template-columns:repeat(2,minmax(180px,1fr));gap:8px}.ram-concomitant-wrap{overflow:auto;border:1px solid #d5e2ed;border-radius:9px}.ram-concomitant{width:100%;border-collapse:collapse;min-width:880px}.ram-concomitant th,.ram-concomitant td{border-bottom:1px solid #dce6ee;padding:5px;vertical-align:top}.ram-concomitant th{background:#f2f7fb;color:#0b416f;font-size:9px;position:sticky;top:0}.ram-concomitant input{width:100%;font-size:10px}.ram-history{width:100%;border-collapse:collapse}.ram-history th,.ram-history td{border-bottom:1px solid #dce6ee;padding:6px;text-align:left;font-size:9px}.ram-history th{background:#eaf4fb}.ram-history tr[data-ram-id]{cursor:pointer}.ram-history tr.selected-row{background:#dceeff}.ram-preview{width:100%;height:960px;border:1px solid #b8c9d9;border-radius:10px;background:#eef2f6}.ram-reference{border:1px solid #b8d2e6;background:#f3f9fd;border-radius:10px;padding:9px 11px;margin-bottom:10px;font-size:10px;line-height:1.4;color:#345}.ram-reference b{color:#0b4775}.ram-actions-inline{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ram-selected{margin-left:auto;font-size:9px;font-weight:900;color:#597086}.ram-note{font-size:9px;color:#657889;line-height:1.4;margin:7px 0 0}@media(max-width:1280px){.ram-grid{grid-template-columns:1fr}.ram-preview{height:850px}}`;
    document.head.appendChild(style);
  }
  function prepare(){
    if(!byId('reacciones-adversas')) return;
    injectStyles();
    if(state.prepared){ renderHistory(); renderPreview(); return; }
    state.prepared = true;
    const draft = loadDraft();
    setForm(draft || defaultData());
    refreshFromConfig();
    renderHistory();

    byId('reacciones-adversas')?.addEventListener('input', ev => {
      if(ev.target.closest('#ram-historial-buscar')) return;
      if(ev.target.matches('input,textarea,select')) {
        if(ev.target.type !== 'date' && ev.target.tagName !== 'SELECT' && ev.target.id !== 'ram-informante-correo') ev.target.value = upper(ev.target.value);
        schedulePreview();
      }
    });
    byId('reacciones-adversas')?.addEventListener('change', ev => {
      if(ev.target.matches('input,textarea,select')) schedulePreview();
    });
    byId('ram-concomitantes-body')?.addEventListener('click', ev => {
      const btn = ev.target.closest?.('.ram-delete-concomitante');
      if(btn) deleteConcomitant(btn.dataset.index);
    });
    byId('ram-historial-body')?.addEventListener('click', ev => {
      const tr = ev.target.closest?.('tr[data-ram-id]');
      if(tr) loadReport(tr.dataset.ramId);
    });
    byId('ram-historial-buscar')?.addEventListener('input', renderHistory);
    byId('btn-ram-agregar-concomitante')?.addEventListener('click', addConcomitant);
    byId('btn-ram-guardar')?.addEventListener('click', () => saveCurrent(true));
    byId('btn-ram-nuevo')?.addEventListener('click', newReport);
    byId('btn-ram-pdf')?.addEventListener('click', exportPdf);
    byId('btn-ram-eliminar')?.addEventListener('click', deleteCurrent);
    byId('btn-ram-config')?.addEventListener('click', refreshFromConfig);
  }
  function render(){
    if(!state.prepared) prepare();
    setTimeout(() => { renderHistory(); setForm(loadDraft() || readForm()); refreshFromConfig(); }, 0);
  }

  const api = { VERSION:1, prepare, render, buildDocument, saveCurrent, loadReports, defaultData };
  if(typeof window !== 'undefined') window.MacroxelReaccionesAdversas = api;
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
