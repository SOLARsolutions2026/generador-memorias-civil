/* ═══ Anexo D (concreto) — pestaña Columnas (29-dic; maqueta aprobada por Amo) — usa calc/columnasC.js ═══
   anexos.DC.cols = [{ id, nom CL-n, key, ubic «Ejes 2 y B», piso, z0, z1, forma rect|circ, b, h, D, bM, hM, DM (del modelo), fc, sec, ang, lu, H, frames,
   barE, barI, nb, nh, n, est, conf est|esp, ramasB, ramasH, sLo, sC, s0, k, pDelta, filas[], res }] */
'use strict';
let selCol = null;
const NIV_SIS_CL = { '':0, DMI:1, DMO:2, DES:3 };
// sistema más exigente de los dos sentidos (una columna trabaja en los dos)
function sisCol(){
  const K = S.m.anexos?.K, B = S.m.anexos?.B; if(!K || B?.aplica === false) return '';
  const a = VigasC.sisDe(K.sisR), b = K.dosSis ? VigasC.sisDe(K.sisY || K.sisR) : a;
  return NIV_SIS_CL[a] >= NIV_SIS_CL[b] ? a : b;
}
const datosCol = (X, c) => ({ forma:c.forma, b:c.b, h:c.h, D:c.D, rec:X.rec, fc:c.fc || X.fc, fy:X.fy, barE:c.barE, barI:c.barI, nb:c.nb, nh:c.nh, n:c.n,
  est:c.est || X.est, conf:c.conf, ramasB:c.ramasB, ramasH:c.ramasH, sLo:c.sLo, sC:c.sC, s0:c.s0, lu:c.lu, k:c.k, pDelta:c.pDelta, amp:ampPisoCol(X, c) });
// ΣPu por combinación y ΣPc de las columnas del mismo piso, para δs (C.10.10.7)
function ampPisoCol(X, c){
  const L = (X.cols || []).filter(q => q.piso === c.piso && (q.filas || []).length); if(!L.length) return null;
  const sumPu = {}; let sB = 0, sH = 0;
  for(const q of L){ const m = {}; for(const f of q.filas) m[f.c] = Math.max(m[f.c] ?? 0, f.P);
    for(const [k, v] of Object.entries(m)) sumPu[k] = (sumPu[k] || 0) + Math.max(0, v);
    const pc = ColumnasC.pcCol({ forma:q.forma, b:q.b, h:q.h, D:q.D, fc:q.fc || X.fc, lu:q.lu, k:q.k }); if(pc){ sB += pc.b; sH += pc.h; } }
  return { sumPu, sumPcB:sB, sumPcH:sH, nCol:L.length };
}
function calcCol(X, c){
  const R = ColumnasC.disenar(datosCol(X, c), c.filas || [], sisCol());
  c.res = R.ok ? { ok:true, ratio:R.ratio, cumple:R.cumple, malos:R.malos } : { ok:false, error:R.err };
  return R;
}
function estadoColumnas(){
  const L = S.m.anexos?.DC?.cols || []; if(!L.length) return null;
  return L.every(c => c.res?.ok && c.res.cumple);
}

