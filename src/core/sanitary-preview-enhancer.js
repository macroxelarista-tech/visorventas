(function(){
  'use strict';

  const state = { funcsPatched:false, buildPatched:false };

  function byId(id){ return document.getElementById(id); }
  function text(v){ return String(v || '').trim(); }
  function pharmacy(){
    try { return typeof window.obtenerDatosFarmaciaActuales === 'function' ? (window.obtenerDatosFarmaciaActuales() || {}) : {}; }
    catch (_) { return {}; }
  }

  function injectStyle(){
    if (byId('sanitary-signature-enhancer-style')) return;
    const style = document.createElement('style');
    style.id = 'sanitary-signature-enhancer-style';
    style.textContent = `
      .sanitario-firmas{display:grid!important;grid-template-columns:repeat(3,minmax(220px,1fr))!important;gap:24px!important;margin-top:16px!important;font-size:13px!important}
      .sanitario-firma-linea{min-height:36px;padding-top:8px!important}
      @media(max-width:1180px){.sanitario-firmas{grid-template-columns:1fr!important}}
    `;
    document.head.appendChild(style);
  }

  function quitarVistaPreviaResidual(sectionId, frameId){
    const sec = byId(sectionId);
    if(!sec) return;
    const frame = byId(frameId);
    if(frame){
      const block = frame.closest('.sanitario-preview-block, .sanfmt-card');
      if(block) block.remove();
      else frame.remove();
    }
    sec.querySelectorAll('.sanitario-preview-block').forEach(el => el.remove());
  }

  function ensureBitacoraUI(){
    const sec = byId('bitacora-limpieza');
    if(!sec) return false;
    quitarVistaPreviaResidual('bitacora-limpieza', 'bitacora-preview-frame');
    const firmas = sec.querySelector('.sanitario-firmas');
    if(firmas && !byId('bitacora-firma-autorizo')){
      const div = document.createElement('div');
      div.className = 'sanitario-firma-linea';
      div.innerHTML = 'Autorizó: <span id="bitacora-firma-autorizo"></span>';
      firmas.appendChild(div);
    }
    return true;
  }

  function ensureTemperaturaUI(){
    const sec = byId('temperatura');
    if(!sec) return false;
    quitarVistaPreviaResidual('temperatura', 'temperatura-preview-frame');
    const firmas = sec.querySelector('.sanitario-firmas');
    if(firmas && !byId('temperatura-firma-autorizo')){
      const div = document.createElement('div');
      div.className = 'sanitario-firma-linea';
      div.innerHTML = 'Autorizó: <span id="temperatura-firma-autorizo"></span>';
      firmas.appendChild(div);
    }
    return true;
  }

  function setAuthorizationLabels(){
    const responsable = text(pharmacy().responsable || '').toUpperCase();
    const b = byId('bitacora-firma-autorizo'); if (b) b.textContent = responsable;
    const t = byId('temperatura-firma-autorizo'); if (t) t.textContent = responsable;
  }

  function patchBuildDocument(){
    const helper = window.MacroxelFormatoPNO;
    if(!helper || typeof helper.buildDocument !== 'function' || helper.__macroxelSanSignaturePatched) return false;
    const original = helper.buildDocument;
    helper.buildDocument = function(options){
      let html = original.call(this, options);
      html = String(html || '')
        .replace('.approval td{width:33.33%;height:67px;border:1px solid #999;padding:4px;vertical-align:top;font-size:7pt}', '.approval td{width:33.33%;height:88px;border:1px solid #999;padding:5px;vertical-align:top;font-size:7pt}')
        .replace('.approval .signature-space{height:24px;border-bottom:1px solid #bbb;margin:2px 0 4px}', '.approval .signature-space{height:38px;border-bottom:1px solid #bbb;margin:4px 0 6px}');
      return html;
    };
    helper.__macroxelSanSignaturePatched = true;
    state.buildPatched = true;
    return true;
  }

  function patchExports(){
    if(typeof window.imprimirFormatoPnoSanitarioPDF !== 'function') return false;

    if(typeof window.exportarBitacoraPDF === 'function' && !window.exportarBitacoraPDF.__macroxelPatched){
      window.exportarBitacoraPDF = function(){
        const data = window.guardarBitacoraLimpieza();
        const tabla = window.tablaSanitariaActualizadaParaPDF('#tabla-bitacora-limpieza');
        const helper = window.MacroxelFormatoPNO;
        const code = helper?.formatCode?.('19','01','CON') || 'FOR-CON-FFG-19-01';
        const autorizo = text(pharmacy().responsable || '').toUpperCase();
        return window.imprimirFormatoPnoSanitarioPDF('BITÁCORA DE LIMPIEZA', `MES: ${window.nombreMesSistema(data.mes)} · USUARIO: ${data.usuario}`, tabla + `<div class="firmas firmas-triple"><div class="firma">Revisó: ${(data.reviso||'').toUpperCase()}</div><div class="firma">Supervisó: ${(data.superviso||'').toUpperCase()}</div><div class="firma">Autorizó: ${autorizo}</div></div>`, { documentType:'Bitácora de limpieza', documentLabel:'FORMATO / REGISTRO', code, relatedPnos:['19'], parentPno:'19', area:'CON', formatSuffix:'01', landscape:true, extraCss:'.firmas.firmas-triple{grid-template-columns:1fr 1fr 1fr;gap:24px}.firmas.firmas-triple .firma{min-height:28px}', fileName:`${code}_${data.mes}_${new Date().toISOString().slice(0,10)}.pdf` });
      };
      window.exportarBitacoraPDF.__macroxelPatched = true;
    }

    if(typeof window.exportarTemperaturaPDF === 'function' && !window.exportarTemperaturaPDF.__macroxelPatched){
      window.exportarTemperaturaPDF = function(){
        const data = window.guardarTemperatura();
        const tabla = window.tablaSanitariaActualizadaParaPDF('#tabla-temperatura');
        const helper = window.MacroxelFormatoPNO;
        const code = helper?.formatCode?.('05','01','OPE') || 'FOR-OPE-FFG-05-01';
        const datosGrafico = window.calcularDatosGraficoTemperatura(data.mes);
        if ((datosGrafico.fueraTemp + datosGrafico.fueraHr) > 0 && !text(data.accionExcursion)) {
          alert('SE DETECTARON EXCURSIONES DE TEMPERATURA O HUMEDAD. CAPTURA LA ACCIÓN TOMADA ANTES DE GENERAR EL PDF COMO EVIDENCIA DOCUMENTAL.');
          byId('temperatura-accion-excursion')?.focus();
          return;
        }
        const revisionDoc = `<div class="doc-meta"><div><b>ID INSTRUMENTO</b>${window.escapeHTML(String(data.instrumento || 'SIN IDENTIFICAR').toUpperCase())}</div><div><b>CALIBRACIÓN VIGENTE HASTA</b>${window.escapeHTML(data.calibracion || 'SIN FECHA')}</div><div><b>REVISIÓN SANITARIA</b>${window.escapeHTML(String(data.revisionEstado || 'PENDIENTE').toUpperCase())}</div><div><b>EXCURSIONES</b>${datosGrafico.fueraTemp + datosGrafico.fueraHr}</div><div><b>FOLIO DESVIACIÓN</b>${window.escapeHTML(String(data.folioDesviacion || 'NO APLICA').toUpperCase())}</div><div><b>ACCIÓN TOMADA</b>${window.escapeHTML(String(data.accionExcursion || 'NO APLICA').toUpperCase())}</div></div>`;
        const graficoSolo = `<section class="temperatura-grafico-pdf"><h2>GRÁFICO MENSUAL DE TEMPERATURA Y HUMEDAD</h2>${window.svgLineaTemperaturaSanitaria(datosGrafico.dias, datosGrafico.tempProm, datosGrafico.hrProm, datosGrafico.cfg.tempMin, datosGrafico.cfg.tempMax)}</section>`;
        const cssGrafico = '.temperatura-grafico-pdf{margin-top:5mm;padding-top:2mm;page-break-inside:avoid;break-inside:avoid}.temperatura-grafico-pdf h2{font-size:11pt;margin:0 0 3mm;text-align:center}.temperatura-grafico-pdf .grafico-svg{display:block;width:100%;height:auto;max-height:102mm}.temperatura-grafico-pdf .chart-bg{fill:#f8fbff;stroke:#cbd8e7}.temperatura-grafico-pdf .axis{stroke:#475569;stroke-width:1}.temperatura-grafico-pdf .axis-label{font-size:10px;fill:#334155;font-weight:700}.temperatura-grafico-pdf .legend{font-size:11px;fill:#0b2741;font-weight:900}.temperatura-grafico-pdf .legend.hr{fill:#16803d}.temperatura-grafico-pdf .linea-temp{fill:none;stroke:#0b4d86;stroke-width:3}.temperatura-grafico-pdf .linea-hr{fill:none;stroke:#16803d;stroke-width:3}.temperatura-grafico-pdf .ref{stroke-dasharray:6 5;stroke-width:1.5}.temperatura-grafico-pdf .ref-min,.temperatura-grafico-pdf .ref-max{stroke:#b91c1c}.temperatura-grafico-pdf .ref-hr,.temperatura-grafico-pdf .ref-mid{stroke:#64748b}.firmas.firmas-triple{grid-template-columns:1fr 1fr 1fr;gap:24px}.firmas.firmas-triple .firma{min-height:28px}';
        const autorizo = text(pharmacy().responsable || '').toUpperCase();
        return window.imprimirFormatoPnoSanitarioPDF('CONTROL DE TEMPERATURA Y HUMEDAD', `MES: ${window.nombreMesSistema(data.mes)} · RESPONSABLE: ${(data.responsable||'').toUpperCase()}`, tabla + revisionDoc + graficoSolo + `<div class="firmas firmas-triple"><div class="firma">Revisó: ${(data.reviso||'').toUpperCase()}</div><div class="firma">Supervisó: ${(data.superviso||'').toUpperCase()}</div><div class="firma">Autorizó: ${autorizo}</div></div>`, { documentType:'Temperatura', documentLabel:'FORMATO / REGISTRO', code, relatedPnos:['05','12'], parentPno:'05', formatSuffix:'01', landscape:true, extraCss:cssGrafico, fileName:`${code}_${data.mes}_${new Date().toISOString().slice(0,10)}.pdf` });
      };
      window.exportarTemperaturaPDF.__macroxelPatched = true;
    }
    return true;
  }

  function patchRenderFunctions(){
    if (state.funcsPatched) return true;
    const targets = ['guardarBitacoraLimpieza','renderBitacoraLimpieza','guardarTemperatura','renderTemperatura'];
    if (!targets.every(name => typeof window[name] === 'function')) return false;
    targets.forEach(name => {
      const original = window[name];
      if (original.__macroxelPatched) return;
      window[name] = function(){
        const result = original.apply(this, arguments);
        injectStyle();
        ensureBitacoraUI();
        ensureTemperaturaUI();
        setAuthorizationLabels();
        return result;
      };
      window[name].__macroxelPatched = true;
    });
    state.funcsPatched = true;
    return true;
  }

  function boot(){
    injectStyle();
    ensureBitacoraUI();
    ensureTemperaturaUI();
    setAuthorizationLabels();
    patchBuildDocument();
    patchExports();
    patchRenderFunctions();
  }

  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    try { boot(); } catch (_) {}
    if (state.funcsPatched && state.buildPatched && tries > 3) clearInterval(timer);
    if (tries > 40) clearInterval(timer);
  }, 400);
  document.addEventListener('DOMContentLoaded', boot);
  window.addEventListener('load', boot);
})();
