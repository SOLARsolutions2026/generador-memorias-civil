/* ═══ Anexo D (concreto) — pantalla de vigas (pedido de Amo 29-dic; maqueta aprobada) — usa calc/vigasC.js ═══
   anexos.DC = { rec, fc, fy, est, ramas, archivo (fecha del modelo con que se leyeron las fuerzas), vigas:[{ id, nom VG-n, key, ubic, nivel, nivelId, z, dir X|Y,
   sec, bM, hM (del modelo), b, h, sup, inf, est, ramas, s0, frames, dem:[tramos con la envolvente], vanos:[{ supI, supD, infC, sA, sC }], res }] } */
'use strict';
let selVC = null, vanoVC = 0;

function datosDC(){
  const m = S.m; m.anexos = m.anexos || {};
  if(!m.anexos.DC) m.anexos.DC = { rec:40, fc:21, fy:420, est:'#3', ramas:2, vigas:[] };
  const X = m.anexos.DC; X.vigas = X.vigas || []; return X;
}
// sistema de disipación del sentido de la viga (paso Combinaciones); sin sismo = ''
function sisVC(v){
  const K = S.m.anexos?.K, B = S.m.anexos?.B; if(!K || B?.aplica === false) return '';
  return VigasC.sisDe(v.dir === 'Y' && K.dosSis ? (K.sisY || K.sisR) : K.sisR);
}
const datosVigaVC = (X, v) => ({ b:v.b, h:v.h, rec:X.rec, fc:v.fc || X.fc, fy:X.fy, fyt:X.fy, est:v.est || X.est, ramas:v.ramas || X.ramas, s0:v.s0, sup:v.sup, inf:v.inf, vanos:v.vanos || [], tor:v.tor, torComp:v.torComp });
function calcVC(X, v){
  const R = VigasC.disenarViga(datosVigaVC(X, v), v.dem || [], sisVC(v));
  v.res = { ok:!R.err && R.ok !== false, ratio:R.ratio, cumple:R.cumple, malos:R.vanos.reduce((s, q) => s + q.malos, 0) };
  return R;
}
function estadoVigasC(){   // estado del Anexo D de concreto: vigas + zapatas, metálicos y pedestales
  const X = S.m.anexos?.DC, D = S.m.anexos?.D, C = S.m.anexos?.C;
  const otros = [...(D?.met || []), ...(D?.zap || []), ...(D?.ped || [])], vig = X?.vigas || [];
  const cl = typeof estadoColumnas === 'function' ? estadoColumnas() : null, am = typeof estadoAmarres === 'function' ? estadoAmarres() : null; const ep = typeof estadoEntrepisos === 'function' ? estadoEntrepisos() : null;
  if(!vig.length && !otros.length && cl == null && am == null && ep == null) return '';
  const okV = vig.every(v => v.res?.ok && v.res.cumple) && (!vig.length || !C?.archivo || C.archivo.fecha === X.archivo);
  return okV && cl !== false && am !== false && ep !== false && otros.every(e => e.res?.ok && e.res.cumple) ? 'ok' : 'wip';
}

