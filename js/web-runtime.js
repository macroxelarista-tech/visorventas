/* Macroxel PDV: adaptación web. No Electron, Node, ni servicio local. */
(() => {
'use strict';

/* Visor v1.0.17: aislamiento de sesión y conexión por repositorio.
   Ningún dato operativo, contraseña o token se guarda en disco. */
window.MACROXEL_WEB_MIRROR=true;
const realStorage=window.localStorage, storagePrefix='mx-mirror:'+location.pathname.replace(/(?:index\.html)?$/,'')+':';
const persistentKey=k=>/^mx-pdv-web-(?:device|license-url|mirror-config)-v1$/.test(k)||/^macroxel:(?:licencia_equipo_|terminos_licencia_)/.test(k);
function scopedStorage(persistent){
 const map=new Map();
 if(persistent){for(let i=0;i<realStorage.length;i++){const k=realStorage.key(i);if(k?.startsWith(storagePrefix)){const name=k.slice(storagePrefix.length);if(persistentKey(name))map.set(name,realStorage.getItem(k));}}}
 const api={get length(){return map.size},key(i){return [...map.keys()][i]??null},getItem(k){return map.get(String(k))??null},setItem(k,v){k=String(k);v=String(v);map.set(k,v);if(persistent&&persistentKey(k))realStorage.setItem(storagePrefix+k,v)},removeItem(k){k=String(k);map.delete(k);if(persistent&&persistentKey(k))realStorage.removeItem(storagePrefix+k)},clear(){for(const k of [...map.keys()])this.removeItem(k)}};
 return new Proxy(api,{get(t,k){return Reflect.has(t,k)?Reflect.get(t,k):typeof k==='string'?map.get(k):undefined},set(t,k,v){if(typeof k==='string'&&!Reflect.has(t,k)){api.setItem(k,v);return true}return Reflect.set(t,k,v)},deleteProperty(t,k){if(typeof k==='string'&&!Reflect.has(t,k)){api.removeItem(k);return true}return false}});
}
Object.defineProperty(window,'localStorage',{configurable:true,value:scopedStorage(true)});
Object.defineProperty(window,'sessionStorage',{configurable:true,value:scopedStorage(false)});

const KEY='mx-pdv-web-device-v1', LIC='mx-pdv-web-license-url-v1';
const ok=(extra={})=>({ok:true,...extra}); const fail=(error)=>({ok:false,error:String(error)});
const clone=x=>structuredClone(x); const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
const dateKey=x=>{let s=String(x||'');let m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);return m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:s.slice(0,10)};
const config=()=>({version:1,values:JSON.parse(localStorage.getItem('mx-pdv-web-connections')||'{}')});
let db, state={tables:{},receipts:{},pending:null,catalogs:{initialized:false,medicos:[],proveedores:[]},domState:null,audit:[]}, queue=Promise.resolve(), session=null, locked=false;
const nativeSet=Storage.prototype.setItem, nativeRemove=Storage.prototype.removeItem;
function localPut(k,v){localStorage.setItem(k,String(v))}
function identity(){let id=localStorage.getItem(KEY);if(!/^MACROXEL-PDV-[A-F0-9]{24}$/.test(id||'')){id='MACROXEL-PDV-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();localPut(KEY,id)}return ok({id,hardwareBound:false,source:'navegador-perfil-local',fingerprintVersion:3,bindingValid:false});}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('macroxel-pdv-web-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onerror=()=>reject(r.error);r.onsuccess=()=>{db=r.result;const q=db.transaction('state').objectStore('state').get('main');q.onsuccess=()=>{if(q.result)state=q.result;resolve()};q.onerror=()=>reject(q.error)}})}
function persist(next){return new Promise((resolve,reject)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(next,'main');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Guardado cancelado'))})}
function mutate(fn){const job=queue.then(async()=>{if(!locked)throw Error('Abra una sola pestaña de Macroxel.');const next=clone(state);const r=fn(next);if(r?.ok===false)return r;await persist(next);state=next;return r||ok()});queue=job.catch(()=>{});return job.catch(e=>fail(e.message))}
const table=(s,id)=>s.tables[id]||(s.tables[id]={}); const rows=(id)=>Object.values(state.tables[id]||{});
function canon(r){if(!r||!r.key&&!r.rowKey)throw Error('Fila sin clave');let key=String(r.key||r.rowKey);return {key,rowKey:key,orderIndex:Number(r.orderIndex)||0,cells:(r.cells||[]).map(x=>String(x??'')),htmlCells:(r.htmlCells||[]).map(x=>String(x??'')),rowClass:String(r.rowClass||''),attrs:clone(r.attrs||{})}}
function filtersMatch(r,p){let c=r.cells||[], search=norm(p.search||p.folioSearch); if(p.rowKey&&r.key!==p.rowKey)return false; if(search&&!search.split(/\s+/).every(t=>norm((p.fastInventorySearch?c.slice(0,5):c).join(' ')).includes(t)))return false;
 for(const f of p.filters||[]){let a=norm(c[f.index]),b=norm(f.value);switch(f.match){case 'inventoryPositive':if(!(Number(c[7])>0))return false;break;case 'equals':if(a!==b)return false;break;case 'dateFromFlexible':if(dateKey(c[f.index])<dateKey(f.value))return false;break;case 'dateToFlexible':if(dateKey(c[f.index])>dateKey(f.value))return false;break;case 'dateFlexible':if(dateKey(c[f.index])!==dateKey(f.value))return false;break;case 'monthFlexible':if(dateKey(c[f.index]).slice(0,7)!==dateKey(f.value).slice(0,7))return false;break;case 'kardexMovementType':if(!window.MacroxelKardexClassification?.matches?.({folio:c[1],movimiento:c[7],observaciones:c[15],dataset:r.attrs?.dataset},f.value)&&a!==b)return false;break;case 'kardexProductTrace':if(!norm(c.slice(3,7).join(' ')).includes(b)&&norm(c[1])!==b)return false;break;case 'inventorySemaphore':{let d=dateKey(c[5]);if(/^\d{4}-\d{2}$/.test(d))d+='-01';let color=!d?'SIN CADUCIDAD':d<=f.redCutoff?'ROJO':d<=f.yellowCutoff?'AMARILLO':'VERDE';if(!b.includes(color))return false;break}default:if(b&&!a.includes(b))return false;}}
 if(p.folio&&norm(c[1])!==norm(p.folio))return false;let d=dateKey(c[0]),start=p.fechaInicio||p.fechaDesde||p.dateFrom,end=p.fechaFin||p.fechaHasta||p.dateTo;if((p.fechaISO||p.fecha)&&d!==dateKey(p.fechaISO||p.fecha))return false;if(start&&d<dateKey(start))return false;if(end&&d>dateKey(end))return false;if(p.mes&&d.slice(0,7)!==p.mes)return false;const user=p.usuario||p.usuarioFiltro;if(user&&!norm(user).startsWith('TODOS')&&!norm(c[14]).includes(norm(user)))return false;const mov=p.movimientoTipo||p.movimiento||p.movement||p.mov;if(mov&&norm(c[7])!==norm(mov)&&!window.MacroxelKardexClassification?.matches?.({folio:c[1],movimiento:c[7],observaciones:c[15],dataset:r.attrs?.dataset},mov))return false;if(p.ventasOnly&&!/^VE-/i.test(c[1])&&!/DEVOLUCION CLIENTE/.test(norm(c[7])))return false;const product=p.productoSearch||p.productSearch||p.trazabilidadProducto;if(product&&!norm(c.slice(3,7).join(' ')).includes(norm(product)))return false;return true;}
function query(p={},kardex=false){const id=kardex?'tabla-kardex':p.tableId;let r=rows(id).filter(x=>filtersMatch(x,p));r.sort((a,b)=>id==='tabla-inventario'?norm(a.cells[1]).localeCompare(norm(b.cells[1]),'es')||a.orderIndex-b.orderIndex:id==='tabla-kardex'?b.orderIndex-a.orderIndex||b.key.localeCompare(a.key):a.orderIndex-b.orderIndex);const total=r.length, page=Math.max(1,Number(p.page)||1),size=Math.max(1,Number(p.limit||p.pageSize)||100),offset=kardex?Number(p.offset||0):(page-1)*size;return ok({tableId:id,rows:clone(r.slice(offset,offset+size)),total,totalKnown:true,page,pageSize:size,limit:size,offset,hasMore:offset+size<total,truncated:offset+size<total,cursorPagination:false,normalized:true});}
function maxFolios(){const folios={VE:0,EN:0,SA:0,CV:0,CL:0};for(const r of rows('tabla-kardex')){const m=norm(r.cells[1]).match(/^(VE|EN|SA|CV|CL)[- ]?(\d+)/);if(m)folios[m[1]]=Math.max(folios[m[1]],+m[2])}return ok({folios})}
function dbStatus(){return ok({available:true,engine:'IndexedDB',native:false,tables:Object.entries(state.tables).map(([table_id,r])=>({table_id,total_rows:Object.keys(r).length}))})}
function localData(){return Object.fromEntries(Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(Boolean).map(k=>[k,localStorage.getItem(k)]))}
function saveStore(){return Promise.resolve(ok({verified:true,readOnly:true}))}
const activeId=()=>identity().id;
function baseURL(value){let u=new URL(String(value||'').trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.port||!/^\/$/.test(u.pathname)||!(/\.firebaseio\.com$|\.firebasedatabase\.app$/.test(u.hostname)))throw Error('URL de servicio no válida.');return u.origin;}
let licenseDiagnostic='';
function showLicenseDiagnostic(message){licenseDiagnostic=message;const el=document.getElementById('mx-license-diagnostic');if(el){el.hidden=!message;el.textContent=message;}}
async function licenseRequest(p){try{let url;try{url=baseURL(localStorage.getItem(LIC))}catch(e){showLicenseDiagnostic('Configura la URL del servicio de activación antes de ingresar.');throw e;}if(p.path!==`licenses/${activeId()}`)return fail('Ruta de licencia no autorizada');const method=String(p.method||'GET');if(p.scope==='license-read'&&method==='GET'||p.scope==='license-pending'&&method==='PUT'&&p.body?.active===false&&p.body?.pendingActivation===true&&p.body?.deviceId===activeId()){let res=await fetch(url+'/'+p.path+'.json',{method,headers:method==='PUT'?{'Content-Type':'application/json','if-match':'null_etag'}:{},body:method==='PUT'?JSON.stringify(p.body):undefined,signal:AbortSignal.timeout(12000)});let data=await res.json();if(res.ok)showLicenseDiagnostic('');else if([401,403].includes(res.status))showLicenseDiagnostic('Licencias: acceso rechazado (HTTP '+res.status+'). Verifica la URL del servicio de activación y sus permisos; no es un error del usuario ni del correo de vinculación.');else if(res.status!==412)showLicenseDiagnostic('Licencias: el servicio respondió HTTP '+res.status+'. Verifica la conexión y la configuración.');return {ok:res.ok,status:res.status,data,error:res.ok?'':String(data?.error||res.status)}}return fail('Acción de licencia no autorizada')}catch(e){if(!licenseDiagnostic)showLicenseDiagnostic('No se pudo conectar con el servicio de licencias. Comprueba la URL y el acceso a Internet.');return {ok:false,status:0,error:e.message}}}
async function bootstrap(p){if(p.deviceId!==activeId())return fail('ID incorrecto');let path='licenses/'+p.deviceId;let r=await licenseRequest({scope:'license-read',method:'GET',path});if(!r.ok)return r;if(r.data)return ok({existente:true,licencia:r.data,pendiente:r.data.pendingActivation===true});let w=await licenseRequest({scope:'license-pending',method:'PUT',path,body:p.solicitud});if(w.status===412){r=await licenseRequest({scope:'license-read',method:'GET',path});return r.ok?ok({existente:true,licencia:r.data}):r}return w.ok?ok({creada:true,pendiente:true,licencia:p.solicitud}):w;}
function dl(name,data,type='application/json'){const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function choose(){return new Promise(resolve=>{let i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=()=>resolve(i.files[0]||null);i.oncancel=()=>resolve(null);i.click()})}
function print(p){let w=window.open('','_blank');if(!w)return fail('Permite las ventanas emergentes para imprimir.');w.document.open();w.document.write(String(p.html||''));w.document.close();setTimeout(()=>w.print(),300);return ok({printed:true})}
function sync(ch,p={}){switch(ch){case 'macroxel-app-info-sync':return ok({version:'1.0.17',displayVersion:'1.0.17',platform:'web',name:'Macroxel FarmaControl'});case 'macroxel-device-identity-sync':return identity();case 'macroxel-store-load':return ok({data:localData(),source:'web-indexeddb'});case 'macroxel-store-save-sync':return ok({verified:true,readOnly:true});case 'macroxel-session-context-sync':return ok({slot:1,windows:1,color:'#2563eb'});case 'macroxel-connections-load-sync':return ok({config:config()});case 'macroxel-connections-save-sync':case 'macroxel-connections-clear-sync':{let c=config();if(ch.endsWith('clear-sync'))delete c.values[p.type];else c.values[p.type]=p.value;localPut('mx-pdv-web-connections',JSON.stringify(c.values));return ok({config:c,value:p.value})}case 'macroxel-firebase-url-classify-sync':{try{return ok({reservedLicense:baseURL(p.baseUrl)===localStorage.getItem(LIC)})}catch{return ok({reservedLicense:false})}}case 'macroxel-db-status-sync':return dbStatus();case 'macroxel-db-query-sync':return query(p);case 'macroxel-db-kardex-rows-sync':return query(p,true);case 'macroxel-db-max-folios-sync':return maxFolios();case 'macroxel-db-distinct-column-sync':return ok({values:[...new Set(rows(p.tableId).map(r=>r.cells[p.index]).filter(Boolean))].sort().slice(0,p.limit||500)});default:return fail('Función no disponible en navegador: '+ch)}}
async function invoke(ch,p={}){if(!READ_CHANNELS.has(ch))return fail('Visor de consulta: esta operación solo se realiza en el sistema principal.');switch(ch){case 'macroxel-app-info':return sync('macroxel-app-info-sync');case 'macroxel-device-identity':return identity();case 'macroxel-license-bootstrap':return bootstrap(p);case 'macroxel-firebase-request':return licenseRequest(p);case 'macroxel-license-offline-check':return fail('La versión web requiere validación en línea.');case 'macroxel-license-offline-clear':return ok();case 'macroxel-store-save-now':return saveStore(p);case 'macroxel-store-load-dom-state':return ok({domState:clone(state.domState)});case 'macroxel-session-context':return sync('macroxel-session-context-sync');case 'macroxel-session-claim':if(!auth||!WEB.linked)return fail('Acceso al visor no autorizado');session=p;return ok({slot:1});case 'macroxel-session-release':case 'macroxel-session-finish':session=null;if(auth){auth=null;clearInterval(pollTimer);setTimeout(()=>location.reload(),100)}return ok({action:'login'});case 'macroxel-menu-session':case 'macroxel-session-observe-folio':return ok();case 'macroxel-session-reserve-local-folio':return ok({enabled:false});case 'macroxel-session-open-window':return fail('Solo se permite una pestaña en la versión web.');case 'macroxel-catalogos-load':return ok(clone(state.catalogs));case 'macroxel-catalogos-save':return mutate(s=>{s.catalogs={...s.catalogs,...clone(p),initialized:true};return ok(s.catalogs)});case 'macroxel-catalogos-reset-total':return mutate(s=>{s.catalogs={initialized:true,medicos:[],proveedores:[]};return ok(s.catalogs)});case 'macroxel-db-profitability-snapshot':return webRentabilidad(p);case 'macroxel-db-purchase-orders-list':return webOrdenesCompra(p);case 'macroxel-db-purchase-order-detail':return webDetalleOrden(p);case 'macroxel-db-stock-count-list':return webConteos(p);case 'macroxel-db-stock-count-lines':return webConteoLineas(p);case 'macroxel-db-stock-count-departments':return ok({departments:webProyeccion(WEB_OPERATIVO_KEY)?.resurtido?.departments||[]});case 'macroxel-db-sales-trends':return webSalesTrends(p);case 'macroxel-db-status':return dbStatus();case 'macroxel-db-query':return query(p);case 'macroxel-db-kardex-rows':return query(p,true);case 'macroxel-db-max-folios':return maxFolios();case 'macroxel-db-rows-by-dataset':{let rr=rows(p.tableId).filter(r=>norm(r.attrs?.dataset?.[p.datasetKey])===norm(p.datasetValue)).slice(0,p.limit||2000);return ok({rows:clone(rr),total:rr.length})}case 'macroxel-db-baseglobal-upsert-unique':return mutate(s=>{if(s.pending)return fail('Operación pendiente.');const t=table(s,'tabla-baseglobal'),existing=new Set();const keys=r=>[norm(r.cells[0])?'COD:'+norm(r.cells[0]):'',norm(r.cells.slice(1,4).join(' '))?'PROD:'+norm(r.cells.slice(1,4).join(' ')):''].filter(Boolean);Object.values(t).forEach(r=>keys(r).forEach(k=>existing.add(k)));let n=0;for(const rr of p.rows||[]){const r=canon(rr),kk=keys(r);if(!kk.length||kk.some(k=>existing.has(k)))continue;kk.forEach(k=>existing.add(k));r.key=r.rowKey='BGU|'+kk.at(-1);t[r.key]=r;n++}return ok({tableId:'tabla-baseglobal',imported:n,skipped:(p.rows||[]).length-n,total:Object.keys(t).length})});case 'macroxel-db-import-rows':case 'macroxel-db-upsert-rows':return mutate(s=>{if(s.pending)return fail('Operación pendiente de finalizar.');if(!p.tableId)return fail('Tabla no especificada.');if(p.mode==='replace')s.tables[p.tableId]={};let t=table(s,p.tableId),n=0;for(let rr of p.rows||[]){let r=canon(rr);if(p.skipExisting&&t[r.key])continue;t[r.key]=r;n++}return ok({total:Object.keys(t).length,inserted:n,upserted:n,imported:n})});case 'macroxel-db-delete-rows':case 'macroxel-db-clear-table':case 'macroxel-db-clear-tables':return mutate(s=>{if(s.pending)return fail('Operación pendiente.');if(ch.endsWith('delete-rows')){let t=table(s,p.tableId);for(let k of p.keys||[])delete t[k];return ok({total:Object.keys(t).length})}for(let id of p.tableIds||[p.tableId])delete s.tables[id];return ok({total:0})});case 'macroxel-db-dashboard-inventory-stats':{if(p.modo!=='inventario-totales')return fail('Dashboard financiero web pendiente de validación.');const stats={productos:0,piezas:0,ivaTotal:0,iepsTotal:0,valorCosto:0,valorPrecio:0};const num=x=>Number(String(x||0).replace(/[$, ]/g,''))||0;for(const r of rows('tabla-inventario').filter(x=>filtersMatch(x,p))){const q=Math.max(0,num(r.cells[7]));stats.productos++;stats.piezas+=q;stats.ivaTotal+=q*num(r.cells[9]);stats.iepsTotal+=q*num(r.cells[12]);stats.valorCosto+=q*num(r.cells[10]);stats.valorPrecio+=q*num(r.cells[11]);}return ok({stats})}case 'macroxel-reset-total-extended-data':return mutate(s=>{if(s.pending)return fail('Operación pendiente.');s.receipts={};s.audit=[];s.domState=null;return ok()});case 'macroxel-db-sort-table':return ok({total:rows(p.tableId).length});case 'macroxel-db-await-idle':case 'macroxel-db-flush':await queue;return ok();
case 'macroxel-db-commit-operation':return mutate(s=>{if(!session)return fail('Sesión no autorizada');if(s.pending)return fail('Hay una operación pendiente');if(p.shopCheckout)return fail('Cobro de pedido web no compatible.');if(!p.operationId||s.receipts[p.operationId]||Object.values(s.receipts).some(x=>x.folio===p.folio&&x.type===p.operationType&&['VENTA','ENTRADA','SALIDA'].includes(x.type)))return fail('Operación o folio ya registrado.');let prepared=(p.upserts||[]).map(t=>({tableId:t.tableId,rows:t.rows.map(canon)}));let result=MXWebStock.rebuildInventoryAndKardex({operation:p.operationType,preparedUpserts:prepared,loadInventoryRow:k=>table(s,'tabla-inventario')[k]||null});if(!result.ok)return result;if(result.inventoryChanges?.some(x=>x.after<0))return fail('Existencia insuficiente.');let validation=MXWebGuard.validateCriticalKardex({operationType:p.operationType,folio:p.folio,expectedTotal:p.expectedTotal,preparedUpserts:result.preparedUpserts,expectedEntryLines:p.expectedEntryLines});if(!validation.ok)return validation;let undo=[], totals={},token=p.operationId+'|'+Date.now();const seen=new Set();function before(id,k){let key=id+'\0'+k;if(!seen.has(key)){undo.push({id,k,row:table(s,id)[k]||null});seen.add(key)}}for(let t of result.preparedUpserts){let dst=table(s,t.tableId);for(let rr of t.rows){let r=canon(rr);before(t.tableId,r.key);dst[r.key]=r}totals[t.tableId]=Object.keys(dst).length}for(let t of p.deletes||[]){let dst=table(s,t.tableId);for(let k of t.keys||[]){before(t.tableId,k);delete dst[k]}totals[t.tableId]=Object.keys(dst).length}if(!Object.keys(totals).length)return fail('Operación vacía');s.receipts[p.operationId]={type:p.operationType,folio:p.folio};s.pending={token,operationId:p.operationId,undo};return ok({token,totals,touchedTables:Object.keys(totals),inventoryChanges:result.inventoryChanges||[],pendingFinalization:true})});case 'macroxel-db-finalize-operation':return mutate(s=>{if(s.pending?.token!==p.token)return fail('Operación no encontrada');s.pending=null;return ok()});case 'macroxel-db-rollback-operation':return mutate(s=>{if(s.pending?.token!==p.token)return fail('Operación no encontrada');for(const {id,k,row} of s.pending.undo){let t=table(s,id);if(row)t[k]=row;else delete t[k]}delete s.receipts[s.pending.operationId];s.pending=null;return ok({rolledBack:true})});
case 'macroxel-store-export':await queue;dl('RESPALDO_MACROXEL_WEB_'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify({format:'MACROXEL_WEB_V1',data:localData(),state:{...state,domState:p.domState||state.domState}}));return ok({summary:{components:3}});case 'macroxel-store-import':{let file=await choose();if(!file)return {ok:false,canceled:true};let parsed=JSON.parse(await file.text());if(parsed.format!=='MACROXEL_WEB_V1'||!parsed.state?.tables||!parsed.data)return fail('Solo respaldos de la versión web. No se modificaron los datos.');if(!confirm('¿Sustituir la información local por este respaldo web?'))return {ok:false,canceled:true};await queue;let next=parsed.state;await persist(next);state=next;let data={...parsed.data,[KEY]:activeId(),[LIC]:localStorage.getItem(LIC)||''};delete data['macroxel:licencia_cache_v1'];return ok({data,domState:state.domState,fullBackup:true})}case 'macroxel-print-html':return print(p);case 'macroxel-save-html-pdf':{const r=print(p);return r.ok?{ok:false,canceled:true,browserPrint:true}:r;}case 'macroxel-save-word-html':dl((p.filename||'Macroxel')+'.doc',p.html||'','application/msword');return ok();case 'macroxel-printer-list':return ok({printers:[]});case 'macroxel-audit-append':return mutate(s=>{s.audit.push(clone(p));return ok()});case 'macroxel-audit-list':return ok({rows:clone(state.audit),records:clone(state.audit)});case 'macroxel-mirror-status':case 'macroxel-mirror-configure':return ok({enabled:WEB.linked,connected:WEB.connectedToPrincipal,active:WEB.linked,ready:WEB.linked,mode:'web-mirror-readonly',readOnly:true,storeId:WEB.storeId||'',phase:WEB.statusText});case 'macroxel-mirror-sync-now':return await pullMirror();case 'macroxel-firebase-auth-status':return ok({configured:!!mirrorConfig().firebaseUrl,authenticated:!!auth,uid:auth?.uid||'',readOnly:true});case 'macroxel-firebase-auth-clear':return ok();default:return fail('Función aún no adaptada a navegador: '+ch)}}

const WEB=window.MacroxelWebMirror={build:'web-mirror-1.0.17-r1',linked:false,connectedToPrincipal:false,readOnly:true,storeId:'',statusText:'Sin conexión',lastRemoteRevision:'',tablasDomPublicadas:{},cortesRegistrosPublicados:false};
const READ_CHANNELS=new Set(['macroxel-app-info','macroxel-device-identity','macroxel-license-bootstrap','macroxel-firebase-request','macroxel-license-offline-check','macroxel-license-offline-clear','macroxel-store-save-now','macroxel-store-load-dom-state','macroxel-session-context','macroxel-session-claim','macroxel-session-release','macroxel-session-finish','macroxel-menu-session','macroxel-session-observe-folio','macroxel-catalogos-load','macroxel-db-status','macroxel-db-query','macroxel-db-kardex-rows','macroxel-db-max-folios','macroxel-db-rows-by-dataset','macroxel-db-dashboard-inventory-stats','macroxel-db-await-idle','macroxel-db-flush','macroxel-print-html','macroxel-save-html-pdf','macroxel-save-word-html','macroxel-printer-list','macroxel-mirror-status','macroxel-mirror-configure','macroxel-mirror-sync-now','macroxel-firebase-auth-status','macroxel-db-profitability-snapshot','macroxel-db-purchase-orders-list','macroxel-db-purchase-order-detail','macroxel-db-stock-count-list','macroxel-db-stock-count-lines','macroxel-db-stock-count-departments','macroxel-db-sales-trends']);
const CFG='mx-pdv-web-mirror-config-v1', root='macroxel_web_espejo';
const coreTables=new Set(['tabla-inventario','tabla-kardex','tabla-promociones','tabla-baseglobal','tabla-antibioticos-historial']);
const domTables=new Set(['tabla-ventas','tabla-entradas','tabla-salidas','tabla-gastos','tabla-cortes','tabla-facturacion-clientes','tabla-facturacion-historial','tabla-servicios-cobroservicios','tabla-servicios-consultorio','tabla-servicios-paqueteria','tabla-servicios-recargas','tabla-reportes','tabla-medicos','tabla-proveedores','tabla-anomalias','tabla-destruccion-carrito']);
const permittedStore=new Set(['macroxel:datos_farmacia','macroxel:config_descuentos_caducidad','macroxel:config_monedero','macroxel:iva:fiscal:v1','macroxel:ieps:ultima_tasa:v1','macroxel:acta_verificacion_sanitaria_v1','macroxel:gestion_riesgos:v1','macroxel:anomalias_v1','macroxel:semaforo_caducidades:v2','macroxel:organigrama:v2','macroxel:reacciones_adversas:v1','macroxel:pnos_personalizados:v1','macroxel:pnos_siglas:v1','macroxel:pnos_documentos_usuario:v1','macroxel:pnos_fechas_estables:v1','macroxelCortesCaja','macroxelCortesCajaConsecutivos','serviciosConfiguracionFarmacia','monederoUsadoHoyFarmacia','macroxel:webmirror:operativo:v1','macroxel:webmirror:monedero_resumen:v1']);
const allowedStore=k=>permittedStore.has(k)||/^(macroxel:bitacora_limpieza:|macroxel:temperatura_mensual:|macroxel:capacitacion_(?:programa:v2:|examen:v2:|banco:v3:))/.test(k);
let auth=null,pollTimer=null,pullTask=null,chunkCache=new Map(),lastStoreHash='',lastDomHash='',storeKeys=new Set(),publishedConfig={};
function mirrorConfig(){let c={};try{c=JSON.parse(localStorage.getItem(CFG)||'{}')}catch{}return {...publishedConfig,...c}}
function validChannel(v){return typeof v==='string'&&v.length>0&&v.length<=160&&!/[.#$\[\]\/\x00-\x1f\x7f]/.test(v)}
async function loadPublishedConfig(){try{const r=await fetch(new URL('macroxel-config.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)return;const c=await r.json();if(c.unlinked||c.source!=='Macroxel FarmaControl')return;publishedConfig={firebaseUrl:baseURL(c.firebaseUrl||c.firebaseDatabaseUrl),channelId:String(c.channelId||c.tiendaId||c.storeId||''),apiKey:String(c.apiKey||c.firebaseApiKey||'')};}catch{}}
function setMirrorStatus(msg,active=false){WEB.statusText=msg;WEB.connectedToPrincipal=active;const el=document.getElementById('mx-mirror-status');if(el){el.textContent='ESPEJO WEB · '+msg;el.style.background=active?'#166534':'#92400e'}const x=document.getElementById('firebase-connection-indicator');if(x){x.classList.toggle('is-connected',active);x.classList.toggle('is-disconnected',!active);x.title=msg;x.dataset.connected=active?'1':'0'}}
// Paneles HTML de configuración: no usan prompt ni se cierran al perder el foco.
function connectionPanel({button,title,description,fields,read,save,saveLabel}){
 const dialog=document.createElement('dialog');
 dialog.setAttribute('aria-label',title);
 dialog.style.cssText='box-sizing:border-box;width:min(510px,calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);overflow:auto;border:1px solid #cbd5e1;border-radius:16px;padding:0;background:#fff;color:#16334b;box-shadow:0 24px 90px #071c38aa;font:14px/1.5 Arial,sans-serif;text-align:left';
 const style=document.createElement('style');
 style.textContent='dialog.mx-connection-panel::backdrop{background:rgba(5,20,38,.72)}dialog.mx-connection-panel input:focus{outline:2px solid #1679a7;outline-offset:2px}';
 dialog.className='mx-connection-panel';dialog.append(style);
 const form=document.createElement('form');form.noValidate=true;form.autocomplete='off';form.style.cssText='margin:0;padding:22px;display:grid;gap:15px';
 const h=document.createElement('h2');h.textContent=title;h.style.cssText='font-size:21px;line-height:1.2;margin:0;color:#123b5c;font-weight:800';
 const p=document.createElement('p');p.textContent=description;p.style.cssText='margin:0;color:#475569;font-size:13px;line-height:1.55';
 form.append(h,p);
 const inputs={};let dirty=false;
 for(const f of fields){
  const label=document.createElement('label');label.style.cssText='display:grid;gap:6px;color:#23445b;font-weight:700;font-size:13px;margin:0';
  const caption=document.createElement('span');caption.textContent=f.label;
  const input=document.createElement('input');input.type=f.type||'text';input.required=true;input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocapitalize','none');input.setAttribute('data-preservar-minusculas','1');input.placeholder=f.placeholder||'';input.style.cssText='width:100%;box-sizing:border-box;min-height:44px;border:1px solid #bac9d6;border-radius:8px;padding:10px 12px;background:#f8fafc;color:#132d44;font:16px Arial,sans-serif;text-transform:none;outline-offset:2px';
  input.addEventListener('input',()=>{dirty=true;error.textContent='';});inputs[f.key]=input;label.append(caption,input);
  if(f.note){const help=document.createElement('small');help.textContent=f.note;help.style.cssText='font-size:12px;font-weight:400;color:#526578';label.append(help)}
  form.append(label);
 }
 const error=document.createElement('div');error.setAttribute('role','alert');error.style.cssText='color:#b91c1c;font-size:13px;min-height:0;overflow-wrap:anywhere';
 const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:2px';
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancelar';cancel.style.cssText='min-height:42px;padding:9px 15px;border:1px solid #b9c9d6;background:#f1f5f9;color:#23445b;border-radius:8px;font:700 13px Arial;cursor:pointer';
 const submit=document.createElement('button');submit.type='submit';submit.textContent=saveLabel;submit.style.cssText='min-height:42px;padding:9px 17px;border:1px solid #126448;background:#147a52;color:white;border-radius:8px;font:700 13px Arial;cursor:pointer';
 actions.append(cancel,submit);form.append(error,actions);dialog.append(form);document.body.append(dialog);
 function close(){for(const input of Object.values(inputs))if(input.type==='password')input.value='';dialog.close();button.focus()}
 // Cancelar conserva el borrador solo en memoria, sin cambiar la conexión guardada.
 cancel.addEventListener('click',close);
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 form.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();error.textContent='';try{
  const values=Object.fromEntries(Object.entries(inputs).map(([k,input])=>[k,input.type==='password'?input.value:input.value.trim()]));
  save(values);dirty=false;close();
 }catch(e){error.textContent=e.message||'No se pudo guardar la configuración.'}});
 button.onclick=()=>{if(dialog.open)return;if(!dirty){const values=read();for(const [k,input] of Object.entries(inputs))input.value=values[k]||''}error.textContent='';dialog.showModal();Object.values(inputs)[0]?.focus()};
}
// Las credenciales de Firebase son independientes del usuario local del visor.
// La contraseña no se guarda en almacenamiento, configuraciones ni respaldos.
let mirrorCredentials=null;
let mirrorConnectionButton=null;
function mirrorButton(){
 const field=document.getElementById('login-usuario');if(field){field.placeholder='Usuario del visor (ej. admin)';field.type='text';field.autocomplete='username';const label=field.previousElementSibling;if(label?.tagName==='LABEL'){label.textContent='Usuario';label.htmlFor=field.id}if(field.value.includes('@'))field.value='';}
 const pass=document.getElementById('login-password');if(pass){pass.placeholder='Contraseña del usuario del visor';pass.type='password'}
 const box=document.createElement('div');box.style.cssText='margin:8px 0;font-size:12px;text-align:center';
 const btn=document.createElement('button');btn.type='button';btn.className='btn secondary';btn.textContent='Vincular visor al sistema principal';btn.style.cssText='width:100%;font-size:12px';
 const hint=document.createElement('p');hint.textContent='Consulta de solo lectura. Vincula el principal con su correo y contraseña de Firebase; aquí entra con el usuario del visor.';mirrorConnectionButton=btn;
 box.append(btn,hint);document.getElementById('login-form')?.append(box);
 connectionPanel({button:btn,title:'Vincular sistema principal',description:'Ingresa los datos de conexión y acceso de Firebase. Puedes cambiar de pestaña sin perder lo que estás escribiendo.',fields:[
  {key:'firebaseUrl',label:'URL operativa del sistema principal',type:'url',placeholder:'https://tu-proyecto.firebaseio.com',note:'Usa la URL de Realtime Database del sistema principal.'},
  {key:'apiKey',label:'Clave de conexión (API Key)',placeholder:'Pega la API Key del mismo proyecto',note:'Debe corresponder a la misma base de datos.'},
  {key:'firebaseEmail',label:'Correo autorizado en Firebase',type:'email',placeholder:'correo@ejemplo.com',note:'Usa el correo autorizado para leer el espejo del principal.'},
  {key:'firebasePassword',label:'Contraseña de Firebase',type:'password',placeholder:'Contraseña del correo autorizado',note:'Se mantiene solo durante esta apertura; no se guarda en el navegador.'}
 ],read:()=>({...mirrorConfig(),firebaseEmail:mirrorCredentials?.email||mirrorConfig().firebaseEmail||'',firebasePassword:''}),saveLabel:'Guardar vinculación',save:values=>{
  let firebaseUrl;try{firebaseUrl=baseURL(values.firebaseUrl)}catch{throw Error('Introduce una URL válida de Firebase Realtime Database (HTTPS).')}
  const apiKey=values.apiKey;if(!/^[A-Za-z0-9_-]{20,150}$/.test(apiKey))throw Error('La clave de conexión no es válida. Revisa la API Key.');
  const email=values.firebaseEmail;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Introduce el correo autorizado en Firebase.');
  if(!values.firebasePassword)throw Error('Introduce la contraseña de Firebase.');
  const c=mirrorConfig();localStorage.setItem(CFG,JSON.stringify({firebaseUrl,apiKey,firebaseEmail:email,channelId:firebaseUrl===c.firebaseUrl?c.channelId||'':''}));
  mirrorCredentials={email,password:values.firebasePassword};
  hint.textContent='Datos de vinculación guardados. Entra con el usuario del visor (admin); la conexión se verificará al iniciar sesión.';
 }});
 const status=document.createElement('div');status.id='mx-mirror-status';status.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:9999;color:white;background:#92400e;padding:5px 12px;text-align:center;font:12px Arial;pointer-events:none';document.body.append(status);
 setMirrorStatus('Solo consulta · inicia sesión');
}
async function jsonFetch(url,options={}){const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(20000),...options});let data;try{data=await res.json()}catch{throw Error('Respuesta no válida del servicio.')}if(!res.ok){let e=Error(res.status===401||res.status===403?'Acceso denegado por Firebase.':String(data?.error?.message||'Error de conexión '+res.status));e.status=res.status;throw e}return data}
async function freshToken(){if(!auth)throw Error('Inicia sesión en el visor.');if(Date.now()<auth.expires-90000)return auth.idToken;const old=auth;const data=await jsonFetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(old.apiKey),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:old.refreshToken})});if(auth!==old)throw Error('Sesión cerrada.');if(data.user_id!==old.uid)throw Error('Identidad de sesión no válida.');auth={...old,idToken:data.id_token,refreshToken:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000};return auth.idToken}
async function readPath(id,parts){if(!validChannel(id))throw Error('Canal no válido.');const token=await freshToken();const path=[root,id,...parts].map(x=>encodeURIComponent(String(x))).join('/');return jsonFetch(auth.base+'/'+path+'.json?auth='+encodeURIComponent(token));}
function safeHTML(h){const t=document.createElement('template');t.innerHTML=String(h||'');for(const e of t.content.querySelectorAll('*')){if(!/^(TR|TD|TH|SPAN|DIV|B|STRONG|EM|I|SMALL|BR|P|LABEL|INPUT|SELECT|OPTION|TEXTAREA|BUTTON|UL|OL|LI|SUP|SUB|U|S|A)$/.test(e.tagName)){e.remove();continue}for(const a of [...e.attributes]){if(!/^(class|title|colspan|rowspan|value|type|checked|selected|disabled|readonly|data-[a-z0-9_-]+|aria-[a-z0-9_-]+)$/i.test(a.name))e.removeAttribute(a.name)}if(/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.tagName))e.disabled=true;if(e.tagName==='INPUT'&&e.type==='password')e.value='';}return t.innerHTML}
function safeRow(r){const x=canon(r);x.htmlCells=x.htmlCells.map(safeHTML);const ds={};for(const [k,v] of Object.entries(x.attrs?.dataset||{})){if(/^[A-Za-z][A-Za-z0-9_-]{0,100}$/.test(k)&&!['constructor','prototype','__proto__'].includes(k))ds[k]=String(v??'')}x.attrs={dataset:ds};return x}
function asArray(v){return Array.isArray(v)?v:v&&typeof v==='object'?Object.keys(v).sort((a,b)=>Number(a)-Number(b)).map(k=>v[k]):[]}
function safeDom(h){const t=document.createElement('template');t.innerHTML='<table><tbody>'+String(h||'')+'</tbody></table>';const body=t.content.querySelector('tbody');return safeHTML(body?.innerHTML||'')}
function domRows(id,h){const t=document.createElement('template');t.innerHTML='<table><tbody>'+h+'</tbody></table>';return [...(t.content.querySelector('tbody')?.rows||[])].filter(r=>!r.classList.contains('empty-row')).map((r,i)=>({key:id+'|'+i,rowKey:id+'|'+i,orderIndex:i,cells:[...r.cells].map(c=>c.textContent.trim()),htmlCells:[...r.cells].map(c=>c.innerHTML),rowClass:r.className,attrs:{dataset:{...r.dataset}}}))}
async function pool(jobs,n=4){let i=0;const out=new Array(jobs.length);await Promise.all(Array.from({length:Math.min(n,jobs.length)},async()=>{while(i<jobs.length){let x=i++;out[x]=await jobs[x]()}}));return out}
function refreshUI(changed){
 const call=(n,...args)=>{try{const r=window[n]?.(...args);r?.catch?.(()=>{})}catch{}};
 for(const id of changed){call('invalidarCacheAltoVolumen',id);call('invalidarPaginacionSQLiteRapida',id);call('marcarPaginacionPendiente',id)}
 call('refrescarPantallaPorCambioEspejo',{tables:changed,extraTables:['proyeccion'],catalogs:true});
 try{const f=window.leerDatosFarmacia?.();if(f){call('actualizarNombreFarmaciaUI',f);call('aplicarDatosFarmaciaFormulario',f)}}catch{}
 call('marcarResumenDiaPendiente');call('actualizarResumenDiaSiActivo');call('marcarDashboardPendiente');
 for(const [mod,fn] of [['dashboard','renderDashboard'],['financiero','renderReportesFinancieros'],['corte','renderCortes'],['gastos','renderGastos'],['tendencias','renderTendenciasVentas']]){try{if(window.moduloActivoId?.(mod))call(fn,{forzar:true})}catch{}}
 window.dispatchEvent(new CustomEvent('macroxel-webmirror-applied',{detail:{revision:WEB.lastRemoteRevision,readOnly:true}}));
}
async function readSnapshot(){
 const channel=WEB.storeId,m=await readPath(channel,['manifest']);if(!m||m.version!==2||m.purpose!=='web-mirror-readonly'||!m.revision)throw Error('Aún no hay una publicación del principal. Sincroniza el espejo web en el Equipo 1.');
 if(m.revision===WEB.lastRemoteRevision){setMirrorStatus('Datos disponibles · '+new Date(m.updatedAt).toLocaleString('es-MX'),true);return ok({unchanged:true})}
 const specs=asArray(m.tables).filter(t=>coreTables.has(t?.tableId));if(specs.length!==coreTables.size||new Set(specs.map(t=>t.tableId)).size!==coreTables.size)throw Error('Publicación incompleta: se conserva la última revisión.');
 const nextCache=new Map(),nextTables=Object.create(null),changed=[];
 const readStore=m.storeHash!==lastStoreHash||!WEB.lastRemoteRevision,readDom=m.domHash!==lastDomHash||!WEB.lastRemoteRevision;
 const jobs=[],pending=[];
 for(const t of specs){const count=Number(t.chunkCount),expected=Number(t.rowCount),hashes=asArray(t.hashes);if(!Number.isInteger(count)||count<0||count>10000||!Number.isInteger(expected)||expected<0||hashes.length!==count)throw Error('Manifiesto de datos incompleto.');const blocks=new Array(count);pending.push({t,blocks});for(let i=0;i<count;i++){const k=t.tableId+'/'+i,old=chunkCache.get(k);if(old&&old.hash===hashes[i]){blocks[i]=old.rows;nextCache.set(k,old)}else{jobs.push(async()=>{const d=await readPath(channel,['tables',t.tableId,String(i)]);if(!d||!d.rows)throw Error('Falta un bloque de datos. Reintentando.');const rr=asArray(d.rows).map(safeRow);blocks[i]=rr;nextCache.set(k,{hash:hashes[i],rows:rr})});}}if(!state.tables[t.tableId]||count!==[...chunkCache.keys()].filter(k=>k.startsWith(t.tableId+'/')).length||hashes.some((v,i)=>chunkCache.get(t.tableId+'/'+i)?.hash!==v))changed.push(t.tableId);}
 let store=null,dom=null;if(readStore)jobs.push(async()=>{store=await readPath(channel,['store'])||{}});if(readDom)jobs.push(async()=>{dom=await readPath(channel,['dom_tables'])||{}});
 await pool(jobs);const confirm=await readPath(channel,['manifest']);if(confirm?.revision!==m.revision)throw Error('El principal está publicando otra revisión. Reintentando.');
 for(const {t,blocks} of pending){const rr=blocks.flat();if(rr.length!==Number(t.rowCount))throw Error('La cantidad publicada no coincide. Reintentando.');const table=Object.create(null);for(const r of rr){if(Object.hasOwn(table,r.key))throw Error('Clave de fila repetida en publicación.');table[r.key]=r}nextTables[t.tableId]=table}
 if(readDom){const nextDom={};for(const id of domTables){const raw=dom[id],html=typeof raw==='string'?safeDom(raw):'';nextDom[id]=html;const target=document.getElementById(id)?.tBodies?.[0];if(target)target.innerHTML=html;nextTables[id]=Object.fromEntries(domRows(id,html).map(r=>[r.key,r]));}WEB.tablasDomPublicadas=nextDom;WEB.cortesRegistrosPublicados=!!store?.macroxelCortesCaja||!!localStorage.getItem('macroxelCortesCaja');}
 else for(const id of domTables)nextTables[id]=state.tables[id]||{};
 if(readStore){const newKeys=new Set();for(const [k,v] of Object.entries(store)){if(!allowedStore(k)||typeof v!=='string')continue;localStorage.setItem(k,v);newKeys.add(k)}for(const k of storeKeys)if(!newKeys.has(k))localStorage.removeItem(k);storeKeys=newKeys;WEB.cortesRegistrosPublicados=!!store.macroxelCortesCaja;}
 state.tables=nextTables;state.catalogs={initialized:true,...webCatalogosPublicados()};chunkCache=nextCache;lastStoreHash=m.storeHash;lastDomHash=m.domHash;WEB.lastRemoteRevision=m.revision;WEB.linked=true;refreshUI(changed);setMirrorStatus('Datos disponibles · '+new Date(m.updatedAt).toLocaleString('es-MX'),true);return ok({revision:m.revision,readOnly:true});
}
async function pullMirror(){if(!auth||!WEB.storeId)return fail('Inicia sesión para consultar el principal.');if(pullTask)return pullTask;pullTask=readSnapshot().catch(e=>{setMirrorStatus(e.message,false);if([401,403].includes(e.status)&&session){auth=null;clearInterval(pollTimer);location.reload()}return fail(e.message)}).finally(()=>{pullTask=null});return pullTask}
window.MXMirrorLogin=async(usuario,claveLocal)=>{
 window.MXMirrorError='';try{
 const local=typeof window.buscarUsuarioCredenciales==='function'?window.buscarUsuarioCredenciales(usuario,claveLocal):null;
 // Los datos de usuarios del principal no se publican al visor. Solo se usa
 // el administrador local existente, sin enviar sus credenciales a Firebase.
 if(!local||String(local.usuario).trim().toLowerCase()!=='admin'||String(local.rol).toUpperCase()!=='ADMINISTRADOR')throw Error('Usuario o contraseña del administrador local del visor incorrectos.');
 const c=mirrorConfig();if(!c.firebaseUrl||!c.apiKey||!mirrorCredentials){mirrorConnectionButton?.focus();throw Error('Abre Vincular visor al sistema principal y completa el correo y contraseña de Firebase para esta apertura.');}
 const {email,password}=mirrorCredentials;const base=baseURL(c.firebaseUrl),apiKey=String(c.apiKey);
 const d=await jsonFetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 if(!d.idToken||!d.refreshToken||!d.localId)throw Error('El servicio no confirmó el acceso.');auth={uid:d.localId,idToken:d.idToken,refreshToken:d.refreshToken,apiKey,base,expires:Date.now()+Number(d.expiresIn||3600)*1000};
 let channel='';try{const x=await readPath('_uid_'+auth.uid,['meta']);if(x?.purpose==='channel-discovery'&&validChannel(x.storeId))channel=x.storeId}catch(e){if(e.status===401||e.status===403)throw e}
 if(!channel&&validChannel(c.channelId))channel=c.channelId;
 if(!channel)throw Error('El principal aún no publicó el canal de este usuario. En el Equipo 1 usa Sincronizar / Publicar Espejo Web con este mismo acceso.');
 WEB.storeId=channel;WEB.lastRemoteRevision='';chunkCache.clear();const result=await pullMirror();if(!result.ok)throw Error(result.error);WEB.linked=true;mirrorCredentials=null;clearInterval(pollTimer);pollTimer=setInterval(()=>{if(!document.hidden)pullMirror()},5000);return true;
 }catch(e){auth=null;WEB.linked=false;clearInterval(pollTimer);window.MXMirrorError=/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(e.message)?'Correo o contraseña de Firebase incorrectos. Revisa los datos en Vincular visor al sistema principal.':e.message;setMirrorStatus(window.MXMirrorError,false);return false}
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&auth)pullMirror()});window.addEventListener('online',()=>{if(auth)pullMirror()});

  function webNorm(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim()}
  function webNum(v){const n=Number(String(v??'').replace(/[^0-9.-]/g,''));return Number.isFinite(n)?n:0}
  function webDate(v){const t=String(v||'').trim();let m=t.match(/\b(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})\b/);if(m)return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;m=t.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](20\d{2}|\d{2})\b/);if(m){let y=Number(m[3]);if(y<100)y+=2000;return `${y}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`}return''}
  function webRows(id){return rows(id);}
  function webCells(row){return Array.isArray(row?.cells)?row.cells:[]}
  function webFilterMatch(cell,filter){
    const raw=String(cell??''),v=String(filter?.value??''),match=String(filter?.match||'contains');
    const a=webNorm(raw),b=webNorm(v);
    if(!b)return true;
    if(match==='equals')return a===b;
    if(match==='dateFromFlexible'){const d=webDate(raw);return !d||d>=String(v)}
    if(match==='dateToFlexible'){const d=webDate(raw);return !d||d<=String(v)}
    if(match==='kardexMovementType')return a.includes(b);
    if(match==='kardexProductTrace')return a.includes(b);
    if(match==='inventorySemaphore')return true;
    return a.includes(b);
  }
  const WEB_OPERATIVO_KEY='macroxel:webmirror:operativo:v1';
  const WEB_MONEDERO_KEY='macroxel:webmirror:monedero_resumen:v1';
  function webProyeccion(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch(_){return null}}
  function webRentabilidad(payload={}){
    const base=webProyeccion(WEB_OPERATIVO_KEY)?.resurtido;
    if(!base?.available)return{ok:false,readOnly:true,error:'Resurtido pendiente de publicación desde Macroxel principal.'};
    const norm=v=>String(v??'').trim().toUpperCase();
    const search=norm(payload.search),dept=norm(payload.department||'TODOS');
    const supplier=norm(payload.supplier||'TODOS'),view=norm(payload.view||'COMPRAR');
    const codes=Array.isArray(payload.codes)?new Set(payload.codes.map(norm)):null;
    const rows=(base.rows||[]).filter(row=>{
      if(codes?.size && !codes.has(norm(row.codigo)))return false;
      if(dept!=='TODOS' && norm(row.departamento)!==dept)return false;
      if(supplier!=='TODOS' && norm(row.supplier||row.preferredSupplier||'SIN PROVEEDOR')!==supplier)return false;
      if(search && ![row.codigo,row.producto,row.departamento,row.supplier,row.preferredSupplier].some(v=>norm(v).includes(search)))return false;
      if(codes?.size)return true;
      if(view==='EXCLUIDOS')return !!row.excluded;
      if(row.excluded)return false;
      if(view==='COMPRAR')return Number(row.suggestedOrder||0)>0;
      if(view==='MARGEN')return !!(row.marginAlert||row.lossAlert);
      if(view==='SOBREINVENTARIO')return !!row.overstock;
      if(view==='SIN MOVIMIENTO')return !!row.noMovement;
      return true;
    });
    const pageSize=Math.max(20,Math.min(500,Number(payload.pageSize||100)||100));
    const pages=Math.max(1,Math.ceil(rows.length/pageSize));
    const page=Math.max(1,Math.min(pages,Number(payload.page||1)||1));
    return{ok:true,webMirror:true,readOnly:true,rows:codes?.size?rows:rows.slice((page-1)*pageSize,page*pageSize),
      total:rows.length,page,pages,pageSize,exactCodes:!!codes?.size,
      generatedAt:webProyeccion(WEB_OPERATIVO_KEY)?.generatedAt,kpis:base.kpis||{},settings:base.settings||{},departments:base.departments||[],
      suppliers:base.suppliers||[],truncated:!!base.truncated};
  }
  function webOrdenesCompra(payload={}){
    const base=webProyeccion(WEB_OPERATIVO_KEY)?.ordenes;
    if(!base?.available)return{ok:false,readOnly:true,error:'Órdenes pendientes de publicación desde Macroxel principal.'};
    const q=String(payload.search||'').trim().toUpperCase(),status=String(payload.status||'TODOS').toUpperCase();
    const rows=(base.rows||[]).filter(x=>(status==='TODOS'||String(x.status||'').toUpperCase()===status)
      &&(!q||[x.folio,x.supplier,x.status].some(v=>String(v||'').toUpperCase().includes(q))));
    return{ok:true,rows:rows.slice(0,Math.max(1,Number(payload.limit||300))),total:rows.length,
      truncated:!!base.truncated,readOnly:true,webMirror:true};
  }


  function webConteos(payload={}) {
    const base=webProyeccion(WEB_OPERATIVO_KEY)?.conteos;
    if(!base?.available)return {ok:false,error:'Conteos pendientes de publicación. Actualiza el principal y sincroniza.'};
    return {ok:true,readOnly:true,rows:(base.rows||[]).slice(0,Number(payload.limit||100))};
  }
  function webConteoLineas(payload={}) {
    const d=webProyeccion(WEB_OPERATIVO_KEY)?.conteos?.details?.[payload.id];
    if(!d)return {ok:false,error:'Detalle del conteo pendiente de publicación desde el principal.'};
    const search=webNorm(payload.search||'');
    const rows=(d.rows||[]).filter(x=>!search||webNorm([x.codigo,x.producto,x.lote].join(' ')).includes(search));
    const pageSize=Math.max(1,Number(payload.pageSize||100)),pages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.max(1,Math.min(pages,Number(payload.page||1)));
    return {ok:true,readOnly:true,count:d.count,rows:rows.slice((page-1)*pageSize,page*pageSize),page,pages,total:rows.length};
  }
  async function webDetalleOrden(payload={}) {
    const base=webProyeccion(WEB_OPERATIVO_KEY)?.ordenes;
    const order=(base?.rows||[]).find(x=>String(x.id)===String(payload.id));
    if(!order)return {ok:false,error:'Orden no encontrada en la publicación del principal.'};
    if(!Array.isArray(order.lines))return {ok:false,error:'La orden está sincronizada, pero sus partidas aún no fueron publicadas. Actualiza el sistema principal con el ZIP corregido y sincroniza.'};
    return {ok:true,readOnly:true,order};
  }
  function webCatalogosPublicados() {
    const rows=id=>webRows(id).map(webCells);
    return {ok:true,medicos:rows('tabla-medicos').map(c=>({nombre:c[0]||'',cedula:c[1]||'',domicilio:c[2]||'',institucion:c[3]||''})),
      proveedores:rows('tabla-proveedores').map(c=>({nombre:c[0]||'',domicilio:c[1]||'',rfc:c[2]||'',telefono:c[3]||'',estado:c[4]||'APROBADO'}))};
  }
  function webQuery(payload={}){
    const tableId=String(payload.tableId||''),source=webRows(tableId);
    const search=webNorm(payload.search||'');
    const filters=Array.isArray(payload.filters)?payload.filters:[];
    const datasetKey=String(payload.datasetKey||'').trim();
    const datasetValue=webNorm(payload.datasetValue??'');
    let rows=source.filter(row=>{
      const c=webCells(row);
      if(search && !webNorm(c.join(' ')).includes(search))return false;
      if(datasetKey){
        const ds=row?.attrs?.dataset||{};
        if(webNorm(ds?.[datasetKey]??'')!==datasetValue)return false;
      }
      return filters.every(f=>webFilterMatch(c[Number(f?.index||0)]??'',f));
    });
    const page=Math.max(1,Number(payload.page||1)||1);
    const requested=Number(payload.limit||payload.pageSize||100)||100;
    const pageSize=Math.max(1,Math.min(10000,requested));
    const total=rows.length,start=(page-1)*pageSize;
    rows=rows.slice(start,start+pageSize);
    return {ok:true,available:true,rows,total,page,pageSize,webMirror:true};
  }
  // Kardex serializado: precio=13, usuario=14; precio máximo e IVA se anexan al final.
