(() => {
  'use strict';

  const SIGLAS_KEY = 'macroxel:pnos_siglas:v1';
  const PNO_TITLES = Object.freeze({
    '01':'Elaboración de Procedimientos Normalizados de Operación',
    '02':'Buenas Prácticas de Documentación',
    '03':'Adquisición de medicamentos y demás insumos para la salud',
    '04':'Recepción y registro de medicamentos y demás insumos para la salud',
    '05':'Manejo y conservación de medicamentos y demás insumos para la salud',
    '06':'Control de existencias de medicamentos y demás insumos',
    '07':'Venta o suministro de medicamentos',
    '08':'Devolución de medicamentos a proveedor',
    '09':'Devolución de medicamentos de clientes a farmacia',
    '10':'Auditorías internas y externas',
    '11':'Auditorías técnicas a proveedores y contratistas',
    '12':'Calibración y mantenimiento de instrumentos de medición',
    '13':'Denuncia a la autoridad sanitaria',
    '14':'Gestión integral de residuos de fármacos, medicamentos y dispositivos médicos',
    '15':'Capacitación al personal',
    '16':'Medidas de seguridad e higiene',
    '17':'Atención a contingencias',
    '18':'Manejo de desviaciones y no conformidades',
    '19':'Limpieza de áreas, mobiliario e insumos',
    '20':'Prevención y control de fauna nociva',
    '21':'Recepción y atención de quejas',
    '22':'Notificación de sospechas de reacciones adversas e incidentes',
    '23':'Mantenimiento correctivo y preventivo',
    '24':'Retiro de producto del mercado',
    '25':'Control de antimicrobianos (AWaRe)',
    '26':'Medicamentos controlados',
    '27':'Gestión de riesgos sanitarios',
    '28':'Venta en línea, pedidos digitales y entrega a domicilio',
    '29':'Uso y operación del Ecosistema Macroxel Punto de Venta'
  });

  function esc(v='') { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function norm(v='') { return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim(); }
  function padId(v) { const n = String(v ?? '').replace(/\D+/g,''); return n ? n.padStart(2,'0').slice(-2) : ''; }
  function today() { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function plusYear(iso) { const d = new Date(`${iso || today()}T12:00:00`); if (Number.isNaN(d.getTime())) return ''; d.setFullYear(d.getFullYear()+2); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function validDate(v) {
    const x=String(v||'').trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(x))return '';
    const d=new Date(`${x}T12:00:00`);
    return !Number.isNaN(d.getTime())&&d.getFullYear()===Number(x.slice(0,4))&&d.getMonth()+1===Number(x.slice(5,7))&&d.getDate()===Number(x.slice(8,10))?x:'';
  }
  function readPnoOverrides(){
    try { const x=JSON.parse(localStorage.getItem('macroxel:pnos_personalizados:v1')||'{}'); return x&&typeof x==='object'&&!Array.isArray(x)?x:{}; } catch (_) { return {}; }
  }
  function readStableDates(){
    try { const x=JSON.parse(localStorage.getItem('macroxel:pnos_fechas_estables:v1')||'{}'); return x&&typeof x==='object'&&!Array.isArray(x)?x:{}; } catch (_) { return {}; }
  }
  function resolveDocumentDates(options={}){
    const code=String(options.code||'').toUpperCase();
    // La clave del formato identifica al PNO principal, aunque haya varios
    // procedimientos relacionados (ej. semáforo: PNO 06, relacionado con 05).
    const fromCode=code.match(/-(\d{2})-[A-Z0-9]{1,6}$/)?.[1]||'';
    const parent=padId(options.parentPno)||fromCode||normalizePnos(options.relatedPnos)[0]||'';
    const edited=parent?readPnoOverrides()[parent]:null;
    const current=edited&&typeof edited==='object'&&!Array.isArray(edited)?edited:null;
    // Solo los PNO guardados pueden fijar la vigencia. No considerar las fechas
    // antiguas que se generaban simplemente al visitar el editor.
    const oldDates=current?(readStableDates()[parent]||{}):{};
    const vigente=(current&&(validDate(current.vigenteDesde)||validDate(oldDates.vigenteDesde)))||validDate(options.validFrom)||today();
    const revision=(current&&(validDate(current.proximaRevision)||validDate(oldDates.proximaRevision)))||validDate(options.nextReview)||plusYear(vigente);
    return {validFrom:vigente,nextReview:revision,parentPno:parent,fromSavedPno:!!current};
  }
  function pharmacyData() {
    try { if (typeof window.obtenerDatosFarmaciaActuales === 'function') return window.obtenerDatosFarmaciaActuales() || {}; } catch (_) {}
    const get = id => document.getElementById(id)?.value || '';
    let saved={};
    try { saved=JSON.parse(localStorage.getItem('macroxel:datos_farmacia')||'{}')||{}; } catch(_){ saved={}; }
    return {
      nombre:get('config-farmacia-nombre') || saved.nombre || document.querySelector('[data-farmacia-nombre-ui]')?.textContent || 'FARMACIA',
      sucursal:get('config-farmacia-sucursal') || saved.sucursal || '',
      direccion:get('config-farmacia-direccion') || saved.direccion || '',
      rfc:get('config-farmacia-rfc') || saved.rfc || '',
      responsable:get('config-farmacia-responsable') || saved.responsable || '',
      elaboro:get('config-farmacia-elaboro') || saved.elaboro || '',
      reviso:get('config-farmacia-reviso') || saved.reviso || '',
      logoDataUrl:safeLogo(saved.logoDataUrl||'')
    };
  }
  function safeLogo(value='') {
    const raw=String(value||'').trim();
    return /^data:image\/(?:png|jpeg);base64,[a-z0-9+/=\r\n]+$/i.test(raw) ? raw : '';
  }
  function brandHtml(d={}) {
    const logo=safeLogo(d.logoDataUrl||'');
    const nombre=norm(d.nombre||'NOMBRE DEL ESTABLECIMIENTO');
    return logo ? `<img class="doc-brand-logo" src="${esc(logo)}" alt="Logo ${esc(nombre)}" width="150" height="84" style="display:block;width:150px;height:84px;object-fit:contain;margin:0 auto">` : '<div class="doc-brand-empty" aria-hidden="true"></div>';
  }
  function suggestSiglas(name) {
    const omit = new Set(['PARA','POR','EL','LA','LOS','LAS','DE','DEL','Y','E','EN','SUCURSAL','SA','CV','S','A','C','V']);
    const words = norm(name).replace(/[^A-Z0-9Ñ ]+/g,' ').split(/\s+/).filter(Boolean).filter(w => !omit.has(w));
    if (!words.length) return 'FAR';
    if (words.length === 1) return words[0].replace(/[^A-Z0-9]/g,'').slice(0,4) || 'FAR';
    return words.slice(0,6).map(w => w[0]).join('');
  }
  function siglas() {
    let saved=''; try { saved=String(localStorage.getItem(SIGLAS_KEY)||'').trim().toUpperCase(); } catch (_) {}
    return saved || suggestSiglas(pharmacyData().nombre || 'FARMACIA');
  }
  function pnoCode(id) { const n=padId(id); return n ? `PNO-OPE-${siglas()}-${n}` : ''; }
  function formatCode(parentId, suffix='01', area='OPE') {
    const p=padId(parentId); const s=String(suffix||'01').replace(/[^A-Z0-9-]+/gi,'').toUpperCase() || '01';
    return `FOR-${String(area||'OPE').toUpperCase()}-${siglas()}-${p}-${s}`;
  }
  function pnoInfo(id) { const n=padId(id); return n ? { id:n, code:pnoCode(n), title:PNO_TITLES[n] || `PNO ${n}` } : null; }
  function normalizePnos(list=[]) {
    const src = Array.isArray(list) ? list : String(list||'').split(/[,;|\s]+/);
    const out=[]; src.forEach(v => { const n=padId(v?.id ?? v); if (n && !out.includes(n)) out.push(n); }); return out;
  }
  function relatedHtml(list=[]) {
    const refs=normalizePnos(list); if(!refs.length) return '';
    return `<div class="doc-related"><b>PNO RELACIONADOS:</b>${refs.map(id=>{const x=pnoInfo(id);return `<span>${esc(x.code)} · ${esc(x.title)}</span>`;}).join('')}</div>`;
  }
  function headerHtml(options={}) {
    const d=pharmacyData();
    const type=String(options.documentType || 'FORMATO / REGISTRO').toUpperCase();
    const title=String(options.title || 'DOCUMENTO SANITARIO').toUpperCase();
    const code=String(options.code || '').toUpperCase();
    const fechas=resolveDocumentDates(options);
    const vigente=fechas.validFrom;
    const revision=fechas.nextReview;
    const sustituye=String(options.replaces || 'NUEVO').toUpperCase();
    const version=String(options.version || '01').toUpperCase();
    const sucursal=norm(d.sucursal||d.nombre||'SIN CONFIGURAR');
    const direccion=norm(d.direccion||'DOMICILIO DEL ESTABLECIMIENTO');
    return `<div class="doc-header-block"><table class="document-header"><colgroup><col style="width:20%"><col style="width:19%"><col style="width:19%"><col style="width:19%"><col style="width:23%"></colgroup><tr><td class="brand" rowspan="2">${brandHtml(d)}</td><td class="title" colspan="3"><div class="document-type">${esc(type)}</div><div class="document-title">${esc(title)}</div><div class="branch-line">SUCURSAL: <b>${esc(sucursal)}</b></div><div class="address-line">${esc(direccion)}</div></td><td class="control"><div class="control-line"><span>Clave:</span><b>${esc(code)}</b></div><div class="control-line"><span>Página:</span><b>1 DE AUTO</b></div></td></tr><tr><td><span>Vigente a partir de:</span><b>${esc(vigente)}</b></td><td><span>Próxima revisión:</span><b>${esc(revision)}</b></td><td><span>Sustituye a:</span><b>${esc(sustituye)}</b></td><td><span>Versión:</span><b>${esc(version)}</b></td></tr><tr><td colspan="5" class="application"><span>Aplicación del documento:</span> ${esc(vigente)}</td></tr></table>${relatedHtml(options.relatedPnos)}</div>`;
  }
  function approvalHtml(options={}) {
    const d=pharmacyData(); const fecha=resolveDocumentDates(options).validFrom;
    const elaboro=norm(options.elaboro || d.elaboro || ''); const reviso=norm(options.reviso || d.reviso || ''); const autorizo=norm(options.autorizo || d.responsable || '');
    return `<table class="approval"><tr><td><span>Elaboró:</span><div class="signature-space"></div><b>${esc(elaboro)}</b><small>Fecha: ${esc(fecha)}</small></td><td><span>Revisó:</span><div class="signature-space"></div><b>${esc(reviso)}</b><small>Fecha: ${esc(fecha)}</small></td><td><span>Autorizó:</span><div class="signature-space"></div><b>${esc(autorizo)}</b><small>Fecha: ${esc(fecha)}</small></td></tr></table>`;
  }
  function styles(landscape=false) {
    return `@page{size:Letter ${landscape?'landscape':'portrait'};margin:${landscape?'8mm 9mm 10mm':'11mm 13mm 15mm'}}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;font-size:${landscape?'8.2pt':'9pt'};line-height:1.3;margin:0;background:#fff}.doc-repeat{width:100%;border:0;border-collapse:collapse;table-layout:fixed}.doc-repeat>thead{display:table-header-group}.doc-repeat>thead>tr>td,.doc-repeat>tbody>tr>td{border:0;padding:0;vertical-align:top}.doc-repeat>tbody>tr>td{padding-top:4px}.doc-header-block{background:#fff;margin:0 0 8px}.document-header{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.4pt;border:1px solid #777}.document-header td{border:1px solid #777;padding:3.5px;vertical-align:middle}.document-header .brand{width:20%;text-align:center;color:#555;word-break:normal;overflow-wrap:break-word}.document-header .brand .doc-brand-logo{display:block;width:150px;height:84px;object-fit:contain;margin:0 auto}.document-header .brand .doc-brand-empty{min-height:84px}.document-header .title{width:57%;text-align:center}.document-header .title .document-type{display:block;font-weight:800;line-height:1.15}.document-header .title .document-title{display:block;margin-top:2px;font-size:8.6pt;font-weight:800;line-height:1.15}.document-header .title .branch-line{display:block;margin-top:3px;font-size:6.9pt;font-weight:700;color:#222}.document-header .title .branch-line b{display:inline;margin:0;font-size:6.9pt}.document-header .title .address-line{display:block;margin-top:2px;font-size:6.5pt;font-weight:700;line-height:1.15;color:#222;overflow-wrap:break-word}.document-header .control{width:23%}.document-header .control-line{display:block;padding:1px 0}.document-header .control-line+.control-line{border-top:1px solid #aaa;margin-top:3px;padding-top:3px}.document-header .control-line span,.document-header .control-line b{display:block;margin:0}.document-header td span{display:block;font-size:6.5pt;color:#555}.document-header td b{display:block;margin-top:1px}.document-header .application{text-align:left;font-size:6.8pt}.document-header .application span{display:inline;font-weight:bold;color:#333}.doc-related{border:1px solid #9aa9b6;border-top:0;padding:4px 6px;font-size:6.7pt;display:flex;gap:5px 10px;align-items:center;flex-wrap:wrap}.doc-related>b{color:#333}.doc-related span{font-weight:700}.approval{width:100%;border-collapse:collapse;margin:0 0 10px}.approval td{width:33.33%;height:67px;border:1px solid #999;padding:4px;vertical-align:top;font-size:7pt}.approval td>span{display:block;color:#555}.approval .signature-space{height:24px;border-bottom:1px solid #bbb;margin:2px 0 4px}.approval b,.approval small{display:block}.approval small{margin-top:2px;color:#555}.doc-section{margin:0 0 8px;page-break-inside:auto}.doc-section h1{font-size:12pt;margin:0 0 6px;text-align:center}.doc-section h2{font-size:9.5pt;margin:5px 0}.doc-section h3{font-size:8.5pt;margin:4px 0}.doc-section p{margin:3px 0}.doc-meta{display:grid;grid-template-columns:repeat(${landscape?'4':'3'},1fr);gap:4px;margin:5px 0 8px}.doc-meta>div{border:1px solid #888;padding:4px;min-height:32px}.doc-meta b{display:block;font-size:6.4pt;color:#555;margin-bottom:2px}.doc-note{border:1px solid #aaa;background:#f7f7f7;padding:5px;margin:6px 0}.doc-sign{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:20px;page-break-inside:avoid}.doc-sign>div{border-top:1px solid #222;padding-top:4px;text-align:center;font-weight:700}table.data-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:${landscape?'6.7pt':'7.3pt'};page-break-inside:auto}table.data-table thead{display:table-header-group}table.data-table tr{page-break-inside:avoid}table.data-table th,table.data-table td{border:1px solid #777;padding:3px;vertical-align:top;word-break:break-word}table.data-table th{background:#eee;font-weight:800}.question{border:1px solid #888;padding:5px;margin:5px 0;page-break-inside:avoid}.question strong{display:block;margin-bottom:3px}.answer{border-top:1px dashed #aaa;margin-top:4px;padding-top:4px;white-space:pre-wrap}.score-box{border:2px solid #555;padding:7px;text-align:center;font-size:12pt;font-weight:900;margin:8px 0}.footnote{margin-top:8px;border-top:1px solid #999;padding-top:4px;font-size:6.5pt;color:#555}`;
  }
  function buildDocument(options={}) {
    const landscape=!!options.landscape; const header=headerHtml(options);
    const blocks=(Array.isArray(options.bodyBlocks)&&options.bodyBlocks.length?options.bodyBlocks:[options.bodyHtml || '']).filter(Boolean);
    const rows=blocks.map(b=>`<tr><td><div class="doc-section">${b}</div></td></tr>`).join('');
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(options.title||'Documento sanitario')}</title><style>${styles(landscape)}${options.extraCss||''}</style></head><body><table class="doc-repeat"><thead><tr><td>${header}</td></tr></thead><tbody>${options.approval===false?'':`<tr><td>${approvalHtml(options)}</td></tr>`}${rows}</tbody></table></body></html>`;
  }
  function pdfHeaderTemplateStyles() {
    return `.mx-pdf-head{width:100%;font-family:Arial,sans-serif;color:#111;background:#fff}.mx-pdf-head table{width:100%;border-collapse:collapse;table-layout:fixed}.mx-pdf-head td{border:1px solid #777;padding:3px;vertical-align:middle}.mx-pdf-brand{text-align:center}.mx-pdf-brand img{display:block!important;width:136px!important;height:68px!important;object-fit:contain!important;margin:0 auto!important}.mx-pdf-brand .doc-brand-empty{display:block;min-height:68px}.mx-pdf-title{text-align:center;line-height:1.08}.mx-pdf-type{font-size:7.1pt;font-weight:800}.mx-pdf-doc-title{font-size:8.3pt;font-weight:800;margin-top:1px}.mx-pdf-branch{font-size:6.6pt;font-weight:700;margin-top:2px}.mx-pdf-address{font-size:6.0pt;font-weight:700;margin-top:1px;line-height:1.08}.mx-pdf-control{font-size:6.2pt;line-height:1.12}.mx-pdf-control-line+.mx-pdf-control-line{border-top:1px solid #aaa;margin-top:2px;padding-top:2px}.mx-pdf-label{display:block;font-size:5.9pt;color:#555}.mx-pdf-value{display:block;font-size:6.4pt;font-weight:800;margin-top:1px}.mx-pdf-page-inline,.mx-pdf-page-inline span{display:inline!important;font-size:6.4pt!important;font-weight:800!important;color:#111!important;white-space:nowrap!important}.mx-pdf-meta{font-size:6.0pt}.mx-pdf-meta span{display:block;color:#555;font-size:5.8pt}.mx-pdf-meta b{display:block;font-size:6.2pt;margin-top:1px}.mx-pdf-application{font-size:6.0pt}.mx-pdf-related{border:1px solid #9aa9b6;border-top:0;padding:2px 4px;font-size:5.7pt;line-height:1.12;color:#111}.mx-pdf-related b{font-weight:800}.mx-pdf-related span{font-weight:700;margin-left:7px}`;
  }
  function pdfHeaderTemplateFromHtml(headerInner) {
    try {
      const box=document.createElement('div');
      box.innerHTML=String(headerInner||'');
      const root=box.querySelector('.doc-header-block') || box;
      const brand=root.querySelector('.brand')?.innerHTML || '';
      const type=root.querySelector('.document-type')?.textContent?.trim() || 'FORMATO / REGISTRO';
      const title=root.querySelector('.document-title')?.textContent?.trim() || 'DOCUMENTO SANITARIO';
      const branch=root.querySelector('.branch-line')?.textContent?.replace(/\s+/g,' ')?.trim() || '';
      const address=root.querySelector('.address-line')?.textContent?.replace(/\s+/g,' ')?.trim() || '';
      const controlLines=Array.from(root.querySelectorAll('.control-line'));
      const code=controlLines[0]?.querySelector('b')?.textContent?.trim() || '';
      const secondRow=Array.from(root.querySelectorAll('.document-header tr'))[1];
      const meta=Array.from(secondRow?.querySelectorAll('td') || []).map(td=>({
        label:td.querySelector('span')?.textContent?.trim() || '',
        value:td.querySelector('b')?.textContent?.trim() || ''
      }));
      while(meta.length<4) meta.push({label:'',value:''});
      const application=root.querySelector('.application')?.textContent?.replace(/\s+/g,' ')?.trim() || '';
      const relatedNode=root.querySelector('.doc-related');
      const related=relatedNode ? relatedNode.innerHTML : '';
      return `<div class="mx-pdf-head"><table><tr><td class="mx-pdf-brand" style="width:20%;height:72px">${brand}</td><td class="mx-pdf-title" style="width:57%"><div class="mx-pdf-type">${esc(type)}</div><div class="mx-pdf-doc-title">${esc(title)}</div>${branch?`<div class="mx-pdf-branch">${esc(branch)}</div>`:''}${address?`<div class="mx-pdf-address">${esc(address)}</div>`:''}</td><td class="mx-pdf-control" style="width:23%"><div class="mx-pdf-control-line"><span class="mx-pdf-label">Clave:</span><b class="mx-pdf-value">${esc(code)}</b></div><div class="mx-pdf-control-line"><span class="mx-pdf-label">Página:</span><b class="mx-pdf-page-inline"><span class="pageNumber"></span> DE <span class="totalPages"></span></b></div></td></tr></table><table style="border-top:0"><tr>${meta.slice(0,4).map(x=>`<td class="mx-pdf-meta" style="width:25%"><span>${esc(x.label)}</span><b>${esc(x.value)}</b></td>`).join('')}</tr>${application?`<tr><td colspan="4" class="mx-pdf-application">${esc(application)}</td></tr>`:''}</table>${related?`<div class="mx-pdf-related">${related}</div>`:''}</div>`;
    } catch (_) {
      return String(headerInner||'').replace(/1\s+DE\s+AUTO/gi,'<span class="pageNumber"></span> DE <span class="totalPages"></span>');
    }
  }
  function preparePdfExport(html, options={}) {
    let source=String(html||'');
    const startMark='<thead><tr><td>';
    const endMark='</td></tr></thead>';
    const start=source.indexOf(startMark);
    const end=start>=0?source.indexOf(endMark,start+startMark.length):-1;
    if(start<0||end<0||!source.includes('doc-header-block')) {
      return { html:source, printOptions:{ pageSize:'Letter', preferCSSPageSize:true } };
    }
    const headerInner=source.slice(start+startMark.length,end);
    source=source.slice(0,start)+source.slice(end+endMark.length);
    const landscape=options.landscape===true || /@page\{size:Letter\s+landscape/i.test(source);
    const pageTop=landscape?'1.70in':'1.77in';
    const side=landscape?'0.36in':'0.48in';
    const bottom=landscape?'0.42in':'0.50in';
    const pageOverride=`<style id="macroxel-pno-pdf-page">@page{size:Letter ${landscape?'landscape':'portrait'};margin:${pageTop} ${side} ${bottom}}html,body{width:auto!important;min-height:0!important}.doc-repeat{width:100%}</style>`;
    source=source.includes('</head>')?source.replace('</head>',`${pageOverride}</head>`):`${pageOverride}${source}`;
    const fullHeader=pdfHeaderTemplateFromHtml(headerInner);
    const headerTemplate=`<div style="width:100%;padding:0 ${landscape?'9mm':'12mm'};box-sizing:border-box;background:#fff;margin:0;"><style>${pdfHeaderTemplateStyles()}</style>${fullHeader}</div>`;
    return {
      html:source,
      printOptions:{
        pageSize:'Letter',
        preferCSSPageSize:true,
        displayHeaderFooter:true,
        headerTemplate,
        footerTemplate:'<div></div>',
        margins:{top:landscape?1.74:1.81,bottom:landscape?0.42:0.50,left:landscape?0.36:0.48,right:landscape?0.36:0.48}
      }
    };
  }
  function linkButtonsHtml(list=[]) {
    return normalizePnos(list).map(id=>{const x=pnoInfo(id);return `<button class="sanitario-pno-chip" type="button" data-open-pno="${id}" title="Abrir ${esc(x.code)}">${esc(x.code)} · ${esc(x.title)}</button>`;}).join('');
  }
  function openPno(id) {
    const n=padId(id); if(!n) return;
    try {
      const btn=document.querySelector(`.nav-btn[data-module="pnos"]`);
      if(typeof window.showModule==='function') window.showModule('pnos',btn);
      else btn?.click?.();
      setTimeout(()=>{ try{window.prepararModuloPnos?.();window.abrirPno?.(n);}catch(_){} },0);
    } catch (_) {}
  }
  if (typeof document !== 'undefined' && !document.__macroxelPnoLinksReady) {
    document.__macroxelPnoLinksReady=true;
    document.addEventListener('click', ev=>{ const btn=ev.target?.closest?.('[data-open-pno]'); if(!btn)return; ev.preventDefault(); openPno(btn.dataset.openPno); });
  }

  window.MacroxelFormatoPNO=Object.freeze({
    VERSION:5, PNO_TITLES, esc, norm, siglas, pnoCode, formatCode, pnoInfo, normalizePnos, relatedHtml, linkButtonsHtml, resolveDocumentDates, headerHtml, approvalHtml, buildDocument, preparePdfExport, openPno, pharmacyData, safeLogo, brandHtml
  });
})();
