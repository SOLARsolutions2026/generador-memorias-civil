/* ═══ Pantalla del Anexo C — Modelo estructural (usa calc/anexoC.js) ═══ */
'use strict';
function datosC(){
  const m = S.m; m.anexos = m.anexos || {};
  const C = m.anexos.C = m.anexos.C || {};
  const d = { archivo:null, modelo:null, img:'', notaImg:'', descripcion:'', completas:false, sinPeso:null };
  for(const k in d) if(C[k] === undefined) C[k] = d[k];
  return C;
}
const sinPesoC = C => C.sinPeso || (C.modelo?.secciones || []).filter(s => s.riel).map(s => s.s);
const dirTxt = d => `${d.sis === 'Local' ? 'Local ' : d.sis && d.sis !== 'GLOBAL' ? d.sis + ' ' : ''}${d.dir === 'Gravity' ? 'Gravedad' : d.dir}`;
const descDefC = M => `La estructura se modeló en ${enSw()} como un sistema tridimensional de ${M.nudos.n} nudos y ${M.frames} elementos tipo pórtico, con las propiedades de los materiales, las secciones y las cargas que se presentan en este anexo.`;
let _txtSap = null;   // texto del .$2k ya descargado (para las tablas completas)

async function textoModelo(C){
  if(_txtSap && _txtSap.path === C.archivo?.path && _txtSap.fecha === C.archivo?.fecha) return _txtSap.t;
  const { data, error } = await sb.storage.from(BUCKET).download(C.archivo.path);
  if(error) throw error;
  const t = await data.text(); _txtSap = { path:C.archivo.path, fecha:C.archivo.fecha, t }; return t;
}

async function cargarModeloC(f){
  const C = datosC();
  if(!f) return;
  if(!/\.(\$2k|s2k|txt)$/i.test(f.name)) return toast('Ese archivo no es un modelo en texto (.s2k / .$2k).', 4500);
  try{
    toast('Leyendo el modelo…', 15000);
    const t = await f.text(), M = AnexoC.analizar(t);
    // huella del contenido: avisa si se vuelve a subir el mismo archivo (pasa cuando SAP lo guardó en otra carpeta)
    let hh = 5381; for(let i = 0; i < t.length; i++) hh = ((hh << 5) + hh + t.charCodeAt(i)) | 0;
    const firma = (hh >>> 0).toString(36) + '-' + t.length;
    if(C.archivo?.firma === firma && !confirm('Este archivo es idéntico al que ya está cargado.\n\n¿Seguro que es el archivo nuevo? Si exportaste de nuevo desde el software, revisa la carpeta donde se guardó.\n\nAceptar = subirlo igual · Cancelar = escoger otro')) return toast('No se cambió el modelo.');
    if(!M.ok) return toast(M.error, 6000);
    const path = `${S.m.id}/modelo-sap.s2k`;
    toast('Guardando el archivo…', 15000);
    await subir(path, new Blob([t], { type:'text/plain' }), 'text/plain');
    C.archivo = { nombre:f.name, path, fecha:new Date().toISOString(), kb:Math.round(f.size / 1024), firma };
    delete M.tablas; C.modelo = M; C.sinPeso = null; _txtSap = { path, fecha:C.archivo.fecha, t };
    guardarMemoria(); toast(`Modelo leído: ${M.nudos.n} nudos, ${M.frames} elementos.`); renderWS('C');
  }catch(e){ err(e, 'No se pudo cargar el modelo'); }
}

let tabC = 'modelo';   // pestaña del Anexo C: información del modelo | resultados
// Guía de exportación (opción A de Amo, 3-nov): copia del árbol «Choose Tables for Export to Text File» con las casillas que lee la app
function guiaExportHTML(){
  const it = (n, t, why, on = true) => `<div class="gx-i gx-${n} ${on ? 'on' : 'off'}">${t}${why ? `<span class="gx-why">${why}</span>` : ''}</div>`;
  return `${hdModal('📋 Cómo exportar el modelo')}
    <p class="hint" style="margin:0 0 8px">En el software: <b>File → Export → .s2k Text File…</b> Se abre la ventana «Choose Tables for Export to Text File». Marque las casillas en <b class="gx-ok">verde</b>.</p>
    <div class="gx"><div class="gx-tree">
      <div class="gx-h on">MODEL DEFINITION <span class="gx-why">lo más fácil: marque la casilla de arriba y queda todo</span></div>
      ${it(1, 'System Data', 'versión, unidades y ejes (Grid Lines)')}${it(1, 'Property Definitions', 'materiales y secciones')}
      <div class="gx-i gx-1 on">Load Pattern Definitions</div>${it(2, 'Load Patterns', 'patrones D, Lr, W, E…')}${it(2, 'Response Combinations', 'combinaciones (las que revisa la app)')}${it(2, 'Auto Wave Loads · Response Spectrum · Time History · Power Spectral · Steady State', 'no se usan', false)}
      ${it(1, 'Other Definitions', 'no se usa', false)}
      ${it(1, 'Load Case Definitions', 'casos de carga')}${it(1, 'Connectivity Data', 'nudos y elementos')}
      ${it(1, 'Joint Assignments', 'apoyos y cargas en nudos')}
      <div class="gx-i gx-1 on">Frame Assignments</div>${it(2, 'Frame Item Assignments', 'secciones y liberaciones (releases) de cada elemento')}${it(2, 'Frame Load Assignments', 'cargas en elementos')}${it(2, 'Frame Design Assignments', 'opcional')}
      ${it(1, 'Options/Preferences Data · Miscellaneous Data', 'no se usan', false)}
      <div class="gx-h">ANALYSIS RESULTS <span class="gx-why">solo estas</span></div>
      ${it(1, 'Run Information', '', false)}
      <div class="gx-i gx-1">Joint Output</div>${it(2, 'Displacements', 'derivas (C-8), torsión y voladizos (deflexiones)')}${it(2, 'Reactions', 'zapatas, pedestales y placa base')}
      <div class="gx-i gx-1">Element Output</div><div class="gx-i gx-2">Frame Output</div>${it(3, 'Element Forces - Frames', 'fuerzas del Anexo D, conexiones y deflexiones')}
      ${it(1, 'Structure Output', '', false)}
      <div class="gx-h">DESIGN DATA <span class="gx-why">solo si corrió el diseño en acero (opcional)</span></div>
      ${it(1, 'Design Forces', '', false)}
      <div class="gx-i gx-1">Steel Frame</div>${it(2, 'Summary Data', 'longitudes, K y Cb por elemento')}${it(2, 'PMM Details', '')}
    </div><div class="gx-notas">
      <div class="tip-l"><b>Load Cases (Results) → «Select Load Cases…»:</b> las fuerzas, reacciones y desplazamientos solo salen para lo que marque aquí. Marque:
        <ul style="margin:4px 0 0 16px;padding:0">
          <li><b>U1 … U8</b> (resistencia): Anexo D y conexiones. U1 = 1.4D también le sirve a la app para separar la carga muerta (columna fuerte – viga débil).</li>
          <li><b>S1 … S5</b> (servicio): S2 = D + Lr es la de las deflexiones; S1 = D ayuda a separar la gravedad; zapatas.</li>
          <li><b>Las dos envolventes de sismo</b> (100%X 30%Y y 30%X 100%Y): derivas y torsión.</li>
          <li><b>El caso de viva sola</b> (el patrón Lr, p. ej. «LIVE»): deflexión por carga viva.</li></ul></div>
      <div class="tip-l"><b>Antes de correr el modelo</b> ponga más puntos de salida en las vigas: <b>Assign → Frame → Output Stations</b> → «Max Station Spacing» = 0.5 m. Con los 3 puntos que vienen por defecto la flecha queda aproximada.</div>
      <div class="tip-l"><b>Load Patterns (Model Def.):</b> déjelos todos («Select Load Patterns…» → todos).</div>
      <div class="tip-l"><b>Unidades:</b> antes de exportar ponga <b>KN, m, C</b> (abajo a la derecha de la pantalla del software).</div>
      <div class="tip-l gx-ft"><b>Diseño en acero → Preferences → «Framing Type»</b> (debe ser el mismo sistema escogido en Combinaciones):
        <table><tr><th>NSR-10</th><th>En la lista</th><th>Nombre completo</th></tr>
        <tr><td>Pórtico resistente a momento DES</td><td><b>SMF</b></td><td>Special Moment Frame</td></tr>
        <tr><td>Pórtico resistente a momento DMO</td><td><b>IMF</b></td><td>Intermediate Moment Frame</td></tr>
        <tr><td>Pórtico resistente a momento DMI</td><td><b>OMF</b></td><td>Ordinary Moment Frame</td></tr>
        <tr><td>Arriostrado concéntrico DES</td><td><b>SCBF</b></td><td>Special Concentrically Braced Frame</td></tr>
        <tr><td>Arriostrado concéntrico DMI</td><td><b>OCBF</b></td><td>Ordinary Concentrically Braced Frame</td></tr>
        <tr><td>Arriostrado excéntrico DES</td><td><b>EBF</b></td><td>Eccentrically Braced Frame</td></tr></table>
        OCBFI (con aislamiento en la base), BRBF (diagonales con pandeo restringido) y SPSW (muros de placa de acero) no son sistemas de estas memorias. Design Code: <b>AISC 360-10</b>.</div>
      <div class="tip-l"><b>Al terminar:</b> OK, guarde el archivo .$2k y súbalo aquí. Si cambia el modelo, exporte de nuevo y use «Reemplazar».</div>
    </div></div>`;
}
function abrirGuiaExport(){ abrirModal(guiaExportHTML()).md.querySelector('.box2').classList.add('gx-box'); }

