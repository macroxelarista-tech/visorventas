'use strict';
(() => {
  const MAX_ROWS = 1200;
  function esc(v=''){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function session(){try{return JSON.parse(sessionStorage.getItem('macroxel:sesion_activa_v1')||'null')||{};}catch(_){return {};}}
  function user(){const s=session();return String(s.usuario||s.nombre||'SISTEMA').trim().toUpperCase()||'SISTEMA';}
  async function record(action, details={}){
    try{
      if(!window.macroxelIPC?.invoke) return {ok:false,error:'IPC no disponible'};
      return await window.macroxelIPC.invoke('macroxel-audit-append',{
        action:String(action||'EVENTO').trim().toUpperCase(),
        module:String(details.module||details.modulo||'SISTEMA').trim().toUpperCase(),
        entity:String(details.entity||details.entidad||'').trim(),
        user:String(details.user||details.usuario||user()).trim().toUpperCase(),
        reason:String(details.reason||details.motivo||'').trim(),
        before:details.before??details.antes??null,
        after:details.after??details.despues??null,
        meta:details.meta&&typeof details.meta==='object'?details.meta:{}
      });
    }catch(error){console.warn('Audit trail:',error);return {ok:false,error:String(error?.message||error)}}
  }
  async function list(filters={}){
    try{return await window.macroxelIPC.invoke('macroxel-audit-list',{limit:Math.min(MAX_ROWS,Math.max(1,Number(filters.limit||400)||400)),search:String(filters.search||''),module:String(filters.module||'')});}
    catch(error){return {ok:false,records:[],error:String(error?.message||error)}}
  }
  function tableHtml(records=[]){
    return `<table class="audit-table"><thead><tr><th>#</th><th>Fecha/hora</th><th>Usuario</th><th>Módulo</th><th>Acción</th><th>Entidad</th><th>Motivo</th><th>Integridad</th></tr></thead><tbody>${records.map(r=>`<tr><td>${esc(r.seq)}</td><td>${esc(new Date(r.ts).toLocaleString('es-MX'))}</td><td>${esc(r.user)}</td><td>${esc(r.module)}</td><td>${esc(r.action)}</td><td>${esc(r.entity)}</td><td>${esc(r.reason||'')}</td><td>${r.integrity===false?'⚠️':'✓'}</td></tr>`).join('')||'<tr><td colspan="8">Sin eventos registrados.</td></tr>'}</tbody></table>`;
  }
  async function render(){
    const body=document.getElementById('auditoria-electronica-body'); if(!body)return;
    const search=document.getElementById('auditoria-electronica-buscar')?.value||'';
    const module=document.getElementById('auditoria-electronica-modulo')?.value||'';
    body.innerHTML='<div class="audit-loading">Consultando bitácora…</div>';
    const r=await list({search,module,limit:600});
    if(!r?.ok){body.innerHTML=`<div class="audit-error">${esc(r?.error||'No se pudo consultar la bitácora.')}</div>`;return;}
    const status=document.getElementById('auditoria-electronica-integridad');
    if(status){status.textContent=r.integrityOk?'CADENA ÍNTEGRA':'REVISAR INTEGRIDAD';status.className=`audit-integrity ${r.integrityOk?'ok':'bad'}`;}
    body.innerHTML=tableHtml(r.records||[]);
  }
  async function pdf(){
    const r=await list({limit:1200}); if(!r?.ok)return;
    const fmt=window.MacroxelFormatoPNO;
    const html=fmt?.buildDocument?fmt.buildDocument({documentType:'REGISTRO',title:'BITÁCORA DE AUDITORÍA ELECTRÓNICA',code:fmt.formatCode?.('27','02')||'REG-AUDITORIA',relatedPnos:['02','10','18','27'],landscape:true,bodyBlocks:[`<h1>Bitácora de auditoría electrónica</h1><p>Registro cronológico de modificaciones y eventos críticos. La cadena de integridad se verifica al consultar el archivo.</p>${tableHtml(r.records||[])}`]}):`<html><body>${tableHtml(r.records||[])}</body></html>`;
    if(typeof window.guardarPdfOrganizado === 'function') {
      await window.guardarPdfOrganizado(html,'Auditoría',{title:'Bitácora de auditoría electrónica',fileName:`Bitacora-auditoria-${new Date().toISOString().slice(0,10)}.pdf`,pageSize:'Letter',landscape:true,width:1200,height:800,preferCSSPageSize:true});
    } else {
      await window.macroxelIPC?.invoke?.('macroxel-save-html-pdf',{html,defaultName:`Bitacora-auditoria-${new Date().toISOString().slice(0,10)}.pdf`,title:'Bitácora de auditoría electrónica',folderCategory:'Auditoria',pageSize:'Letter',landscape:true,preferCSSPageSize:true});
    }
  }
  function prepare(){
    const refresh=document.getElementById('btn-auditoria-electronica-actualizar');if(refresh&&!refresh.dataset.ready){refresh.dataset.ready='1';refresh.addEventListener('click',render)}
    const pdfBtn=document.getElementById('btn-auditoria-electronica-pdf');if(pdfBtn&&!pdfBtn.dataset.ready){pdfBtn.dataset.ready='1';pdfBtn.addEventListener('click',pdf)}
    const search=document.getElementById('auditoria-electronica-buscar');if(search&&!search.dataset.ready){search.dataset.ready='1';search.addEventListener('input',()=>{clearTimeout(search._t);search._t=setTimeout(render,180)})}
    const mod=document.getElementById('auditoria-electronica-modulo');if(mod&&!mod.dataset.ready){mod.dataset.ready='1';mod.addEventListener('change',render)}
    render();
  }
  window.MacroxelAuditTrail=Object.freeze({record,list,render,prepare,pdf});
  window.registrarAuditoriaMacroxel=(action,details)=>record(action,details);
})();