function webKardexPrecioFinal(c){return c?.[13]}
function webKardexUsuario(c){return c?.[14]}
function webKardexRows(payload={}){
    let rows=webRows('tabla-kardex').slice();
    const fol=webNorm(payload.folio||payload.search||''),mov=webNorm(payload.movimiento||''),usr=webNorm(payload.usuario||''),prod=webNorm(payload.producto||payload.codigo||payload.lote||'');
    const fi=String(payload.fechaInicio||payload.desde||''),ff=String(payload.fechaFin||payload.hasta||'');
    rows=rows.filter(r=>{const c=webCells(r),d=webDate(c[0]);if(fol&&!webNorm(`${c[1]} ${c[3]} ${c[4]} ${c[5]} ${c[6]}`).includes(fol))return false;if(mov&&!webNorm(c[7]).includes(mov))return false;if(usr&&usr!=='TODOS'&&!webNorm(webKardexUsuario(c)).includes(usr))return false;if(prod&&!webNorm(`${c[3]} ${c[4]} ${c[5]} ${c[6]}`).includes(prod))return false;if(fi&&d&&d<fi)return false;if(ff&&d&&d>ff)return false;return true});
    const total=rows.length,limit=Math.max(1,Math.min(250000,Number(payload.limit||payload.pageSize||total||1000)||1000));
    if(Number(payload.page)>0){const ps=Math.max(1,Number(payload.pageSize||limit)||limit),start=(Number(payload.page)-1)*ps;rows=rows.slice(start,start+ps)}
    else rows=rows.slice(0,limit);
    return {ok:true,available:true,rows,total,webMirror:true};
  }
  function webDistinct(payload={}){const idx=Number(payload.index||0),limit=Math.max(1,Number(payload.limit||5000)||5000);const values=[...new Set(webRows(String(payload.tableId||'')).map(r=>String(webCells(r)[idx]??'').trim()).filter(Boolean))].slice(0,limit);return{ok:true,values,webMirror:true}}
  function webMaxFolios(){const out={VE:0,EN:0,SA:0,CV:0,CL:0};for(const r of webRows('tabla-kardex')){const f=webNorm(webCells(r)[1]);const m=f.match(/^([A-Z]+)-?(\d+)$/);if(m&&Object.prototype.hasOwnProperty.call(out,m[1]))out[m[1]]=Math.max(out[m[1]],Number(m[2])||0)}return{ok:true,folios:out,webMirror:true}}
  function webPct(a,b){return b?Math.round((((a-b)/Math.abs(b))*100+Number.EPSILON)*100)/100:(a?null:0)}
  function webAddDays(iso,n){const d=new Date(`${iso}T12:00:00`);d.setDate(d.getDate()+Number(n||0));return d.toISOString().slice(0,10)}
  function webDays(a,b){return Math.max(1,Math.round((new Date(`${b}T12:00:00`)-new Date(`${a}T12:00:00`))/86400000)+1)}
  function webSalesTrends(payload={}){
    const end=webDate(payload.end)||new Date().toISOString().slice(0,10),start=webDate(payload.start)||webAddDays(end,-29);
    const days=webDays(start,end),previousEnd=webDate(payload.previousEnd)||webAddDays(start,-1),previousStart=webDate(payload.previousStart)||webAddDays(previousEnd,-(days-1));
    const inv=new Map(),byCode=new Map(),departments=new Set();
    for(const r of webRows('tabla-inventario')){const c=webCells(r),code=webNorm(c[0]),lot=webNorm(c[4]),key=`${code}|${lot}`;const item={key,codigo:code,generica:String(c[1]||''),distintiva:String(c[2]||''),presentacion:String(c[3]||''),departamento:webNorm(c[8])||'SIN CLASIFICACIÓN',stock:webNum(c[7])};inv.set(key,item);if(!byCode.has(code))byCode.set(code,item);if(item.departamento)departments.add(item.departamento)}
    const allK=webRows('tabla-kardex'),available=allK.map(r=>webDate(webCells(r)[0])).filter(Boolean).sort();
    const summarize=(a,b)=>{
      const daily=new Map(),users=new Map(),deps=new Map(),products=new Map(),saleTickets=new Set(),returnTickets=new Set();let sales=0,returns=0,cost=0,piecesSold=0,piecesReturned=0,cancellations=0,canceledAmount=0;
      for(const r of allK){const c=webCells(r),date=webDate(c[0]);if(!date||date<a||date>b)continue;const movement=webNorm(c[7]),user=webNorm(webKardexUsuario(c))||'ADMIN';if(payload.user&&webNorm(payload.user)!=='TODOS'&&user!==webNorm(payload.user))continue;
        const code=webNorm(c[3]),lot=webNorm(String(c[6]||'').split('/')[0]),invItem=inv.get(`${code}|${lot}`)||byCode.get(code)||{};const dep=webNorm(invItem.departamento)||'SIN CLASIFICACIÓN';if(payload.department&&webNorm(payload.department)!=='TODOS'&&dep!==webNorm(payload.department))continue;
        const hay=webNorm(`${code} ${c[4]} ${c[5]} ${invItem.presentacion||''}`);if(payload.productSearch&&!hay.includes(webNorm(payload.productSearch)))continue;
        const qty=Math.abs(webNum(c[8])),price=webNum(webKardexPrecioFinal(c)),unitCost=webNum(c[12]),folio=webNorm(c[1]);if(!qty)continue;const isReturn=/DEVOL/.test(movement),isCancel=/CANCEL/.test(movement),isSale=/VENTA|SURTIDO/.test(movement)&&!isReturn&&!isCancel;if(!isSale&&!isReturn&&!isCancel)continue;
        const line=Math.max(0,price*qty),lineCost=Math.max(0,unitCost*qty);
        if(isCancel){cancellations++;canceledAmount+=webNum(c[2])||line;continue}
        const sign=isReturn?-1:1;sales+=sign*line;cost+=sign*lineCost;if(isReturn){returns+=line;piecesReturned+=qty;returnTickets.add(folio)}else{piecesSold+=qty;saleTickets.add(folio)}
        const day=daily.get(date)||{date,sales:0,pieces:0,utility:0,tickets:new Set(),returns:0};day.sales+=sign*line;day.pieces+=sign*qty;day.utility+=sign*(line-lineCost);if(isReturn)day.returns+=line;else day.tickets.add(folio);daily.set(date,day);
        const us=users.get(user)||{usuario:user,sales:0,pieces:0,tickets:new Set()};us.sales+=sign*line;us.pieces+=sign*qty;if(!isReturn)us.tickets.add(folio);users.set(user,us);
        const ds=deps.get(dep)||{departamento:dep,sales:0,pieces:0,tickets:new Set()};ds.sales+=sign*line;ds.pieces+=sign*qty;if(!isReturn)ds.tickets.add(folio);deps.set(dep,ds);
        const key=code||hay,pr=products.get(key)||{key,codigo:code,generica:String(c[4]||''),distintiva:String(c[5]||''),presentacion:String(invItem.presentacion||''),departamento:dep,soldPieces:0,returnedPieces:0,netPieces:0,netSales:0,cost:0,utility:0,margin:0,ticketCount:0,lastSale:'',stock:Number(invItem.stock||0),sparkline:Array(12).fill(0)};
        if(isReturn)pr.returnedPieces+=qty;else{pr.soldPieces+=qty;pr.lastSale=!pr.lastSale||date>pr.lastSale?date:pr.lastSale}pr.netPieces=pr.soldPieces-pr.returnedPieces;pr.netSales+=sign*line;pr.cost+=sign*lineCost;pr.utility=pr.netSales-pr.cost;if(!isReturn)pr.ticketCount+=1;products.set(key,pr)
      }
      const activeDays=[...daily.values()].filter(x=>x.sales||x.pieces).length,utility=sales-cost;
      const series=[];for(let d=start===a?a:a;d<=b;d=webAddDays(d,1)){const x=daily.get(d)||{date:d,sales:0,pieces:0,utility:0,tickets:new Set(),returns:0};series.push({label:d.slice(5),date:d,sales:Math.round(x.sales*100)/100,pieces:Math.round(x.pieces*100)/100,utility:Math.round(x.utility*100)/100,tickets:x.tickets.size,returns:Math.round(x.returns*100)/100})}
      const dayLabels=['DOM','LUN','MAR','MIÉ','JUE','VIE','SÁB'],dow=dayLabels.map(label=>({label,sales:0,totalSales:0,averageSales:0,pieces:0,averagePieces:0,tickets:0,occurrences:0,activeDays:0}));
      for(let d=a;d<=b;d=webAddDays(d,1)){const i=new Date(`${d}T12:00:00`).getDay();dow[i].occurrences+=1}
      for(const x of daily.values()){const i=new Date(`${x.date}T12:00:00`).getDay();dow[i].sales+=x.sales;dow[i].pieces+=x.pieces;dow[i].tickets+=x.tickets.size;if(Math.abs(x.sales)>0.009||x.tickets.size)dow[i].activeDays+=1}
      for(const x of dow){x.totalSales=Math.round(x.sales*100)/100;x.sales=x.totalSales;x.averageSales=x.occurrences?Math.round((x.totalSales/x.occurrences)*100)/100:0;x.pieces=Math.round(x.pieces*100)/100;x.averagePieces=x.occurrences?Math.round((x.pieces/x.occurrences)*100)/100:0}
      const plist=[...products.values()].map(pr=>{pr.margin=pr.netSales?Math.round((pr.utility/pr.netSales)*10000)/100:0;pr.returnRate=pr.soldPieces?pr.returnedPieces/pr.soldPieces*100:0;return pr});
      return{start:a,end:b,days:webDays(a,b),kpis:{netSales:Math.round(sales*100)/100,tickets:saleTickets.size,returns:Math.round(returns*100)/100,netPieces:Math.round((piecesSold-piecesReturned)*100)/100,utility:Math.round(utility*100)/100,margin:sales?Math.round((utility/sales)*10000)/100:0,averageTicket:saleTickets.size?Math.round(sales/saleTickets.size*100)/100:0,averageDaily:activeDays?Math.round(sales/activeDays*100)/100:0,products:plist.length,activeDays,cancellations,canceledAmount:Math.round(canceledAmount*100)/100},series,dayOfWeek:dow,users:[...users.values()].map(x=>({usuario:x.usuario,sales:x.sales,pieces:x.pieces,tickets:x.tickets.size})),departments:[...deps.values()].map(x=>({departamento:x.departamento,sales:x.sales,pieces:x.pieces,tickets:x.tickets.size})),products:plist}
    };
    const current=summarize(start,end),previous=summarize(previousStart,previousEnd),prevMap=new Map(previous.products.map(x=>[x.key,x]));
    for(const p of current.products){const q=prevMap.get(p.key)||{};p.previousSales=q.netSales||0;p.previousPieces=q.netPieces||0;p.growth=webPct(p.netSales,p.previousSales);p.avgDailyPieces=p.netPieces/Math.max(1,current.days);p.daysInventory=p.avgDailyPieces>0?Math.round((p.stock/p.avgDailyPieces)*10)/10:null;p.daysWithoutSale=p.lastSale?Math.max(0,webDays(p.lastSale,end)-1):null;p.trend=p.previousSales<=0&&p.netSales>0?'PRODUCTO NUEVO':p.growth===null?'PRODUCTO NUEVO':p.growth>=15?'CRECIENTE':p.growth<=-15?'DECRECIENTE':(p.daysWithoutSale!==null&&p.daysWithoutSale>=90?'SIN MOVIMIENTO':'ESTABLE')}
    current.products.sort((a,b)=>b.netSales-a.netSales);current.alerts=[];
    for(const p of current.products){const name=[p.generica,p.distintiva,p.presentacion].filter(Boolean).join(' ')||p.codigo;if(p.utility<0)current.alerts.push({type:'PÉRDIDA',severity:'high',codigo:p.codigo,product:name,message:`Utilidad negativa de ${p.utility.toFixed(2)} en el periodo.`});if(p.daysInventory!==null&&p.daysInventory<=7&&p.stock>0)current.alerts.push({type:'POSIBLE DESABASTO',severity:'high',codigo:p.codigo,product:name,message:`Existencia estimada para ${p.daysInventory.toFixed(1)} día(s).`})}
    const comparisons={};for(const k of ['netSales','tickets','netPieces','utility','margin','averageTicket','averageDaily','returns'])comparisons[k]=webPct(current.kpis[k]||0,previous.kpis[k]||0);
    return{ok:true,current,previous:{start:previous.start,end:previous.end,days:previous.days,kpis:previous.kpis},comparisons,options:{users:[...new Set(allK.map(r=>webNorm(webKardexUsuario(webCells(r)))).filter(Boolean))].sort(),departments:[...departments].sort()},meta:{generatedAt:new Date().toISOString(),rowsScanned:allK.length,operations:allK.length,canceledFolios:0,elapsedMs:1,source:'Espejo Web · Kardex + Inventario publicados por central',repairedRows:0,repairCandidates:0,totalKardexRows:allK.length,invalidDateRows:0,totalSaleRows:allK.filter(r=>/VENTA/.test(webNorm(webCells(r)[7]))).length,availableStart:available[0]||'',availableEnd:available[available.length-1]||'',legacyUsed:false}}
  }

