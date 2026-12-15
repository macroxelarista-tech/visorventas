// QR comercial dinámico. Solo URL pública de la instalación, sin credenciales.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./qr-encoder'));else root.MacroxelTicketShopQR=factory(root.MacroxelQREncoder);})(typeof globalThis!=='undefined'?globalThis:this,function(encoder){
'use strict';
const title='COMPRA EN NUESTRA TIENDA EN LÍNEA',subtitle='Escanea el código QR con tu celular';
const cache=new Map();
function commercialUrl(value){const u=String(value||'').trim();const match=/^https:\/\/script\.google\.com\/(?:a\/~\/)?macros\/s\/([A-Za-z0-9_-]{20,300})\/exec$/.exec(u);return match?'https://script.google.com/a/~/macros/s/'+match[1]+'/exec':'';}
function publicUrl(farmacia){return farmacia?.shopLinked===true?commercialUrl(farmacia.shopUrl):'';}
function matrix(farmacia){const url=publicUrl(farmacia);if(!url||!encoder)return null;if(cache.has(url))return cache.get(url);try{const q=new encoder.QRCode(-1,encoder.level.M);q.addData(url);q.make();const n=q.getModuleCount(),size=n+8;const rows=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>x>=4&&y>=4&&x<n+4&&y<n+4&&q.isDark(y-4,x-4)?'1':'0').join(''));const value={size,rows};if(cache.size>=8)cache.clear();cache.set(url,value);return value;}catch(_){return null;}}
function enabled(farmacia){return !!matrix(farmacia);}
function runs(m,fn){m.rows.forEach((row,y)=>{for(let x=0;x<m.size;){if(row[x]!=='1'){x++;continue;}const start=x;while(x<m.size&&row[x]==='1')x++;fn(start,y,x-start);}});}
function html(farmacia){const m=matrix(farmacia);if(!m)return '';let d='';runs(m,(x,y,w)=>{d+=`M${x} ${y}h${w}v1h-${w}z`;});const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.size} ${m.size}" shape-rendering="crispEdges"><rect width="${m.size}" height="${m.size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;return `<div class="shop-ticket-qr" style="text-align:center;margin:5px auto 2px;break-inside:avoid;page-break-inside:avoid;color:#000"><div style="font-size:10px;font-weight:900">${title}</div><img alt="Código QR de la tienda en línea" src="data:image/svg+xml,${encodeURIComponent(svg)}" style="display:block;width:36mm;height:36mm;margin:2px auto;image-rendering:pixelated"><div style="font-size:9px">${subtitle}</div></div>`;}
function pdf(x,top,height,width,farmacia){const m=matrix(farmacia);if(!m)return '';const unit=width/m.size,f=n=>n.toFixed(4),bottom=height-top-width;let s=`q 1 g ${f(x)} ${f(bottom)} ${f(width)} ${f(width)} re f 0 g\n`;runs(m,(col,row,len)=>{s+=`${f(x+col*unit)} ${f(height-top-(row+1)*unit)} ${f(len*unit)} ${f(unit)} re\n`;});return s+'f Q';}
return Object.freeze({title,subtitle,commercialUrl,publicUrl,matrix,enabled,html,pdf});
});
