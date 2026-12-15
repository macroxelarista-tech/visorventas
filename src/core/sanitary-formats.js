/* Macroxel · Formatos sanitarios editables: semáforo de caducidades y organigrama */
(() => {
  'use strict';

  const SEM_KEY = 'macroxel:semaforo_caducidades:v2';
  const ORG_KEY = 'macroxel:organigrama:v2';
  const SEM_DEFAULT = Object.freeze({
    redMonths: 3,
    yellowMonths: 6,
    title: 'SEMÁFORO DE CADUCIDADES',
    pcps: 'Primeras Caducidades, Primeras Salidas. Dar salida primero a los productos con fecha de caducidad más próxima.',
    expiredNote: 'Los productos caducados deben separarse de los demás insumos para la salud y no venderse.',
    validFrom: '',
    version: '01'
  });

  const STATE = { semPrepared:false, orgPrepared:false, semDraft:null, orgDraft:null, semTimer:0, orgTimer:0 };

  function esc(value='') {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function text(value='') { return String(value ?? '').trim(); }
  function norm(value='') { return text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase(); }
  function today() { return new Date().toISOString().slice(0,10); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function byId(id) { return typeof document === 'undefined' ? null : document.getElementById(id); }
  function storageGet(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed && typeof parsed === 'object' ? parsed : clone(fallback);
    } catch (_) { return clone(fallback); }
  }
  function storageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      try { window.guardarEstadoElectronDebounced?.(); } catch (_) {}
      return true;
    } catch (_) { return false; }
  }
  function pharmacy() {
    try { return typeof window.obtenerDatosFarmaciaActuales === 'function' ? window.obtenerDatosFarmaciaActuales() || {} : {}; }
    catch (_) { return {}; }
  }
  function fmt() { return window.MacroxelFormatoPNO || null; }
  function notify(message, title='Sistema') {
    try {
      if (typeof window.notificarSistema === 'function') return window.notificarSistema(message, title);
    } catch (_) {}
    try { alert(message); } catch (_) {}
  }
  function safeFileName(value) {
    return norm(value || 'DOCUMENTO').replace(/[^A-Z0-9_.-]+/g,'_').replace(/^_+|_+$/g,'') || 'DOCUMENTO';
  }
  function validPositiveNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }
  function monthsLabel(value) {
    const n = validPositiveNumber(value, 1);
    return `${String(n).replace(/\.0+$/,'')} ${Math.abs(n - 1) < 0.00001 ? 'MES' : 'MESES'}`;
  }
  function addMonths(base, months) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    const originalDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + Number(months || 0));
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(originalDay, lastDay));
    d.setHours(23,59,59,999);
    return d;
  }
  function parseExpiry(value) {
    const raw = text(value).replace(/[.]/g,'/').replace(/-/g,'/');
    if (!raw) return null;
    let y, m, d;
    const parts = raw.split('/').map(v => v.trim()).filter(Boolean);
    if (parts.length === 3) {
      if (parts[0].length === 4) { y=Number(parts[0]);m=Number(parts[1]);d=Number(parts[2]); }
      else { d=Number(parts[0]);m=Number(parts[1]);y=Number(parts[2]); }
    } else if (/^\d{8}$/.test(raw)) {
      d=Number(raw.slice(0,2));m=Number(raw.slice(2,4));y=Number(raw.slice(4));
    } else return null;
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const date = new Date(y,m-1,d);
    date.setHours(0,0,0,0);
    return date.getFullYear()===y && date.getMonth()===m-1 && date.getDate()===d ? date : null;
  }
  function isoDateLocal(date) {
    const y=date.getFullYear(), m=String(date.getMonth()+1).padStart(2,'0'), d=String(date.getDate()).padStart(2,'0');
    return `${y}-${m}-${d}`;
  }

  function normalizeSemaphoreConfig(raw={}) {
    let red = Math.round(validPositiveNumber(raw.redMonths, SEM_DEFAULT.redMonths));
    let yellow = Math.round(validPositiveNumber(raw.yellowMonths, SEM_DEFAULT.yellowMonths));
    red = Math.min(120, Math.max(1, red));
    yellow = Math.min(240, Math.max(2, yellow));
    if (yellow <= red) yellow = Math.min(240, red + 1);
    return {
      redMonths:red,
      yellowMonths:yellow,
      title:text(raw.title) || SEM_DEFAULT.title,
      pcps:text(raw.pcps) || SEM_DEFAULT.pcps,
      expiredNote:text(raw.expiredNote) || SEM_DEFAULT.expiredNote,
      validFrom:/^\d{4}-\d{2}-\d{2}$/.test(text(raw.validFrom)) ? text(raw.validFrom) : today(),
      version:text(raw.version).replace(/[^A-Z0-9.-]/gi,'').slice(0,12) || '01'
    };
  }
  function loadSemaphore() { return normalizeSemaphoreConfig(storageGet(SEM_KEY, SEM_DEFAULT)); }
  function semaphoreCutoffs(config=loadSemaphore(), now=new Date()) {
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      redCutoff: isoDateLocal(addMonths(base, config.redMonths)),
      yellowCutoff: isoDateLocal(addMonths(base, config.yellowMonths)),
      redMonths: config.redMonths,
      yellowMonths: config.yellowMonths
    };
  }
  function expiryStatus(value, config=loadSemaphore(), now=new Date()) {
    const expiry = parseExpiry(value);
    if (!expiry) return 'SINFECHA';
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const red = addMonths(base, config.redMonths);
    const yellow = addMonths(base, config.yellowMonths);
    if (expiry.getTime() <= red.getTime()) return 'ROJO';
    if (expiry.getTime() <= yellow.getTime()) return 'AMARILLO';
    return 'VERDE';
  }
  function semaphoreShortLabel(state, config=loadSemaphore()) {
    if (state === 'ROJO') return `≤${String(config.redMonths).replace(/\.0+$/,'')}M`;
    if (state === 'AMARILLO') return `≤${String(config.yellowMonths).replace(/\.0+$/,'')}M`;
    if (state === 'VERDE') return `>${String(config.yellowMonths).replace(/\.0+$/,'')}M`;
    return 'S/F';
  }
  function inventorySemaphoreFilterLabels(config=loadSemaphore()) {
    const cfg=normalizeSemaphoreConfig(config);
    const red=monthsLabel(cfg.redMonths);
    const yellow=monthsLabel(cfg.yellowMonths);
    return {
      ROJO:`ROJO · VENCIDO / ≤ ${red}`,
      AMARILLO:`AMARILLO · > ${red} Y ≤ ${yellow}`,
      VERDE:`VERDE · > ${yellow}`,
      SINFECHA:'SIN FECHA'
    };
  }
  function updateInventoryFilterLabels(config=loadSemaphore()) {
    const select=byId('filtro-semaforo-inventario');
    if(!select)return false;
    const labels=inventorySemaphoreFilterLabels(config);
    Object.entries(labels).forEach(([value,label])=>{
      const option=Array.from(select.options || []).find(op=>String(op.value).toUpperCase()===value);
      if(option)option.textContent=label;
    });
    return true;
  }

  function semaphoreBodyHtml(config) {
    const d = pharmacy();
    return `
      <div class="sem-doc">
        <div class="sem-doc-heading"><h1>${esc(config.title)}</h1><div class="sem-doc-pharmacy">${esc(d.nombre || 'NOMBRE DEL ESTABLECIMIENTO')}</div>${d.direccion ? `<div class="sem-doc-address">${esc(d.direccion)}</div>` : ''}</div>
        <div class="sem-doc-main">
          <div class="sem-traffic" aria-label="Semáforo de caducidades"><div class="sem-lamp red"></div><div class="sem-lamp yellow"></div><div class="sem-lamp green"></div></div>
          <div class="sem-legend">
            <div class="sem-rule red"><span class="sem-dot red"></span><div><b>ROJO</b><p>Productos con caducidad de hoy hasta <strong>${esc(monthsLabel(config.redMonths))}</strong>.</p></div></div>
            <div class="sem-rule yellow"><span class="sem-dot yellow"></span><div><b>AMARILLO</b><p>Productos con más de ${esc(monthsLabel(config.redMonths))} y hasta <strong>${esc(monthsLabel(config.yellowMonths))}</strong> para caducar.</p></div></div>
            <div class="sem-rule green"><span class="sem-dot green"></span><div><b>VERDE</b><p>Productos con más de <strong>${esc(monthsLabel(config.yellowMonths))}</strong> para caducar.</p></div></div>
          </div>
        </div>
        <div class="sem-info"><b>PCPS:</b> ${esc(config.pcps)}</div>
        <div class="sem-warning"><b>IMPORTANTE:</b> ${esc(config.expiredNote)}</div>
        <div class="sem-foot"><div><b>Fecha de elaboración:</b><span>${esc(config.validFrom)}</span></div><div><b>Responsable Sanitario:</b><span>${esc(d.responsable || '____________________________')}</span></div></div>
      </div>`;
  }
  function semaphoreExtraCss() {
    return `
      .sem-doc{border:2px solid #0b3472;padding:7px 11px 10px;page-break-inside:avoid;break-inside:avoid;color:#0a2d63}.sem-doc-heading{text-align:center}.sem-doc-heading h1{font-size:19pt;margin:1px 0 3px;border-bottom:2px solid #0b3472;padding-bottom:3px}.sem-doc-pharmacy{font-size:12pt;font-weight:900;margin-top:4px}.sem-doc-address{font-size:7.2pt;color:#222;margin:2px auto 5px;max-width:88%;line-height:1.25}.sem-doc-main{display:grid;grid-template-columns:36% 64%;gap:13px;align-items:center;margin:7px 0 8px}.sem-traffic{width:150px;margin:0 auto;padding:13px 17px;border-radius:24px;background:linear-gradient(145deg,#26333f,#090d12);border:5px solid #303a43;box-shadow:inset 0 0 0 2px #000,0 4px 10px rgba(0,0,0,.25)}.sem-lamp{width:94px;height:94px;border-radius:50%;margin:4px auto 9px;border:8px solid #14191e;box-shadow:inset 0 0 0 2px rgba(255,255,255,.25),inset 0 -10px 25px rgba(0,0,0,.35)}.sem-lamp.red{background:radial-gradient(circle,#ff6b6b 0 8%,#ff1010 28%,#c90000 70%)}.sem-lamp.yellow{background:radial-gradient(circle,#fff5a7 0 8%,#ffc107 30%,#df9200 70%)}.sem-lamp.green{background:radial-gradient(circle,#bdffbd 0 8%,#00b82f 30%,#007f1f 70%)}.sem-legend{display:grid;gap:13px}.sem-rule{display:grid;grid-template-columns:44px 1fr;gap:11px;align-items:center;border-left:2px solid currentColor;padding-left:10px}.sem-rule .sem-dot{width:38px;height:38px;border-radius:50%;display:block}.sem-rule.red,.sem-rule.red b{color:#e01515}.sem-rule.yellow,.sem-rule.yellow b{color:#e4a600}.sem-rule.green,.sem-rule.green b{color:#07952d}.sem-rule .sem-dot.red{background:#ee1010}.sem-rule .sem-dot.yellow{background:#ffbf12}.sem-rule .sem-dot.green{background:#08a737}.sem-rule b{display:block;font-size:15pt;line-height:1}.sem-rule p{margin:3px 0 0;color:#111;font-size:9pt;line-height:1.2}.sem-info,.sem-warning{border:1.5px solid #0b3472;border-radius:7px;padding:6px 9px;margin:5px auto;font-size:7.9pt;line-height:1.25;color:#111}.sem-info b,.sem-warning b{color:#0b3472}.sem-foot{display:grid;grid-template-columns:1fr 1.2fr;gap:20px;margin-top:8px;border-top:1.5px solid #0b3472;padding-top:7px}.sem-foot>div{display:grid;grid-template-columns:auto 1fr;gap:7px;align-items:end;font-size:7.4pt}.sem-foot span{border-bottom:1px solid #222;min-height:15px;text-align:center;font-weight:700;color:#111}`;
  }
  function buildSemaphoreDocument(config=loadSemaphore()) {
    const helper = fmt();
    const body = semaphoreBodyHtml(config);
    if (!helper?.buildDocument) return `<!doctype html><html><head><meta charset="utf-8"><style>${semaphoreExtraCss()}</style></head><body>${body}</body></html>`;
    const code = helper.formatCode?.('06','01','OPE') || 'FOR-OPE-FAR-06-01';
    return helper.buildDocument({
      title:config.title,
      documentType:'FORMATO / SEÑALIZACIÓN SANITARIA',
      code,
      relatedPnos:['05','06','02'],
      validFrom:config.validFrom,
      version:config.version,
      approval:false,
      landscape:false,
      bodyHtml:body,
      extraCss:semaphoreExtraCss()
    });
  }

  function defaultOrgNodes() {
    const d=pharmacy();
    return [
      {id:'ORG-1', role:'PROPIETARIO / DIRECCIÓN', name:'', parentId:'', activities:'Representa al establecimiento, define lineamientos generales y asegura los recursos necesarios para su operación.'},
      {id:'ORG-2', role:'RESPONSABLE SANITARIO', name:text(d.responsable), parentId:'ORG-1', activities:'Supervisa el cumplimiento sanitario, verifica procedimientos, capacitación, documentación y atención de visitas de verificación.'},
      {id:'ORG-3', role:'PERSONAL DE FARMACIA', name:'', parentId:'ORG-2', activities:'Realiza las actividades operativas asignadas conforme a los PNO y a las responsabilidades definidas por el establecimiento.'}
    ];
  }
  function normalizeOrgNode(node, index) {
    const id=text(node?.id) || `ORG-${index+1}`;
    return {
      id:id.replace(/[^A-Z0-9_-]/gi,'').slice(0,32) || `ORG-${index+1}`,
      role:text(node?.role) || 'PUESTO',
      name:text(node?.name),
      parentId:text(node?.parentId),
      activities:text(node?.activities)
    };
  }
  function normalizeOrgConfig(raw={}) {
    const source = Array.isArray(raw.nodes) && raw.nodes.length ? raw.nodes : defaultOrgNodes();
    const seen=new Set();
    const nodes=[];
    source.slice(0,30).forEach((node,index)=>{
      const normalized=normalizeOrgNode(node,index);
      let id=normalized.id;
      let suffix=2;
      while(seen.has(id)) id=`${normalized.id}-${suffix++}`;
      normalized.id=id;seen.add(id);nodes.push(normalized);
    });
    const ids=new Set(nodes.map(n=>n.id));
    nodes.forEach(n=>{ if(!ids.has(n.parentId) || n.parentId===n.id) n.parentId=''; });
    return {
      title:text(raw.title) || 'ORGANIGRAMA',
      note:text(raw.note) || 'Este organigrama representa la estructura jerárquica del equipo de trabajo y la distribución de responsabilidades dentro del establecimiento.',
      pageOrientation:['AUTO','PORTRAIT','LANDSCAPE'].includes(norm(raw.pageOrientation)) ? norm(raw.pageOrientation) : 'AUTO',
      treeDirection:['VERTICAL','HORIZONTAL'].includes(norm(raw.treeDirection)) ? norm(raw.treeDirection) : 'VERTICAL',
      validFrom:/^\d{4}-\d{2}-\d{2}$/.test(text(raw.validFrom)) ? text(raw.validFrom) : today(),
      version:text(raw.version).replace(/[^A-Z0-9.-]/gi,'').slice(0,12) || '01',
      nodes
    };
  }
  function loadOrg() { return normalizeOrgConfig(storageGet(ORG_KEY,{nodes:defaultOrgNodes()})); }
  function uniqueOrgId(nodes=[]) {
    const used=new Set(nodes.map(n=>n.id));
    for(let i=1;i<999;i++){const id=`ORG-${i}`;if(!used.has(id))return id;}
    return `ORG-${Date.now()}`;
  }
  function orgEffectiveLandscape(config) {
    if (config.pageOrientation === 'LANDSCAPE') return true;
    if (config.pageOrientation === 'PORTRAIT') return false;
    return config.treeDirection === 'HORIZONTAL' || config.nodes.length > 5;
  }
  function orgForest(config) {
    const nodes=config.nodes.map((n,i)=>({...n,_index:i}));
    const byId=new Map(nodes.map(n=>[n.id,n]));
    const children=new Map(nodes.map(n=>[n.id,[]]));
    nodes.forEach(n=>{if(n.parentId && byId.has(n.parentId)) children.get(n.parentId).push(n);});
    let roots=nodes.filter(n=>!n.parentId || !byId.has(n.parentId));
    if(!roots.length && nodes.length){nodes[0].parentId='';roots=[nodes[0]];}
    return {nodes,byId,children,roots};
  }
  function wrapSvgText(value, maxChars=24, maxLines=2) {
    const words=text(value).split(/\s+/).filter(Boolean); if(!words.length)return [''];
    const lines=[]; let current='';
    words.forEach(word=>{
      if(lines.length>=maxLines)return;
      const candidate=current?`${current} ${word}`:word;
      if(candidate.length<=maxChars || !current) current=candidate;
      else {lines.push(current);current=word;}
    });
    if(lines.length<maxLines && current)lines.push(current);
    if(words.join(' ').length>lines.join(' ').length && lines.length) lines[lines.length-1]=`${lines[lines.length-1].replace(/…$/,'').slice(0,Math.max(3,maxChars-1))}…`;
    return lines.slice(0,maxLines);
  }
  function orgSvg(config) {
    const forest=orgForest(config);
    if(!forest.nodes.length)return '<div class="org-empty">Agrega al menos un puesto.</div>';
    const vertical=config.treeDirection!=='HORIZONTAL';
    const memo=new Map();
    const visiting=new Set();
    function span(node){
      if(memo.has(node.id))return memo.get(node.id);
      if(visiting.has(node.id))return 1;
      visiting.add(node.id);
      const kids=(forest.children.get(node.id)||[]).filter(k=>!visiting.has(k.id));
      const result=Math.max(1,kids.reduce((sum,k)=>sum+span(k),0));
      visiting.delete(node.id);memo.set(node.id,result);return result;
    }
    const totalSpan=Math.max(1,forest.roots.reduce((sum,r)=>sum+span(r),0));
    const maxDepth=(()=>{let max=0;const seen=new Set();const walk=(n,d)=>{if(seen.has(n.id))return;seen.add(n.id);max=Math.max(max,d);(forest.children.get(n.id)||[]).forEach(k=>walk(k,d+1));};forest.roots.forEach(r=>walk(r,0));return max;})();
    const boxW=190, boxH=66, leafGap=vertical?42:34, levelGap=vertical?70:88, margin=24;
    const positions=new Map();
    let rootOffset=0;
    function place(node,depth,startSpan){
      const s=span(node);
      if(vertical){
        const x=margin + (startSpan + s/2)*(boxW+leafGap) - boxW/2;
        const y=margin + depth*(boxH+levelGap);
        positions.set(node.id,{x,y,depth});
      }else{
        const y=margin + (startSpan + s/2)*(boxH+leafGap) - boxH/2;
        const x=margin + depth*(boxW+levelGap);
        positions.set(node.id,{x,y,depth});
      }
      let offset=startSpan;
      (forest.children.get(node.id)||[]).forEach(k=>{place(k,depth+1,offset);offset+=span(k);});
    }
    forest.roots.forEach(r=>{place(r,0,rootOffset);rootOffset+=span(r);});
    const width=vertical ? margin*2+totalSpan*(boxW+leafGap)-leafGap : margin*2+(maxDepth+1)*boxW+maxDepth*levelGap;
    const height=vertical ? margin*2+(maxDepth+1)*boxH+maxDepth*levelGap : margin*2+totalSpan*(boxH+leafGap)-leafGap;
    const lines=[];
    forest.nodes.forEach(n=>{
      if(!n.parentId || !positions.has(n.parentId) || !positions.has(n.id))return;
      const p=positions.get(n.parentId), c=positions.get(n.id);
      if(vertical){
        const x1=p.x+boxW/2,y1=p.y+boxH,x2=c.x+boxW/2,y2=c.y,mid=y1+(y2-y1)/2;
        lines.push(`<path d="M${x1} ${y1} V${mid} H${x2} V${y2}" fill="none" stroke="#173b6b" stroke-width="2"/>`);
      }else{
        const x1=p.x+boxW,y1=p.y+boxH/2,x2=c.x,y2=c.y+boxH/2,mid=x1+(x2-x1)/2;
        lines.push(`<path d="M${x1} ${y1} H${mid} V${y2} H${x2}" fill="none" stroke="#173b6b" stroke-width="2"/>`);
      }
    });
    const boxes=forest.nodes.map(n=>{
      const pos=positions.get(n.id); if(!pos)return '';
      const root=pos.depth===0, rs=/RESPONSABLE SANITARIO/.test(norm(n.role));
      const fill=root?'#083b7a':rs?'#0a8f33':'#eef6ff', stroke=root?'#083b7a':rs?'#08762b':'#1d5ca3', fg=(root||rs)?'#fff':'#0b2f5f';
      const roles=wrapSvgText(norm(n.role),23,2);const names=wrapSvgText(n.name,26,2);
      const roleY=pos.y+19-(roles.length-1)*6;
      const roleText=roles.map((line,i)=>`<tspan x="${pos.x+boxW/2}" dy="${i?12:0}">${esc(line)}</tspan>`).join('');
      const nameStart=roleY+20+(roles.length-1)*11;
      const nameText=names.filter(Boolean).map((line,i)=>`<tspan x="${pos.x+boxW/2}" dy="${i?11:0}">${esc(line)}</tspan>`).join('');
      return `<g><rect x="${pos.x}" y="${pos.y}" width="${boxW}" height="${boxH}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="2"/><text x="${pos.x+boxW/2}" y="${roleY}" text-anchor="middle" fill="${fg}" font-family="Arial" font-size="11" font-weight="700">${roleText}</text>${nameText?`<text x="${pos.x+boxW/2}" y="${nameStart}" text-anchor="middle" fill="${fg}" font-family="Arial" font-size="10">${nameText}</text>`:''}</g>`;
    }).join('');
    return `<svg class="org-svg" viewBox="0 0 ${Math.max(320,width)} ${Math.max(180,height)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Organigrama">${lines.join('')}${boxes}</svg>`;
  }
  function orgActivitiesHtml(config, landscape) {
    const count=config.nodes.length;
    const columns=landscape ? (count>12?3:count>5?2:1) : (count>6?2:1);
    return `<div class="org-activities" style="--org-cols:${columns}">${config.nodes.map(n=>`<div class="org-activity"><b>${esc(norm(n.role))}</b>${n.name?`<strong>${esc(n.name)}</strong>`:''}<p>${esc(n.activities || 'Sin actividades capturadas.')}</p></div>`).join('')}</div>`;
  }
  function orgBodyHtml(config) {
    const d=pharmacy(); const landscape=orgEffectiveLandscape(config); const count=config.nodes.length;
    return `<div class="org-doc ${landscape?'is-landscape':'is-portrait'} count-${Math.min(count,30)}">
      <div class="org-heading"><h1>${esc(d.nombre || 'NOMBRE DEL ESTABLECIMIENTO')}</h1><h2>${esc(config.title)}</h2></div>
      <div class="org-doc-grid"><div class="org-chart">${orgSvg(config)}</div><div class="org-activity-wrap"><div class="org-activity-title">DESCRIPCIÓN DE ACTIVIDADES</div>${orgActivitiesHtml(config,landscape)}</div></div>
      <div class="org-note"><b>ESTRUCTURA:</b> ${esc(config.note)}</div>
      ${d.direccion?`<div class="org-address"><b>DIRECCIÓN:</b> ${esc(d.direccion)}</div>`:''}
      <div class="org-foot"><div><b>Fecha de elaboración:</b><span>${esc(config.validFrom)}</span></div><div><b>Firma del Responsable Sanitario:</b><span>${esc(d.responsable || '____________________________')}</span></div></div>
    </div>`;
  }
  function orgExtraCss(config) {
    const landscape=orgEffectiveLandscape(config); const count=config.nodes.length;
    const activityFont=count>16?'4.5pt':count>10?'5.2pt':count>6?'5.8pt':'6.4pt';
    const chartHeight=landscape?'430px':'340px';
    return `
      .org-doc{border:1.8px solid #0c3973;padding:6px 8px 8px;page-break-inside:avoid;break-inside:avoid;color:#0a2d63}.org-heading{text-align:center;margin-bottom:4px}.org-heading h1{font-size:${landscape?'14pt':'15pt'};margin:0;font-weight:900}.org-heading h2{font-size:10.5pt;margin:2px auto 4px;display:inline-block;border-bottom:1.5px solid #0c3973;padding:0 28px 2px}.org-doc-grid{display:grid;grid-template-columns:${landscape?'58% 42%':'1fr'};gap:8px;align-items:stretch}.org-chart{height:${chartHeight};min-height:${chartHeight};border:1px solid #c9d8e6;border-radius:7px;padding:4px;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden}.org-svg{width:100%;height:100%;display:block}.org-activity-wrap{border:1px solid #8aa6c5;border-radius:7px;padding:4px 6px;min-width:0}.org-activity-title{background:#0b3b79;color:#fff;font-size:7pt;font-weight:900;padding:3px 6px;border-radius:5px;text-align:center;margin-bottom:4px}.org-activities{column-count:var(--org-cols,1);column-gap:8px}.org-activity{break-inside:avoid;border-bottom:1px solid #a9c3dd;padding:3px 1px;margin:0 0 3px;font-size:${activityFont};line-height:1.16;color:#111}.org-activity b{display:block;color:#0b3b79;font-size:calc(${activityFont} + .4pt)}.org-activity strong{display:block;color:#174e8f;margin:1px 0}.org-activity p{margin:1px 0}.org-note,.org-address{border:1px solid #7f9cbc;border-radius:6px;padding:4px 7px;margin-top:5px;font-size:6.4pt;line-height:1.2;color:#111}.org-address{background:#0b3b79;color:#fff;border-color:#0b3b79}.org-foot{display:grid;grid-template-columns:1fr 1.45fr;gap:16px;border-top:1.3px solid #0b3b79;margin-top:5px;padding-top:5px;font-size:6.3pt;color:#111}.org-foot>div{display:grid;grid-template-columns:auto 1fr;gap:5px;align-items:end}.org-foot span{border-bottom:1px solid #222;text-align:center;min-height:13px;font-weight:700}.is-portrait .org-activity-wrap{margin-top:2px}.is-portrait .org-activities{column-count:var(--org-cols,1)}.is-portrait .org-chart{height:${chartHeight};min-height:${chartHeight}}`;
  }
  function buildOrgDocument(config=loadOrg()) {
    const helper=fmt(); const landscape=orgEffectiveLandscape(config); const body=orgBodyHtml(config);
    if(!helper?.buildDocument)return `<!doctype html><html><head><meta charset="utf-8"><style>${orgExtraCss(config)}</style></head><body>${body}</body></html>`;
    const code=helper.formatCode?.('15','01','OPE') || 'FOR-OPE-FAR-15-01';
    return helper.buildDocument({
      title:config.title,
      documentType:'ORGANIGRAMA / FORMATO',
      code,
      relatedPnos:['15','01','02'],
      validFrom:config.validFrom,
      version:config.version,
      approval:false,
      landscape,
      bodyHtml:body,
      extraCss:orgExtraCss(config)
    });
  }

  function setPreview(frameId, html) {
    const frame=byId(frameId); if(!frame)return;
    try { frame.srcdoc=html; } catch (_) {}
  }
  function readSemDraftFromForm() {
    const base=STATE.semDraft || loadSemaphore();
    return normalizeSemaphoreConfig({
      ...base,
      redMonths:byId('semaforo-rojo-meses')?.value,
      yellowMonths:byId('semaforo-amarillo-meses')?.value,
      title:byId('semaforo-titulo')?.value,
      pcps:byId('semaforo-pcps')?.value,
      expiredNote:byId('semaforo-nota-caducos')?.value,
      validFrom:byId('semaforo-fecha')?.value,
      version:byId('semaforo-version')?.value
    });
  }
  function renderSemaphorePreview() {
    STATE.semDraft=readSemDraftFromForm();
    const cfg=STATE.semDraft;
    const summary=byId('semaforo-resumen-rangos');
    if(summary)summary.textContent=`ROJO: ≤ ${monthsLabel(cfg.redMonths)} · AMARILLO: > ${monthsLabel(cfg.redMonths)} Y ≤ ${monthsLabel(cfg.yellowMonths)} · VERDE: > ${monthsLabel(cfg.yellowMonths)}`;
    setPreview('semaforo-preview-frame',buildSemaphoreDocument(cfg));
  }
  function loadSemaphoreForm() {
    const cfg=loadSemaphore();STATE.semDraft=clone(cfg);
    const map={
      'semaforo-rojo-meses':cfg.redMonths,'semaforo-amarillo-meses':cfg.yellowMonths,'semaforo-titulo':cfg.title,
      'semaforo-pcps':cfg.pcps,'semaforo-nota-caducos':cfg.expiredNote,'semaforo-fecha':cfg.validFrom,'semaforo-version':cfg.version
    };
    Object.entries(map).forEach(([id,v])=>{const el=byId(id);if(el)el.value=v;});
    updateInventoryFilterLabels(cfg);
    renderSemaphorePreview();
  }
  function saveSemaphore() {
    const cfg=readSemDraftFromForm();
    if(cfg.yellowMonths<=cfg.redMonths){notify('EL LÍMITE AMARILLO DEBE SER MAYOR QUE EL LÍMITE ROJO.','Semáforo');return false;}
    storageSet(SEM_KEY,cfg);STATE.semDraft=clone(cfg);updateInventoryFilterLabels(cfg);renderSemaphorePreview();
    try {
      if (typeof window.filtrarInventario === 'function' && document.getElementById('inventario')?.classList.contains('active')) window.filtrarInventario(true);
      else document.querySelector('#tabla-inventario tbody')?.setAttribute('data-semaforo-pendiente','1');
    } catch (_) {}
    notify('CONFIGURACIÓN DEL SEMÁFORO DE CADUCIDADES GUARDADA. EL INVENTARIO USARÁ ESTOS RANGOS.','Semáforo');
    return true;
  }
  async function exportSemaphorePdf() {
    const cfg=readSemDraftFromForm();
    const html=buildSemaphoreDocument(cfg);
    if(typeof window.guardarPdfOrganizado==='function'){
      const helper=fmt();const code=helper?.formatCode?.('06','01','OPE')||'SEMAFORO_CADUCIDADES';
      const result=await window.guardarPdfOrganizado(html,'Semáforo de caducidades',{title:cfg.title,fileName:`${safeFileName(code)}_${today()}.pdf`,pageSize:'Letter',landscape:false,width:900,height:1200,preferCSSPageSize:true});
      if(result?.ok)notify('PDF DEL SEMÁFORO DE CADUCIDADES GUARDADO CORRECTAMENTE.','Semáforo');
      else if(!result?.canceled)notify(`NO SE PUDO GUARDAR EL PDF. ${text(result?.error)}`,'Semáforo');
      return result;
    }
    return {ok:false,unsupported:true};
  }
  function prepareSemaphore() {
    if(!byId('semaforo-caducidades'))return;
    if(STATE.semPrepared){renderSemaphorePreview();return;}
    STATE.semPrepared=true;loadSemaphoreForm();
    ['semaforo-rojo-meses','semaforo-amarillo-meses','semaforo-titulo','semaforo-pcps','semaforo-nota-caducos','semaforo-fecha','semaforo-version'].forEach(id=>{
      const el=byId(id);if(!el)return;
      const event=el.tagName==='SELECT'||el.type==='date'?'change':'input';
      el.addEventListener(event,()=>{clearTimeout(STATE.semTimer);STATE.semTimer=setTimeout(renderSemaphorePreview,120);});
    });
    byId('btn-semaforo-guardar')?.addEventListener('click',saveSemaphore);
    byId('btn-semaforo-pdf')?.addEventListener('click',exportSemaphorePdf);
    byId('btn-semaforo-restaurar')?.addEventListener('click',async()=>{
      let ok=true;try{if(typeof window.confirmarSistema==='function')ok=await window.confirmarSistema('¿RESTAURAR LOS RANGOS BASE A ROJO 3 MESES, AMARILLO 6 MESES Y VERDE MAYOR A 6 MESES?','Semáforo');else ok=confirm('¿Restaurar rangos base?');}catch(_){}
      if(!ok)return;const base=normalizeSemaphoreConfig(SEM_DEFAULT);storageSet(SEM_KEY,base);updateInventoryFilterLabels(base);loadSemaphoreForm();notify('RANGOS BASE RESTAURADOS.','Semáforo');
    });
  }

  function renderOrgRows() {
    const body=byId('organigrama-personas-body');if(!body)return;
    const cfg=STATE.orgDraft || loadOrg();
    body.innerHTML=cfg.nodes.map((node,index)=>{
      const parentOptions=['<option value="">SIN JEFE DIRECTO / NIVEL PRINCIPAL</option>',...cfg.nodes.filter(n=>n.id!==node.id).map(n=>`<option value="${esc(n.id)}"${n.id===node.parentId?' selected':''}>${esc(norm(n.role))}${n.name?` · ${esc(n.name)}`:''}</option>`)].join('');
      return `<tr data-org-row="${esc(node.id)}"><td>${index+1}</td><td><input data-org-field="role" value="${esc(node.role)}" placeholder="PUESTO"></td><td><input data-org-field="name" value="${esc(node.name)}" placeholder="NOMBRE"></td><td><select data-org-field="parentId">${parentOptions}</select></td><td><textarea data-org-field="activities" rows="3" placeholder="ACTIVIDADES / RESPONSABILIDADES">${esc(node.activities)}</textarea></td><td><button class="btn danger org-row-delete" type="button" data-org-delete="${esc(node.id)}">Eliminar</button></td></tr>`;
    }).join('') || '<tr><td colspan="6">Sin puestos. Presiona “Agregar puesto”.</td></tr>';
  }
  function readOrgDraftFromForm() {
    const base=STATE.orgDraft || loadOrg();
    return normalizeOrgConfig({
      ...base,
      title:byId('organigrama-titulo')?.value,
      note:byId('organigrama-nota')?.value,
      pageOrientation:byId('organigrama-orientacion-hoja')?.value,
      treeDirection:byId('organigrama-direccion-arbol')?.value,
      validFrom:byId('organigrama-fecha')?.value,
      version:byId('organigrama-version')?.value,
      nodes:base.nodes
    });
  }
  function syncOrgRowsToDraft() {
    const cfg=readOrgDraftFromForm();
    const byNode=new Map(cfg.nodes.map(n=>[n.id,n]));
    document.querySelectorAll('#organigrama-personas-body tr[data-org-row]').forEach(row=>{
      const node=byNode.get(row.dataset.orgRow);if(!node)return;
      row.querySelectorAll('[data-org-field]').forEach(el=>{node[el.dataset.orgField]=text(el.value);});
    });
    STATE.orgDraft=normalizeOrgConfig(cfg);
    return STATE.orgDraft;
  }
  function renderOrgPreview() {
    const cfg=syncOrgRowsToDraft();
    const mode=byId('organigrama-preview-info');
    if(mode)mode.textContent=`${cfg.nodes.length} PUESTO(S) · HOJA ${orgEffectiveLandscape(cfg)?'HORIZONTAL':'VERTICAL'} · DIAGRAMA ${cfg.treeDirection==='HORIZONTAL'?'IZQUIERDA A DERECHA':'ARRIBA A ABAJO'}`;
    setPreview('organigrama-preview-frame',buildOrgDocument(cfg));
  }
  function loadOrgForm() {
    const cfg=loadOrg();STATE.orgDraft=clone(cfg);
    const map={'organigrama-titulo':cfg.title,'organigrama-nota':cfg.note,'organigrama-orientacion-hoja':cfg.pageOrientation,'organigrama-direccion-arbol':cfg.treeDirection,'organigrama-fecha':cfg.validFrom,'organigrama-version':cfg.version};
    Object.entries(map).forEach(([id,v])=>{const el=byId(id);if(el)el.value=v;});
    renderOrgRows();renderOrgPreview();
  }
  function addOrgRow() {
    const cfg=syncOrgRowsToDraft();
    const id=uniqueOrgId(cfg.nodes);const parent=cfg.nodes.length?cfg.nodes[cfg.nodes.length-1].id:'';
    cfg.nodes.push({id,role:'NUEVO PUESTO',name:'',parentId:parent,activities:''});
    STATE.orgDraft=normalizeOrgConfig(cfg);renderOrgRows();renderOrgPreview();
    setTimeout(()=>document.querySelector(`#organigrama-personas-body tr[data-org-row="${id}"] input[data-org-field="role"]`)?.focus?.(),0);
  }
  function deleteOrgRow(id) {
    const cfg=syncOrgRowsToDraft();
    const node=cfg.nodes.find(n=>n.id===id);if(!node)return;
    const fallback=node.parentId || '';
    cfg.nodes=cfg.nodes.filter(n=>n.id!==id).map(n=>({...n,parentId:n.parentId===id?fallback:n.parentId}));
    STATE.orgDraft=normalizeOrgConfig(cfg);renderOrgRows();renderOrgPreview();
  }
  function saveOrg() {
    const cfg=syncOrgRowsToDraft();
    if(!cfg.nodes.length){notify('AGREGA AL MENOS UN PUESTO AL ORGANIGRAMA.','Organigrama');return false;}
    storageSet(ORG_KEY,cfg);STATE.orgDraft=clone(cfg);renderOrgRows();renderOrgPreview();
    notify('ORGANIGRAMA GUARDADO CORRECTAMENTE.','Organigrama');return true;
  }
  async function exportOrgPdf() {
    const cfg=syncOrgRowsToDraft();
    if(!cfg.nodes.length){notify('AGREGA AL MENOS UN PUESTO AL ORGANIGRAMA.','Organigrama');return {ok:false};}
    const landscape=orgEffectiveLandscape(cfg);const html=buildOrgDocument(cfg);
    if(typeof window.guardarPdfOrganizado==='function'){
      const helper=fmt();const code=helper?.formatCode?.('15','01','OPE')||'ORGANIGRAMA';
      const result=await window.guardarPdfOrganizado(html,'Organigrama',{title:cfg.title,fileName:`${safeFileName(code)}_${today()}.pdf`,pageSize:'Letter',landscape,width:landscape?1200:900,height:landscape?800:1200,preferCSSPageSize:true});
      if(result?.ok)notify('PDF DEL ORGANIGRAMA GUARDADO CORRECTAMENTE.','Organigrama');
      else if(!result?.canceled)notify(`NO SE PUDO GUARDAR EL PDF. ${text(result?.error)}`,'Organigrama');
      return result;
    }
    return {ok:false,unsupported:true};
  }
  function prepareOrg() {
    if(!byId('organigrama'))return;
    if(STATE.orgPrepared){renderOrgPreview();return;}
    STATE.orgPrepared=true;loadOrgForm();
    ['organigrama-titulo','organigrama-nota','organigrama-orientacion-hoja','organigrama-direccion-arbol','organigrama-fecha','organigrama-version'].forEach(id=>{
      const el=byId(id);if(!el)return;const event=el.tagName==='SELECT'||el.type==='date'?'change':'input';
      el.addEventListener(event,()=>{clearTimeout(STATE.orgTimer);STATE.orgTimer=setTimeout(renderOrgPreview,120);});
    });
    const body=byId('organigrama-personas-body');
    body?.addEventListener('input',()=>{clearTimeout(STATE.orgTimer);STATE.orgTimer=setTimeout(renderOrgPreview,180);});
    body?.addEventListener('change',()=>{clearTimeout(STATE.orgTimer);STATE.orgTimer=setTimeout(()=>{syncOrgRowsToDraft();renderOrgRows();renderOrgPreview();},80);});
    body?.addEventListener('click',ev=>{const btn=ev.target.closest?.('[data-org-delete]');if(!btn)return;deleteOrgRow(btn.dataset.orgDelete);});
    byId('btn-organigrama-agregar')?.addEventListener('click',addOrgRow);
    byId('btn-organigrama-guardar')?.addEventListener('click',saveOrg);
    byId('btn-organigrama-pdf')?.addEventListener('click',exportOrgPdf);
    byId('btn-organigrama-recargar-config')?.addEventListener('click',()=>{
      const cfg=syncOrgRowsToDraft();const d=pharmacy();
      const rs=cfg.nodes.find(n=>/RESPONSABLE SANITARIO/.test(norm(n.role)));if(rs && d.responsable)rs.name=text(d.responsable);
      STATE.orgDraft=normalizeOrgConfig(cfg);renderOrgRows();renderOrgPreview();notify('DATOS DEL ESTABLECIMIENTO ACTUALIZADOS EN LA VISTA. GUARDA PARA CONSERVAR LOS CAMBIOS.','Organigrama');
    });
  }

  function injectStyles() {
    if(typeof document==='undefined'||document.getElementById('macroxel-sanitary-formats-style'))return;
    const style=document.createElement('style');style.id='macroxel-sanitary-formats-style';style.textContent=`
      .sanfmt-grid{display:grid;grid-template-columns:minmax(320px,420px) minmax(520px,1fr);gap:14px;align-items:start}.sanfmt-card{border:1px solid #c8d9e8;border-radius:14px;background:#fff;padding:12px;box-shadow:0 3px 12px rgba(15,55,90,.06)}.sanfmt-card h3{margin:0 0 8px;color:#0b3b68}.sanfmt-fields{display:grid;grid-template-columns:1fr 1fr;gap:9px}.sanfmt-fields .field{margin:0}.sanfmt-fields .wide{grid-column:1/-1}.sanfmt-fields textarea{min-height:76px;resize:vertical}.sanfmt-summary{margin:10px 0 0;padding:8px 10px;border:1px solid #b8d2e6;border-radius:9px;background:#eef7fd;color:#0b4775;font-size:10px;font-weight:900;line-height:1.35}.sanfmt-pno-rel{margin:0 0 12px}.sanfmt-preview-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 7px}.sanfmt-preview-head strong{color:#0b3b68}.sanfmt-preview-head span{font-size:9px;font-weight:900;color:#64788d}.sanfmt-preview{width:100%;height:760px;border:1px solid #b8c9d9;border-radius:10px;background:#eef2f6}.org-editor-wrap{overflow:auto;max-height:460px;border:1px solid #d5e2ed;border-radius:10px}.org-editor{width:100%;border-collapse:collapse;min-width:950px}.org-editor th,.org-editor td{border-bottom:1px solid #dde8f0;padding:6px;vertical-align:top}.org-editor th{position:sticky;top:0;background:#eaf4fb;color:#0b416f;font-size:9px;z-index:1}.org-editor td:first-child{width:38px;text-align:center;font-weight:900}.org-editor input,.org-editor select,.org-editor textarea{width:100%;font-size:10px}.org-editor textarea{min-height:58px;resize:vertical}.org-editor .org-row-delete{padding:6px 8px;font-size:9px}.org-editor-actions{display:flex;gap:8px;flex-wrap:wrap;margin:9px 0 0}.sanfmt-help{font-size:9.5px;line-height:1.4;color:#617487;margin:6px 0 0}.sanfmt-actions-note{padding:8px 10px;border:1px solid #d4e1ec;background:#fbfdff;border-radius:9px;font-size:9.5px;color:#516b81;line-height:1.35;margin-bottom:10px}@media(max-width:1180px){.sanfmt-grid{grid-template-columns:1fr}.sanfmt-preview{height:720px}}`;
    document.head.appendChild(style);
  }
  injectStyles();
  try { updateInventoryFilterLabels(); } catch (_) {}

  const api={
    VERSION:2,
    loadSemaphore,
    normalizeSemaphoreConfig,
    semaphoreCutoffs,
    expiryStatus,
    semaphoreShortLabel,
    inventorySemaphoreFilterLabels,
    updateInventoryFilterLabels,
    buildSemaphoreDocument,
    loadOrg,
    normalizeOrgConfig,
    buildOrgDocument,
    prepareSemaphore,
    renderSemaphore:renderSemaphorePreview,
    prepareOrg,
    renderOrg:renderOrgPreview,
    saveSemaphore,
    saveOrg
  };
  if(typeof window!=='undefined')window.MacroxelSanitaryFormats=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