window.macroxelIPC=Object.freeze({sendSync:sync,invoke:(ch,p)=>Promise.resolve().then(()=>invoke(ch,p)).catch(e=>fail(e.message)),send(ch,p){if(ch==='macroxel-store-save')saveStore(p)},on(){return ()=>{}}});
function licenseButton(){
 const el=document.createElement('button');el.type='button';el.className='btn secondary';el.textContent=localStorage.getItem(LIC)?'Cambiar servicio de activación web':'Configurar activación web';el.style.cssText='font-size:11px;margin-top:5px;width:100%';document.getElementById('login-license')?.after(el);
 const detail=document.createElement('small');detail.id='mx-license-diagnostic';detail.style.cssText='color:#9f1239;font:12px/1.4 Arial;display:block;overflow-wrap:anywhere;text-align:left';el.after(detail);showLicenseDiagnostic(licenseDiagnostic);
 connectionPanel({button:el,title:'Servicio de activación web',description:'Configura la URL del servicio de licencias autorizada por el propietario. Es independiente de la URL operativa y del correo de Firebase de Vincular visor.',fields:[{key:'url',label:'URL del servicio de activación',type:'url',placeholder:'https://tu-proyecto.firebaseio.com'}],read:()=>({url:localStorage.getItem(LIC)||''}),saveLabel:'Guardar activación',save:values=>{
  let url;try{url=baseURL(values.url)}catch{throw Error('Introduce una URL válida de Firebase Realtime Database (HTTPS).')}
  if(url===localStorage.getItem(LIC))return;localPut(LIC,url);location.reload();
 }});
}
function fatal(msg){const el=document.createElement('div');el.style.cssText='position:fixed;inset:auto 16px 16px;z-index:2147483647;padding:16px;background:#fff0ef;border:1px solid #a00;color:#900;font:14px Arial';el.textContent=msg;document.body.appendChild(el)}
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.async=false;s.onload=resolve;s.onerror=()=>reject(Error('No se pudo cargar '+src));document.body.appendChild(s)})}
window.MXWebStart=async function(scripts){try{if(!navigator.locks)throw Error('Use un navegador Chromium actualizado (Edge o Chrome).');let granted=await new Promise(resolve=>{navigator.locks.request('macroxel-pdv-web-exclusive',{ifAvailable:true},lock=>{resolve(!!lock);if(lock)return new Promise(()=>{})}).catch(()=>resolve(false))});if(!granted)throw Error('Macroxel ya está abierto en otra pestaña.');locked=true;identity();window.__mxWebHasDomSnapshot=false;await loadPublishedConfig();for(const src of scripts)await loadScript(src);licenseButton();mirrorButton();if(!localStorage.getItem(LIC)){document.getElementById('login-license')?.setAttribute('title','Configura el servicio de activación web');}if(typeof window.macroxelElectron?.bootstrapLicencia!=='function'||typeof window.macroxelLocalDB?.query!=='function')throw Error('No se cargó la interfaz completa.');document.documentElement.dataset.mxWebReady='1';}catch(e){fatal('No se pudo iniciar Macroxel web: '+e.message);console.error(e)}};
})();
