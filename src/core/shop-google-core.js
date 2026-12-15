'use strict';
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MacroxelShopCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
 // Pilot only: clearly non-medicinal departments. Unknown categories remain excluded.
 function permitted(dep){const d=norm(dep);return !/MEDICAMENTO|FARMACO|CONTROLAD|ANTIBIOT|ANTIMICROB|RECETA|RESERVA|VIGILANCIA|PSICOTROP|ESTUPEFAC|SUPLEMENT|VITAMINA/.test(d)&&/HIGIENE|ASEO|LIMPIEZA|PERFUMERIA|COSMETIC|CUIDADO PERSONAL|PAÑAL|PANAL|BEBE|BELLEZA|ACCESORIOS/.test(d);}
 // SQLite mantiene el orden lógico: costo=10, precio final=11, IEPS=12.
 function permittedProduct(dep,name){return permitted(dep)&&!/\b(MINOXIDIL|ANTISEPTIC[OA]S?|ANTIBIOTIC[OA]S?|BISTURI|LANCETAS?|JERINGAS?|AGUJAS?|BALSAMO MENTOLADO|MEDICAMENTO|FARMACO|ANALGESIC[OA]S?|ANESTESIC[OA]S?|HIDROCORTISONA|BETAMETASONA|CLOTRIMAZOL|KETOCONAZOL|DICLOFENACO|IBUPROFENO|PARACETAMOL|NAPROXENO|LIDOCAINA|MICONAZOL|PERMETRINA|ACICLOVIR|RETIN(O|A)ICO|TRETINOINA)\b/.test(norm(name));}
 // Etapa 6.31: normalized department keys; no fixed commercial departments.
 function departmentKind631(dep){const d=norm(dep);if(!d||/^(?:SIN DEPARTAMENTO|SIN CLASIFICAR|NO CLASIFICADO|SIN CLASIFICACION)$/.test(d)||/ANTIBIOT|ANTIMICROB|CONTROLAD|PSICOTROP|ESTUPEFAC|RECETA|RESERVA|VIGILANCIA|FRACCION\s*(?:IV|III|II|I)\b/.test(d))return 'BLOCK';if(/\b(?:VENTA LIBRE|LIBRE VENTA|GENERICOS?|PATENTES?|OTC|MEDICAMENTOS?|MEDICINAS?|FARMACOS?|ALOPAT\w*|REMEDIOS?|HOMEOPAT\w*|HERBOL\w*|VACUNAS?|VITAMINAS?|SUPLEMENTOS?)\b/.test(d))return 'MED';return 'GENERAL';}
 function departmentAllowed631(dep,policy){const kind=departmentKind631(dep),key=norm(dep);return kind!=='BLOCK'&&(kind==='MED'?Array.isArray(policy?.med)&&policy.med.includes(key):!Array.isArray(policy?.excluded)||!policy.excluded.includes(key));}
 function sanitary631(row){if(['OTC','BLOCK','GENERAL'].includes(row?.shopSanitary631))return row.shopSanitary631;const d=row?.attrs?.dataset||{},f=norm(d.controlFraccionSanitaria||d.fraccionSanitaria||'');if(d.esAntibiotico===true||String(d.esAntibiotico)==='1'||/ANTIMICROB|ANTIBIOT|CONTROLAD|PSICOTROP|ESTUPEFAC/i.test(d.indicacionSanitaria||'')||/^(?:FRACCION\s*)?(?:I|II|III|IV|1|2|3|4)$/.test(f))return 'BLOCK';if(String(d.indicacionEnlaceEntradaConfiable)==='1'&&String(d.registroSanitario||'').trim()&&/^(?:FRACCION\s*)?(?:V|VI|5|6)$/.test(f))return 'OTC';if(f||d.registroSanitario||(String(d.indicacionEnlaceEntradaConfiable)==='1'&&d.indicacionSanitaria))return 'BLOCK';return 'GENERAL';}
 function allowedProduct631(dep,name,policy,sanitary){if(!policy)return permittedProduct(dep,name)&&sanitary==='GENERAL';if(!departmentAllowed631(dep,policy)||sanitary==='BLOCK')return false;const kind=departmentKind631(dep);if(kind==='MED')return sanitary==='OTC'&&!/ANTIBIOT|ANTIMICROB|CONTROLAD|PSICOTROP|ESTUPEFAC|RECETA/i.test(norm(name));return sanitary==='GENERAL'&&!/\b(MINOXIDIL|ANTISEPTIC[OA]S?|ANTIBIOTIC[OA]S?|BALSAMO MENTOLADO|MEDICAMENTO|FARMACO|ANALGESIC[OA]S?|ANESTESIC[OA]S?|HIDROCORTISONA|BETAMETASONA|CLOTRIMAZOL|KETOCONAZOL|DICLOFENACO|IBUPROFENO|PARACETAMOL|NAPROXENO|LIDOCAINA|MICONAZOL|PERMETRINA|ACICLOVIR|RETIN(O|A)ICO|TRETINOINA)\b/.test(norm(name));}
 function departments631(rows){const map=new Map();for(const row of rows){const c=row.cells||[],key=norm(c[8]);if(!key)continue;let x=map.get(key);if(!x){x={key,label:String(c[8]).trim(),kind:departmentKind631(key),codes:new Set()};map.set(key,x);}if(c[0])x.codes.add(String(c[0]).trim());}return [...map.values()].sort((a,b)=>a.label.localeCompare(b.label,'es')).map(({codes,...d})=>({...d,count:codes.size}));}
 // Non-medicinal pilot: a blank or explicit no-expiry marker is allowed;
 // an invalid or expired date is never converted into a sellable lot.
 function expiryStatus(value,now=new Date()){
  if(value===undefined||value===null)return {state:'invalid'};
  const raw=String(value).normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'').trim();
  if(/^(?:|--?|S\s*\/\s*F|SF|SIN\s+FECHA|SIN\s+CADUCIDAD|DD\s*[/.-]\s*MM\s*[/.-]\s*(?:AAAA|YYYY)|NO\s+APLICA|N\s*\/?\s*A|S\s*\/?\s*C)$/i.test(raw))return {state:'none'};
  let y,m,d,a;
  if(/^[0-9]{4,6}(?:\.\d+)?$/.test(raw)&&Number(raw)>20000&&Number(raw)<90000){const dt=new Date(Date.UTC(1899,11,30)+Math.round(Number(raw))*86400000);y=dt.getUTCFullYear();m=dt.getUTCMonth()+1;d=dt.getUTCDate();}
  else if((a=raw.match(/^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i))){[,y,m,d]=a.map(Number);}
  else if((a=raw.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/))){[,d,m,y]=a.map(Number);}
  else if((a=raw.match(/^(\d{2})(\d{2})(\d{4})$/))){[,d,m,y]=a.map(Number);}
  else return {state:'invalid'};
  if(y<100)y+=y>=70?1900:2000;
  const date=new Date(y,m-1,d);if(date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d)return {state:'invalid'};
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());return {state:date<=today?'expired':'valid',day:date.getTime()};
 }
 // If an older backup contains both a logical value and the visible cell,
 // honor the actual date but never make a known expired date sellable.
 function resolveExpiry(raw,visible,now=new Date()){
  const a=expiryStatus(raw,now);if(visible===undefined)return a.state;
  const b=expiryStatus(visible,now);
  if(a.state==='expired'||b.state==='expired')return 'expired';
  if(a.state==='valid'&&b.state==='valid'&&a.day!==b.day)return 'invalid';
  if(a.state==='valid'||b.state==='valid')return 'valid';
  if(a.state==='invalid'||b.state==='invalid')return 'invalid';
  return 'none';
 }
 function expiryDetail(raw,visible,now=new Date()){
  const state=resolveExpiry(raw,visible,now);if(state!=='valid')return {state};
  const a=expiryStatus(raw,now),b=expiryStatus(visible,now),d=new Date(a.state==='valid'?a.day:b.day);
  return {state,date:[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 }
 function offerDate(date,now=new Date()){if(!date)return false;const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()),days=(Date.parse(date+'T00:00:00Z')-today)/86400000;return days>=1&&days<=30;}
 function offerUnits(p){return (p.stockDates||[]).reduce((n,[d,q])=>n+(offerDate(d)?q:0),0);}
 function orderLineCents(price,qty,discountQty=0){return (qty-discountQty)*price+Math.round(discountQty*price*85/100);}
 function products(rows,expiry,diagnostics=false,gate=null){const map=new Map(); for(const c of rows){const code=String(c[0]??'').trim();if(!code||code.length>100)continue;const qty=Math.max(0,Math.trunc(Number(c[7])||0));const p={codigo:code,nombre:[c[1],c[2]].map(x=>String(x??'').trim()).filter(Boolean).join(' '),presentacion:String(c[3]??'').trim(),departamento:String(c[8]??'').trim(),precio:Number(String(c[11]??'').trim().replace(/[$,\s]/g,'')),existencia:qty}; const prior=map.get(code); if(!(gate?gate(c,p):permittedProduct(p.departamento,p.nombre))||!p.nombre||p.nombre.length>220||p.presentacion.length>160||!Number.isFinite(p.precio)||p.precio<=0||p.precio>100000){map.set(code,{blocked:true});continue;}if(prior?.blocked)continue; p.precio=Math.round(p.precio*100)/100;const detail=expiry(c[5],c),state=typeof detail==='object'?detail.state:detail;const eligible=state===true||state==='valid'||state==='none';if(!eligible)p.existencia=0;if(typeof detail==='object')p.stockDates=eligible&&qty?[[detail.date||'',qty]]:[];if(diagnostics){p.existenciaInventario=Math.trunc(Number(c[7])||0);p.vencidas=state==='expired'?qty:0;p.fechaPorRevisar=!eligible&&state!=='expired'?qty:0;} if(prior){if(norm(prior.nombre)!==norm(p.nombre)||norm(prior.presentacion)!==norm(p.presentacion)||norm(prior.departamento)!==norm(p.departamento)||prior.precio!==p.precio){map.set(code,{blocked:true});continue;}prior.existencia+=p.existencia;if(p.stockDates){prior.stockDates=prior.stockDates||[];for(const [date,qty] of p.stockDates){const found=prior.stockDates.find(a=>a[0]===date);if(found)found[1]+=qty;else prior.stockDates.push([date,qty]);}prior.stockDates.sort((a,b)=>a[0].localeCompare(b[0]));}if(diagnostics){prior.existenciaInventario+=p.existenciaInventario;prior.vencidas+=p.vencidas;prior.fechaPorRevisar+=p.fechaPorRevisar;}}else map.set(code,p); }return [...map.values()].filter(p=>!p.blocked).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));}
 // Cost stays in POS. Use highest valid cost across sellable lots, fail closed on missing cost.
 function wholesalePrices(rows,expiry,products,rate=15,manual=new Map()){
  const bp=Math.round(Number(rate)*100);if(!Number.isFinite(bp)||bp<100||bp>10000)throw Error('Incremento mayorista inválido.');
  const costs=new Map();for(const c of rows){const code=String(c[0]??'').trim(),qty=Math.max(0,Math.trunc(Number(c[7])||0)),d=expiry(c[5],c),state=typeof d==='object'?d.state:d;if(!qty||!(state===true||state==='valid'||state==='none'))continue;const raw=String(c[10]??'').trim(),cost=raw?cents(raw):0,prev=costs.get(code)||{max:0,invalid:false};if(!Number.isSafeInteger(cost)||cost<=0)prev.invalid=true;else prev.max=Math.max(prev.max,cost);costs.set(code,prev);}
  return products.map(p=>{const c=costs.get(p.codigo),custom=manual.get(p.codigo),has=manual.has(p.codigo),cost=c&&!c.invalid&&c.max?c.max:0,auto=cost?Math.ceil(cost*(10000+bp)/10000):0,price=has?custom:auto;const result={...p,costoMayoreoLocal:cost,precioAutomaticoLocal:auto,precioManualLocal:has?custom:null};return cost&&Number.isSafeInteger(price)&&price>=cost&&price>0&&price<cents(p.precio)?{...result,precioMayoreo:price/100,tasaMayoreo:has?0:bp/100}:result;});
 }
 // 6.24: conservador: todos los lotes vendibles deben tener costo y dejar utilidad,
 // incluido el descuento del 15% en próximas caducidades. No alteramos el inventario.
 function safeCatalog624(rows,expiry,enabled,rate=15,manual=new Map(),now=new Date(),gate=null){
  const base=products(rows,expiry,true,gate),priced=wholesalePrices(rows,expiry,base,rate,manual),costs=new Map();
  for(const c of rows){const qty=Math.max(0,Math.trunc(Number(c[7])||0)),d=expiry(c[5],c),state=typeof d==='object'?d.state:d;if(!qty||!['valid','none',true].includes(state))continue;const key=String(c[0]??'').trim(),v=costs.get(key)||{max:0,near:0,bad:false},cost=cents(c[10]);if(!Number.isSafeInteger(cost)||cost<=0)v.bad=true;else{v.max=Math.max(v.max,cost);if(offerDate(d?.date,now))v.near=Math.max(v.near,cost);}costs.set(key,v);}
  return priced.map(p=>{const v=costs.get(p.codigo),price=cents(p.precio),safe=!!v&&!v.bad&&v.max>0&&price>v.max&&(!v.near||Math.round(price*85/100)>v.near);const out={...p};if(!safe){out.existencia=0;out.stockDates=[];out.bloqueoPrecioLocal=p.existencia>0?'Costo faltante o sin utilidad (incluye descuento por caducidad)':'';}if(!enabled||!safe||cents(out.precioMayoreo)<=v?.max){delete out.precioMayoreo;delete out.tasaMayoreo;}return out;});
 }
 function catalog631(rows,expiry,enabled,rate,manual,now,policy){const blocked=new Set(),byCells=new Map();for(const r of rows){const c=r.cells;if(!Array.isArray(c))continue;const state=sanitary631(r),code=String(c[0]??'').trim();if(Number(c[7])<0||!allowedProduct631(c[8],[c[1],c[2]].join(' '),policy,state))blocked.add(code);byCells.set(c,state);}const input=[...byCells.keys()].filter(c=>!blocked.has(String(c[0]??'').trim()));const result=safeCatalog624(input,(v,c)=>{const d=expiry(v,c);return byCells.get(c)==='OTC'&&d?.state==='none'?{...d,state:'invalid'}:d;},enabled,rate,manual,now,(c,p)=>allowedProduct631(p.departamento,p.nombre,policy,byCells.get(c)));return result.map(p=>{if(departmentKind631(p.departamento)==='MED'){p.otc631=true;delete p.precioMayoreo;delete p.tasaMayoreo;}return p;});}
 function publicProduct(p){const {existenciaInventario,vencidas,fechaPorRevisar,costoMayoreoLocal,precioAutomaticoLocal,precioManualLocal,bloqueoPrecioLocal,...result}=p;return result;}
 function imageUrl(value){
  const original=String(value??'').trim();if(original.length>12000)throw Error('Enlace demasiado largo. Copia el enlace directo de la imagen.');
  let u;try{u=new URL(original);}catch(_){throw Error('Pega un enlace HTTPS válido de la fotografía.');}
  const google=host=>/^(?:www\.|images\.)?google\.(?:com(?:\.[a-z]{2})?|[a-z]{2}|co\.[a-z]{2})$/i.test(host);
  if(google(u.hostname)&&u.pathname==='/imgres'){
    const direct=u.searchParams.get('imgurl');if(!direct)throw Error('Este enlace de Google no incluye la fotografía original. Usa Copiar vínculo de imagen.');
    try{u=new URL(direct);}catch(_){throw Error('No se pudo extraer la dirección de la imagen.');}
  }
  if(u.protocol!=='https:'||u.username||u.password||u.port||google(u.hostname)||u.href.length>1500||u.hostname==='localhost'||!u.hostname.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname))throw Error('Usa el enlace HTTPS directo de una imagen pública, sin credenciales.');
  if(/\/(?:products?|producto[s]?|item|articulo[s]?)\//i.test(u.pathname)&&! /\.(?:jpe?g|png|webp|gif|avif)$/i.test(u.pathname))throw Error('Este enlace parece ser la ficha del producto, no la fotografía. Abre la imagen y copia su vínculo o carga el archivo.');
  return u.href;
 }
 const cents=n=>Math.round(Number(String(n??'').replace(/[$,\s]/g,''))*100);
 function orderItems(order){if(!/^WEB-[a-f0-9-]{36}$/i.test(String(order?.id||''))||!Array.isArray(order.items)||!order.items.length||order.items.length>30)throw Error('Pedido inválido.');const map=new Map();let total=0;for(const item of order.items){const code=String(item.codigo||'').trim(),q=Number(item.cantidad),price=cents(item.precio);if(!code||map.has(code)||!Number.isSafeInteger(q)||q<1||q>99||!Number.isSafeInteger(price)||price<1)throw Error('Partida inválida en el pedido.');map.set(code,{...item,codigo:code,cantidad:q,cents:price,mayoreo:order.canal==='MAYOREO'});const offer=Number(item.cantidadOferta||0);if(!Number.isInteger(offer)||offer<0||offer>q||(offer&&(item.descuentoPct!==15||order.canal==='MAYOREO')))throw Error('Descuento del pedido inválido.');total+=orderLineCents(price,q,offer);}if(total!==cents(order.total))throw Error('Importe del pedido inconsistente.');return map;}
 // Allocate only physical, eligible lots. Never silently replace promised discounted units.
 function planOrderLots(item,lots,reserve=0){
  const parts=[];let remaining=item.cantidad,offered=Number(item.cantidadOferta||0);
  let budget=Math.min(remaining,Math.max(0,lots.reduce((n,l)=>n+l.qty,0)-(item.mayoreo?Math.max(0,reserve):0)));
  const add=(l,q,discount)=>{if(q>0){parts.push({fila:l.fila,cantidad:q,descuento:discount});budget-=q;remaining-=q;}};
  if(offered){for(const l of lots){if(!l.near)continue;const q=Math.min(l.qty,offered,budget);add(l,q,15);offered-=q;if(!offered||!budget)break;}
   // An unfulfilled offer cannot be substituted by a higher-priced piece.
   if(offered)return {parts,missing:remaining};
   for(const l of lots){if(l.near)continue;add(l,Math.min(l.qty,budget,remaining),0);if(!budget||!remaining)break;}
  }else{for(const l of lots){add(l,Math.min(l.qty,budget,remaining),0);if(!budget||!remaining)break;}}
  return {parts,missing:remaining};
 }
 function validateCart(order,rows,total){const expected=orderItems(order),seen=new Map();for(const r of rows){const it=expected.get(r.codigo);if(r.id!==order.id||!it||norm(r.nombre)!==norm(it.nombre)||norm(r.presentacion||'-')!==norm(it.presentacion||'-')||!Number.isSafeInteger(r.cantidad)||r.cantidad<1||cents(r.precio)!==it.cents)throw Error('El carrito no coincide con el pedido. No mezcles otros productos ni cambies sus cantidades o precios.');seen.set(r.codigo,(seen.get(r.codigo)||0)+r.cantidad);}if(seen.size!==expected.size||[...expected].some(([k,v])=>seen.get(k)!==v.cantidad)||cents(total)!==cents(order.total))throw Error('Las cantidades o el total cambiaron (incluidos descuentos, promociones o redondeo). Revisa el pedido antes de cobrar.');return true;}
 function adjustedCart(order,rows,total){
  const expected=orderItems(order),seen=new Map();let subtotal=0;
  if(!Array.isArray(rows)||!rows.length)throw Error('El carrito del pedido está vacío.');
  for(const r of rows){const it=expected.get(r.codigo);if(r.id!==order.id||!it||norm(r.nombre)!==norm(it.nombre)||norm(r.presentacion||'-')!==norm(it.presentacion||'-')||!Number.isSafeInteger(r.cantidad)||r.cantidad<1||cents(r.precio)!==it.cents)throw Error('Solo puedes ajustar cantidades y descuentos de los productos originales del pedido.');const qty=(seen.get(r.codigo)||0)+r.cantidad;if(qty>99)throw Error('Máximo 99 piezas por producto del pedido.');seen.set(r.codigo,qty);subtotal+=r.cantidad*it.cents;}
  const net=cents(total);if(!Number.isFinite(Number(total))||!Number.isSafeInteger(net)||net<0||net>subtotal+50)throw Error('El importe final no es válido para el pedido.');
  return {items:[...seen].sort(([a],[b])=>a.localeCompare(b)).map(([codigo,cantidad])=>{const it=expected.get(codigo);return {codigo,nombre:it.nombre,presentacion:it.presentacion||'',cantidad,precio:it.cents/100};}),total:net/100};
 }
 function sameCheckout(a,b){return !!a&&!!b&&cents(a.total)===cents(b.total)&&JSON.stringify(a.items)===JSON.stringify(b.items);}
 function shippingCents(order){const n=Number(order?.shippingCents||0);if(order?.entrega!=='DOMICILIO')return 0;if(!Number.isSafeInteger(n)||n<0||n>1000000)throw Error('Costo de reparto inválido.');return n;}
 function cartShippingCents(rows){const tagged=rows.filter(r=>r.dataset?.shopGoogleOrderId);if(!tagged.length)return 0;const id=tagged[0].dataset.shopGoogleOrderId,n=Number(tagged[0].dataset.shopGoogleShippingCents||0);return Number.isSafeInteger(n)&&n>=0&&n<=1000000&&tagged.every(r=>r.dataset.shopGoogleOrderId===id&&Number(r.dataset.shopGoogleShippingCents||0)===n)?n:0;}
 function evidence(order,rows){try{const final=order.ventaFinal||order,expected=orderItems({...order,items:final.items,total:final.items.reduce((n,i)=>n+Number(i.cantidad)*Number(i.precio),0)}),actual=new Map();const marker='MACROXEL SHOP '+order.id.toUpperCase();const fee=Number(order.chargedShippingCents||0);if(!Number.isSafeInteger(fee)||fee<0)return false;let found=false,amount=null,summaries=0,feeRows=0;for(const r of rows){const c=r.cells||[],ds=r.attrs?.dataset||{};if(norm(c[1])!==norm(order.ventaFolio)||norm(c[7])!=='VENTA'||/VENTA CANCELADA|REGISTRO CANCELADO|FOLIO CANCELADO|OPERACI[OÓ]N CANCELADA/.test(norm(c[15]))||ds.ventaCancelada==='1'||ds.registroCancelado==='1')return false;const marked=norm(c[15]).includes(marker);if(marked)found=true;if(String(c[2]??'').trim()){if(!marked)return false;amount=cents(c[2]);summaries++;}const code=String(c[3]||'').trim(),q=Number(c[8]);if(code==='SERV-REPARTO-SHOP'){if(!marked||!fee||q!==1||cents(c[13])!==fee||cents(ds.ventaImporteNetoLinea)!==fee||ds.shopShipping!=='1')return false;feeRows++;continue;}if(!expected.has(code)||!Number.isSafeInteger(q)||q<1)return false;actual.set(code,(actual.get(code)||0)+q);}return found&&summaries===1&&amount===cents(final.total)+fee&&feeRows===(fee?1:0)&&actual.size===expected.size&&[...expected].every(([k,v])=>actual.get(k)===v.cantidad);}catch(_){return false;}}

 return {norm,departmentKind631,departmentAllowed631,sanitary631,allowedProduct631,departments631,catalog631,permitted,permittedProduct,products,expiryStatus,resolveExpiry,expiryDetail,offerDate,offerUnits,orderLineCents,wholesalePrices,safeCatalog624,publicProduct,imageUrl,orderItems,planOrderLots,validateCart,adjustedCart,sameCheckout,evidence,shippingCents,cartShippingCents,cents};
});