function paneAnexoC(){
  const C = datosC(), M = C.modelo, ro_ = esIng() ? '' : 'disabled';
  const pasos = `<ol class="pasos-sap"><li>En el software de análisis: <b>File → Export → .s2k Text File…</b></li><li>Marca las tablas que lee la app (<a href="#" data-guiax>📋 ver cuáles</a>) y unidades <b>KN, m, C</b>.</li><li>Guarda el archivo y súbelo aquí.</li></ol>`;
  let h = `<div class="card"><div class="ct">Archivo del modelo estructural</div>`;
  if(!M) h += `<p class="lead" style="margin-bottom:10px">La app lee el archivo de texto del modelo y arma sola las tablas del Anexo C.</p>${pasos}<button class="btn sm" type="button" data-guiax style="margin-top:4px">📋 Cómo exportar el modelo: qué casillas marcar</button>
      ${esIng() ? `<button class="drop-img" type="button" id="subeS2k" style="max-width:none;min-height:110px;margin-top:10px"><div class="ph-in"><div style="font-size:22px">📂</div><b>Subir archivo .$2k</b><br/>toca o arrastra aquí</div></button>` : '<p class="muted">Aún no se ha cargado el modelo.</p>'}</div>`;
  else {
    const fecha = new Date(C.archivo.fecha).toLocaleString('es-CO', { dateStyle:'medium', timeStyle:'short' });
    h += `<div class="sap-file"><div class="sap-ico">📄</div><div><b>${esc(C.archivo.nombre)}</b> <span class="hint">(${C.archivo.kb} KB · cargado ${esc(fecha)})</span>
        <div class="hint">Unidades ${esc(M.unidades || '—')} · ${M.nudos.n} nudos · ${M.frames} elementos · ${M.patrones.length} patrones de carga</div></div>
        <div class="sap-acc"><button class="btn sm" type="button" data-guiax>📋 Cómo exportar</button>${esIng() ? '<button class="btn sm" type="button" id="subeS2k">🔄 Reemplazar</button>' : ''}<button class="btn sm" type="button" id="bajaS2k">⬇ Descargar</button></div></div>
      ${(M.lector || 1) < 2 ? `<div class="note" style="margin-top:8px;background:#fef2f2;border-left:3px solid #b91c1c;color:#991b1b"><b>Hay que volver a leer este modelo.</b> La app tenía un error al leer los factores de las combinaciones (en esta versión del software la columna se llama distinto) y solo tomaba las combinaciones con sismo: las fuerzas del Anexo D, las reacciones y la revisión de combinaciones pueden estar incompletas. ${esIng() ? '<button class="btn sm pri" type="button" id="releerS2k" style="margin-left:6px">🔄 Volver a leer el modelo</button>' : ''}</div>` : ''}
      <details class="hint" style="margin-top:8px"><summary>¿Cómo exportar el archivo desde el software?</summary>${pasos}<p>Si cambias el modelo (otra iteración), exporta de nuevo y usa <b>Reemplazar</b>.</p></details></div>`;
    const nRes = M.fuerzas?.n ? `<span class="tab-n">${M.fuerzas.grupos.length}</span>` : '<span class="tab-n vacio">sin datos</span>';
    h += `<div class="tabs" role="tablist" style="margin-top:4px"><button type="button" role="tab" data-tabc="modelo" class="${tabC === 'modelo' ? 'on' : ''}">Información del modelo</button><button type="button" role="tab" data-tabc="res" class="${tabC === 'res' ? 'on' : ''}">Resultados ${nRes}${C.der?.res?.ok ? ` <span class="pill ${C.der.res.cumple ? 'ok' : 'no'}">derivas ${C.der.res.cumple ? '✓' : '✗'}</span>` : ''}</button></div>
      <div data-tc="modelo" ${tabC === 'modelo' ? '' : 'hidden'}>`;
    h += `<div class="card"><div class="ct">Revisión con ${S.m.tipo === 'concreto' ? 'el Anexo B y las combinaciones' : 'los Anexos A y B'} <span class="pill gray">solo en pantalla</span></div><div id="revC"></div></div>`;
    const mat = M.materiales;
    h += `<div class="card"><div class="ct">C-1 Propiedades de materiales</div>${tabla(['Material','Tipo','γ [kN/m³]','E [MPa]','ν','Fy [MPa]','Fu [MPa]'],
        mat.map(m => [esc(m.n), esc(m.tipo), fx(m.gamma,2), fx(m.E,0), m.nu == null ? '—' : fx(m.nu,2), m.Fy ? fx(m.Fy,0) : '—', m.Fu ? fx(m.Fu,0) : '—']))}</div>`;
    h += `<div class="card"><div class="ct">C-2 Modelación estructural</div>
        <div class="f"><label for="descC">Descripción (sale en la memoria)</label><textarea id="descC" rows="3" ${ro_}>${esc(C.descripcion || descDefC(M))}</textarea><div class="hint">Vacío = texto predeterminado.</div></div>
        <div class="img-c">${C.img ? `<div class="drop-img has" id="imgC" style="max-width:none"><span class="muted">Cargando imagen…</span></div>` :
          esIng() ? `<button class="drop-img" type="button" id="imgC" style="max-width:none;min-height:110px"><div class="ph-in"><div style="font-size:20px">🖼️</div><b>Agregar imagen del modelo</b><br/>toca o arrastra aquí</div></button>` : '<p class="muted">Sin imagen.</p>'}
          ${C.img && esIng() ? '<div style="display:flex;gap:6px;margin-top:6px"><button class="btn sm" type="button" id="camImgC">🔄 Cambiar imagen</button><button class="btn sm danger" type="button" id="delImgC">Quitar</button></div>' : ''}</div>
        <div class="f" style="margin-top:8px"><label for="notaImgC">Pie de la imagen</label><input id="notaImgC" value="${esc(C.notaImg)}" placeholder="Vista 3D del modelo estructural" ${ro_}/></div></div>`;
    h += `<div class="card"><div class="ct">C-3 Patrones de carga</div>${tabla(['Patrón','Tipo en el modelo','Se interpreta como','Multiplicador peso propio','Carga automática'],
        M.patrones.map(p => [esc(p.n), esc(p.tipo), 'Carga ' + AnexoC.NOM_CAT[p.cat], fx(p.swm,0), esc(p.auto || '—')]))}</div>`;
    h += `<div class="card"><div class="ct">C-4 Nudos del sistema aporticado</div>
        ${tabla(['Nudos','X [m]','Y [m]','Z [m]','Apoyos'], [[String(M.nudos.n), `${fx(M.nudos.x[0],2)} a ${fx(M.nudos.x[1],2)}`, `${fx(M.nudos.y[0],2)} a ${fx(M.nudos.y[1],2)}`, `${fx(M.nudos.z[0],2)} a ${fx(M.nudos.z[1],2)}`, String(M.nudos.apoyos.length)]])}
        ${M.nudos.apoyos.length ? `<h4 class="sub">Apoyos</h4>${tabla(['Nudo','X [m]','Y [m]','Z [m]','Restricción'], M.nudos.apoyos.map(a => [esc(a.j), fx(a.x,3), fx(a.y,3), fx(a.z,3), esc(a.tipo)]))}` : ''}</div>`;
    const ex = new Set(sinPesoC(C)), pp = AnexoC.pesoPropio(M, [...ex]), bOn = S.m.anexos?.B?.aplica !== false;
    h += `<div class="card"><div class="ct">C-5 Secciones asignadas al modelo</div>
        ${tabla(['Sección','Tipo','Material','Elementos','Longitud total [m]','Peso [kN]','¿Suma al peso propio?'], M.secciones.map(s => [esc(s.s), esc(s.tipo), esc(s.mat), String(s.n), fx(s.L,2), s.area ? fx(s.kN,2) : '—',
          `<label class="chk"><input type="checkbox" data-sp="${esc(s.s)}" ${ex.has(s.s) ? '' : 'checked'} ${ro_}/> ${ex.has(s.s) ? 'No' : 'Sí'}</label>`]))}
        <div class="wtot"><span>Peso propio del modelo</span><span>${fx(pp,2)} kN (${fx(pp*1000/AnexoA.G,0)} kg)</span></div>
        <div class="hint" style="margin-top:6px">Peso = área de la sección × longitud × peso unitario del material. ${S.m.tipo === 'concreto' ? 'El peso por nivel que entra en el peso sísmico está en el Anexo A, pestaña «Peso propio del modelo».' : 'Los rieles se quitan por defecto porque su peso ya está en las cargas del Anexo A.'}${M.secciones.some(s => s.sinLong) ? ' <b>El archivo no trae la tabla de conectividad: no se pudo calcular la longitud.</b>' : ''}</div>
        ${esIng() && bOn && S.m.tipo !== 'concreto' ? `<button class="btn sm grn" type="button" id="aB" style="margin-top:8px">➜ Usar este peso en el Anexo B (bloque ②)</button>` : ''}
        ${S.m.tipo === 'concreto' ? (() => { const pp = S.m.anexos?.CA?.pp, al = pp && pp.fecha === C.archivo.fecha;
          return `<div class="nav-btns" style="justify-content:flex-start;margin-top:8px;flex-wrap:wrap">${esIng() ? `<button class="btn sm grn" type="button" id="aA">➜ Usar este peso en el Anexo A (peso sísmico por nivel)</button>` : ''}
            <span class="hint">${al ? '✓ El Anexo A ya usa el peso de este modelo.' : pp ? 'El Anexo A tiene el peso de un modelo anterior.' : 'El Anexo A todavía no usa el peso del modelo.'}</span></div>`; })() : ''}</div>`;
    const cg = (rows) => tabla(['Patrón','Dirección','Carga','Elementos','Cuáles'], rows);
    h += `<div class="card"><div class="ct">C-6 Cargas asignadas a los elementos</div>
        <h4 class="sub">Distribuidas</h4>${M.dist.length ? cg(M.dist.map(d => [esc(d.pat), esc(dirTxt(d)), `${fx(d.a,3)}${d.b !== d.a ? ' → ' + fx(d.b,3) : ''} kN/m`, String(d.n), `<span class="ids">${esc(d.ids)}</span>`])) : '<p class="muted">No hay.</p>'}
        ${M.punt.length ? `<h4 class="sub">Puntuales en elementos</h4>${cg(M.punt.map(d => [esc(d.pat), esc(dirTxt(d)), `${fx(d.P,3)} kN a ${fx(d.rel,2)} L`, String(d.n), `<span class="ids">${esc(d.ids)}</span>`]))}` : ''}
        ${M.nudosF.length ? `<h4 class="sub">En nudos (sumas por patrón)</h4>${tabla(['Patrón','ΣF1 [kN]','ΣF2 [kN]','ΣF3 [kN]','ΣM3 [kN·m]','Nudos'], M.nudosF.map(o => [esc(o.pat), fx(o.F1,2), fx(o.F2,2), fx(o.F3,2), fx(o.M3,2), `<span class="ids">${esc(o.ids)}</span>`]))}` : ''}</div>`;
    h += `</div><div data-tc="res" ${tabC === 'res' ? '' : 'hidden'}>` + derivasCardHTML(C, M) + fuerzasCardHTML(C, M) + '</div>';
  }
  pane(h);
  if(M) pintarRevC();
  $$('[data-tabc]').forEach(b => b.onclick = () => { tabC = b.dataset.tabc;
    $$('[data-tabc]').forEach(x => x.classList.toggle('on', x === b)); $$('[data-tc]').forEach(d => d.hidden = d.dataset.tc !== tabC); });
  if(C.img) urlDe(C.img).then(u => { const b = $('#imgC'); if(b) b.innerHTML = u ? `<img src="${esc(u)}" alt="Imagen del modelo" style="max-width:100%;max-height:340px"/>` : '<span class="muted">No se encontró la imagen.</span>'; });
  if($('#bajaS2k')) $('#bajaS2k').onclick = async () => { const u = await urlDe(C.archivo.path); if(!u) return toast('No se encontró el archivo.');
    const a = document.createElement('a'); a.href = u; a.download = C.archivo.nombre; a.click(); };
  $$('[data-guiax]').forEach(b => b.onclick = e => { e.preventDefault(); abrirGuiaExport(); });
  if(!esIng()) return;
  const zona = (el, accept, fn) => { if(!el) return;
    el.onclick = async () => { const f = await elegirArchivo(accept); if(f) fn(f); };
    el.ondragover = e => { e.preventDefault(); el.classList.add('over'); }; el.ondragleave = () => el.classList.remove('over');
    el.ondrop = e => { e.preventDefault(); el.classList.remove('over'); const f = e.dataTransfer.files[0]; if(f) fn(f); }; };
  zona($('#subeS2k'), '.$2k,.s2k,.txt', cargarModeloC);
  if($('#releerS2k')) $('#releerS2k').onclick = async () => { const C = datosC();
    try{ toast('Leyendo de nuevo el modelo…', 20000); const t = await textoModelo(C), M = AnexoC.analizar(t); if(!M.ok) return toast(M.error, 6000);
      delete M.tablas; C.modelo = M; guardarMemoria(); toast(`Modelo leído de nuevo: ${M.fuerzas?.res?.length || 0} combinaciones de resistencia. Revise el Anexo D.`, 6000); renderWS('C');
    }catch(e){ err(e, 'No se pudo leer de nuevo el modelo'); } };
  if(!M) return;
  const subeImg = async f => { if(!f.type.startsWith('image/')) return toast('Ese archivo no es una imagen.');
    try{ toast('Subiendo imagen…', 15000); const blob = await comprimir(f, { max:2000, type:'image/jpeg', q:0.85 }), path = `${S.m.id}/modelo-sap.jpg`;
      await subir(path, blob, 'image/jpeg'); C.img = path; guardarMemoria(); toast('Imagen guardada.'); renderWS('C'); }catch(e){ err(e, 'No se pudo subir la imagen'); } };
  if(!C.img) zona($('#imgC'), 'image/*', subeImg);
  if($('#camImgC')) $('#camImgC').onclick = async () => { const f = await elegirArchivo('image/*'); if(f) subeImg(f); };
  if($('#delImgC')) $('#delImgC').onclick = async () => { await sb.storage.from(BUCKET).remove([C.img]); C.img = ''; guardarMemoria(); renderWS('C'); };
  $('#descC').oninput = e => { C.descripcion = e.target.value.trim() === descDefC(M) ? '' : e.target.value; guardarMemoria(); };
  $('#notaImgC').oninput = e => { C.notaImg = e.target.value; guardarMemoria(); };
  activarFuerzas(C, M); activarDerivas(C, M);
  $$('[data-sp]').forEach(i => i.onchange = () => { const ex = new Set(sinPesoC(C)); i.checked ? ex.delete(i.dataset.sp) : ex.add(i.dataset.sp); C.sinPeso = [...ex]; guardarMemoria(); paneAnexoC(); });
  if($('#aA')) $('#aA').onclick = async () => {
    try{ toast('Leyendo el modelo…', 15000); const X = pesoModeloACA(await textoModelo(C), C); if(!X) return;
      const W = ppNiveles(X), tot = W.niv.reduce((a, v) => a + v, 0);
      toast(`Listo: ${fx(tot,1)} kN de peso propio repartidos por nivel en el Anexo A.${W.sin > 0.01 ? ' Hay elementos sin nivel: revise las alturas.' : ''}`, 5000); paneAnexoC();
    }catch(e){ err(e, 'No se pudo leer el modelo'); } };
  if($('#aB')) $('#aB').onclick = () => {
    const B = datosB(), pp = AnexoC.pesoPropio(M, sinPesoC(C));
    B.estructura.modo = 'sap'; B.estructura.sapKN = String(pp); B.estructura.sapFuente = `modelo ${C.archivo.nombre} (Anexo C)`;
    guardarMemoria(); toast(`Listo: ${fx(pp,2)} kN quedó como peso propio en el Anexo B.`, 3500);
  };
}