// ─── Leer las vigas del modelo del Anexo C ───
async function crearVC(){
  const X = datosDC(), C = S.m.anexos?.C, K = S.m.anexos?.K || {};
  if(!C?.archivo) return toast('Primero suba el modelo en el Anexo C.', 4500);
  let t; try{ toast('Leyendo las vigas del modelo…', 15000); t = await textoModelo(C); }catch(e){ return err(e); }
  const niveles = (S.m.anexos?.CA?.niv || []).map(v => ({ id:v.id, n:v.n, z:v.z }));
  const R = VigasC.leerVigas(t, { niveles, res:C.modelo?.fuerzas?.res, patD:K.pat?.D || 'DEAD', patL:K.pat?.L || 'LIVE', fL:K.fL === '0.5' ? 0.5 : 1 });
  if(!R.hayFuerzas) return toast('El archivo del modelo no trae las fuerzas en los elementos (Element Forces - Frames).', 6000);
  if(!R.vigas.length) return toast(R.otrasF ? 'Las vigas del modelo no tienen sección rectangular de concreto.' : 'No encontré vigas apoyadas en columnas en el modelo.', 6000);
  let nuevas = 0, act = 0, n = X.vigas.reduce((m, v) => Math.max(m, +(String(v.nom).match(/\d+$/)?.[0] || 0)), 0);
  for(const w of R.vigas){
    let v = X.vigas.find(q => q.key === w.key);
    if(v){ act++;
      const nv = (v.dem || []).length !== w.dem.length;
      Object.assign(v, { ubic:w.ubic, nivel:w.nivel, nivelId:w.nivelId, z:w.z, dir:w.dir, sec:w.sec, frames:w.frames, dem:w.dem, fc:w.fc, aps:w.aps });
      if(String(v.b) === String(v.bM)) v.b = w.b; if(String(v.h) === String(v.hM)) v.h = w.h; v.bM = w.b; v.hM = w.h;
      if(nv){ v.vanos = w.dem.map((_, k) => v.vanos?.[k] || { supI:'', supD:'', infC:'', sA:'', sC:'' }); }
    } else { nuevas++;
      v = { id:'v' + Date.now().toString(36) + (++n), nom:`VG-${n}`, key:w.key, ubic:w.ubic, nivel:w.nivel, nivelId:w.nivelId, z:w.z, dir:w.dir, sec:w.sec,
        bM:w.b, hM:w.h, b:w.b, h:w.h, fc:w.fc, frames:w.frames, dem:w.dem, aps:w.aps, sup:'', inf:'', s0:50, vanos:w.dem.map(() => ({ supI:'', supD:'', infC:'', sA:'', sC:'' })) };
      const P = VigasC.proponer(datosVigaVC(X, v), v.dem, sisVC(v)); if(P){ v.sup = P.sup; v.inf = P.inf; v.vanos = P.vanos; if(P.tor != null) v.tor = P.tor; }
      X.vigas.push(v); }
    calcVC(X, v);
  }
  const keys = new Set(R.vigas.map(w => w.key)), sobran = X.vigas.filter(v => !keys.has(v.key)).length;
  X.archivo = C.archivo.fecha; ordenarVC(X);
  if(!selVC || !X.vigas.some(v => v.id === selVC)) selVC = X.vigas[0]?.id; vanoVC = 0;
  guardarMemoria(); paneAnexoD();
  toast(`Listo: ${nuevas} vigas nuevas${act ? `, ${act} actualizadas con las fuerzas del modelo` : ''}${sobran ? `. ${sobran} ya no están en el modelo (revíselas)` : ''}.`, 6000);
}
const ordenarVC = X => X.vigas.sort((a, b) => (b.z ?? 0) - (a.z ?? 0) || String(a.dir).localeCompare(String(b.dir)) || String(a.ubic).localeCompare(String(b.ubic), 'es', { numeric:true }));