async function crearCols(){
  const X = datosDC(), C = S.m.anexos?.C;
  if(!C?.archivo) return toast('Primero suba el modelo en el Anexo C.', 4500);
  let t; try{ toast('Leyendo las columnas del modelo…', 15000); t = await textoModelo(C); }catch(e){ return err(e); }
  const niveles = (S.m.anexos?.CA?.niv || []).map(v => ({ n:v.n, z:v.z }));
  const R = ColumnasC.leerColumnas(t, { niveles, res:C.modelo?.fuerzas?.res });
  if(!R.hayFuerzas) return toast('El archivo del modelo no trae las fuerzas en los elementos (Element Forces - Frames).', 6000);
  if(!R.cols.length) return toast(R.otras ? 'Las columnas del modelo no tienen sección rectangular ni circular de concreto.' : 'No encontré columnas en el modelo.', 6000);
  X.cols = X.cols || [];
  let nuevas = 0, act = 0, n = X.cols.reduce((m, c) => Math.max(m, +(String(c.nom).match(/\d+$/)?.[0] || 0)), 0);
  for(const w of R.cols){
    let c = X.cols.find(q => q.key === w.key);
    if(c){ act++;
      for(const k of ['b', 'h', 'D']) if(String(c[k]) === String(c[k + 'M'])) c[k] = w[k];
      Object.assign(c, { ubic:w.ubic, piso:w.piso, z0:w.z0, z1:w.z1, sec:w.sec, ang:w.ang, H:w.H, lu:c.luMan ? c.lu : w.lu, frames:w.frames, filas:w.filas, fc:w.fc, bM:w.b, hM:w.h, DM:w.D });
    } else { nuevas++;
      c = { id:'c' + Date.now().toString(36) + (++n), nom:`CL-${n}`, key:w.key, ubic:w.ubic, piso:w.piso, z0:w.z0, z1:w.z1, forma:w.forma, b:w.b, h:w.h, D:w.D, bM:w.b, hM:w.h, DM:w.D,
        fc:w.fc, sec:w.sec, ang:w.ang, H:w.H, lu:w.lu, frames:w.frames, filas:w.filas, barE:'#5', barI:'#5', nb:3, nh:3, n:8, est:X.est, conf:'est', ramasB:2, ramasH:2, sLo:'', sC:'', s0:'', k:1, pDelta:false };
      const P = ColumnasC.proponer(datosCol(X, c), c.filas, sisCol()); if(P) Object.assign(c, P);
      X.cols.push(c); }
    calcCol(X, c);
  }
  const keys = new Set(R.cols.map(w => w.key)), sobran = X.cols.filter(c => !keys.has(c.key)).length;
  X.archivoCol = C.archivo.fecha;
  X.cols.sort((a, b) => (b.z0 ?? 0) - (a.z0 ?? 0) || String(a.ubic).localeCompare(String(b.ubic), 'es', { numeric:true }));
  if(!selCol || !X.cols.some(c => c.id === selCol)) selCol = X.cols[0]?.id;
  guardarMemoria(); paneAnexoD();
  toast(`Listo: ${nuevas} columnas nuevas${act ? `, ${act} actualizadas con las fuerzas del modelo` : ''}${sobran ? `. ${sobran} ya no están en el modelo (revíselas)` : ''}.`, 6000);
}

