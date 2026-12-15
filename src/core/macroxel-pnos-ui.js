/* Macroxel · Módulo editable de PNO's */
(function(){
  'use strict';

  const STORAGE_KEY='macroxel:pnos_personalizados:v1';
  const SIGLAS_KEY='macroxel:pnos_siglas:v1';
  const CUSTOM_DOCS_KEY='macroxel:pnos_documentos_usuario:v1';
  const DATES_KEY='macroxel:pnos_fechas_estables:v1';
  const EDITOR_STATE={currentId:'',prepared:false};
  const ROMAN=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX'];

  function byId(id){return document.getElementById(id);}
  function text(v){return String(v==null?'':v).trim();}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function clone(v){return JSON.parse(JSON.stringify(v));}
  function norm(v){return text(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();}
  function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function plusYear(iso){const d=iso?new Date(`${iso}T12:00:00`):new Date();if(Number.isNaN(d.getTime()))return '';d.setFullYear(d.getFullYear()+2);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function roman(i){return ROMAN[i]||String(i+1);}
  
  function datosFarmacia(){
    try{return typeof obtenerDatosFarmaciaActuales==='function'?obtenerDatosFarmaciaActuales():{};}catch(_){return {};}
  }
  function sugerirSiglas(nombre){
    const raw=norm(nombre).replace(/[^A-Z0-9Ñ ]+/g,' ').split(/\s+/).filter(Boolean);
    const omit=new Set(['PARA','POR','EL','LA','LOS','LAS','DE','DEL','Y','E','EN','SUCURSAL','SA','CV','S','A','C','V']);
    const words=raw.filter(w=>!omit.has(w));
    if(!words.length)return 'FAR';
    if(words.length===1)return words[0].replace(/[^A-Z0-9]/g,'').slice(0,4)||'FAR';
    return words.slice(0,6).map(w=>w[0]).join('');
  }
  function siglasActuales(){
    let saved='';try{saved=text(localStorage.getItem(SIGLAS_KEY));}catch(_){}
    return saved||sugerirSiglas(datosFarmacia().nombre||'FARMACIA');
  }
  function setSiglas(v){
    const clean=norm(v).replace(/[^A-Z0-9]/g,'').slice(0,8);
    if(!clean)return false;
    try{localStorage.setItem(SIGLAS_KEY,clean);}catch(_){}
    const input=byId('pno-siglas');if(input)input.value=clean;
    renderPnos();
    if(EDITOR_STATE.currentId)abrirPno(EDITOR_STATE.currentId,{keepScroll:true});
    return true;
  }
  function autoSiglas(){
    const value=sugerirSiglas(datosFarmacia().nombre||'FARMACIA');
    try{localStorage.removeItem(SIGLAS_KEY);}catch(_){}
    const input=byId('pno-siglas');if(input)input.value=value;
    renderPnos();
    if(EDITOR_STATE.currentId)abrirPno(EDITOR_STATE.currentId,{keepScroll:true});
  }
  function tokens(){
    const d=datosFarmacia();
    return {
      '{{NOMBRE_FARMACIA}}':text(d.nombre)||'NOMBRE DEL ESTABLECIMIENTO',
      '{{SUCURSAL}}':text(d.sucursal)||'SIN CONFIGURAR',
      '{{DIRECCION}}':text(d.direccion)||'DOMICILIO DEL ESTABLECIMIENTO',
      '{{TELEFONO}}':text(d.telefono)||'TELÉFONO',
      '{{RFC}}':text(d.rfc)||'RFC',
      '{{RESPONSABLE_SANITARIO}}':text(d.responsable)||'RESPONSABLE SANITARIO',
      '{{ELABORO}}':text(d.elaboro)||'ELABORÓ',
      '{{REVISO}}':text(d.reviso)||'REVISÓ',
      '{{SIGLAS}}':siglasActuales()
    };
  }
  function resolveTokens(value){
    let s=String(value==null?'':value);const t=tokens();
    Object.entries(t).forEach(([k,v])=>{s=s.split(k).join(v);});
    return s;
  }
  function tokenize(value){
    let s=String(value==null?'':value);const t=tokens();
    Object.entries(t).sort((a,b)=>String(b[1]).length-String(a[1]).length).forEach(([k,v])=>{
      if(!v||/^(SUCURSAL|TELÉFONO|RFC|RESPONSABLE SANITARIO|DOMICILIO DEL ESTABLECIMIENTO|NOMBRE DEL ESTABLECIMIENTO|ELABORÓ|REVISÓ)$/.test(v))return;
      s=s.split(v).join(k);
    });
    return s;
  }
  function loadCustomDocs(){
    try{
      const x=JSON.parse(localStorage.getItem(CUSTOM_DOCS_KEY)||'[]');
      return Array.isArray(x)?x.filter(d=>d&&typeof d==='object'&&d.id):[];
    }catch(_){return [];}
  }
  function saveCustomDocs(docs){
    try{localStorage.setItem(CUSTOM_DOCS_KEY,JSON.stringify(Array.isArray(docs)?docs:[]));window.guardarEstadoElectronDebounced?.();return true;}catch(_){return false;}
  }
  function loadStableDates(){
    try{const x=JSON.parse(localStorage.getItem(DATES_KEY)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch(_){return {};}
  }
  function saveStableDates(x){
    try{localStorage.setItem(DATES_KEY,JSON.stringify(x&&typeof x==='object'?x:{}));window.guardarEstadoElectronDebounced?.();return true;}catch(_){return false;}
  }
  function stableDatesFor(id,doc={}){
    const key=String(id||'');
    const guardado=loadStableDates()[key]||{};
    // Abrir una plantilla inicial no equivale a editarla: la fecha sigue siendo
    // la actual hasta que el usuario guarda expresamente el PNO.
    const fueGuardado=!!(doc._edited||doc._custom);
    if(!fueGuardado){
      const vigente=text(doc.vigenteDesde)||today();
      return {vigenteDesde:vigente,proximaRevision:text(doc.proximaRevision)||plusYear(vigente)};
    }
    const creado=text(doc.createdAt).slice(0,10);
    const vigente=text(doc.vigenteDesde)||text(guardado.vigenteDesde)||creado||today();
    const revision=text(doc.proximaRevision)||text(guardado.proximaRevision)||plusYear(vigente);
    return {vigenteDesde:vigente,proximaRevision:revision};
  }
  function persistStableDatesFromEditor(){
    const key=String(EDITOR_STATE.currentId||'');if(!key)return false;
    const saved=loadStableDates();
    saved[key]={
      vigenteDesde:text(byId('pno-editor-vigente')?.value||''),
      proximaRevision:text(byId('pno-editor-revision')?.value||'')
    };
    return saveStableDates(saved);
  }
  function removeStableDates(id){
    const saved=loadStableDates();delete saved[String(id||'')];return saveStableDates(saved);
  }
  function baseDocs(){
    const base=window.MACROXEL_PNOS_BASE||{};
    const docs=[...(Array.isArray(base.pnos)?base.pnos:[]),...(Array.isArray(base.special)?base.special:[]),...loadCustomDocs()];
    const auditoria=docs.find(d=>String(d?.id||'')==='10');
    if(auditoria){
      auditoria.formats=Array.isArray(auditoria.formats)?auditoria.formats:[];
      if(!auditoria.formats.some(f=>String(f?.code||'').includes('-10-04'))){
        auditoria.formats.push({code:'FOR-OPE-{{SIGLAS}}-10-04',title:'Lista interna de preparación para verificación sanitaria / Acta de verificación',fileType:'pdf'});
      }
    }
    return docs;
  }
  function loadOverrides(){try{const x=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');return x&&typeof x==='object'?x:{};}catch(_){return {};}}
  function saveOverrides(x){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(x&&typeof x==='object'?x:{}));window.guardarEstadoElectronDebounced?.();return true;}catch(_){return false;}}
  function getBaseDoc(id){
    const base=baseDocs().find(x=>String(x.id)===String(id));
    return base?clone(base):null;
  }
  function getDoc(id){
    const base=baseDocs().find(x=>String(x.id)===String(id));if(!base)return null;
    const ov=loadOverrides()[String(id)]||null;
    const d=clone(base);
    if(String(d.id||'').startsWith('USR-'))d._custom=true;
    if(ov){Object.assign(d,ov);d.sections=Array.isArray(ov.sections)?clone(ov.sections):d.sections;d.formats=Array.isArray(ov.formats)?clone(ov.formats):d.formats;d.flowchart=Array.isArray(ov.flowchart)?clone(ov.flowchart):d.flowchart;d._edited=true;}
    return d;
  }
  function sanitizeEditable(html){
    const tpl=document.createElement('template');tpl.innerHTML=String(html||'');
    tpl.content.querySelectorAll('script,iframe,object,embed,link,meta,style,[data-pno-auto-number]').forEach(el=>el.remove());
    tpl.content.querySelectorAll('*').forEach(el=>Array.from(el.attributes).forEach(a=>{if(/^on/i.test(a.name)||a.name==='srcdoc')el.removeAttribute(a.name);}));
    return tpl.innerHTML;
  }
  function refreshSummary(){
    const d=datosFarmacia();
    const map={
      'pno-resumen-farmacia':d.nombre||'SIN CONFIGURAR',
      'pno-resumen-sucursal':d.sucursal||'SIN CONFIGURAR',
      'pno-resumen-responsable':d.responsable||'SIN CONFIGURAR',
      'pno-resumen-rfc':d.rfc||'SIN CONFIGURAR'
    };
    Object.entries(map).forEach(([id,v])=>{const el=byId(id);if(el)el.textContent=v;});
  }
  function cardHtml(doc){
    const code=resolveTokens(doc.codePattern||doc.code||'');
    const edited=!!doc._edited;
    const custom=!!doc._custom;
    const desc=doc.kind==='FORMATO'?'Plantilla documental · estructura editable':'Selecciona para consultar, editar, diagramar y exportar';
    const badge=edited?'EDITADO':(custom?'NUEVO':esc(doc.kind||'PNO'));
    const badgeClass=edited?' edited':(custom?' custom':'');
    return `<button class="pno-card${EDITOR_STATE.currentId===doc.id?' active':''}${custom?' custom':''}" type="button" data-pno-id="${esc(doc.id)}"><div class="pno-card-top"><span class="pno-code">${esc(code)}</span><span class="pno-badge${badgeClass}">${badge}</span></div><h3>${esc(resolveTokens(doc.title||''))}</h3><p>${esc(desc)}</p></button>`;
  }
  function renderPnos(){
    const root=byId('pnos');if(!root)return;
    refreshSummary();
    const sig=byId('pno-siglas');if(sig&&!document.activeElement?.isSameNode(sig))sig.value=siglasActuales();
    const q=norm(byId('pno-buscar')?.value||'');
    const filter=text(byId('pno-filtro')?.value||'todos');
    const docs=baseDocs().map(d=>getDoc(d.id)).filter(Boolean).filter(d=>{
      if(filter==='editados'&&!d._edited)return false;
      if(filter==='pnos'&&d.kind!=='PNO')return false;
      if(filter==='formatos'&&d.kind!=='FORMATO')return false;
      if(!q)return true;
      const hay=norm([d.id,d.title,d.codePattern,resolveTokens(d.codePattern||''),...(d.sections||[]).map(s=>s.title)].join(' '));
      return hay.includes(q);
    });
    const list=byId('pno-cards');
    if(list)list.innerHTML=docs.length?docs.map(cardHtml).join(''):'<div class="pno-empty">No hay PNO o formato que coincida con la búsqueda.</div>';
    const count=byId('pno-count');if(count)count.textContent=`${docs.length} documento(s) visible(s) · ${baseDocs().length} disponibles`;
  }

  function blankTable(headers, rows=2){
    const head=`<tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>`;
    const body=Array.from({length:rows},()=>`<tr>${headers.map(()=>'<td>&nbsp;</td>').join('')}</tr>`).join('');
    return `<div class="pno-table-wrap"><table class="pno-source-table"><tbody>${head}${body}</tbody></table></div>`;
  }
  function plantillaNuevoPno(){
    return [
      {title:'Objetivo',html:'<p>Escriba aquí el objetivo del procedimiento.</p>'},
      {title:'Alcance',html:'<p>Indique a qué áreas, actividades, productos o personal aplica este procedimiento.</p>'},
      {title:'Glosario de términos',html:blankTable(['Término','Definición'],3)},
      {title:'Responsabilidades',html:'<p>Responsable Sanitario:</p><p>Describa aquí sus responsabilidades.</p><p>Personal involucrado:</p><p>Describa aquí las responsabilidades del personal que participa.</p>'},
      {title:'Desarrollo del proceso',html:'<p>Generalidades.</p><p>Describa aquí la primera actividad del proceso.</p><p>Describa aquí la siguiente actividad en orden cronológico.</p><p>Verificar y documentar el cumplimiento de las actividades realizadas.</p>'},
      {title:'Control de cambios',html:'<p></p>'},
      {title:'Referencias bibliográficas',html:'<p>Agregue aquí las referencias normativas, bibliográficas o electrónicas utilizadas.</p>'},
      {title:'Anexos',html:'<p>Agregue aquí los anexos que correspondan o indique N/A.</p>'},
      {title:'Firmas de conocimiento',html:'<p></p>'}
    ];
  }
  function plantillaNuevoFormato(){
    return [
      {title:'Objetivo del formato',html:'<p>Describa aquí para qué se utilizará este formato.</p>'},
      {title:'Instrucciones de llenado',html:'<p>Indique aquí cómo debe llenarse, quién lo llena y cuándo debe utilizarse.</p>'},
      {title:'Registro / contenido editable',html:blankTable(['Campo / dato','Registro / información'],6)},
      {title:'Control de cambios',html:'<p></p>'},
      {title:'Firmas de conocimiento',html:'<p></p>'}
    ];
  }
  function siguienteConsecutivoPno(){
    let max=0;
    for(const doc of baseDocs()){
      const code=resolveTokens(doc.codePattern||doc.code||'');
      const m=code.match(/PNO-[A-Z0-9]+-[A-Z0-9]+-(\d{1,3})(?:\D|$)/i);
      if(m)max=Math.max(max,Number(m[1])||0);
      if(doc.kind==='PNO'&&Number(doc.number))max=Math.max(max,Number(doc.number));
    }
    return String(max+1).padStart(2,'0');
  }
  function siguienteConsecutivoFormato(){
    const count=baseDocs().filter(d=>d.kind==='FORMATO').length+1;
    return String(count).padStart(2,'0');
  }
  function crearDocumentoUsuario(kind='PNO'){
    const tipo=kind==='FORMATO'?'FORMATO':'PNO';
    const ahora=Date.now();
    const consecutivo=tipo==='PNO'?siguienteConsecutivoPno():siguienteConsecutivoFormato();
    const doc={
      id:`USR-${tipo}-${ahora}`,
      kind:tipo,
      title:tipo==='PNO'?'NUEVO PROCEDIMIENTO NORMALIZADO DE OPERACIÓN':'NUEVO FORMATO',
      codePattern:tipo==='PNO'?`PNO-OPE-{{SIGLAS}}-${consecutivo}`:`FOR-OPE-{{SIGLAS}}-USR-${consecutivo}`,
      version:'01',
      vigenteDesde:today(),
      proximaRevision:plusYear(today()),
      sustituye:'NUEVO',
      source:'Plantilla nueva creada por el usuario desde Macroxel',
      sections:tipo==='PNO'?plantillaNuevoPno():plantillaNuevoFormato(),
      formats:[],
      flowchart:tipo==='PNO'?[]:undefined,
      createdAt:new Date().toISOString()
    };
    const docs=loadCustomDocs();docs.push(doc);
    if(!saveCustomDocs(docs)){alert('NO SE PUDO CREAR EL DOCUMENTO EN ESTE EQUIPO.');return;}
    renderPnos();abrirPno(doc.id);
  }

  function syncHeaderPreview(docOverride=null){
    const base=docOverride||getDoc(EDITOR_STATE.currentId);if(!base)return;
    const d=datosFarmacia();
    const title=text(byId('pno-editor-titulo')?.value)||resolveTokens(base.title||'');
    const code=text(byId('pno-editor-clave')?.value)||resolveTokens(base.codePattern||base.code||'');
    const values={
      'pno-doc-sucursal':text(d.sucursal)||'SIN CONFIGURAR',
      'pno-doc-direccion':d.direccion||'DOMICILIO DEL ESTABLECIMIENTO',
      'pno-doc-farmacia':d.nombre||'NOMBRE DEL ESTABLECIMIENTO',
      'pno-doc-titulo-cabecera':title,
      'pno-doc-clave':code,
      'pno-doc-version':text(byId('pno-editor-version')?.value)||text(base.version)||'01',
      'pno-doc-vigente':text(byId('pno-editor-vigente')?.value)||metadataValue(base,'vigenteDesde',today()),
      'pno-doc-revision':text(byId('pno-editor-revision')?.value)||metadataValue(base,'proximaRevision',plusYear(today())),
      'pno-doc-sustituye':text(byId('pno-editor-sustituye')?.value)||resolveTokens(metadataValue(base,'sustituye','NUEVO'))||'NUEVO',
      'pno-doc-pagina':'1 DE AUTO'
    };
    Object.entries(values).forEach(([id,v])=>{const el=byId(id);if(el)el.textContent=v||'—';});
    const logo=byId('pno-doc-logo');
    if(logo){
      const src=window.MacroxelFormatoPNO?.safeLogo?.(d.logoDataUrl||'')||'';
      logo.src=src;
      logo.hidden=!src;
      const empty=byId('pno-doc-logo-empty');
      if(empty)empty.hidden=!!src;
    }
  }
  function metadataValue(doc,k,fallback=''){return text(doc[k]||fallback);}
  function looksProcessHeading(v){
    const s=text(v);if(!s||s.length>64||/:/.test(s)||/\d/.test(s))return false;
    const words=s.replace(/[.]+$/,'').split(/\s+/).filter(Boolean);
    if(words.length>7)return false;
    if(/[;!?]/.test(s))return false;
    return true;
  }
  function addProcessNumbering(html){
    const tpl=document.createElement('template');tpl.innerHTML=String(html||'');
    const paras=Array.from(tpl.content.querySelectorAll('p'));
    let major=0,minor=0;
    paras.forEach((p,index)=>{
      const raw=text(p.textContent||'');if(!raw)return;
      const heading=looksProcessHeading(raw);
      let label='';
      if(heading||major===0){major++;minor=0;label=`${major}.`;}
      else{minor++;label=`${major}.${minor}.`;}
      const span=document.createElement('span');span.className='pno-point-number';span.dataset.pnoAutoNumber='1';span.contentEditable='false';span.textContent=label;
      p.insertBefore(span,p.firstChild);
      if(heading)p.style.fontWeight='700';
      if(index===0&&major===0)major=1;
    });
    return tpl.innerHTML;
  }
  function recordSectionType(title){
    const n=norm(title||'');
    if(n.includes('CONTROL DE CAMBIOS'))return 'changes';
    if(n.includes('FIRMAS DE CONOCIMIENTO'))return 'signatures';
    return '';
  }
  function extractRecordRows(sourceHtml,colCount){
    const tpl=document.createElement('template');tpl.innerHTML=String(sourceHtml||'');
    const table=tpl.content.querySelector('table');if(!table)return [];
    return Array.from(table.querySelectorAll('tr')).slice(1).map(tr=>{
      const cells=Array.from(tr.querySelectorAll('th,td')).slice(0,colCount).map(td=>sanitizeEditable(td.innerHTML||''));
      while(cells.length<colCount)cells.push('');
      return cells;
    });
  }
  function recordTableHtml(type,sourceHtml=''){
    const changes=type==='changes';
    const headers=changes?['Número revisión','Fecha','Descripción del cambio','Justificación','Realizado por','Aprobado por']:['Fecha','Puesto','Nombre','Firma'];
    const widths=changes?[12,13,28,20,14,13]:[18,24,34,24];
    const minimum=changes?4:8;
    const rows=extractRecordRows(sourceHtml,headers.length);
    while(rows.length<minimum)rows.push(Array(headers.length).fill(''));
    const colgroup=`<colgroup>${widths.map(w=>`<col style="width:${w}%">`).join('')}</colgroup>`;
    const head=`<tr>${headers.map(h=>`<th style="border:1px solid #555;padding:5px 4px;background:#eeeeee;text-align:center;font-weight:bold;vertical-align:middle;">${esc(h)}</th>`).join('')}</tr>`;
    const body=rows.map(row=>`<tr>${row.map(v=>`<td style="border:1px solid #555;padding:5px 4px;height:${changes?'30':'28'}px;vertical-align:top;">${v||'&nbsp;'}</td>`).join('')}</tr>`).join('');
    return `<div class="pno-table-wrap pno-record-table-wrap"><table class="pno-source-table pno-record-table" border="1" cellspacing="0" cellpadding="0" width="100%" style="border-collapse:collapse;width:100%;table-layout:fixed;border:1px solid #555;">${colgroup}<tbody>${head}${body}</tbody></table></div>`;
  }
  function sectionBodyHtml(sec){
    const resolved=resolveTokens(sec.html||'');
    const type=recordSectionType(sec.title||'');
    if(type)return recordTableHtml(type,resolved);
    const isDev=/desarrollo/i.test(norm(sec.title||''));
    return isDev?addProcessNumbering(resolved):resolved;
  }
  function hardenTablesForExport(html){
    const tpl=document.createElement('template');tpl.innerHTML=String(html||'');
    tpl.content.querySelectorAll('table').forEach(table=>{
      table.setAttribute('border','1');table.setAttribute('cellspacing','0');table.setAttribute('cellpadding','0');table.setAttribute('width','100%');
      table.style.borderCollapse='collapse';table.style.width='100%';
      table.querySelectorAll('th,td').forEach(cell=>{cell.style.border='1px solid #555';if(!cell.style.padding)cell.style.padding='4px';cell.style.verticalAlign=cell.style.verticalAlign||'top';});
    });
    return tpl.innerHTML;
  }
  function sectionHtml(sec,i){
    const body=sectionBodyHtml(sec);
    return `<div class="pno-section" data-pno-section="${i}"><div class="pno-section-head"><span class="pno-section-number">${roman(i)}.</span><input class="pno-section-title" value="${esc(resolveTokens(sec.title||''))}" aria-label="Título de sección"><div class="pno-rich-toolbar"><button type="button" data-pno-cmd="bold" title="Negritas"><b>B</b></button><button type="button" data-pno-cmd="italic" title="Cursiva"><i>I</i></button><button type="button" data-pno-cmd="insertUnorderedList" title="Viñetas">• Lista</button><button type="button" data-pno-cmd="insertOrderedList" title="Numeración">1. Lista</button></div></div><div class="pno-rich" contenteditable="true" spellcheck="true">${body}</div></div>`;
  }
  function formatsHtml(doc){
    const items=Array.isArray(doc.formats)?doc.formats:[];
    if(!items.length)return '<span class="pno-count">Sin formatos relacionados cargados.</span>';
    return items.map(f=>`<span class="pno-format-chip"><b>${esc(resolveTokens(f.code||''))}</b><span>${esc(resolveTokens(f.title||''))}${f.fileType?` · ${esc(f.fileType.toUpperCase())}`:''}</span></span>`).join('');
  }
  function indexHtml(doc){
    const items=(doc.sections||[]).map((s,i)=>`<li><b>${roman(i)}.</b> ${esc(resolveTokens(s.title||''))}</li>`);
    if(doc.kind==='PNO')items.push(`<li><b>${roman((doc.sections||[]).length)}.</b> Diagrama de flujo</li>`);
    return items.join('');
  }
  function developmentParagraphs(doc){
    const sec=(doc.sections||[]).find(s=>/desarrollo/i.test(norm(s.title||'')));
    if(!sec)return [];
    const tpl=document.createElement('template');tpl.innerHTML=resolveTokens(sec.html||'');
    return Array.from(tpl.content.querySelectorAll('p')).map(p=>text(p.textContent||'')).filter(Boolean);
  }
  function defaultFlowchart(doc){
    if(doc.kind!=='PNO')return [];
    const paras=developmentParagraphs(doc);if(!paras.length)return ['Inicio','Ejecutar las actividades descritas en el procedimiento','Verificar el cumplimiento','Fin'];
    const picks=[];
    for(let i=0;i<paras.length&&picks.length<9;i++){
      const p=paras[i];
      const isHeading=looksProcessHeading(p);
      const action=/\b(verificar|registrar|recibir|revisar|identificar|separar|entregar|documentar|realizar|mantener|notificar|autorizar|evaluar|almacenar|controlar|capacitar|limpiar|atender|investigar|solicitar|confirmar|comparar|clasificar|resguardar|surtir|dispensar|devolver|retirar)\w*/i.test(p);
      if(isHeading||action){
        let v=p.replace(/\s+/g,' ').trim();
        if(v.length>150)v=v.slice(0,147).replace(/\s+\S*$/,'')+'…';
        if(!picks.some(x=>norm(x)===norm(v)))picks.push(v);
      }
    }
    if(picks.length<4){
      paras.slice(0,7).forEach(p=>{if(picks.length<7&&!picks.some(x=>norm(x)===norm(p))){let v=p;if(v.length>150)v=v.slice(0,147).replace(/\s+\S*$/,'')+'…';picks.push(v);}});
    }
    return ['Inicio',...picks.slice(0,9),'Fin'];
  }
  function cleanFlowStep(v){
    return text(v).replace(/^\s*\d+(?:\.\d+)*\.?\s+(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/,'').trim();
  }
  function flowchartForDoc(doc){
    if(Array.isArray(doc.flowchart)&&doc.flowchart.length)return doc.flowchart.map(cleanFlowStep).filter(Boolean);
    return defaultFlowchart(doc).map(cleanFlowStep).filter(Boolean);
  }
  function renderFlowchart(doc){
    const editor=byId('pno-flow-editor');
    if(editor)editor.hidden=doc.kind!=='PNO';
    const list=byId('pno-flow-list');if(!list)return;
    const steps=flowchartForDoc(doc);
    list.innerHTML=steps.map((step,i)=>`${i?'<div class="pno-flow-arrow" aria-hidden="true">↓</div>':''}<div class="pno-flow-node" data-flow-index="${i}"><span class="num">${i+1}</span><div class="pno-flow-text" contenteditable="true" spellcheck="true">${esc(step)}</div><div class="pno-flow-actions"><button type="button" data-flow-action="up" title="Subir">▲</button><button type="button" data-flow-action="down" title="Bajar">▼</button><button type="button" data-flow-action="remove" title="Eliminar">×</button></div></div>`).join('');
  }
  function collectFlowchart(){
    return Array.from(document.querySelectorAll('#pno-flow-list .pno-flow-text')).map(el=>text(el.textContent||'')).filter(Boolean);
  }
  function setFlowchartSteps(steps){
    const base=getDoc(EDITOR_STATE.currentId);if(!base)return;
    renderFlowchart({...base,flowchart:Array.isArray(steps)?steps:[]});
  }

  function abrirPno(id,opts={}){
    const doc=getDoc(id);if(!doc)return;
    EDITOR_STATE.currentId=String(id);
    const editor=byId('pno-editor');if(editor)editor.hidden=false;
    const d=datosFarmacia();
    const title=byId('pno-editor-titulo');if(title)title.value=resolveTokens(doc.title||'');
    const code=byId('pno-editor-clave');if(code)code.value=resolveTokens(doc.codePattern||doc.code||'');
    const version=byId('pno-editor-version');if(version)version.value=metadataValue(doc,'version','01');
    const fechas=stableDatesFor(id,doc);
    const vigente=byId('pno-editor-vigente');if(vigente)vigente.value=fechas.vigenteDesde;
    const revision=byId('pno-editor-revision');if(revision)revision.value=fechas.proximaRevision;
    const sustituye=byId('pno-editor-sustituye');if(sustituye)sustituye.value=resolveTokens(metadataValue(doc,'sustituye','NUEVO'))||'NUEVO';
    const elaboro=byId('pno-editor-elaboro');if(elaboro)elaboro.value=resolveTokens(metadataValue(doc,'elaboro',d.elaboro||''));
    const reviso=byId('pno-editor-reviso');if(reviso)reviso.value=resolveTokens(metadataValue(doc,'reviso',d.reviso||''));
    const autorizo=byId('pno-editor-autorizo');if(autorizo)autorizo.value=resolveTokens(metadataValue(doc,'autorizo',d.responsable||''));
    const content=byId('pno-editor-contenido');if(content)content.innerHTML=(doc.sections||[]).map(sectionHtml).join('');
    const formats=byId('pno-editor-formatos');if(formats)formats.innerHTML=formatsHtml(doc);
    const index=byId('pno-index-lista');if(index)index.innerHTML=indexHtml(doc);
    const src=byId('pno-editor-origen');if(src)src.value=doc.source||'';
    renderFlowchart(doc);
    syncHeaderPreview(doc);
    const eliminar=byId('btn-pno-eliminar');
    if(eliminar){
      eliminar.hidden=!(doc._custom||doc._edited);
      eliminar.textContent=doc._custom?'Eliminar documento':'Eliminar cambios';
      eliminar.title=doc._custom?'Eliminar definitivamente este PNO o formato agregado por el usuario':'Eliminar las modificaciones y recuperar la plantilla base';
    }
    document.querySelectorAll('#pno-cards .pno-card').forEach(c=>c.classList.toggle('active',c.dataset.pnoId===String(id)));
    if(!opts.keepScroll)editor?.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function collectEditor(){
    const base=getDoc(EDITOR_STATE.currentId);if(!base)return null;
    const sections=Array.from(document.querySelectorAll('#pno-editor-contenido .pno-section')).map(box=>({
      title:tokenize(box.querySelector('.pno-section-title')?.value||''),
      html:tokenize(sanitizeEditable(box.querySelector('.pno-rich')?.innerHTML||''))
    }));
    return {
      title:tokenize(byId('pno-editor-titulo')?.value||base.title||''),
      codePattern:tokenize(byId('pno-editor-clave')?.value||base.codePattern||''),
      version:text(byId('pno-editor-version')?.value||'01'),
      vigenteDesde:text(byId('pno-editor-vigente')?.value||''),
      proximaRevision:text(byId('pno-editor-revision')?.value||''),
      sustituye:tokenize(byId('pno-editor-sustituye')?.value||'NUEVO'),
      elaboro:tokenize(byId('pno-editor-elaboro')?.value||''),
      reviso:tokenize(byId('pno-editor-reviso')?.value||''),
      autorizo:tokenize(byId('pno-editor-autorizo')?.value||''),
      sections,
      flowchart:collectFlowchart(),
      formats:base.formats||[],
      editedAt:new Date().toISOString()
    };
  }
  async function guardarPnoActual(){
    const id=String(EDITOR_STATE.currentId||'');
    if(!id){if(typeof notificarSistema==='function')await notificarSistema('SELECCIONA UN PNO O FORMATO ANTES DE GUARDAR.','PNO\'s');return;}
    const boton=byId('btn-pno-guardar');
    const textoOriginal=boton?.textContent||'Guardar PNO';
    try{
      if(boton){boton.disabled=true;boton.textContent='Guardando…';}
      const data=collectEditor();if(!data)throw new Error('NO SE PUDO LEER EL CONTENIDO DEL EDITOR.');
      if(!data.title)throw new Error('CAPTURA EL NOMBRE DEL PNO O FORMATO.');
      if(!data.codePattern)throw new Error('CAPTURA LA CLAVE DEL DOCUMENTO.');
      const before=getDoc(id)||getBaseDoc(id)||null;
      const all=loadOverrides();
      all[id]=data;
      if(!saveOverrides(all))throw new Error('NO SE PUDO GUARDAR EL PNO EN ESTE EQUIPO.');
      persistStableDatesFromEditor();
      try{await window.registrarAuditoriaMacroxel?.('MODIFICACION_PNO',{module:'PNO',entity:id,before,after:data,reason:'Edición y guardado del documento'});}catch(error){console.warn('Auditoría PNO:',error);}
      renderPnos();
      abrirPno(id,{keepScroll:true});
      if(typeof notificarSistema==='function')await notificarSistema('PNO GUARDADO CORRECTAMENTE.','PNO\'s');
    }catch(error){
      console.error('Error al guardar PNO:',error);
      const mensaje=error?.message||String(error)||'NO SE PUDO GUARDAR EL PNO.';
      if(typeof notificarSistema==='function')await notificarSistema(mensaje,'PNO\'s');else alert(mensaje);
    }finally{
      if(boton){boton.disabled=false;boton.textContent=textoOriginal;}
    }
  }
  async function eliminarPnoActual(){
    const id=String(EDITOR_STATE.currentId||'');if(!id)return;
    const doc=getDoc(id);if(!doc)return;
    if(doc._custom){
      if(!confirm('SE ELIMINARÁ DEFINITIVAMENTE ESTE PNO / FORMATO CREADO POR EL USUARIO. ¿CONTINUAR?'))return;
      const docs=loadCustomDocs().filter(item=>String(item?.id||'')!==id);
      const overrides=loadOverrides();delete overrides[id];
      if(!saveCustomDocs(docs)||!saveOverrides(overrides)){alert('NO SE PUDO ELIMINAR EL DOCUMENTO.');return;}
      removeStableDates(id);
      try{await window.registrarAuditoriaMacroxel?.('ELIMINACION_PNO',{module:'PNO',entity:id,before:doc,after:null,reason:'Eliminación de documento creado por el usuario'});}catch(_){ }
      cerrarEditor();
      if(typeof notificarSistema==='function')await notificarSistema('PNO / FORMATO ELIMINADO CORRECTAMENTE.','PNO\'s');
      return;
    }
    if(doc._edited){
      if(!confirm('SE ELIMINARÁN TODOS LOS CAMBIOS REALIZADOS A ESTE DOCUMENTO Y SE RECUPERARÁ LA PLANTILLA BASE. ¿CONTINUAR?'))return;
      const all=loadOverrides();delete all[id];
      if(!saveOverrides(all)){alert('NO SE PUDIERON ELIMINAR LOS CAMBIOS.');return;}
      removeStableDates(id);
      renderPnos();abrirPno(id,{keepScroll:true});
      if(typeof notificarSistema==='function')await notificarSistema('CAMBIOS ELIMINADOS. SE RESTAURÓ LA PLANTILLA BASE.','PNO\'s');
    }
  }
  async function restaurarPnoActual(){
    const id=String(EDITOR_STATE.currentId||'');if(!id)return;
    const actual=getDoc(id);
    const mensaje=actual?._custom?'SE RESTAURARÁ ESTE DOCUMENTO A LA PLANTILLA VACÍA CON LA QUE FUE CREADO Y SE PERDERÁN SUS CAMBIOS. ¿CONTINUAR?':'SE RESTAURARÁ ESTE DOCUMENTO A LA VERSIÓN BASE Y SE PERDERÁN SUS CAMBIOS LOCALES. ¿CONTINUAR?';
    if(!confirm(mensaje))return;
    const all=loadOverrides();delete all[id];
    if(!saveOverrides(all)){alert('NO SE PUDO RESTAURAR EL DOCUMENTO.');return;}
    removeStableDates(id);
    renderPnos();abrirPno(id,{keepScroll:true});
  }

  function exportSectionHtml(sec,i){
    const type=recordSectionType(sec.title||'');
    const body=hardenTablesForExport(sectionBodyHtml(sec));
    return `<section class="sec${type?' record-sec':''}" id="sec-${i+1}"><h2><span>${roman(i)}.</span> ${esc(resolveTokens(sec.title||''))}</h2><div>${body}</div></section>`;
  }
  function exportFlowHtml(doc){
    const steps=flowchartForDoc(doc);if(!steps.length)return '';
    return `<section class="sec flow-sec"><h2><span>${roman((doc.sections||[]).length)}.</span> DIAGRAMA DE FLUJO</h2><div class="flow-export">${steps.map((s,i)=>`${i?'<div class="flow-arrow">↓</div>':''}<div class="flow-box"><b>${i+1}</b><span>${esc(s)}</span></div>`).join('')}</div></section>`;
  }
  function approvalHtml(doc,d){
    const elaboro=resolveTokens(doc.elaboro||d.elaboro||'');
    const reviso=resolveTokens(doc.reviso||d.reviso||'');
    const autorizo=resolveTokens(doc.autorizo||d.responsable||'');
    const fecha=doc.vigenteDesde||today();
    return `<table class="approval"><tr><td><span>Elaboró:</span><div class="signature-space"></div><b>${esc(elaboro)}</b><small>Fecha: ${esc(fecha)}</small></td><td><span>Revisó:</span><div class="signature-space"></div><b>${esc(reviso)}</b><small>Fecha: ${esc(fecha)}</small></td><td><span>Autorizó:</span><div class="signature-space"></div><b>${esc(autorizo)}</b><small>Fecha: ${esc(fecha)}</small></td></tr></table>`;
  }
  function tocHtml(doc){
    const rows=(doc.sections||[]).map((s,i)=>`<tr><td>${roman(i)}.</td><td>${esc(resolveTokens(s.title||''))}</td><td class="page-ref">—</td></tr>`);
    if(doc.kind==='PNO')rows.push(`<tr><td>${roman((doc.sections||[]).length)}.</td><td>DIAGRAMA DE FLUJO</td><td class="page-ref">—</td></tr>`);
    return `<div class="toc"><h2>ÍNDICE</h2><table>${rows.join('')}</table></div>`;
  }
  function wordFieldHtml(code,fallback='1'){
    const safeCode=String(code||'').replace(/[^A-Z]/gi,'').toUpperCase();
    return `<span class="word-field" style="mso-field-code:' ${safeCode} '">${esc(fallback)}</span>`;
  }
  function pageCounterHtml(mode='preview'){
    if(mode==='pdf-template') return '<span class="pageNumber"></span> DE <span class="totalPages"></span>';
    if(mode==='word') return `${wordFieldHtml('PAGE','1')} DE ${wordFieldHtml('NUMPAGES','1')}`;
    return '1 DE AUTO';
  }
  function documentHeaderHtml(doc,d,wordHeader=false){
    const pageMode=arguments[3]||'preview';
    const code=resolveTokens(doc.codePattern||doc.code||'');
    const type=doc.kind==='FORMATO'?'FORMATO':'PROCEDIMIENTO NORMALIZADO DE OPERACIÓN';
    const cls=wordHeader?'word-header':'doc-header-block';
    const brand=window.MacroxelFormatoPNO?.brandHtml?.(d)||'';
    const sucursal=esc(text(d.sucursal)||'SIN CONFIGURAR');
    const direccion=esc(text(d.direccion)||'DOMICILIO DEL ESTABLECIMIENTO');
    const pagina=pageCounterHtml(pageMode);
    return `<div class="${cls}"><table class="document-header" border="1" cellspacing="0" cellpadding="0" width="100%"><colgroup><col style="width:20%"><col style="width:19%"><col style="width:19%"><col style="width:19%"><col style="width:23%"></colgroup><tr><td class="brand" rowspan="2">${brand}</td><td class="title" colspan="3"><div class="document-type">${type}</div><div class="document-title">${esc(resolveTokens(doc.title||''))}</div><div class="branch-line">SUCURSAL: <b>${sucursal}</b></div><div class="address-line">${direccion}</div></td><td class="control"><div class="control-line"><span>Clave:</span><b>${esc(code)}</b></div><div class="control-line"><span>Página:</span><b class="page-counter">${pagina}</b></div></td></tr><tr><td><span>Vigente a partir de:</span><b>${esc(doc.vigenteDesde||'')}</b></td><td><span>Próxima revisión:</span><b>${esc(doc.proximaRevision||'')}</b></td><td><span>Sustituye a:</span><b>${esc(resolveTokens(doc.sustituye||'NUEVO'))}</b></td><td><span>Versión:</span><b>${esc(doc.version||'01')}</b></td></tr><tr><td colspan="5" class="application"><span>Aplicación del documento:</span> ${esc(doc.vigenteDesde||'')}</td></tr></table></div>`;
  }
  function pdfHeaderTemplate(doc,d){
    // El header/footer de Chromium se renderiza en un documento aislado.
    // Evitamos rowspan/colspan complejos aquí porque Electron puede recortar
    // el contenido central aunque la vista previa y Word lo muestren bien.
    // Esta versión usa dos tablas simples y estilos inline para garantizar que
    // título, sucursal y domicilio lleguen completos al PDF.
    const code=resolveTokens(doc.codePattern||doc.code||'');
    const type=doc.kind==='FORMATO'?'FORMATO':'PROCEDIMIENTO NORMALIZADO DE OPERACIÓN';
    const title=resolveTokens(doc.title||'');
    const sucursal=text(d?.sucursal)||'SIN CONFIGURAR';
    const direccion=text(d?.direccion)||'DOMICILIO DEL ESTABLECIMIENTO';
    const brand=window.MacroxelFormatoPNO?.brandHtml?.(d)||'';
    const vigente=doc.vigenteDesde||'';
    const revision=doc.proximaRevision||'';
    const sustituye=resolveTokens(doc.sustituye||'NUEVO');
    const version=doc.version||'01';
    return `<div style="width:100%;padding:0 13mm;font-family:Arial,sans-serif;color:#111;box-sizing:border-box;font-size:7pt;">
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #777;">
        <tr>
          <td style="width:20%;border:1px solid #777;padding:3px;text-align:center;vertical-align:middle;height:72px;">${brand}</td>
          <td style="width:57%;border:1px solid #777;padding:3px;text-align:center;vertical-align:middle;line-height:1.08;">
            <div style="font-weight:800;font-size:7.2pt;">${esc(type)}</div>
            <div style="font-weight:800;font-size:8.2pt;margin-top:1px;">${esc(title)}</div>
            <div style="font-weight:800;font-size:6.8pt;margin-top:2px;">SUCURSAL: ${esc(sucursal)}</div>
            <div style="font-weight:700;font-size:6.2pt;margin-top:1px;line-height:1.08;">${esc(direccion)}</div>
          </td>
          <td style="width:23%;border:1px solid #777;padding:3px;vertical-align:middle;font-size:6.6pt;line-height:1.12;">
            <div><span style="display:block;">Clave:</span><b style="display:block;margin-top:1px;">${esc(code)}</b></div>
            <div style="border-top:1px solid #aaa;margin-top:3px;padding-top:3px;"><span style="display:block;">Página:</span><b style="display:block;white-space:nowrap;"><span class="pageNumber"></span> DE <span class="totalPages"></span></b></div>
          </td>
        </tr>
      </table>
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;border-left:1px solid #777;border-right:1px solid #777;border-bottom:1px solid #777;">
        <tr>
          <td style="width:25%;border-right:1px solid #777;padding:2px 3px;font-size:6.2pt;"><span style="display:block;color:#555;">Vigente a partir de:</span><b style="display:block;margin-top:1px;">${esc(vigente)}</b></td>
          <td style="width:25%;border-right:1px solid #777;padding:2px 3px;font-size:6.2pt;"><span style="display:block;color:#555;">Próxima revisión:</span><b style="display:block;margin-top:1px;">${esc(revision)}</b></td>
          <td style="width:25%;border-right:1px solid #777;padding:2px 3px;font-size:6.2pt;"><span style="display:block;color:#555;">Sustituye a:</span><b style="display:block;margin-top:1px;">${esc(sustituye)}</b></td>
          <td style="width:25%;padding:2px 3px;font-size:6.2pt;"><span style="display:block;color:#555;">Versión:</span><b style="display:block;margin-top:1px;">${esc(version)}</b></td>
        </tr>
        <tr><td colspan="4" style="border-top:1px solid #777;padding:2px 3px;font-size:6.3pt;"><b>Aplicación del documento:</b> ${esc(vigente)}</td></tr>
      </table>
      <style>.doc-brand-logo{display:block!important;width:136px!important;height:68px!important;object-fit:contain!important;margin:0 auto!important}.doc-brand-empty{display:block;min-height:68px}</style>
    </div>`;
  }
  function exportStyles(mode='pdf'){
    const word=mode==='word';
    return `
      @page{size:Letter;margin:1.62in 0.55in 0.55in;${word?'mso-header:h1;mso-header-margin:0.18in;':''}}
      *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;font-size:10pt;line-height:1.34;margin:0;background:#fff}
      .doc-header-block,.word-header{display:block;background:#fff;margin:0 0 9px}.word-header{mso-element:header}
      .document-header{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8pt;border:1px solid #777}.document-header td{border:1px solid #777;padding:4px;vertical-align:middle}.document-header .brand{width:20%;text-align:center;color:#666;word-break:normal;overflow-wrap:break-word}.document-header .brand .doc-brand-logo{display:block;width:150px;height:84px;object-fit:contain;margin:0 auto}.document-header .title{width:57%;text-align:center}.document-header .title .document-type{display:block;font-weight:800;line-height:1.15}.document-header .title .document-title{display:block;margin-top:3px;font-size:9pt;font-weight:800;line-height:1.15}.document-header .title .branch-line{display:block;margin-top:4px;font-size:7.6pt;font-weight:700;color:#222}.document-header .title .branch-line b{display:inline;margin:0;font-size:7.6pt}.document-header .title .address-line{display:block;margin-top:2px;font-size:7.2pt;font-weight:700;line-height:1.2;color:#222;overflow-wrap:break-word}.document-header .control{width:23%}.document-header .control-line{display:block;padding:1px 0}.document-header .control-line+.control-line{border-top:1px solid #aaa;margin-top:3px;padding-top:3px}.document-header .control-line span,.document-header .control-line b{display:block;margin:0}.document-header td span{display:block;font-size:7pt;color:#555}.document-header td b{display:block;margin-top:2px}.document-header .application{text-align:left;font-size:7.5pt}.document-header .application span{display:inline;font-weight:bold;color:#333}
      .pdf-first-page{page-break-after:always;break-after:page}.pdf-repeat{width:100%;border:0;border-collapse:collapse;table-layout:fixed}.pdf-repeat>thead{display:table-header-group}.pdf-repeat>thead>tr>td,.pdf-repeat>tbody>tr>td{border:0;padding:0;vertical-align:top}.pdf-repeat>thead .doc-header-block{margin-bottom:9px}.pdf-repeat>tbody>tr.pdf-section-row>td{padding-top:2px}
      .first-page{break-after:page;page-break-after:always}.approval{width:100%;border-collapse:collapse;margin:0 0 16px}.approval td{width:33.33%;height:86px;border:1px solid #999;padding:5px;vertical-align:top;font-size:8pt}.approval td>span{display:block;color:#555}.approval .signature-space{height:31px;border-bottom:1px solid #bbb;margin:2px 0 5px}.approval b,.approval small{display:block}.approval small{margin-top:3px;color:#555}
      .toc h2{font-size:11pt;margin:0 0 7px}.toc table{width:100%;border-collapse:collapse;font-size:9pt}.toc td{padding:3px 2px;border-bottom:1px dotted #999}.toc td:first-child{width:34px;font-weight:bold}.toc .page-ref{width:42px;text-align:right}
      .sec{margin:0 0 11px;page-break-inside:auto;break-inside:auto}.sec h2{font-size:10.5pt;margin:0 0 6px;font-weight:bold}.sec h2 span{display:inline-block;min-width:31px}.sec p{margin:3px 0;text-align:justify}.sec ul,.sec ol{margin:4px 0 4px 22px}.sec table{width:100%;border-collapse:collapse;font-size:8.3pt}.sec th,.sec td{border:1px solid #777;padding:4px;vertical-align:top}.sec th{background:#eee}.record-sec{page-break-inside:avoid;break-inside:avoid}.pno-record-table{width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #555}.pno-record-table th,.pno-record-table td{border:1px solid #555!important}.pno-point-number{display:inline-block;min-width:42px;margin-right:5px;font-weight:bold}.pno-plan-placeholder{height:300px;border:2px dashed #999;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px}.pno-plan-placeholder b{display:block;font-size:13pt}.pno-plan-placeholder span{display:block;margin-top:8px}
      .flow-sec{page-break-before:auto}.flow-export{width:88%;margin:8px auto}.flow-box{display:table;width:100%;border:1.5px solid #555;border-radius:7px;padding:7px 9px;text-align:center;page-break-inside:avoid}.flow-box b{display:table-cell;width:28px;vertical-align:middle}.flow-box span{display:table-cell;vertical-align:middle}.flow-arrow{text-align:center;font-size:16pt;line-height:19pt;height:19pt}.formats{margin-top:14px}.format-chip{border:1px solid #999;padding:4px;margin:3px 0;font-size:8pt}.footnote{margin-top:12px;border-top:1px solid #999;padding-top:5px;font-size:7pt;color:#555}
      ${word?'div.Section1{page:Section1;} @page Section1{size:8.5in 11in;margin:1.62in 0.55in 0.55in;mso-header:h1;mso-header-margin:0.18in;}':''}
    `;
  }
  function buildDocumentHtml(doc,mode='pdf'){
    const d=datosFarmacia();
    const code=resolveTokens(doc.codePattern||doc.code||'PNO');
    const sectionBlocks=(doc.sections||[]).map(exportSectionHtml);
    const flow=doc.kind==='PNO'?exportFlowHtml(doc):'';
    const formats=(doc.formats||[]).map(f=>`<div class="format-chip"><b>${esc(resolveTokens(f.code||''))}</b> · ${esc(resolveTokens(f.title||''))}${f.fileType?` · ${esc(f.fileType.toUpperCase())}`:''}</div>`).join('')||'<div class="format-chip">Sin formatos relacionados cargados.</div>';
    const formatsBlock=`<section class="sec formats"><h2>FORMATOS Y DOCUMENTOS RELACIONADOS</h2>${formats}</section>`;
    const footnote=`<div class="footnote">Documento editable generado desde el módulo PNO's de Macroxel. Debe ser revisado, firmado, autorizado y mantenido vigente por el establecimiento.</div>`;
    const wordHeader=documentHeaderHtml(doc,d,true,'word');
    const firstContent=`${approvalHtml(doc,d)}${tocHtml(doc)}`;
    const word=mode==='word';
    let renderedBody='';
    if(word){
      renderedBody=`<div class="first-page">${firstContent}</div>${sectionBlocks.join('')}${flow}${formatsBlock}${footnote}`;
    }else{
      renderedBody=`<div class="first-page">${firstContent}</div>${sectionBlocks.join('')}${flow}${formatsBlock}${footnote}`;
    }
    return `<!doctype html><html${word?' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"':''}><head><meta charset="utf-8"><title>${esc(code)}</title>${word?'<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>90</w:Zoom></w:WordDocument></xml><![endif]-->':''}<style>${exportStyles(mode)}</style></head><body>${word?`<div style="mso-element:header" id="h1">${wordHeader}</div><div class="Section1">${renderedBody}</div>`:renderedBody}</body></html>`;
  }
  function currentDocForExport(){
    const current=collectEditor();if(!current)return null;
    const base=getDoc(EDITOR_STATE.currentId);return {...base,...current};
  }
  async function exportarPnoPdf(){
    if(!EDITOR_STATE.currentId)return;
    const doc=currentDocForExport();if(!doc)return;
    const code=resolveTokens(doc.codePattern||'PNO');
    const html=buildDocumentHtml(doc,'pdf');
    const safe=code.replace(/[^A-Z0-9_-]+/gi,'_');
    if(window.macroxelElectron?.guardarPdfHtml&&typeof guardarPdfOrganizado==='function'){
      const d=datosFarmacia();
      const r=await guardarPdfOrganizado(html,'PNOs',{documentType:'PNOs',title:`${code} ${resolveTokens(doc.title||'')}`,fileName:`${safe}.pdf`,pageSize:'Letter',landscape:false,width:960,height:1200,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:pdfHeaderTemplate(doc,d),footerTemplate:'<div></div>',margins:{top:1.62,bottom:0.55,left:0.55,right:0.55}});
      if(r?.ok&&typeof notificarSistema==='function')await notificarSistema('PNO GUARDADO EN PDF CON ENCABEZADO EN CADA HOJA.','PNO\'s');
      else if(r&&!r.canceled)alert(r.error||'NO SE PUDO GUARDAR EL PDF.');
      return;
    }
    const d=datosFarmacia();
    const fallbackHeader=documentHeaderHtml(doc,d,false,'preview');
    const fallbackHtml=html.replace('<body>',`<body>${fallbackHeader}`);
    const w=window.open('','_blank');if(!w){alert('NO SE PUDO ABRIR LA VISTA DE IMPRESIÓN.');return;}w.document.open();w.document.write(fallbackHtml.replace('</body>','<script>window.onload=()=>setTimeout(()=>window.print(),250);<\/script></body>'));w.document.close();
  }
  async function exportarPnoWord(){
    if(!EDITOR_STATE.currentId)return;
    const doc=currentDocForExport();if(!doc)return;
    const code=resolveTokens(doc.codePattern||'PNO');
    const html=buildDocumentHtml(doc,'word');
    const safe=code.replace(/[^A-Z0-9_-]+/gi,'_');
    if(window.macroxelElectron?.guardarWordHtml){
      const r=await window.macroxelElectron.guardarWordHtml(html,{pharmacyName:datosFarmacia().nombre||'',documentType:'PNOs',title:`${code} ${resolveTokens(doc.title||'')}`,fileName:`${safe}.doc`,openAfterSave:true});
      if(r?.ok&&typeof notificarSistema==='function')await notificarSistema(r.opened===false?'DOCUMENTO WORD GUARDADO.':'DOCUMENTO ENVIADO A WORD.','PNO\'s');
      else if(r&&!r.canceled)alert(r.error||'NO SE PUDO GENERAR EL ARCHIVO PARA WORD.');
      return;
    }
    const blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${safe}.doc`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function cerrarEditor(){EDITOR_STATE.currentId='';const ed=byId('pno-editor');if(ed)ed.hidden=true;renderPnos();byId('pnos')?.scrollIntoView({behavior:'smooth',block:'start'});}

  function prepararModuloPnos(){
    if(EDITOR_STATE.prepared){renderPnos();return;}
    EDITOR_STATE.prepared=true;
    const root=byId('pnos');if(!root)return;
    byId('pno-buscar')?.addEventListener('input',renderPnos);
    byId('pno-filtro')?.addEventListener('change',renderPnos);
    byId('pno-siglas')?.addEventListener('change',e=>{if(!setSiglas(e.target.value)){e.target.value=siglasActuales();alert('CAPTURA SIGLAS VÁLIDAS CON LETRAS O NÚMEROS.');}});
    byId('btn-pno-siglas-auto')?.addEventListener('click',autoSiglas);
    byId('btn-pno-nuevo')?.addEventListener('click',()=>crearDocumentoUsuario('PNO'));
    byId('btn-formato-nuevo')?.addEventListener('click',()=>crearDocumentoUsuario('FORMATO'));
    byId('pno-cards')?.addEventListener('click',e=>{const c=e.target.closest('[data-pno-id]');if(c)abrirPno(c.dataset.pnoId);});
    byId('btn-pno-guardar')?.addEventListener('click',guardarPnoActual);
    byId('btn-pno-eliminar')?.addEventListener('click',eliminarPnoActual);
    byId('btn-pno-restaurar')?.addEventListener('click',restaurarPnoActual);
    byId('btn-pno-pdf')?.addEventListener('click',exportarPnoPdf);
    byId('btn-pno-word')?.addEventListener('click',exportarPnoWord);
    byId('btn-pno-cerrar')?.addEventListener('click',cerrarEditor);
    ['pno-editor-titulo','pno-editor-clave','pno-editor-version','pno-editor-sustituye'].forEach(id=>byId(id)?.addEventListener('input',()=>syncHeaderPreview()));
    ['pno-editor-vigente','pno-editor-revision'].forEach(id=>{
      const input=byId(id);if(!input)return;
      const guardarFecha=()=>{persistStableDatesFromEditor();syncHeaderPreview();};
      input.addEventListener('input',guardarFecha);
      input.addEventListener('change',guardarFecha);
    });
    byId('pno-editor-contenido')?.addEventListener('click',e=>{
      const b=e.target.closest('[data-pno-cmd]');if(!b)return;
      const sec=b.closest('.pno-section');const rich=sec?.querySelector('.pno-rich');if(!rich)return;
      rich.focus();try{document.execCommand(b.dataset.pnoCmd,false,null);}catch(_){}
    });
    byId('btn-pno-flow-agregar')?.addEventListener('click',()=>{const steps=collectFlowchart();steps.push('Nueva actividad');setFlowchartSteps(steps);});
    byId('btn-pno-flow-regenerar')?.addEventListener('click',()=>{const doc=getDoc(EDITOR_STATE.currentId);if(!doc)return;if(confirm('SE REGENERARÁ EL DIAGRAMA DESDE EL APARTADO DESARROLLO DEL PROCESO. ¿CONTINUAR?'))setFlowchartSteps(defaultFlowchart({...doc,flowchart:[]}));});
    byId('pno-flow-list')?.addEventListener('click',e=>{
      const btn=e.target.closest('[data-flow-action]');if(!btn)return;
      const node=btn.closest('.pno-flow-node');if(!node)return;
      const index=Number(node.dataset.flowIndex||0);const steps=collectFlowchart();
      if(btn.dataset.flowAction==='remove'){steps.splice(index,1);}
      if(btn.dataset.flowAction==='up'&&index>0){[steps[index-1],steps[index]]=[steps[index],steps[index-1]];}
      if(btn.dataset.flowAction==='down'&&index<steps.length-1){[steps[index+1],steps[index]]=[steps[index],steps[index+1]];}
      setFlowchartSteps(steps);
    });
    renderPnos();
  }

  window.prepararModuloPnos=prepararModuloPnos;
  window.renderPnos=renderPnos;
  window.abrirPno=abrirPno;
})();