// ─── Dibujo: alzado de la viga con apoyos, envolvente de momentos y zonas de estribos ───
function svgVigaVC(v, R, sel){
  const dem = v.dem || [], Ltot = dem.reduce((s, d) => s + d.L, 0) || 1, W = 680, x0 = 24, esc_ = (W - 2 * x0) / Ltot, yB = 52, hB = 16;
  const Mm = Math.max(1, ...dem.flatMap(d => [...d.Mmax.map(Math.abs), ...d.Mmin.map(Math.abs)])), kM = 34 / Mm;
  let x = x0, h = '';
  dem.forEach((d, k) => {
    const X0 = x, X1 = x + d.L * esc_, on = k === sel;
    h += `<rect x="${X0}" y="${yB}" width="${X1 - X0}" height="${hB}" class="vc-vb${on ? ' on' : ''}" data-vano="${k}"/>`;
    // envolvente: negativos arriba (naranja), positivos abajo (azul) — dibujados del lado de la tensión
    const pts = (arr, s) => d.s.map((xs, i) => `${(X0 + xs * esc_).toFixed(1)},${(s(arr[i])).toFixed(1)}`).join(' ');
    h += `<polyline points="${pts(d.Mmin, m => yB - Math.max(0, -m) * kM)}" class="vc-mn"/><polyline points="${pts(d.Mmax, m => yB + hB + Math.max(0, m) * kM)}" class="vc-mp"/>`;
    // estribos (zonas)
    const q = R?.vanos?.[k]; if(q) for(const z of q.est){ const ap = /Apoyos|Voladizo/.test(z.nom), zl = ap && d.tipo === 'vano' ? 2 * (+v.h) / 1000 : 0;
      const tramos = d.tipo !== 'vano' ? [[d.tipo === 'volI' ? 0 : d.aI, d.tipo === 'volI' ? d.L - d.aD : d.L]] : ap ? [[d.aI, d.aI + zl], [d.L - d.aD - zl, d.L - d.aD]] : [[d.aI + zl, d.L - d.aD - zl]];
      for(const [a, b] of tramos){ const st = Math.max(4, z.sCons / 1000 * esc_); for(let p = X0 + a * esc_ + 2; p < X0 + b * esc_; p += st) h += `<line x1="${p.toFixed(1)}" y1="${yB + 2}" x2="${p.toFixed(1)}" y2="${yB + hB - 2}" class="vc-es${ap ? ' c' : ''}"/>`; } }
    h += `<text x="${(X0 + X1) / 2}" y="${yB + hB + 50}" class="vc-tx" text-anchor="middle">${esc(d.nom)} · ${fx(d.L, 2)} m</text>`;
    x = X1;
  });
  // apoyos
  x = x0; dem.forEach((d, k) => { const X1 = x + d.L * esc_;
    if(d.tipo !== 'volI') h += `<rect x="${(x - d.aI * esc_).toFixed(1)}" y="${yB + hB}" width="${(2 * d.aI * esc_ || 4).toFixed(1)}" height="22" class="vc-ap"/>`;
    if(k === dem.length - 1 && d.tipo !== 'volD') h += `<rect x="${(X1 - d.aD * esc_).toFixed(1)}" y="${yB + hB}" width="${(2 * d.aD * esc_ || 4).toFixed(1)}" height="22" class="vc-ap"/>`;
    x = X1; });
  return `<svg viewBox="0 0 ${W} 136" class="vc-svg" role="img" aria-label="Alzado de la viga con la envolvente de momentos">${h}
    <text x="${x0}" y="12" class="vc-tx">naranja M(−) · azul M(+) · rayas: estribos (más juntos en la zona de apoyos) · toque un vano para verlo</text></svg>`;
}

