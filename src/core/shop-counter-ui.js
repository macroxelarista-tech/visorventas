'use strict';
(function(){
 const $=id=>document.getElementById(id),status=$('counter-local-status');if(!status)return;
 let generation=0,active=false,verified=false,pending=null,timer=null;
 const retire=$('counter-local-retire');
 const isAdmin=()=>typeof esUsuarioAdminSistema==='function'&&esUsuarioAdminSistema();
 function retireVisibility(saved){if(retire)retire.hidden=!(saved&&isAdmin());}
 const session=()=>!!usuarioActivoSesion()&&!window.__macroxelResetTotalEnProceso;
 function paint(text,color){status.textContent=text;status.style.color=color;}
 function schedule(){clearTimeout(timer);if(active&&session()&&!verified)timer=setTimeout(()=>run('auto'),30000);}
 function fields(r){if(r.url)$('counter-local-url').value=r.url;if(r.box)$('counter-local-box').value=r.box;if(r.saved){$('counter-local-key').value='';$('counter-local-key').placeholder='Clave guardada de forma segura';}}
 function run(action){
   if(!session())return Promise.resolve(null);
   if(pending)return pending;
   const g=generation,save=$('counter-local-save'),verify=$('counter-local-verify');
   clearTimeout(timer);save.disabled=verify.disabled=true;if(retire)retire.disabled=true;
   const current=()=>g===generation&&session();
   const task=(async()=>{
     let retry=true;
     try{
       const payload={action};if(action==='save')Object.assign(payload,{url:$('counter-local-url').value.trim(),token:$('counter-local-key').value.trim(),box:Number($('counter-local-box').value)});
       if(action==='auto'){
         const stored=await window.macroxelIPC.invoke('macroxel-shop-counter-config',{action:'status'});
         if(!current())return null;
         if(!stored?.ok)throw Error(stored?.error||'No se pudo recuperar la conexión.');
         retireVisibility(stored.saved);
         if(!stored.saved){verified=false;retry=false;paint('Sin caja Shop vinculada. Si no utilizas tienda web, puedes vender normalmente.','#64748b');return stored;}
         fields(stored);paint('Equipo '+stored.box+' · conexión guardada. Verificando automáticamente…','#475569');
       }
       const r=await window.macroxelIPC.invoke('macroxel-shop-counter-config',payload);
       if(!current())return null;
       if(!r?.ok)throw Error(r?.error||'No se pudo vincular.');
       if(r.cancelled){retry=false;paint('No se modificó la vinculación.','#64748b');return r;}
       retireVisibility(r.saved);
       if(!r.saved){verified=false;retry=false;if(action==='retire-revoked'){$('counter-local-key').value='';$('counter-local-key').placeholder='';$('counter-local-url').value='';$('counter-local-box').value='1';}paint('Sin caja Shop vinculada. Las ventas locales no requieren conexión con Google.','#047857');return r;}
       fields(r);verified=r.verified===true;
       if(verified){paint('Equipo '+r.box+' verificado. Clave guardada de forma cifrada. Protección activa para esta caja.','#047857');}
       else paint('Conexión guardada · verificación pendiente. '+(r.error||'Sin confirmación de Google.')+' Reintento automático.','#b45309');
       return r;
     }catch(e){if(current()){verified=false;paint(action==='retire-revoked'?'No se retiró la clave: '+e.message:'Verificación pendiente: '+e.message+' Se reintentará automáticamente.','#b91c1c');}return null;}
     finally{if(current()){save.disabled=verify.disabled=false;if(retire)retire.disabled=false;if(retry&&action!=='retire-revoked')schedule();}}
   })();pending=task;task.finally(()=>{if(pending===task)pending=null;});return task;
 }
 function startSession(){if(!session())return Promise.resolve(null);active=true;if(verified)return Promise.resolve({ok:true,saved:true,verified:true});return run('auto');}
 function reset(){retireVisibility(false);generation++;active=false;verified=false;clearTimeout(timer);timer=null;pending=null;if(retire)retire.disabled=false;$('counter-local-save').disabled=$('counter-local-verify').disabled=false;$('counter-local-key').value='';$('counter-local-key').placeholder='';$('counter-local-url').value='';$('counter-local-box').value='1';paint('La conexión guardada se comprobará al iniciar sesión.','#64748b');}
 $('counter-local-save').onclick=()=>{active=true;return run('save');};$('counter-local-verify').onclick=()=>{active=true;return run('verify');};
 if(retire)retire.onclick=()=>{if(!isAdmin())return;active=true;return run('retire-revoked');};
 window.MacroxelShopCounter={startSession,reset};
})();