function pintarRevC(){
  const C = datosC(), el = $('#revC'); if(!el) return;
  const esCon = S.m.tipo === 'concreto', RA = esCon ? null : AnexoA.calcular(datosA()), bOn = S.m.anexos?.B && S.m.anexos.B.aplica !== false;
  const RB = bOn ? calcB() : null;
  const K = S.m.anexos?.K, CB = K && typeof Combos !== 'undefined' ? Combos.calcular(K, bOn).activas : null;
  const filas = AnexoC.revisar(C.modelo, RA, RB, CB, esCon ? null : K?.dosSis ? [K.sisR, K.sisY] : K?.sisR).filter(f => !esCon || f.grupo !== 'Cargas sin referencia');
  const n = k => filas.filter(f => f.estado === k).length;
  const ic = { ok:'✓', no:'✗', info:'!' };
  const grupos = [...new Set(filas.map(f => f.grupo))];
  el.innerHTML = `<div class="rev-res">${pill('ok', n('ok') + ' coinciden')} ${n('no') ? pill('no', n('no') + ' no coinciden') : ''} ${n('info') ? pill('pend', n('info') + ' para revisar') : ''}</div>
    ${grupos.map(g => `<h4 class="sub">${esc(g)}</h4><ul class="rev">${filas.filter(f => f.grupo === g).map(f => `<li class="${f.estado}"><span class="ri">${ic[f.estado]}</span><span>${esc(f.txt)}</span></li>`).join('')}</ul>`).join('')}
    <div class="hint" style="margin-top:6px">${esCon ? 'Revisa el peso propio, las combinaciones del paso «Combinaciones» y que la suma de las fuerzas sísmicas y los momentos torsores de todos los niveles coincida con el Anexo B (tolerancia 3 %).' : 'Compara las cargas del modelo con las del Anexo A (tolerancia 3 %) y las fuerzas sísmicas con la FHE del Anexo B.'} ${bOn ? '' : 'El Anexo B no aplica o no tiene datos: no se revisa el sismo.'}</div>`;
}

