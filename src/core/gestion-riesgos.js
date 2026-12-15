(() => {
  'use strict';
  const KEY = 'macroxel:gestion_riesgos:v1';
  function esc(v=''){ return String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function load(){ try { const x=JSON.parse(localStorage.getItem(KEY)||'[]'); return Array.isArray(x)?x:[]; } catch(_) { return []; } }
  function save(rows){ localStorage.setItem(KEY,JSON.stringify(rows||[])); }
  function level(score){ score=Number(score||0); return score>=16?'CRÍTICO':score>=10?'ALTO':score>=5?'MEDIO':'BAJO'; }
  function rowsHtml(rows=[], options={}){
    const actions = options.actions !== false;
    return `<table class="data-table"><thead><tr><th>Fecha</th><th>Proceso</th><th>Riesgo</th><th>P</th><th>I</th><th>Nivel</th><th>Control / acción</th><th>Responsable</th><th>Compromiso</th><th>Estado</th>${actions?'<th></th>':''}</tr></thead><tbody>${rows.map((r,i)=>{const score=Number(r.probabilidad||0)*Number(r.impacto||0);return `<tr><td>${esc(r.creadoEn?.slice?.(0,10)||'')}</td><td>${esc(r.proceso)}</td><td>${esc(r.descripcion)}</td><td>${esc(r.probabilidad)}</td><td>${esc(r.impacto)}</td><td><b>${esc(level(score))} (${score})</b></td><td>${esc(r.control)}</td><td>${esc(r.responsable)}</td><td>${esc(r.fecha)}</td><td>${esc(r.estado)}</td>${actions?`<td><button class="btn danger riesgo-eliminar" data-riesgo-index="${i}" type="button">Eliminar</button></td>`:''}</tr>`}).join('')||`<tr><td colspan="${actions?11:10}">Sin riesgos registrados.</td></tr>`}</tbody></table>`;
  }
  function render(){
    const body=document.getElementById('gestion-riesgos-body'); if(!body)return;
    body.innerHTML=rowsHtml(load());
    body.querySelectorAll('.riesgo-eliminar').forEach(btn=>btn.addEventListener('click',async()=>{
      if(typeof window.esUsuarioAdminSistema==='function'&&!window.esUsuarioAdminSistema()) return alert('SOLO ADMIN PUEDE ELIMINAR RIESGOS.');
      const rows=load(); const i=Number(btn.dataset.riesgoIndex); const old=rows[i]; if(!old)return;
      const confirmar = window.confirmarSistema ? await window.confirmarSistema('¿ELIMINAR ESTE REGISTRO DE RIESGO?','Gestión de riesgos') : window.confirm('¿Eliminar?');
      if(!confirmar)return;
      rows.splice(i,1); save(rows);
      window.registrarAuditoriaMacroxel?.('ELIMINACION_RIESGO',{module:'RIESGOS',entity:old.id,reason:'Eliminación por administrador',before:old});
      render();
    }));
  }
  function value(id){ return String(document.getElementById(id)?.value||'').trim().toUpperCase(); }
  async function add(){
    const proceso=value('riesgo-proceso'), descripcion=value('riesgo-descripcion'), control=value('riesgo-control'), responsable=value('riesgo-responsable'), fecha=value('riesgo-fecha'), estado=value('riesgo-estado')||'ABIERTO';
    const prob=Number(document.getElementById('riesgo-probabilidad')?.value||1), impacto=Number(document.getElementById('riesgo-impacto')?.value||1);
    if(!proceso||!descripcion||!control||!responsable){ alert('CAPTURA PROCESO, RIESGO, CONTROL Y RESPONSABLE.'); return; }
    const row={id:`RG-${Date.now()}`,creadoEn:new Date().toISOString(),proceso,descripcion,probabilidad:prob,impacto,control,responsable,fecha,estado,creadoPor:(window.usuarioFiltroSesionActual?.()||'ADMIN')};
    const rows=load(); rows.unshift(row); save(rows);
    window.registrarAuditoriaMacroxel?.('ALTA_RIESGO',{module:'RIESGOS',entity:row.id,reason:`${level(prob*impacto)} · ${proceso}`,after:row});
    ['riesgo-proceso','riesgo-descripcion','riesgo-control'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';}); render();
  }
  async function pdf(){
    const rows=load(); const fmt=window.MacroxelFormatoPNO;
    const body=`<h1>Matriz de riesgos sanitarios</h1><p>Evaluación de riesgos, controles, responsables y seguimiento.</p>${rowsHtml(rows,{actions:false})}`;
    const html=fmt?.buildDocument ? fmt.buildDocument({documentType:'FORMATO / REGISTRO',title:'MATRIZ DE RIESGOS SANITARIOS',code:fmt.formatCode?.('27','01')||'FOR-RIESGOS',relatedPnos:['18','27'],landscape:true,bodyBlocks:[body]}) : `<html><body>${body}</body></html>`;
    if(typeof window.guardarPdfOrganizado === 'function') {
      await window.guardarPdfOrganizado(html,'Sanitario',{title:'Matriz de riesgos sanitarios',fileName:`Matriz-riesgos-${new Date().toISOString().slice(0,10)}.pdf`,pageSize:'Letter',landscape:true,width:1200,height:800,preferCSSPageSize:true});
    } else {
      await window.macroxelIPC?.invoke?.('macroxel-save-html-pdf',{html,defaultName:`Matriz-riesgos-${new Date().toISOString().slice(0,10)}.pdf`,title:'Matriz de riesgos sanitarios',folderCategory:'Sanitario',pageSize:'Letter',landscape:true,preferCSSPageSize:true});
    }
  }
  function prepare(){
    const addBtn=document.getElementById('btn-riesgo-agregar'); if(addBtn&&!addBtn.dataset.ready){addBtn.dataset.ready='1';addBtn.addEventListener('click',add);}
    const pdfBtn=document.getElementById('btn-riesgos-pdf'); if(pdfBtn&&!pdfBtn.dataset.ready){pdfBtn.dataset.ready='1';pdfBtn.addEventListener('click',pdf);}
    render();
  }
  window.MacroxelGestionRiesgos=Object.freeze({prepare,render,add,pdf,load,level});
})();