// ─── Dibujos ───
function svgSecCol(c, R){
  const W = 170, m = 12, circ = c.forma === 'circ', bb = circ ? +c.D : +c.b, hh = circ ? +c.D : +c.h;
  if(!(bb > 0 && hh > 0) || !R?.ok) return '';
  const k = (W - 2 * m) / Math.max(bb, hh), X = x => m + x * k, Y = y => m + (hh - y) * k, rec = R.B.de ? +datosDC().rec : 40;
  let g = circ ? `<circle cx="${X(bb / 2)}" cy="${Y(hh / 2)}" r="${bb / 2 * k}" class="cs-c"/>` : `<rect x="${X(0)}" y="${Y(hh)}" width="${bb * k}" height="${hh * k}" class="cs-c"/>`;
  const e = rec + R.B.de / 2;
  if(circ) g += `<circle cx="${X(bb / 2)}" cy="${Y(hh / 2)}" r="${(bb / 2 - e) * k}" class="cs-e"/>`;
  else { g += `<rect x="${X(e)}" y="${Y(hh - e)}" width="${(bb - 2 * e) * k}" height="${(hh - 2 * e) * k}" class="cs-e"/>`;
    // ramas interiores (estribos o flejes): líneas punteadas
    const rB = Math.max(2, +c.ramasB || 2), rH = Math.max(2, +c.ramasH || 2);
    for(let i = 1; i < rH - 1; i++){ const x = e + (bb - 2 * e) * i / (rH - 1); g += `<line x1="${X(x)}" y1="${Y(e)}" x2="${X(x)}" y2="${Y(hh - e)}" class="cs-e d"/>`; }
    for(let j = 1; j < rB - 1; j++){ const y = e + (hh - 2 * e) * j / (rB - 1); g += `<line x1="${X(e)}" y1="${Y(y)}" x2="${X(bb - e)}" y2="${Y(y)}" class="cs-e d"/>`; } }
  for(const r of R.B.bars) g += `<circle cx="${X(r.x)}" cy="${Y(r.y)}" r="${Math.max(2.2, r.db / 2 * k)}" class="${r.esq ? 'cs-be' : 'cs-bi'}"/>`;
  g += `<text x="${W / 2}" y="${W + 2}" text-anchor="middle" class="vc-tx">${circ ? `Ø ${bb}` : `b = ${bb} (x) · h = ${hh} (y)`} mm</text>`;
  return `<svg viewBox="0 0 ${W} ${W + 8}" class="cs-svg" role="img" aria-label="Sección de la columna">${g}</svg>`;
}
function svgPMCol(c, R){
  if(!R?.ok) return '';
  const W = 340, H = 190, x0 = 40, y0 = 160, dgs = R.circ ? [R.dgB] : [R.dgB, R.dgH];
  const Mx = Math.max(1, ...dgs.flatMap(d => d.pts.map(p => p.phiMn)), ...R.R.map(f => Math.max(Math.abs(f.Mb), Math.abs(f.Mh), R.circ ? Math.hypot(f.Mb, f.Mh) : 0))) * 1.1;
  const Pmx = Math.max(...dgs.map(d => d.phiPnMax), ...R.R.map(f => f.P)) * 1.08, Pmn = Math.min(...dgs.map(d => d.phiTn), ...R.R.map(f => f.P));
  const sx = M => x0 + M / Mx * (W - x0 - 10), sy = P => y0 - (P - 0) / (Pmx - Math.min(0, Pmn)) * (y0 - 12) * (Pmx / (Pmx)) ;
  const kY = (y0 - 12) / (Pmx - Math.min(0, Pmn)), Y = P => 12 + (Pmx - P) * kY;
  let g = `<line x1="${x0}" y1="8" x2="${x0}" y2="${H - 8}" class="pm-ax"/><line x1="${x0}" y1="${Y(0)}" x2="${W - 6}" y2="${Y(0)}" class="pm-ax"/>`;
  const col = ['#7F77DD', '#1D9E75'];
  dgs.forEach((d, i) => { const pts = d.pts.filter(p => p.phiMn >= 0).map(p => `${sx(p.phiMn).toFixed(1)},${Y(Math.min(p.phiPn, d.phiPnMax)).toFixed(1)}`);
    g += `<polyline points="${x0},${Y(d.phiPnMax).toFixed(1)} ${pts.join(' ')} ${x0},${Y(d.phiTn).toFixed(1)}" fill="none" stroke="${col[i]}" stroke-width="1.5" ${i ? 'stroke-dasharray="4 2"' : ''}/>`; });
  for(const f of R.R){ const on = f === R.gob;
    if(R.circ) g += `<circle cx="${sx(Math.hypot(f.Mb, f.Mh))}" cy="${Y(f.P)}" r="${on ? 4.5 : 2.5}" class="pm-pt${on ? ' on' : ''}"/>`;
    else { g += `<circle cx="${sx(Math.abs(f.Mb))}" cy="${Y(f.P)}" r="${on ? 4.5 : 2.3}" fill="${col[0]}" class="pm-pt${on ? ' on' : ''}"/><circle cx="${sx(Math.abs(f.Mh))}" cy="${Y(f.P)}" r="${on ? 4.5 : 2.3}" fill="${col[1]}" class="pm-pt${on ? ' on' : ''}"/>`; } }
  g += `<text x="${x0 + 4}" y="14" class="vc-tx">φPn (kN)</text><text x="${W - 8}" y="${Y(0) - 4}" text-anchor="end" class="vc-tx">φMn (kN·m)</text>
    <text x="${x0 + 4}" y="${H - 4}" class="vc-tx">${R.circ ? 'momento resultante' : '<tspan fill="#534AB7">— b</tspan> <tspan fill="#0F6E56">- - h</tspan>'} · grande = controla</text>`;
  void sy;
  return `<svg viewBox="0 0 ${W} ${H}" class="pm-svg" role="img" aria-label="Diagrama de interacción con las cargas del modelo">${g}</svg>`;
}