// ═══ Páginas imprimibles del Anexo C ═══
async function imprimirC(C){
  const M = C.modelo; if(!M) return;
  try{
    let K = null;
    if(C.completas){ toast('Preparando las tablas completas…', 15000); K = AnexoC.completas(await textoModelo(C)); }
    const url = C.img ? await urlDe(C.img) : null;
    const pa = $('#print-area'); pa.innerHTML = anexoCPrintHTML(C, M, K, url);
    await Promise.all([...pa.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    await document.fonts.ready; toast('Listo.', 800); imprimirConMargen(`${S.m.consecutivo}_ANEXO_C`);
  }catch(e){ err(e, 'No se pudo preparar el Anexo C'); }
}

function anexoCPrintHTML(C, M, K, url){
  const m = S.m, f = m.ficha, c = S.cfg, L = 'C';
  const fecha = f.fecha ? new Date(f.fecha + 'T12:00').toLocaleDateString('es-CO', { month:'long', year:'numeric' }) : '';
  const tb = (cab, filas, tot, cls='') => `<table class="ax-tb ${cls}"><thead><tr>${cab.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${filas.map(r => `<tr>${r.map((x,i) => `<td class="${i?'c':''}">${x}</td>`).join('')}</tr>`).join('')}${tot ? `<tr class="tot"><td colspan="${cab.length-1}" style="text-align:right">${tot[0]}</td><td class="c">${tot[1]}</td></tr>` : ''}</tbody></table>`;
  // Tabla larga en varias columnas para ahorrar papel: [a,b,c] [a,b,c] ...
  const multi = (cab, filas, k) => { const n = Math.ceil(filas.length / k), out = [];
    for(let i = 0; i < n; i++){ const r = []; for(let j = 0; j < k; j++){ const x = filas[i + j*n]; r.push(...(x || cab.map(() => ''))); } out.push(r); }
    return `<table class="ax-tb larga multi"><thead><tr>${Array.from({ length:k }, () => cab.map(x => `<th>${x}</th>`).join('')).join('')}</tr></thead><tbody>${out.map(r => `<tr>${r.map((x,i) => `<td class="${i % cab.length ? 'c' : 'g'}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`; };
  const ex = new Set(sinPesoC(C)), pp = AnexoC.pesoPropio(M, [...ex]);
  const secs = M.secciones;
  return `<div class="ax"><section>
    <div class="ax-hd"><div class="ax-t">ANEXO ${L} - MODELO EN ${esc(swNom().toUpperCase())}</div><div class="ax-n">Datos ingresados al software</div><div class="ax-n2">${S.m.tipo === 'concreto' ? 'Pórtico de concreto reforzado' : 'Diseño de elementos metálicos'}</div>
      <table class="ax-id"><tr><td><b>Proyecto:</b></td><td>${esc(f.proyecto||m.titulo||'')}</td><td><b>Ingeniero:</b></td><td>${esc((c.nombre_firma||'').replace(/^ING\.\s*/,''))}</td></tr>
      <tr><td><b>Proyecto No.:</b></td><td>${esc(m.consecutivo)}</td><td><b>Fecha:</b></td><td>${esc(fecha)}</td></tr></table></div>
    <h3>${L}-1 Propiedades de materiales</h3>
    ${tb(['Material','Tipo','γ [kN/m³]','E [MPa]','ν','Fy [MPa]','Fu [MPa]'], M.materiales.map(x => [esc(x.n), esc(x.tipo), fx(x.gamma,2), fx(x.E,0), x.nu == null ? '—' : fx(x.nu,2), x.Fy ? fx(x.Fy,0) : '—', x.Fu ? fx(x.Fu,0) : '—']))}
    <h3>${L}-2 Modelación estructural</h3>
    <p>${esc(C.descripcion || descDefC(M))}</p>
    ${url ? `<figure class="ax-fig"><img src="${esc(url)}" style="max-width:100%;max-height:2.7in" alt=""/><figcaption>${esc(C.notaImg || 'Vista 3D del modelo estructural.')}</figcaption></figure>` : ''}
    <h3>${L}-3 Consideraciones de cargas utilizadas</h3>
    <p>El peso propio de los elementos lo calcula el programa en el patrón con multiplicador 1. Las demás cargas corresponden a los Anexos A${S.m.anexos?.B?.aplica !== false ? ' y B' : ''}.</p>
    ${tb(['Patrón de carga','Tipo','Multiplicador de peso propio','Carga automática'], M.patrones.map(p => [esc(p.n), esc(p.tipo), fx(p.swm,0), esc(p.auto || '—')]))}
  </section><section>
    <h3>${L}-4 Coordenadas de los nudos del sistema aporticado</h3>
    ${tb(['Total de nudos','X [m]','Y [m]','Z [m]'], [[M.nudos.n, `${fx(M.nudos.x[0],2)} a ${fx(M.nudos.x[1],2)}`, `${fx(M.nudos.y[0],2)} a ${fx(M.nudos.y[1],2)}`, `${fx(M.nudos.z[0],2)} a ${fx(M.nudos.z[1],2)}`]])}
    ${M.nudos.apoyos.length ? `<h4>Apoyos</h4>${tb(['Nudo','X [m]','Y [m]','Z [m]','Restricción'], M.nudos.apoyos.map(a => [esc(a.j), fx(a.x,3), fx(a.y,3), fx(a.z,3), esc(a.tipo)]))}` : ''}
    <h3>${L}-5 Secciones asignadas al modelo</h3>
    ${tb(['Sección','Tipo','Material','Elementos','Longitud total [m]','Peso [kN]'], secs.map(s => [esc(s.s), esc(s.tipo), esc(s.mat), s.n, fx(s.L,2), s.area ? fx(s.kN,2) + (ex.has(s.s) ? '*' : '') : '—']),
      ['Peso propio de la estructura', fx(pp,2)])}
    ${ex.size ? `<p style="font-size:9pt">* No se suma al peso propio: su peso ya está incluido en las cargas del Anexo A.</p>` : ''}
    <h3>${L}-6 Cargas asignadas a los elementos</h3>
    ${M.dist.length ? `<h4>Cargas distribuidas</h4>${tb(['Patrón','Dirección','Carga [kN/m]','Elementos','Cuáles'], M.dist.map(d => [esc(d.pat), esc(dirTxt(d)), `${fx(d.a,3)}${d.b !== d.a ? ' → ' + fx(d.b,3) : ''}`, d.n, esc(d.ids)]), null, 'ids')}` : ''}
    ${M.punt.length ? `<h4>Cargas puntuales en elementos</h4>${tb(['Patrón','Dirección','Carga [kN]','Posición','Elementos','Cuáles'], M.punt.map(d => [esc(d.pat), esc(dirTxt(d)), fx(d.P,3), fx(d.rel,2) + ' L', d.n, esc(d.ids)]), null, 'ids')}` : ''}
    ${M.nudosF.length ? `<h4>Cargas en nudos (sumas por patrón)</h4>${tb(['Patrón','ΣF1 [kN]','ΣF2 [kN]','ΣF3 [kN]','ΣM3 [kN·m]','Nudos'], M.nudosF.map(o => [esc(o.pat), fx(o.F1,2), fx(o.F2,2), fx(o.F3,2), fx(o.M3,2), esc(o.ids)]), null, 'ids')}` : ''}
  </section>
  ${M.fuerzas?.grupos?.length ? `<section><h3>${L}-7 Resultados del análisis: fuerzas en los elementos</h3>${fuerzasPrintHTML(M.fuerzas, tb)}</section>` : ''}
  ${derivasPrintHTML(C, L, tb)}
  ${K ? `<section><h3>${L}-${C.der?.res?.ok ? 9 : 8} Tablas completas del modelo</h3>
    <h4>Coordenadas de los nudos</h4>${multi(['Nudo','X [m]','Y [m]','Z [m]'], K.nudos.map(r => [esc(r[0]), fx(r[1],3), fx(r[2],3), fx(r[3],3)]), 3)}
    <h4>Secciones asignadas a cada elemento</h4>${multi(['Elem.','Sección','L [m]'], K.secciones.map(r => [esc(r[0]), esc(r[5]), r[3] == null ? '—' : fx(r[3],2)]), 3)}
    ${K.dist.length ? `<h4>Cargas distribuidas por elemento</h4>${multi(['Elem.','Patrón','Dir.','kN/m'], K.dist.map(r => [esc(r[0]), esc(r[1]), esc(dirTxt({ sis:r[2], dir:r[4] })), fx(r[5],3) + (r[6] !== r[5] ? '→' + fx(r[6],3) : '')]), 2)}` : ''}
    ${K.punt.length ? `<h4>Cargas puntuales por elemento</h4>${multi(['Elem.','Patrón','Dir.','Pos.','kN'], K.punt.map(r => [esc(r[0]), esc(r[1]), esc(dirTxt({ sis:r[2], dir:r[4] })), fx(r[5],2), fx(r[6],3)]), 2)}` : ''}
    ${K.jl.length ? `<h4>Cargas en nudos</h4>${tb(['Nudo','Patrón','F1 [kN]','F2 [kN]','F3 [kN]','M1','M2','M3 [kN·m]'], K.jl.map(r => [esc(r[0]), esc(r[1]), ...r.slice(2).map(v => fx(v,3))]), null, 'larga')}` : ''}
  </section>` : ''}</div>`;
}

// ═══ C-7 Fuerzas en los elementos (resultados de SAP2000) ═══
const FZ_U = { P:'kN', V2:'kN', V3:'kN', T:'kN·m', M2:'kN·m', M3:'kN·m' };
const CRIT_N = { comp:'Máx. compresión', tens:'Máx. tensión', M3:'Máx. |M3|', M2:'Máx. |M2|', V2:'Máx. |V2|', V3:'Máx. |V3|', T:'Máx. |T|' };
const CRIT_K = { comp:'P', tens:'P', M3:'M3', M2:'M2', V2:'V2', V3:'V3', T:'T' };
const filaCrit = f => `E${esc(f.F)} · ${esc(f.c)}${f.step ? ' (' + esc(f.step) + ')' : ''}`;
function critUnicos(g){ // quita filas repetidas (la misma fila puede ser crítica en varias fuerzas)
  const vistos = new Map();
  for(const [k, f] of Object.entries(g.crit)){ if(!f) continue; if(k === 'tens' && !(f.P > 0)) continue; if(k === 'comp' && !(f.P < 0)) continue;
    if(!['comp','tens'].includes(k) && !Math.abs(f[CRIT_K[k]])) continue;
    const id = [f.F, f.c, f.st, f.step].join('|'); if(vistos.has(id)) vistos.get(id).k.push(k); else vistos.set(id, { f, k:[k] }); }
  return [...vistos.values()];
}
function fuerzasCardHTML(C, M){
  const Fz = M.fuerzas;
  if(!Fz?.n) return `<div class="card"><div class="ct">C-7 Fuerzas en los elementos (resultados del análisis)</div>
    <div class="note blue">Para traer las fuerzas, al exportar el .s2k marca también <b>Analysis Results → Element Output → Frame Output → Element Forces – Frames</b> y, en <b>Select Load Cases</b>, las combinaciones de diseño. Luego usa «Reemplazar». La app condensa las miles de filas por grupo de elementos.</div></div>`;
  const ro_ = esIng() ? '' : 'disabled', res = new Set(Fz.res);
  return `<div class="card"><div class="ct">C-7 Fuerzas en los elementos (resultados del análisis) <span class="pill gray">${Fz.n.toLocaleString('es-CO')} filas → ${Fz.grupos.length} grupos</span></div>
    <div class="f"><label>Combinaciones que se usan para diseñar (resistencia)</label>
      <div class="chips-c">${Fz.casos.map(c => `<label class="chip-c ${res.has(c) ? 'on' : ''}"><input type="checkbox" data-fres="${esc(c)}" ${res.has(c) ? 'checked' : ''} ${ro_}/> ${esc(c)}</label>`).join('')}</div>
      <div class="hint">La app deja fuera, por defecto, las de servicio (p. ej. 1.0D + 1.0Lr) y las envolventes sin carga muerta (derivas). Puedes cambiarlo.</div></div>
    ${Fz.envMaxMin ? '<div class="note amber" style="margin-top:8px">Algunas combinaciones vienen como envolvente (filas Max/Min). En esas filas las fuerzas no son estrictamente simultáneas: es el resultado normal del método de envolventes y queda del lado de la seguridad.</div>' : ''}
    <div class="hint" style="margin:8px 0">Por grupo (sección + función según la geometría): ① envolvente con el elemento y la combinación de cada valor (referencia) y ② filas críticas con las fuerzas que ocurren al tiempo, que son las que se usarán en el Anexo D.</div>
    ${Fz.grupos.map((g, i) => `<details class="fz-g" ${i === 0 ? 'open' : ''}><summary><b>${esc(g.sec)}</b> · ${esc(g.fun)} <span class="hint">· ${g.n} elemento${g.n > 1 ? 's' : ''} · Pmín ${fx(g.env.P.min?.P,2)} kN · |M3|máx ${fx(Math.max(Math.abs(g.env.M3.max?.M3 || 0), Math.abs(g.env.M3.min?.M3 || 0)),2)} kN·m</span></summary>
      <div class="hint">Elementos: ${esc(g.ids)}</div>
      <h4 class="sub">① Envolvente</h4>${tabla(['', ...Object.keys(FZ_U).map(k => `${k} [${FZ_U[k]}]`)], ['max','min'].map(m => [`<b>${m === 'max' ? 'Máx' : 'Mín'}</b>`,
        ...Object.keys(FZ_U).map(k => { const f = g.env[k][m]; return f ? `${fx(f[k],2)}<div class="ids">E${esc(f.F)} · ${esc(f.c)}</div>` : '—'; })]), 'fz-tb')}
      <h4 class="sub">② Filas críticas (fuerzas que actúan al mismo tiempo)</h4>${tabla(['Caso','Elemento · combinación', ...Object.keys(FZ_U)], critUnicos(g).map(({ f, k }) => [
        `<b>${k.map(x => CRIT_N[x]).join('<br/>')}</b>`, `${filaCrit(f)}<div class="ids">estación ${fx(f.st,2)} m</div>`,
        ...Object.keys(FZ_U).map(q => `<span class="${k.some(x => CRIT_K[x] === q) ? 'fz-hl' : ''}">${fx(f[q],2)}</span>`)]), 'fz-tb')}</details>`).join('')}</div>`;
}
function activarFuerzas(C, M){
  $$('[data-fres]').forEach(i => i.onchange = async () => {
    const res = new Set(M.fuerzas.res); i.checked ? res.add(i.dataset.fres) : res.delete(i.dataset.fres);
    if(!res.size){ i.checked = true; return toast('Deja al menos una combinación.'); }
    try{ toast('Recalculando las fuerzas…', 15000); M.fuerzas = AnexoC.fuerzas(await textoModelo(C), [...res]); guardarMemoria(); toast('Listo.'); paneAnexoC(); }
    catch(e){ err(e, 'No se pudo recalcular'); }
  });
}
function fuerzasPrintHTML(Fz, tb){
  return `<p>Fuerzas obtenidas del análisis en ${esc(String(Fz.n))} filas de resultados, condensadas por grupo de elementos (sección y función). Combinaciones de resistencia usadas: ${Fz.res.map(esc).join('; ')}.
    Para cada grupo se presenta la envolvente (valor máximo y mínimo de cada fuerza, con el elemento y la combinación donde ocurre) y las filas críticas con las fuerzas que actúan simultáneamente, que son las que se emplean en el diseño de los elementos.</p>
    ${Fz.grupos.map(g => `<h4>${esc(g.sec)} — ${esc(g.fun)} (${g.n} elemento${g.n > 1 ? 's' : ''})</h4>
      ${tb(['', ...Object.keys(FZ_U).map(k => `${k} [${FZ_U[k]}]`)], ['max','min'].map(m => [m === 'max' ? 'Máx' : 'Mín',
        ...Object.keys(FZ_U).map(k => { const f = g.env[k][m]; return f ? `${fx(f[k],2)}<br/><span style="font-size:7pt">E${esc(f.F)} · ${esc(f.c)}</span>` : '—'; })]), null, 'fz-p')}
      ${tb(['Caso','Elemento · combinación', ...Object.keys(FZ_U)], critUnicos(g).map(({ f, k }) => [k.map(x => CRIT_N[x]).join(' / '), filaCrit(f) + ` · x = ${fx(f.st,2)} m`, ...Object.keys(FZ_U).map(q => fx(f[q],2))]), null, 'fz-p')}`).join('')}`;
}

// ═══ C-8 Derivas (A.6) — pedido de Amo 29-oct: se revisan al subir el modelo, antes de diseñar; Amo escoge los nudos ═══
// Δ = √(U1² + U2²) de la envolvente sísmica sin reducir (A.6.3.1); deriva = Δ / h (estructura de un nivel, base empotrada) ≤ 1 % h (Tabla A.6.4-1)
function datosDer(C){ C.der = C.der || { nudos:'', casoX:'', casoY:'', h:'', res:null }; return C.der; }
function alturaDer(C){ const d = datosDer(C), an = S.m.anexos || {}; return parseFloat(d.h) > 0 ? parseFloat(d.h) : parseFloat(an.B?.h) > 0 ? parseFloat(an.B.h) : parseFloat(an.A?.viento?.Hr) || 0; }
// Derivas de varios pisos (concreto, 29-dic): piso por piso, todos los nudos, con los niveles del avalúo
function derivasConHTML(C, M){
  const d = datosDer(C), ro_ = esIng() ? '' : 'disabled', casos = M?.desp?.casos || [], K = S.m.anexos?.K || {};
  const defX = casos.find(c => c === (K.nomEX || '100% X 30% Y')) || '', defY = casos.find(c => c === (K.nomEY || '30% X 100% Y')) || '';
  const selC = (k, def) => casos.length ? `<select data-der="${k}" ${ro_}>${['', ...casos].map(c => `<option value="${esc(c)}" ${(d[k] || def) === c ? 'selected' : ''}>${c ? esc(c) : '— escoge —'}</option>`).join('')}</select>` : `<input data-der="${k}" value="${esc(d[k] || '')}" placeholder="${esc(def || 'envolvente')}" ${ro_}/>`;
  const r = d.res?.multi ? d.res : null, niv = (S.m.anexos?.CA?.niv || []).filter(v => parseFloat(v.z) > 0).sort((a, b) => parseFloat(b.z) - parseFloat(a.z));
  const tabDir = dir => { const x = r?.[dir]; if(!x) return '';
    return `<div class="tor-dir"><b>Sismo sentido ${dir}</b> <span class="hint">(caso ${esc(x.caso)})</span>
      ${tabla(['Piso', 'hpi [m]', 'Nudo que controla', 'ΔU1 [mm]', 'ΔU2 [mm]', 'Δ [mm]', 'Deriva Δ/hpi', '≤ 1 %'], x.pisos.map(p => [esc(p.n), fx(p.h,2),
        p.sinNudos ? '<span class="hint">sin nudos en esa cota</span>' : `${esc(p.j)}${p.jb ? ' − ' + esc(p.jb) : ' (base)'}${p.eje ? `<br/><small>${esc(p.eje)}</small>` : ''}<br/><small class="hint">${p.nJ} nudos revisados</small>`,
        fx(p.dU1 * 1000, 2), fx(p.dU2 * 1000, 2), fx(p.D * 1000, 2), fx(p.der * 100, 3) + ' %', p.der <= 0.01 ? pill('ok', 'Cumple') : pill('no', 'No cumple')]))}</div>`; };
  const sug = r?.ok && !r.cumple && typeof bulbHTML === 'function' ? bulbHTML({ tit:'deriva', por:`La deriva máxima es ${fx(r.max * 100, 2)} % de la altura del piso y el límite es 1 %: la estructura es muy flexible lateralmente.`,
    ops:[{ t:'Aumentar la sección de las columnas del piso que no cumple (sobre todo en el sentido que falla) y volver a correr el modelo.' }, { t:'Aumentar la altura de las vigas de ese sentido: el pórtico gana rigidez lateral.' }, { t:'Agregar muros estructurales o pórticos en el sentido que no cumple.' }, { t:'Confirmar que el caso usado sea la envolvente de las fuerzas sísmicas sin dividir por R.' }] }) : '';
  return `<div class="card"><div class="ct"><span>C-8 Derivas por piso (A.6)</span>${r?.ok ? (r.cumple ? pill('ok', `Cumple · máx ${fx(r.max * 100, 2)} %`) : pill('no', `No cumple · máx ${fx(r.max * 100, 2)} %`)) : pill('pend', 'Sin revisar')}</div>
    <p class="hint" style="margin-bottom:8px">Revísalas antes de diseñar: si no cumplen, hay que cambiar el modelo. En cada piso la app toma todos los nudos del nivel, busca el nudo de la misma planta en el nivel de abajo y calcula Δ = √(ΔU1² + ΔU2²) con la envolvente sísmica <b>sin dividir por R</b>; la deriva Δ/hpi no puede pasar del 1 % (Tabla A.6.4-1). Se muestra el nudo que controla en cada piso.</p>
    <div class="hint" style="margin-bottom:6px">Niveles (del Anexo A): ${niv.length ? niv.map(v => `${esc(v.n)} +${fx(parseFloat(v.z),2)} m`).join(' · ') : 'sin niveles en el avalúo; se toman las cotas del modelo con 3 o más nudos, separadas 2 m o más'}.</div>
    <div class="fg g4"><div class="f span2"><label>Caso para el sentido X</label>${selC('casoX', defX)}</div><div class="f span2"><label>Caso para el sentido Y</label>${selC('casoY', defY)}</div></div>
    ${!casos.length ? `<div class="note amber"><b>El archivo del modelo no trae desplazamientos.</b> Al exportar marca también <b>Analysis Results → Joint Output → Displacements</b> con las envolventes de sismo, y usa «Reemplazar» arriba.</div>` : ''}
    ${esIng() ? '<button class="btn sm pri" type="button" id="derCalc" style="margin-top:8px">⚙ Revisar derivas</button>' : ''}
    ${r?.ok ? `<div class="tor-res">${tabDir('X')}${tabDir('Y')}</div>
      <div class="wtot" style="${r.cumple ? '' : 'background:#b91c1c'}"><span>Deriva máxima${sug}</span><span>${fx(r.max * 100, 3)} % ${r.cumple ? '≤' : '>'} 1.00 % — ${r.cumple ? 'CUMPLE' : 'NO CUMPLE'}</span></div>
      <div class="hint">Calculado el ${esc(new Date(r.fecha).toLocaleString('es-CO', { dateStyle:'medium', timeStyle:'short' }))}${r.archivo !== C.archivo?.fecha ? ' · <b>el modelo cambió después: vuelve a revisar</b>' : ''}</div>` : ''}
    ${d.res?.error ? `<div class="note amber" style="margin-top:8px">${esc(d.res.error)}</div>` : ''}</div>`;
}
function activarDerivasCon(C, M){
  const d = datosDer(C), K = S.m.anexos?.K || {};
  $$('[data-der]').forEach(i => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => { d[i.dataset.der] = i.value; guardarMemoria(); }));
  const b = $('#derCalc'); if(!b) return;
  b.onclick = async () => {
    const casos = M?.desp?.casos || [];
    const cX = d.casoX || casos.find(c => c === (K.nomEX || '100% X 30% Y')), cY = d.casoY || casos.find(c => c === (K.nomEY || '30% X 100% Y'));
    if(!cX || !cY) return toast('Escoge el caso de cada sentido.', 3500);
    try{
      toast('Calculando derivas por piso…', 15000);
      const txt = await textoModelo(C), niv = (S.m.anexos?.CA?.niv || []).map(v => ({ n:v.n, z:v.z }));
      const R = AnexoC.derivasPisos(txt, niv, { X:cX, Y:cY }); if(R.error) throw new Error(R.error);
      let G = null; try{ G = AnexoC.ejesDe(AnexoC.leer(txt)); }catch(e){}
      for(const k of ['X', 'Y']) for(const p of R[k].pisos) if(G && p.j && R.J[p.j]) p.eje = AnexoC.ubicar(G, R.J[p.j]);
      d.casoX = R.X.caso; d.casoY = R.Y.caso;
      d.res = { ok:true, multi:true, X:R.X, Y:R.Y, max:R.max, cumple:R.max <= 0.01, fecha:new Date().toISOString(), archivo:C.archivo?.fecha };
      guardarMemoria(); toast(R.max <= 0.01 ? 'Derivas revisadas: cumplen en todos los pisos.' : 'Las derivas NO cumplen en algún piso.', 4000); paneAnexoC();
    }catch(e){ d.res = { error:e.message }; guardarMemoria(); paneAnexoC(); }
  };
}
function derivasCardHTML(C, M){
  if(S.m.tipo === 'concreto') return derivasConHTML(C, M);
  const d = datosDer(C), ro_ = esIng() ? '' : 'disabled', casos = M?.desp?.casos || [], K = S.m.anexos?.K || {};
  const defX = casos.find(c => c === (K.nomEX || '100% X 30% Y')) || '', defY = casos.find(c => c === (K.nomEY || '30% X 100% Y')) || '';
  const selC = (k, def) => casos.length ? `<select data-der="${k}" ${ro_}>${['', ...casos].map(c => `<option value="${esc(c)}" ${(d[k] || def) === c ? 'selected' : ''}>${c ? esc(c) : '— escoge —'}</option>`).join('')}</select>` : `<input data-der="${k}" value="${esc(d[k] || '')}" placeholder="${esc(def || 'envolvente')}" ${ro_}/>`;
  const r = d.res, hA = alturaDer(C);
  const tabDir = dir => { const x = r?.[dir]; if(!x) return '';
    return `<div class="tor-dir"><b>Sismo sentido ${dir}</b> <span class="hint">(caso ${esc(x.caso)})</span>
      ${tabla(['Nudo', 'U1 [mm]', 'U2 [mm]', 'Δ = √(U1²+U2²) [mm]', 'Deriva Δ/h', '≤ 1 %'], x.n.map(n => [esc(n.j) + (n.eje ? `<br/><small>${esc(n.eje)}</small>` : ''), fx(n.U1 * 1000, 2), fx(n.U2 * 1000, 2), fx(n.D * 1000, 2), fx(n.der * 100, 3) + ' %', n.der <= 0.01 ? pill('ok', 'Cumple') : pill('no', 'No cumple')]))}</div>`; };
  const sug = r?.ok && !r.cumple && typeof bulbHTML === 'function' ? bulbHTML({ tit:'deriva', por:`La deriva máxima es ${fx(r.max * 100, 2)} % de h y el límite es 1 %: la estructura es muy flexible lateralmente.`,
    ops:[{ t:'Subir la sección de las columnas (más inercia en el sentido que no cumple) y volver a correr el modelo.' }, { t:'Agregar arriostramientos (diagonales) en los pórticos del sentido que no cumple.' }, { t:'Revisar la conexión columna–placa base: si en el modelo está articulada y en realidad es empotrada, el desplazamiento baja.' }, { t:'Confirmar que el caso usado sea la envolvente de las fuerzas sísmicas sin dividir por R y que h sea la altura correcta.' }] }) : '';
  return `<div class="card"><div class="ct"><span>C-8 Derivas (A.6)</span>${r?.ok ? (r.cumple ? pill('ok', `Cumple · máx ${fx(r.max * 100, 2)} %`) : pill('no', `No cumple · máx ${fx(r.max * 100, 2)} %`)) : pill('pend', 'Sin revisar')}</div>
    <p class="hint" style="margin-bottom:8px">Revísalas antes de diseñar los elementos: si no cumplen, hay que cambiar el modelo. Se usan los desplazamientos de la envolvente sísmica <b>sin dividir por R</b>; para una estructura de un nivel la deriva es Δ/h y el límite es 1 % de h (Tabla A.6.4-1).</p>
    <div class="fg g4">
      <div class="f span2"><label>Nudos a revisar (nivel superior)</label><input data-der="nudos" value="${esc(d.nudos || '')}" placeholder="Ej.: 18, 23, 7, 12" ${ro_}/><div class="hint">Separados por coma. Los de las esquinas y los más alejados.</div></div>
      <div class="f"><label>Altura h [m]</label><input data-der="h" inputmode="decimal" value="${esc(d.h || '')}" placeholder="${hA ? fx(hA, 2) : 'h'}" ${ro_}/><div class="hint">Vacío = altura del Anexo B / A</div></div></div>
    <div class="fg g4"><div class="f span2"><label>Caso para el sentido X</label>${selC('casoX', defX)}</div><div class="f span2"><label>Caso para el sentido Y</label>${selC('casoY', defY)}</div></div>
    ${!casos.length ? `<div class="note amber"><b>El archivo del modelo no trae desplazamientos.</b> Al exportar marca también <b>Analysis Results → Joint Output → Displacements</b> con las envolventes de sismo, y usa «Reemplazar» arriba.
      <details style="margin-top:6px"><summary><b>O pega aquí la tabla «Joint Displacements» copiada desde el software</b></summary><textarea id="derPega" rows="4" style="width:100%;margin-top:6px" placeholder="Joint	OutputCase	CaseType	U1	U2	U3 …" ${ro_}></textarea></details></div>` : ''}
    ${esIng() ? '<button class="btn sm pri" type="button" id="derCalc" style="margin-top:8px">⚙ Revisar derivas</button>' : ''}
    ${r?.ok ? `<div class="tor-res">${tabDir('X')}${tabDir('Y')}</div>
      <div class="wtot" style="${r.cumple ? '' : 'background:#b91c1c'}"><span>Deriva máxima (h = ${fx(r.h, 2)} m)${sug}</span><span>${fx(r.max * 100, 3)} % ${r.cumple ? '≤' : '>'} 1.00 % — ${r.cumple ? 'CUMPLE' : 'NO CUMPLE'}</span></div>
      <div class="hint">Calculado el ${esc(new Date(r.fecha).toLocaleString('es-CO', { dateStyle:'medium', timeStyle:'short' }))}${r.archivo !== C.archivo?.fecha ? ' · <b>el modelo cambió después: vuelve a revisar</b>' : ''}</div>` : ''}
    ${r?.error ? `<div class="note amber" style="margin-top:8px">${esc(r.error)}</div>` : ''}</div>`;
}
function activarDerivas(C, M){
  if(!esIng()) return;
  if(S.m.tipo === 'concreto') return activarDerivasCon(C, M);
  const d = datosDer(C), K = S.m.anexos?.K || {};
  $$('[data-der]').forEach(i => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => { d[i.dataset.der] = i.value; guardarMemoria(); }));
  const b = $('#derCalc'); if(!b) return;
  b.onclick = async () => {
    const nudos = String(d.nudos || '').split(/[,;\s]+/).filter(Boolean), h = alturaDer(C);
    const casos = M?.desp?.casos || [];
    const cX = d.casoX || casos.find(c => c === (K.nomEX || '100% X 30% Y')), cY = d.casoY || casos.find(c => c === (K.nomEY || '30% X 100% Y'));
    if(!nudos.length) return toast('Escribe los nudos a revisar, separados por coma.', 3500);
    if(!(h > 0)) return toast('Falta la altura h.', 3500);
    if(!cX || !cY) return toast('Escoge el caso de cada sentido.', 3500);
    try{
      toast('Leyendo desplazamientos…', 15000);
      const pega = $('#derPega')?.value.trim(), txt = pega || await textoModelo(C), D = AnexoC.desplazamientos(txt);
      let ejeJ = () => ''; if(!pega) try{ const TT = AnexoC.leer(txt), G = AnexoC.ejesDe(TT), JJ = {};
        for(const r of TT['JOINT COORDINATES'] || []) JJ[r.Joint] = [+r.GlobalX || 0, +r.GlobalY || 0, +r.GlobalZ || 0];
        if(G) ejeJ = j => JJ[j] ? AnexoC.ubicar(G, JJ[j]) : ''; }catch(e){ console.warn(e); }
      if(!D.n) throw new Error('No se encontraron desplazamientos en el archivo ni en la tabla pegada.');
      const nor = t => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
      const dir = c0 => { const caso = D.casos.find(c => nor(c) === nor(c0)); if(!caso) throw new Error(`No encuentro el caso «${c0}». Casos en los datos: ${D.casos.join(' · ')}.`);
        const n = nudos.map(j => ({ j, ...(D.mapa[`${j}|${caso}`] || {}) })), falt = n.filter(x => x.U1 === undefined).map(x => x.j);
        if(falt.length) throw new Error(`No hay desplazamientos del nudo ${falt.join(', ')} en el caso ${caso}.`);
        n.forEach(x => { x.D = Math.hypot(x.U1, x.U2); x.der = x.D / h; x.eje = ejeJ(x.j); }); return { caso, n, max:Math.max(...n.map(x => x.der)) }; };
      const X = dir(cX), Y = dir(cY), max = Math.max(X.max, Y.max);
      d.casoX = X.caso; d.casoY = Y.caso;
      d.res = { ok:true, X, Y, h, max, cumple:max <= 0.01, fecha:new Date().toISOString(), archivo:C.archivo?.fecha };
      guardarMemoria(); toast(max <= 0.01 ? 'Derivas revisadas: cumplen.' : 'Las derivas NO cumplen.', 4000); paneAnexoC();
    }catch(e){ d.res = { error:e.message }; guardarMemoria(); paneAnexoC(); }
  };
}
// Para el PDF del Anexo C
function derivasPrintHTML(C, L, tb){
  const r = C.der?.res; if(!r?.ok) return '';
  if(r.multi){ const filas = ['X', 'Y'].flatMap(dir => r[dir].pisos.map(p => [dir, esc(p.n), fx(p.h,2), p.sinNudos ? '—' : esc(p.j) + (p.jb ? ' − ' + esc(p.jb) : ' (base)') + (p.eje ? ` (${esc(p.eje)})` : ''),
      fx(p.dU1 * 1000, 2), fx(p.dU2 * 1000, 2), fx(p.D * 1000, 2), fx(p.der * 100, 3) + ' %', p.der <= 0.01 ? 'Cumple' : '<b>No cumple</b>']));
    return `<section class="ax-cont"><h3>${L}-8 Derivas por piso (NSR-10 A.6)</h3><p>Desplazamientos de la envolvente de las fuerzas sísmicas sin dividir por R (casos ${esc(r.X.caso)} y ${esc(r.Y.caso)}). En cada piso se revisan todos los nudos del nivel con el nudo de la misma planta en el nivel de abajo: Δ = √(ΔU1² + ΔU2²) (A.6.3.1) y la deriva Δ/hpi no puede pasar del 1.0 % (Tabla A.6.4-1). Se presenta el nudo que controla en cada piso.</p>
      ${tb(['Sentido','Piso','hpi [m]','Nudos','ΔU1 [mm]','ΔU2 [mm]','Δ [mm]','Deriva','≤ 1 %'], filas)}
      <div class="ax-box">Deriva máxima = ${fx(r.max * 100, 3)} % — ${r.cumple ? 'CUMPLE' : 'NO CUMPLE'}</div></section>`; }
  const filas = ['X', 'Y'].flatMap(dir => r[dir].n.map(n => [dir, esc(r[dir].caso), esc(n.j) + (n.eje ? ` (${esc(n.eje)})` : ''), fx(n.U1 * 1000, 2), fx(n.U2 * 1000, 2), fx(n.D * 1000, 2), fx(n.der * 100, 3) + ' %', n.der <= 0.01 ? 'Cumple' : '<b>No cumple</b>']));
  return `<section class="ax-cont"><h3>${L}-8 Derivas (NSR-10 A.6)</h3><p>Desplazamientos de la envolvente de las fuerzas sísmicas sin dividir por R. Para una estructura de un nivel la deriva es Δ/h, con Δ = √(U1² + U2²) (A.6.3.1) y h = ${fx(r.h, 2)} m; el límite es 1.0 % de h (Tabla A.6.4-1).</p>
    ${tb(['Sentido','Caso','Nudo','U1 [mm]','U2 [mm]','Δ [mm]','Deriva','≤ 1 %'], filas)}
    <div class="ax-box">Deriva máxima = ${fx(r.max * 100, 3)} % — ${r.cumple ? 'CUMPLE' : 'NO CUMPLE'}</div></section>`;
}