// ─── Pantalla ───
function paneVigasC(pre = ''){
  const X = datosDC(), C = S.m.anexos?.C, ro = esIng() ? '' : 'disabled';
  let aviso = '';
  if(!C?.archivo) aviso = `<div class="note amber">Primero suba el modelo en el Anexo C: de ahí salen las vigas, sus vanos y sus fuerzas. <button type="button" class="btn sm" id="vcIrC">→ Ir al Anexo C</button></div>`;
  else if(X.vigas.length && X.archivo !== C.archivo.fecha) aviso = `<div class="note amber">El modelo del Anexo C cambió después de leer las vigas. Toque «Actualizar desde el modelo» para tomar las fuerzas nuevas (las barras escritas se conservan).</div>`;
  if(C?.modelo?.lector != null && C.modelo.lector < 2) aviso += '<div class="note red">El modelo se leyó con una versión vieja del lector: vuelva a leerlo en el Anexo C.</div>';
  const gen = `<div class="card"><div class="ct">Datos de las vigas del proyecto</div>
    <div class="fg g4">
      <div class="f"><label>Recubrimiento libre (mm)</label><input data-vcx="rec" inputmode="decimal" value="${esc(X.rec)}" ${ro}/><div class="hint">Lo usan flexión, cortante y despiece (C.7.7.1)</div></div>
      <div class="f"><label>f'c (MPa)</label><input data-vcx="fc" inputmode="decimal" value="${esc(X.fc)}" ${ro}/><div class="hint">Si el modelo trae el material, se usa el de cada viga</div></div>
      <div class="f"><label>fy (MPa)</label><input data-vcx="fy" inputmode="decimal" value="${esc(X.fy)}" ${ro}/></div>
      <div class="f"><label>Estribo por defecto</label><select data-vcx="est" ${ro}>${['#3', '#4'].map(k => `<option ${X.est === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
    </div>
    ${esIng() && C?.archivo ? `<div class="nav-btns" style="margin-top:8px"><button type="button" class="btn sm pri" id="vcCrear">${X.vigas.length ? '🔄 Actualizar desde el modelo' : 'Crear las vigas desde el modelo'}</button>
      ${X.vigas.length ? '<button type="button" class="btn sm" id="vcPropTodas" title="Vuelve a proponer las barras y estribos de todas las vigas">Proponer refuerzo en todas</button>' : ''}</div>` : ''}
    <p class="hint" style="margin-top:6px">Las vigas se agrupan por eje y nivel con todos sus vanos (entre columnas). Combinaciones de resistencia: las escogidas en el Anexo C (${(C?.modelo?.fuerzas?.res || []).length}).</p></div>`;
  if(!X.vigas.length){ pane(pre + aviso + gen + `<p class="hint">Aún no hay vigas.</p>`); activarTabsD(); activarVC(X); return; }
  if(!selVC || !X.vigas.some(v => v.id === selVC)) selVC = X.vigas[0].id;
  pane(pre + aviso + gen + `<div class="d-grid"><div class="d-lista" id="vcLista">${listaVC(X)}</div><div id="vcEd"></div></div>`);
  activarTabsD(); pintarEdVC(X); activarVC(X);
}
function listaVC(X){
  let h = '', niv = null;
  for(const v of X.vigas){
    if(v.nivel !== niv){ niv = v.nivel; h += `<div class="vc-niv">${esc(niv)}${v.z != null ? ` · +${fx(v.z, 2)}` : ''}</div>`; }
    h += `<button type="button" class="d-el ${v.id === selVC ? 'on' : ''}" data-selv="${v.id}"><span><b>${esc(v.nom)}</b> ${esc(v.ubic)}<small>${esc(v.b)}×${esc(v.h)} mm · ${(v.dem || []).length} tramo${(v.dem || []).length === 1 ? '' : 's'} · sentido ${esc(v.dir)}</small></span>${pillRes(v.res)}</button>`;
  }
  return h;
}
const okPVC = (ok, r) => `<span class="pill ${ok ? (r != null && r > 0.9 ? 'pend' : 'ok') : 'no'}">${r != null && isFinite(r) ? fx(r, 2) : ok ? '✓' : '✗'}</span>`;
function pintarEdVC(X){
  const v = X.vigas.find(q => q.id === selVC), box = $('#vcEd'); if(!v || !box) return;
  const ro = esIng() ? '' : 'disabled', R = calcVC(X, v), sis = sisVC(v), dem = v.dem || [];
  if(vanoVC >= dem.length) vanoVC = 0;
  const q = R.vanos[vanoVC], d = dem[vanoVC], vv = v.vanos[vanoVC] || {};
  const difSec = String(v.b) !== String(v.bM) || String(v.h) !== String(v.hM);
  let h = `<div class="card"><div class="vc-hd"><div class="ct" style="margin:0">${esc(v.nom)} · ${esc(v.ubic)} · ${esc(v.nivel)}</div>
      <span class="hint">${sis ? `Pórtico ${sis}` : 'Sin requisitos sísmicos'} · f'c ${esc(v.fc || X.fc)} · fy ${esc(X.fy)} · rec. ${esc(X.rec)} mm</span></div>
    <div class="fg g4" style="margin-top:8px">
      <div class="f"><label>Nombre</label><input data-vcv="nom" value="${esc(v.nom)}" ${ro}/></div>
      <div class="f"><label>Ancho b (mm)</label><input data-vcv="b" inputmode="decimal" value="${esc(v.b)}" ${ro}/>${difSec ? `<div class="hint amber-t">El modelo tiene ${esc(v.bM)}×${esc(v.hM)}</div>` : ''}</div>
      <div class="f"><label>Altura h (mm)</label><input data-vcv="h" inputmode="decimal" value="${esc(v.h)}" ${ro}/></div>
      <div class="f"><label>Estribo y ramas</label><div style="display:flex;gap:6px"><select data-vcv="est" ${ro}>${['#3', '#4'].map(k => `<option ${(v.est || X.est) === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
        <input data-vcv="ramas" inputmode="numeric" value="${esc(v.ramas || X.ramas)}" style="width:56px" ${ro} aria-label="Ramas del estribo"/></div></div>
      <div class="f"><label>Barras corridas arriba</label><input data-vcv="sup" value="${esc(v.sup)}" placeholder="2#5" ${ro}/><div class="hint">Formato 3#5 + 2#4 / 2#4 (/ = 2.ª capa)</div></div>
      <div class="f"><label>Barras corridas abajo</label><input data-vcv="inf" value="${esc(v.inf)}" placeholder="2#5" ${ro}/></div>
      <div class="f"><label>Primer estribo desde la cara (mm)</label><input data-vcv="s0" inputmode="decimal" value="${esc(v.s0 ?? 50)}" ${ro}/></div>
      <div class="f" style="align-self:end">${esIng() ? `<button type="button" class="btn sm" id="vcProp">Proponer refuerzo</button> <button type="button" class="btn sm danger" id="vcDel">Eliminar</button>` : ''}</div>
    </div>
    ${R.err ? `<div class="note red">${esc(R.err)}</div>` : ''}
    ${svgVigaVC(v, R, vanoVC)}
    <div class="ca-pl">${dem.map((t, k) => `<button type="button" class="btn sm ${k === vanoVC ? 'pri' : ''}" data-vano="${k}">${esc(t.nom)} ${R.vanos[k] ? okPVC(R.vanos[k].cumple, R.vanos[k].ratio) : ''}</button>`).join('')}</div>
    <p class="hint">Elementos del modelo: ${esc(v.frames || '')} · sección ${esc(v.sec || '')}</p></div>`;
  if(!q){ box.innerHTML = h; return; }
  const vol = d.tipo !== 'vano', bast = { supI:'supI', supD:'supD', infC:'infC' };
  const fila = x => { const f = q.fl[x.k]; if(!f) return '';
    const c = q.chk.find(c => c.g === 'flex' && c.sk === x.k && /^Flexión/.test(c.t)), okAll = q.chk.filter(c => c.sk === x.k).every(c => c.ok);
    const inp = bast[x.k] && !(vol && ((d.tipo === 'volI' && x.k === 'supI') || (d.tipo === 'volD' && x.k === 'supD')))
      ? `<span class="hint">${esc(x.k.startsWith('sup') ? v.sup : v.inf)} +</span> <input data-vcb="${x.k}" value="${esc(vv[x.k] || '')}" placeholder="bastón" style="width:92px" ${ro}/>`
      : `<span>${esc(VigasC.txtBarras(f.T.capas) || '—')}</span>`;
    const malos = q.chk.filter(c => c.sk === x.k && !c.ok);
    return `<tr><td>${esc(f.t)}</td><td class="n">${fx(f.Mu, 1)}</td><td class="n">${f.Ar == null ? '<span class="no-t">no alcanza</span>' : fx(f.Ar, 0)}</td><td>${inp}</td>
      <td class="n">${fx(VigasC.parseBarras(VigasC.txtBarras(f.T.capas)).As, 0)}</td><td class="n">${fx(f.F.phiMn, 1)}</td><td class="n">${f.F.et != null ? fx(f.F.et, 4) : '—'}</td>
      <td>${okPVC(okAll, c?.ratio)}${malos.length && esIng() ? bulbHTML(sugVC(X, v, vanoVC, malos)) : ''}${malos.length ? `<div class="hint no-t">${malos.map(m => esc(m.t.split(' — ')[0])).join(', ')}</div>` : ''}</td></tr>`; };
  h += `<div class="card"><div class="ct">Flexión por sección · ${esc(d.nom)}</div><div class="tw"><table class="t">
    <thead><tr><th>Sección</th><th class="n">Mu (kN·m)</th><th class="n">As req. (mm²)</th><th>Barras</th><th class="n">As (mm²)</th><th class="n">φMn (kN·m)</th><th class="n">εt</th><th>Resultado</th></tr></thead>
    <tbody>${Object.values(q.fl).map(fila).join('')}</tbody></table></div>
    <p class="hint">φMn por compatibilidad de deformaciones (C.10.2) con las barras de arriba y de abajo; φ según εt (C.9.3.2). d = ${fx(q.d, 1)} mm.</p></div>`;
  h += `<div class="card"><div class="ct">Estribos · ${esc(d.nom)}</div><div class="tw"><table class="t">
    <thead><tr><th>Zona</th><th class="n">Vu (kN)</th><th class="n">Vc (kN)</th><th class="n">s calculado</th><th>s constructivo (mm)</th><th class="n">φVn (kN)</th><th>Resultado</th></tr></thead><tbody>
    ${q.est.map((z, i) => { const key = i === 0 ? 'sA' : 'sC', malos = q.chk.filter(c => c.zona === z.nom && !c.ok);
      return `<tr><td>${esc(z.nom)}${z.conf ? ' <span class="pill gray">confinada</span>' : ''}</td><td class="n">${fx(z.Vu, 1)}</td><td class="n">${fx(z.Vc, 1)}</td><td class="n">${isFinite(z.sCalc) ? fx(z.sCalc, 0) : '—'}</td>
      <td><input data-vcs="${key}" value="${esc(vv[key] || '')}" placeholder="${fx(z.sCons, 0)}" style="width:70px" inputmode="decimal" ${ro}/> <span class="hint">${esc(v.est || X.est)} · ${esc(v.ramas || X.ramas)} ramas</span></td>
      <td class="n">${fx(z.phiVn, 1)}</td><td>${okPVC(!malos.length, z.ratio)}${malos.length && esIng() ? bulbHTML(sugVC(X, v, vanoVC, malos)) : ''}${malos.length ? `<div class="hint no-t">${malos.map(m => esc(m.t.split(' — ')[0])).join(', ')}</div>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="hint">${q.Vsis ? `Cortante por capacidad: Ve = (${sis === 'DES' ? 'Mpr' : 'Mn'}₁ + ${sis === 'DES' ? 'Mpr' : 'Mn'}₂)/ln + Vg = ${fx(q.Vsis, 1)} + ${fx(q.Vg, 1)} kN (${sis === 'DES' ? 'C.21.5.4, 1.25fy' : 'C.21.3.3, fy'}).${d.vgSeg ? ' Vg sale del mayor cortante sin sismo (lado seguro): exporte los patrones de muerta y viva para afinarlo.' : ''} ` : ''}Vacío = la app baja la separación calculada a un múltiplo de 25 mm.</p></div>`;
  const otros = q.chk.filter(c => ['sis', 'def'].includes(c.g) || (c.g === 'cort' && !c.zona) || (c.g === 'tor' && !q.tor));
  const fmtv = (c, val) => val == null || !isFinite(val) ? '—' : c.fmt === 0 ? fx(val, 0) : c.fmt === 4 ? fx(val, 4) : fx(val, 2);
  if(q.tor){ const t = q.tor, tc = q.chk.filter(c => c.g === 'tor'), mal = tc.filter(c => !c.ok && !c.aviso);
    h += `<div class="card"><div class="ct">Torsión · ${esc(d.nom)} ${okPVC(!mal.length, Math.max(0, ...tc.filter(c => c.ratio != null && isFinite(c.ratio)).map(c => c.ratio)))}${mal.length && esIng() ? bulbHTML(sugVC(X, v, vanoVC, mal)) : ''}</div>
      <p class="hint">Tu = ${fx(t.Tu0, 2)} kN·m pasa el umbral φ·0.083√f'c·Acp²/pcp = ${fx(t.Tth, 2)} kN·m (C.11.5.1): la viga lleva refuerzo a torsión con estribos cerrados (gancho de 135°) y barras longitudinales en el perímetro.</p>
      <div class="fg g4">
        <div class="f"><label>Tipo de torsión</label><select data-vcv="torComp" ${ro}><option value="">De equilibrio (sin reducir)</option><option value="si" ${v.torComp === 'si' ? 'selected' : ''}>De compatibilidad (C.11.5.2.2)</option></select><div class="hint">Compatibilidad: la viga se puede fisurar y redistribuir; Tu se limita a ${fx(t.Tred, 2)} kN·m</div></div>
        <div class="f"><label>Barras de torsión por cara lateral</label><input data-vcv="tor" value="${esc(v.tor || '')}" placeholder="2#4" ${ro}/><div class="hint">Se suman al sobrante del acero de flexión</div></div>
        <div class="f"><label>At/s por rama</label><div class="in-ro">${fx(t.Ats, 3)} mm²/mm</div></div>
        <div class="f"><label>Al requerido</label><div class="in-ro">${fx(t.Al, 0)} mm² (ph = ${fx(t.ph, 0)} mm)</div></div></div>
      <div class="vc-req" style="margin-top:8px">${tc.map(c => `<div class="${c.ok ? 'ok' : c.aviso ? 'av' : 'no'}"><span>${c.ok ? '✓' : c.aviso ? '⚠' : '✗'}</span><div>${esc(c.t)}<small>${c.inv ? `${fmtv(c, c.dem)} ≤ ${fmtv(c, c.cap)}` : `${fmtv(c, c.cap)} ≥ ${fmtv(c, c.dem)}`} ${esc(c.u || '')} · ${esc(c.ref)}${c.nota ? ' · ' + esc(c.nota) : ''}</small></div></div>`).join('')}</div></div>`; }
  h += `<div class="card"><div class="ct">Requisitos${sis ? ` del sistema ${sis}` : ''} y revisiones · ${esc(d.nom)}</div>
    <div class="vc-req">${otros.map(c => `<div class="${c.ok ? 'ok' : c.aviso ? 'av' : 'no'}"><span>${c.ok ? '✓' : c.aviso ? '⚠' : '✗'}</span><div>${esc(c.t)}<small>${c.inv ? `${fmtv(c, c.dem)} ≤ ${fmtv(c, c.cap)}` : `${fmtv(c, c.cap)} ≥ ${fmtv(c, c.dem)}`} ${esc(c.u || '')} · ${esc(c.ref)}${c.nota && !c.ok ? ' · ' + esc(c.nota) : ''}</small></div></div>`).join('') || '<p class="hint">Sin requisitos adicionales.</p>'}</div>
    <details class="d-opc" style="margin-top:8px"><summary>Ver todos los chequeos del tramo (${q.chk.length})</summary><div class="tw"><table class="t"><thead><tr><th>Chequeo</th><th class="n">Demanda / límite</th><th class="n">Capacidad / valor</th><th>Norma</th><th></th></tr></thead><tbody>
      ${q.chk.map(c => `<tr><td>${esc(c.t)}</td><td class="n">${fmtv(c, c.dem)} ${esc(c.u || '')}</td><td class="n">${fmtv(c, c.cap)}</td><td>${esc(c.ref)}</td><td>${c.ok ? '✓' : c.aviso ? '⚠' : '✗'}</td></tr>`).join('')}</tbody></table></div></details></div>`;
  box.innerHTML = h;
  activarEdVC(X, v);
}
// 💡 sugerencias: la propuesta de la app y subir la altura, recalculadas con las mismas fuerzas
function sugVC(X, v, k, malos){
  const sis = sisVC(v), base = datosVigaVC(X, v), ops = [];
  const prueba = (t, cambio) => { const D = { ...base, ...cambio }; const R = VigasC.disenarViga(D, v.dem, sis), q = R.vanos[k]; if(!q) return;
    ops.push({ t, r:q.ratio, todo:q.cumple }); };
  const P = VigasC.proponer(base, v.dem, sis);
  if(P) prueba(`Refuerzo propuesto por la app: arriba ${P.sup}, abajo ${P.inf}${P.vanos[k]?.supI ? `, bastón izq. ${P.vanos[k].supI}` : ''}${P.vanos[k]?.supD ? `, bastón der. ${P.vanos[k].supD}` : ''}${P.vanos[k]?.infC ? `, bastón centro ${P.vanos[k].infC}` : ''} (botón «Proponer refuerzo»)`, P);
  if(malos.some(c => c.g === 'cort')){ const s = Math.max(50, Math.min(...v.vanos.map(q => +q.sA || 999)) - 25);
    prueba(`Estribo #4 en vez de ${base.est}`, { est:'#4' }); prueba('4 ramas de estribo', { ramas:4 }); void s; }
  if(malos.some(c => c.g === 'tor')){ prueba(`Estribo #4 en vez de ${base.est}`, { est:'#4' });
    for(const t of ['2#4', '2#5', '3#5']) prueba(`Barras de torsión ${t} por cara lateral`, { tor:t });
    if(base.torComp !== 'si') prueba('Tratarla como torsión de compatibilidad (C.11.5.2.2), si la viga no es necesaria para el equilibrio', { torComp:'si' });
    for(const db of [50, 100]) prueba(`Ancho b = ${+base.b + db} mm`, { b:+base.b + db }); }
  for(const dh of [50, 100]) prueba(`Altura h = ${+base.h + dh} mm (hay que cambiarla también en el modelo)`, { h:+base.h + dh });
  if(malos.some(c => /bw|Ancho/.test(c.t))) prueba('Ancho b = 300 mm', { b:Math.max(300, +base.b) });
  const cumplen = ops.filter(o => o.todo); if(cumplen.length) cumplen[0].mejor = true;
  return { tit:malos[0].t.split(' — ')[0].toLowerCase(), por:malos.map(c => esc(c.t)).join('<br>'), ops };
}

function activarVC(X){
  const on = (q, f) => { const el = $(q); if(el) el.onclick = f; };
  on('#vcIrC', () => renderWS('C')); on('#vcCrear', crearVC);
  on('#vcPropTodas', () => { if(!confirm('Esto reemplaza las barras y estribos escritos en todas las vigas por la propuesta de la app. ¿Seguir?')) return;
    for(const v of X.vigas){ const P = VigasC.proponer(datosVigaVC(X, v), v.dem, sisVC(v)); if(P){ v.sup = P.sup; v.inf = P.inf; v.vanos = P.vanos; if(P.tor != null) v.tor = P.tor; } calcVC(X, v); }
    guardarMemoria(); paneAnexoD(); });
  $$('[data-vcx]').forEach(i => i.onchange = () => { X[i.dataset.vcx] = i.value; for(const v of X.vigas) calcVC(X, v); guardarMemoria(); paneAnexoD(); });
  $$('[data-selv]').forEach(b => b.onclick = () => { selVC = b.dataset.selv; vanoVC = 0; $('#vcLista').innerHTML = listaVC(X); activarVC(X); pintarEdVC(X); });
}
function activarEdVC(X, v){
  const re = () => { calcVC(X, v); guardarMemoria(); const l = $('#vcLista'); if(l){ l.innerHTML = listaVC(X); activarVC(X); } pintarEdVC(X); };
  $$('#vcEd [data-vano]').forEach(b => b.onclick = () => { vanoVC = +b.dataset.vano; pintarEdVC(X); });
  $$('[data-vcv]').forEach(i => i.onchange = () => { const k = i.dataset.vcv; v[k] = ['b', 'h', 'ramas', 's0'].includes(k) ? i.value.replace(',', '.') : i.value.trim(); re(); });
  $$('[data-vcb]').forEach(i => i.onchange = () => { const vv = v.vanos[vanoVC] = v.vanos[vanoVC] || {}, k = i.dataset.vcb; vv[k] = i.value.trim();
    // el bastón de un apoyo interior es el mismo en los dos vanos
    if(k === 'supD' && v.vanos[vanoVC + 1] && v.dem[vanoVC + 1]) v.vanos[vanoVC + 1].supI = vv[k];
    if(k === 'supI' && vanoVC > 0) v.vanos[vanoVC - 1].supD = vv[k];
    re(); });
  $$('[data-vcs]').forEach(i => i.onchange = () => { (v.vanos[vanoVC] = v.vanos[vanoVC] || {})[i.dataset.vcs] = i.value.trim(); re(); });
  const p = $('#vcProp'); if(p) p.onclick = () => { const P = VigasC.proponer(datosVigaVC(X, v), v.dem, sisVC(v)); if(!P) return toast('Falta b y h.'); v.sup = P.sup; v.inf = P.inf; v.vanos = P.vanos; if(P.tor != null) v.tor = P.tor; re(); };
  const dl = $('#vcDel'); if(dl) dl.onclick = () => { if(!confirm(`¿Eliminar ${v.nom}?`)) return; X.vigas = X.vigas.filter(q => q !== v); selVC = X.vigas[0]?.id; guardarMemoria(); paneAnexoD(); };
}