// ─── Pantalla ───
function paneColumnasC(pre = ''){
  const X = datosDC(), C = S.m.anexos?.C, ro = esIng() ? '' : 'disabled'; X.cols = X.cols || [];
  let aviso = '';
  if(!C?.archivo) aviso = `<div class="note amber">Primero suba el modelo en el Anexo C: de ahí salen las columnas, su altura libre y sus fuerzas. <button type="button" class="btn sm" id="vcIrC">→ Ir al Anexo C</button></div>`;
  else if(X.cols.length && X.archivoCol !== C.archivo.fecha) aviso = `<div class="note amber">El modelo del Anexo C cambió después de leer las columnas. Toque «Actualizar desde el modelo» (el armado escrito se conserva).</div>`;
  const gen = `<div class="card"><div class="ct">Datos de las columnas del proyecto</div>
    <p class="hint">Usan el recubrimiento (${esc(X.rec)} mm), f'c, fy y el estribo de los datos de las vigas (pestaña «Vigas de entrepiso»). Sistema: ${sisCol() || 'sin requisitos sísmicos'}.</p>
    ${esIng() && C?.archivo ? `<div class="nav-btns" style="margin-top:6px"><button type="button" class="btn sm pri" id="clCrear">${X.cols.length ? '🔄 Actualizar desde el modelo' : 'Crear las columnas desde el modelo'}</button>
      ${X.cols.length ? '<button type="button" class="btn sm" id="clPropTodas">Proponer armado en todas</button>' : ''}</div>` : ''}</div>`;
  if(!X.cols.length){ pane(pre + aviso + gen + '<p class="hint">Aún no hay columnas.</p>'); activarTabsD(); activarCol(X); return; }
  if(!selCol || !X.cols.some(c => c.id === selCol)) selCol = X.cols[0].id;
  pane(pre + aviso + gen + `<div class="d-grid"><div class="d-lista" id="clLista">${listaCol(X)}</div><div id="clEd"></div></div>`);
  activarTabsD(); pintarEdCol(X); activarCol(X);
}
function listaCol(X){
  let h = '', p = null;
  for(const c of X.cols){
    if(c.piso !== p){ p = c.piso; h += `<div class="vc-niv">${esc(p)}</div>`; }
    h += `<button type="button" class="d-el ${c.id === selCol ? 'on' : ''}" data-selcl="${c.id}"><span><b>${esc(c.nom)}</b> ${esc(c.ubic)}<small>${c.forma === 'circ' ? `Ø ${esc(c.D)}` : `${esc(c.b)}×${esc(c.h)}`} mm · lu ${fx(+c.lu, 2)} m</small></span>${pillRes(c.res)}</button>`;
  }
  return h;
}
function pintarEdCol(X){
  const c = X.cols.find(q => q.id === selCol), box = $('#clEd'); if(!c || !box) return;
  const ro = esIng() ? '' : 'disabled', R = calcCol(X, c), sis = sisCol(), circ = c.forma === 'circ';
  const sel = (k, ops, v) => `<select data-clv="${k}" ${ro}>${ops.map(([a, t]) => `<option value="${a}" ${String(v) === a ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const barOps = Object.keys(ColumnasC.BAR).map(k => [k, k]);
  const difSec = circ ? (c.DM != null && String(c.D) !== String(c.DM)) : String(c.b) !== String(c.bM) || String(c.h) !== String(c.hM);
  let h = `<div class="card"><div class="vc-hd"><div class="ct" style="margin:0">${esc(c.nom)} · ${esc(c.ubic)} · ${esc(c.piso)}</div>
      <span class="hint">${sis ? `Pórtico ${sis}` : 'Sin requisitos sísmicos'} · f'c ${esc(c.fc || X.fc)} · fy ${esc(X.fy)} · rec. ${esc(X.rec)} mm</span></div>
    <div class="fg g4" style="margin-top:8px">
      <div class="f"><label>Nombre</label><input data-clv="nom" value="${esc(c.nom)}" ${ro}/></div>
      <div class="f"><label>Forma</label>${sel('forma', [['rect', 'Rectangular o cuadrada'], ['circ', 'Circular']], c.forma)}</div>
      ${circ ? `<div class="f"><label>Diámetro D (mm)</label><input data-clv="D" inputmode="decimal" value="${esc(c.D ?? '')}" ${ro}/>${difSec ? `<div class="hint amber-t">El modelo tiene Ø ${esc(c.DM)}</div>` : ''}</div>
        <div class="f"><label>Número de barras</label><input data-clv="n" inputmode="numeric" value="${esc(c.n)}" ${ro}/></div>
        <div class="f"><label>Barra</label>${sel('barI', barOps, c.barI)}</div>
        <div class="f"><label>Confinamiento</label>${sel('conf', [['est', 'Aros (estribos)'], ['esp', 'Espiral']], c.conf)}</div>`
      : `<div class="f"><label>b, a lo largo de x (mm)</label><input data-clv="b" inputmode="decimal" value="${esc(c.b)}" ${ro}/>${difSec ? `<div class="hint amber-t">El modelo tiene ${esc(c.bM)}×${esc(c.hM)}</div>` : ''}</div>
        <div class="f"><label>h, a lo largo de y (mm)</label><input data-clv="h" inputmode="decimal" value="${esc(c.h)}" ${ro}/></div>
        <div class="f"><label>Barras de esquina</label>${sel('barE', barOps, c.barE)}</div>
        <div class="f"><label>Barras intermedias</label>${sel('barI', barOps, c.barI)}</div>
        <div class="f"><label>Barras por cara paralela a b / a h</label><div style="display:flex;gap:6px"><input data-clv="nb" inputmode="numeric" value="${esc(c.nb)}" style="width:60px" ${ro} aria-label="Barras por cara paralela a b"/><input data-clv="nh" inputmode="numeric" value="${esc(c.nh)}" style="width:60px" ${ro} aria-label="Barras por cara paralela a h"/></div><div class="hint">Incluyen las esquinas</div></div>`}
      <div class="f"><label>Estribo${circ ? '' : ' · ramas ∥ b / ∥ h'}</label><div style="display:flex;gap:6px">${sel('est', [['#3', '#3'], ['#4', '#4']], c.est || X.est)}
        ${circ ? '' : `<input data-clv="ramasB" inputmode="numeric" value="${esc(c.ramasB)}" style="width:52px" ${ro} aria-label="Ramas paralelas a b"/><input data-clv="ramasH" inputmode="numeric" value="${esc(c.ramasH)}" style="width:52px" ${ro} aria-label="Ramas paralelas a h"/>`}</div></div>
      <div class="f"><label>Altura libre lu (m)</label><input data-clv="lu" inputmode="decimal" value="${esc(c.lu)}" ${ro}/><div class="hint">Del modelo: ${fx(+c.H, 2)} m menos la viga</div></div>
      <div class="f"><label>k (longitud efectiva)</label><input data-clv="k" inputmode="decimal" value="${esc(c.k)}" ${ro}/><label class="chk" style="margin-top:4px"><input type="checkbox" data-clc="pDelta" ${c.pDelta ? 'checked' : ''} ${ro}/> El modelo incluye P-Δ</label></div>
      <div class="f" style="align-self:end">${esIng() ? `<button type="button" class="btn sm" id="clProp">Proponer armado</button> <button type="button" class="btn sm danger" id="clDel">Eliminar</button>` : ''}</div>
    </div>
    ${R.ok ? `<div class="cl-figs">${svgSecCol(c, R)}${svgPMCol(c, R)}</div>` : `<div class="note red">${esc(R.err)}</div>`}
    <p class="hint">Elementos del modelo: ${esc(c.frames || '')} · sección ${esc(c.sec || '')}${c.ang ? ` · girada ${esc(c.ang)}°` : ''}</p></div>`;
  if(!R.ok){ box.innerHTML = h; activarEdCol(X, c); return; }
  const fmtv = (q, v) => v == null || !isFinite(v) ? '—' : q.fmt === 0 ? fx(v, 0) : q.fmt === 4 ? fx(v, 4) : q.fmt === 1 ? fx(v, 1) : fx(v, 2);
  const top = [...R.R].sort((a, b) => b.r - a.r).slice(0, 6);
  const malF = R.chk.filter(q => q.g === 'flex' && !q.ok);
  h += `<div class="card"><div class="ct">Flexocompresión · combinaciones que controlan</div><div class="tw"><table class="t">
    <thead><tr><th>Combinación</th><th>Extremo</th><th class="n">Pu (kN)</th><th class="n">Mub (kN·m)</th><th class="n">Muh (kN·m)</th>${R.amp ? '<th class="n">δ b / h</th>' : ''}<th>Método</th><th>Relación</th></tr></thead>
    <tbody>${top.map(f => `<tr${f === R.gob ? ' class="cl-gob"' : ''}><td>${esc(f.c)}</td><td>${esc(f.pos)}</td><td class="n">${fx(f.P, 1)}</td><td class="n">${fx(Math.abs(f.Mb), 1)}</td><td class="n">${fx(Math.abs(f.Mh), 1)}</td>${R.amp ? `<td class="n">${fx(f.dB, 2)} / ${fx(f.dH, 2)}</td>` : ''}<td>${esc(f.met)}</td>
      <td>${okPVC(f.r <= 1, f.r)}${f === R.gob && f.r > 1 && esIng() ? bulbHTML(sugCol(X, c, malF.length ? malF : [{ t:'Flexocompresión', g:'flex' }])) : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="hint">φPn,máx = ${R.circ && c.conf === 'esp' ? '0.85' : '0.80'}·φ·Po = ${fx(R.dgB.phiPnMax, 0)} kN (C.10.3.6) · ρ = ${fx(R.rho * 100, 2)} % · As = ${fx(R.B.Ast, 0)} mm² · k·lu/r = ${fx(R.esb, 1)} · ${R.R.length} filas del modelo revisadas.</p>
    ${R.amp ? `<div class="note amber">Columna esbelta (k·lu/r = ${fx(R.esb, 1)} > 22) y el modelo no incluye P-Δ: los momentos de la tabla ya están amplificados (C.10.10.7). δs = 1/(1 − ΣPu/(0.75·ΣPc)) con las ${R.amp.nCol} columnas de «${esc(c.piso || 'este piso')}» (ΣPc = ${fx(R.amp.sPcB, 0)} kN en b y ${fx(R.amp.sPcH, 0)} kN en h; EI = 0.4·Ec·Ig), máx. ${fx(R.amp.dsMax, 2)}${R.amp.dnsMax > 1 ? `; a lo largo de la columna δns máx. ${fx(R.amp.dnsMax, 2)} (Cm = 1)` : ''}. Se amplifica el momento total, del lado seguro.</div>` : ''}</div>`;
  h += `<div class="card"><div class="ct">Cortante y confinamiento</div><div class="tw"><table class="t">
    <thead><tr><th>Zona</th><th class="n">Vu,b (kN)</th><th class="n">Vu,h (kN)</th><th class="n">s calculado</th><th>s constructivo (mm)</th><th class="n">φVn b / h</th><th>Resultado</th></tr></thead><tbody>
    ${R.zonas.map((z, i) => { const key = R.zonas.length > 1 && i === 0 ? 'sLo' : 'sC', mal = R.chk.filter(q => q.zona === z.nom && !q.ok);
      return `<tr><td>${esc(z.nom)}${z.conf ? ' <span class="pill gray">confinada</span>' : ''}</td><td class="n">${fx(z.Vb, 1)}</td><td class="n">${fx(z.Vh, 1)}</td><td class="n">${isFinite(z.sCalc) ? fx(z.sCalc, 0) : '—'}</td>
      <td><input data-clv="${key}" value="${esc(c[key] || '')}" placeholder="${fx(z.sCons, 0)}" style="width:70px" inputmode="decimal" ${ro}/> <span class="hint">${esc(c.est || X.est)}${circ ? (c.conf === 'esp' ? ' espiral' : ' aros') : ` · ${esc(c.ramasB)}/${esc(c.ramasH)} ramas`}</span></td>
      <td class="n">${fx(z.phiVnB, 0)} / ${fx(z.phiVnH, 0)}</td><td>${okPVC(!mal.length, z.ratio)}${mal.length && esIng() ? bulbHTML(sugCol(X, c, mal)) : ''}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="hint">${R.VeB ? `Cortante por capacidad: Ve = 2·${sis === 'DES' ? 'Mpr (1.25fy)' : 'Mn'}/lu = ${fx(R.VeB, 1)} kN (b) y ${fx(R.VeH, 1)} kN (h)${R.sinVc ? '; Vc = 0 en Lo porque Pu < Ag·f\'c/20 (C.21.6.5.2)' : ''}. ` : ''}Vacío = la app baja la separación a un múltiplo de 25 mm.${R.s0 != null ? ` Primer estribo a ${fx(R.s0, 0)} mm de la cara` : ''}${c.s0 === '' || c.s0 == null ? ' (automático).' : '.'}</p></div>`;
  const otros = R.chk.filter(q => q.g !== 'flex' || /Cuant|Separación libre/.test(q.t)).filter(q => !q.zona);
  h += `<div class="card"><div class="ct">Requisitos${sis ? ` del sistema ${sis}` : ''} y revisiones</div>
    <div class="vc-req">${otros.map(q => `<div class="${q.ok ? 'ok' : 'no'}"><span>${q.ok ? '✓' : '✗'}</span><div>${esc(q.t)}${!q.ok && esIng() ? bulbHTML(sugCol(X, c, [q])) : ''}<small>${q.inv ? `${fmtv(q, q.dem)} ≤ ${fmtv(q, q.cap)}` : `${fmtv(q, q.cap)} ≥ ${fmtv(q, q.dem)}`} ${esc(q.u || '')} · ${esc(q.ref)}${q.nota && !q.ok ? ' · ' + esc(q.nota) : ''}</small></div></div>`).join('')}</div>
    <div class="fg g4" style="margin-top:8px"><div class="f"><label>Primer estribo desde la cara (mm)</label><input data-clv="s0" inputmode="decimal" value="${esc(c.s0 ?? '')}" placeholder="${R.s0 != null ? fx(R.s0, 0) : '50'}" ${ro}/></div></div>
    <details class="d-opc" style="margin-top:8px"><summary>Ver todos los chequeos (${R.chk.length})</summary><div class="tw"><table class="t"><thead><tr><th>Chequeo</th><th class="n">Demanda / límite</th><th class="n">Capacidad / valor</th><th>Norma</th><th></th></tr></thead><tbody>
      ${R.chk.map(q => `<tr><td>${esc(q.t)}</td><td class="n">${fmtv(q, q.dem)} ${esc(q.u || '')}</td><td class="n">${fmtv(q, q.cap)}</td><td>${esc(q.ref)}</td><td>${q.ok ? '✓' : '✗'}</td></tr>`).join('')}</tbody></table></div></details></div>`;
  box.innerHTML = h;
  activarEdCol(X, c);
}
// 💡: la propuesta de la app, una barra más gruesa, más ramas o estribo #4, sección más grande; todo con las mismas fuerzas
function sugCol(X, c, malos){
  const base = datosCol(X, c), sis = sisCol(), ops = [];
  const prueba = (t, cambio) => { const R = ColumnasC.disenar({ ...base, ...cambio }, c.filas, sis); if(R.ok) ops.push({ t, r:R.ratio, todo:R.cumple }); };
  const P = ColumnasC.proponer(base, c.filas, sis);
  if(P) prueba(`Armado propuesto por la app: ${c.forma === 'circ' ? `${P.n} barras ${P.barI}` : `${P.nb}×${P.nh} barras ${P.barE}`}, estribo ${P.est}${c.forma === 'circ' ? '' : ` con ${P.ramasB}/${P.ramasH} ramas`} (botón «Proponer armado»)`, P);
  const sig = k => { const L = Object.keys(ColumnasC.BAR), i = L.indexOf(k); return L[Math.min(L.length - 1, i + 1)]; };
  if(malos.some(q => q.g === 'flex')) prueba(`Barras ${sig(base.barE || base.barI)} en vez de ${base.barE || base.barI}`, { barE:sig(base.barE || base.barI), barI:sig(base.barI) });
  if(malos.some(q => q.g === 'cort' || q.g === 'sis')){ prueba('Estribo #4', { est:'#4' }); if(c.forma !== 'circ') prueba('Una rama más en cada sentido', { ramasB:+base.ramasB + 1, ramasH:+base.ramasH + 1 }); }
  if(malos.some(q => q.g === 'esb')){ prueba('Marcar «El modelo incluye P-Δ» (si de verdad lo incluye)', { pDelta:true });
    for(const d of [50, 100]) prueba(c.forma === 'circ' ? `Diámetro D + ${d} mm (hay que cambiarlo también en el modelo)` : `Sección ${+base.b + d} × ${+base.h + d} mm (hay que cambiarla también en el modelo)`, c.forma === 'circ' ? { D:+base.D + d } : { b:+base.b + d, h:+base.h + d }); }
  if(c.forma === 'circ') prueba(`Diámetro ${+base.D + 50} mm (hay que cambiarlo también en el modelo)`, { D:+base.D + 50 });
  else prueba(`Sección ${+base.b + 50}×${+base.h + 50} mm (hay que cambiarla también en el modelo)`, { b:+base.b + 50, h:+base.h + 50 });
  const cum = ops.filter(o => o.todo); if(cum.length) cum[0].mejor = true;
  return { tit:String(malos[0].t).split(' — ')[0].toLowerCase(), por:malos.map(q => esc(q.t)).join('<br>'), ops };
}
function activarCol(X){
  const on = (q, f) => { const el = $(q); if(el) el.onclick = f; };
  on('#vcIrC', () => renderWS('C')); on('#clCrear', crearCols);
  on('#clPropTodas', () => { if(!confirm('Esto reemplaza el armado escrito en todas las columnas por la propuesta de la app. ¿Seguir?')) return;
    for(const c of X.cols){ const P = ColumnasC.proponer(datosCol(X, c), c.filas, sisCol()); if(P) Object.assign(c, P); calcCol(X, c); }
    guardarMemoria(); paneAnexoD(); });
  $$('[data-selcl]').forEach(b => b.onclick = () => { selCol = b.dataset.selcl; $('#clLista').innerHTML = listaCol(X); activarCol(X); pintarEdCol(X); });
}
function activarEdCol(X, c){
  const re = () => { calcCol(X, c); guardarMemoria(); const l = $('#clLista'); if(l){ l.innerHTML = listaCol(X); activarCol(X); } pintarEdCol(X); };
  $$('[data-clv]').forEach(i => i.onchange = () => { const k = i.dataset.clv; c[k] = i.value.trim().replace(',', '.');
    if(k === 'lu') c.luMan = true;
    if(k === 'forma' && c.forma === 'circ' && !c.D) c.D = Math.max(+c.b || 0, +c.h || 0) || 400;
    re(); });
  $$('[data-clc]').forEach(i => i.onchange = () => { c[i.dataset.clc] = i.checked; re(); });
  const p = $('#clProp'); if(p) p.onclick = () => { const P = ColumnasC.proponer(datosCol(X, c), c.filas, sisCol()); if(!P) return toast('No encontré un armado que cumpla con esta sección: hay que agrandarla.', 5000); Object.assign(c, P); re(); };
  const d = $('#clDel'); if(d) d.onclick = () => { if(!confirm(`¿Eliminar ${c.nom}?`)) return; X.cols = X.cols.filter(q => q !== c); selCol = X.cols[0]?.id; guardarMemoria(); paneAnexoD(); };
}
