/* ═══ Anexo D (concreto) — pestaña Vigas de amarre (29-dic; maqueta aprobada por Amo) — usa VigasC.amarre ═══
   La cimentación NO va en el modelo (Amo modela desde la viga de amarre o la zapata hacia arriba): cada viga se arma a mano uniendo dos zapatas de la pestaña Zapatas;
   Pu = mayor reacción de sus nudos en las combinaciones de resistencia SIN cargas transitorias (sin sismo ni viento, A.3.6.4.2).
   anexos.DC.ama = [{ id, nom VA-n, zI, zD (ids de zapatas), dir X|Y (dirección de la viga, para la excentricidad), L (m), b, h (mm), sup, inf, est, ramas, s, e (m, vacío = automático), res }] */
'use strict';
let selAma = null;

// combinaciones sin sismo ni viento (con las categorías de los patrones del modelo)
function combosSinTransitorias(M, lista){
  const cb = Object.fromEntries((M?.combos || []).map(c => [c.n, c])), cat = Object.fromEntries((M?.patrones || []).map(p => [p.n, p.cat]));
  const trans = (n, k = 0) => { const c = cb[n]; if(!c) return ['E', 'W'].includes(cat[n]); if(k > 6) return false;
    return Object.keys(c.casos || {}).some(x => trans(x, k + 1)); };
  return lista.filter(n => !trans(n));
}
function puZapata(z, D, R, M){
  if(usaManCim(z)){ const f = filasManCim(z).filter(r => r.tipo === 'res'); const m = f.reduce((a, r) => r.F3 > a.F3 ? r : a, { F3:0 }); return { Pu:m.F3, txt:m.c ? `carga escrita a mano «${m.c}»` : 'sin cargas de resistencia', ok:!!m.c }; }
  if(!R) return { Pu:0, txt:'sin reacciones del modelo', ok:false };
  const res = combosD(D, M).res, sinT = combosSinTransitorias(M, res), usar = sinT.length ? sinT : res;
  const f = filasReac(R, z.nudos || [], usar); const m = f.reduce((a, r) => !a || r.F3 > a.F3 ? r : a, null);
  return m ? { Pu:m.F3, txt:`reacción del nudo ${m.j} (${m.c})${sinT.length ? '' : ' — el modelo no tiene combinaciones sin sismo ni viento'}`, ok:true } : { Pu:0, txt:'la zapata no tiene nudos con reacciones', ok:false };
}
const esExc = z => z && ['medianera', 'esquinera'].includes(z.pos);
// excentricidad automática: medio largo de la zapata en la dirección de la viga menos medio lado del pedestal/columna
function eAuto(z, dir){ if(!esExc(z)) return 0; const Bz = dir === 'Y' ? num0(z.L) : num0(z.B), c = dir === 'Y' ? (num0(z.by) || 0.4) : (num0(z.bx) || 0.4); return Math.max(0, Bz / 2 - c / 2); }

// Vigas centradoras que llegan a una zapata (29-dic, pedido de Amo): la zapata excéntrica deja de llevar el momento P·e y recibe ΔP = P·e/(L − e);
// la del otro extremo recibiría un alivio de −ΔP que NO se descuenta (lado seguro), solo se informa.
function centDeZapata(z, D){
  const L = S.m.anexos?.DC?.ama || [], cent = [], alivia = [];
  for(const a of L){ if(a.zI !== z.id && a.zD !== z.id) continue;
    const otra = D.zap.find(x => x.id === (a.zI === z.id ? a.zD : a.zI)), Lv = num0(a.L), dir = a.dir === 'Y' ? 'Y' : 'X';
    const eZ = eAuto(z, dir), eO = eAuto(otra, dir), suya = eZ > 0 && eZ >= eO;
    const e = a.e !== '' && a.e != null ? num0(a.e) : (suya ? eZ : eO);
    if(!(Lv > e && e > 0)) continue;
    if(suya) cent.push({ dir, e, L:Lv, nom:a.nom, otra:otra?.nom || '—' }); else if(esExc(otra)) alivia.push({ nom:a.nom, otra:otra.nom, f:e/(Lv - e) });
  }
  return { cent, alivia };
}
function datosAma(X, a, D, R, M){
  const zI = D.zap.find(z => z.id === a.zI), zD = D.zap.find(z => z.id === a.zD);
  const pI = zI ? puZapata(zI, D, R, M) : { Pu:0, txt:'—' }, pD = zD ? puZapata(zD, D, R, M) : { Pu:0, txt:'—' };
  const eI = eAuto(zI, a.dir), eD = eAuto(zD, a.dir), exc = eI >= eD ? { z:zI, e:eI, p:pI } : { z:zD, e:eD, p:pD };
  const e = a.e !== '' && a.e != null ? num0(a.e) : exc.e;
  const sis = sisCol(), Aa = num0(S.m.anexos?.B?.Aa) || 0;
  const pmax = pI.Pu >= pD.Pu ? pI : pD;
  return { zI, zD, pI, pD, pmax, exc, e, eAutoV:exc.e, o:{ b:a.b, h:a.h, rec:X.rec, fc:X.fc, fy:X.fy, est:a.est || X.est, ramas:a.ramas || 2, sup:a.sup, inf:a.inf, s:a.s, L:a.L,
    Aa, sis, Pu:Math.max(pI.Pu, pD.Pu), e, PuE:exc.p.Pu || Math.max(pI.Pu, pD.Pu) } };
}
async function calcAmaTodos(X){ const D = datosD(), M = S.m.anexos?.C?.modelo; let R = null; try{ R = await reacModelo(); }catch(e){ console.warn(e); }
  for(const a of X.ama || []){ const q = datosAma(X, a, D, R, M), r = VigasC.amarre(q.o); a.res = r.ok ? { ok:true, ratio:r.ratio, cumple:r.cumple } : { ok:false, error:r.err }; }
  refrescarZapAma(X, D, R); }
// las zapatas que une una viga de amarre se recalculan (el alivio de la centradora cambia su resultado guardado)
function refrescarZapAma(X, D, R){ const ids = new Set((X.ama || []).flatMap(a => [a.zI, a.zD]));
  for(const z of D.zap) if(ids.has(z.id) && (usaManCim(z) || (R && (z.nudos || []).length))) try{ calcCim(z, 'zap', D, R); }catch(e){ console.warn(e); } }
function estadoAmarres(){ const L = S.m.anexos?.DC?.ama || []; return L.length ? L.every(a => a.res?.ok && a.res.cumple) : null; }

async function paneAmarreC(pre = ''){
  const X = datosDC(), D = datosD(), M = S.m.anexos?.C?.modelo, ro = esIng() ? '' : 'disabled'; X.ama = X.ama || [];
  let R = null; try{ R = await reacModelo(); }catch(e){ console.warn(e); }
  const aviso = !D.zap.length ? '<div class="note amber">Primero cree las zapatas (pestaña «Zapatas»): cada viga de amarre une dos de ellas y toma sus cargas de las reacciones del modelo.</div>'
    : !num0(S.m.anexos?.B?.Aa) && S.m.anexos?.B?.aplica !== false ? '<div class="note amber">Falta Aa en el Anexo B (la fuerza axial del amarre es 0.25·Aa·Pu).</div>' : '';
  const gen = `<div class="card"><div class="ct">Vigas de amarre de la cimentación</div>
    <p class="hint">La cimentación no va en el modelo: cada viga une dos zapatas. Pu = mayor reacción de sus nudos sin sismo ni viento (A.3.6.4.2). Si una zapata es medianera o esquinera, la viga queda como centradora (Mu = Pu·e). Usa el recubrimiento, f'c y fy de los datos de las vigas · ${sisCol() || 'sin sismo'} · Aa ${fx(num0(S.m.anexos?.B?.Aa), 2)}.</p>
    ${esIng() && D.zap.length >= 2 ? '<div class="nav-btns" style="margin-top:6px"><button type="button" class="btn sm pri" id="vaNueva">＋ Agregar viga de amarre</button></div>' : ''}</div>`;
  if(!X.ama.length){ pane(pre + aviso + gen + '<p class="hint">Aún no hay vigas de amarre.</p>'); activarTabsD(); activarAma(X, D, R, M); return; }
  if(!selAma || !X.ama.some(a => a.id === selAma)) selAma = X.ama[0].id;
  for(const a of X.ama){ const q = datosAma(X, a, D, R, M), r = VigasC.amarre(q.o); a.res = r.ok ? { ok:true, ratio:r.ratio, cumple:r.cumple } : { ok:false, error:r.err }; }
  refrescarZapAma(X, D, R);
  pane(pre + aviso + gen + `<div class="d-grid"><div class="d-lista" id="vaLista">${listaAma(X, D)}</div><div id="vaEd"></div></div>`);
  activarTabsD(); pintarEdAma(X, D, R, M); activarAma(X, D, R, M);
}
const nomZ = (D, id) => D.zap.find(z => z.id === id)?.nom || '?';
function listaAma(X, D){
  return X.ama.map(a => { const zI = D.zap.find(z => z.id === a.zI), zD = D.zap.find(z => z.id === a.zD), cen = a.e !== '' && a.e != null ? num0(a.e) > 0 : esExc(zI) || esExc(zD);
    return `<button type="button" class="d-el ${a.id === selAma ? 'on' : ''}" data-selva="${a.id}"><span><b>${esc(a.nom)}</b> ${esc(nomZ(D, a.zI))} a ${esc(nomZ(D, a.zD))}<small>${cen ? 'centradora' : 'amarre'} · ${esc(a.b)}×${esc(a.h)} mm · L ${fx(num0(a.L), 2)} m</small></span>${pillRes(a.res)}</button>`; }).join('');
}
function svgAma(a, q, r){
  const W = 520, H = 140, L = num0(a.L) || 1, k = 380 / L, x0 = 70, zc = (z, x) => { if(!z) return ''; const B = (a.dir === 'Y' ? num0(z.L) : num0(z.B)) || 1.2, C = (a.dir === 'Y' ? num0(z.by) : num0(z.bx)) || 0.4;
    // la columna está en x; si la zapata es excéntrica, la zapata queda hacia adentro de la viga
    const dirIn = x === x0 ? 1 : -1, off = esExc(z) ? dirIn * (B / 2 - C / 2) * k : 0, w = B * k, hh = Math.min(90, w);
    return `<rect x="${x + off - w / 2}" y="${55 - hh / 2}" width="${w}" height="${hh}" class="va-z"/><rect x="${x - C * k / 2}" y="${55 - C * k / 2}" width="${C * k}" height="${C * k}" class="va-c"/><text x="${x}" y="${H - 6}" text-anchor="middle" class="vc-tx">${esc(z.nom)}${esExc(z) ? ' · ' + esc(z.pos) : ''}</text>`; };
  let g = zc(q.zI, x0) + zc(q.zD, x0 + L * k);
  const hb = Math.max(8, Math.min(18, num0(a.b) / 1000 * k));
  g += `<rect x="${x0}" y="${55 - hb / 2}" width="${L * k}" height="${hb}" class="va-v"/>`;
  if(r?.ok && r.cen){ const exI = q.exc.z === q.zI, xa = exI ? x0 : x0 + L * k, xb = exI ? x0 + L * k : x0;
    g += `<polyline points="${xa},16 ${xa},10 ${xb},18" fill="none" class="vc-mn" stroke-width="1.6"/><text x="${(xa + xb) / 2}" y="10" text-anchor="middle" class="vc-tx">Mu = Pu·e = ${fx(r.Mc, 0)} kN·m</text>`;
    g += `<line x1="${xa}" y1="${98}" x2="${xa + (exI ? 1 : -1) * r.e * k}" y2="98" stroke="#D85A30"/><text x="${xa + (exI ? 1 : -1) * r.e * k / 2}" y="110" text-anchor="middle" class="vc-tx">e = ${fx(r.e, 2)} m</text>`; }
  g += `<text x="${x0 + L * k / 2}" y="${55 - hb / 2 - 4}" text-anchor="middle" class="vc-tx">${esc(a.nom)} · ${esc(a.b)}×${esc(a.h)} · L ${fx(L, 2)} m</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="vc-svg" role="img" aria-label="Planta de la viga de amarre con sus zapatas">${g}</svg>`;
}
function pintarEdAma(X, D, R, M){
  const a = X.ama.find(q => q.id === selAma), box = $('#vaEd'); if(!a || !box) return;
  const ro = esIng() ? '' : 'disabled', q = datosAma(X, a, D, R, M), r = VigasC.amarre(q.o);
  a.res = r.ok ? { ok:true, ratio:r.ratio, cumple:r.cumple } : { ok:false, error:r.err };
  const zOps = v => D.zap.map(z => `<option value="${z.id}" ${z.id === v ? 'selected' : ''}>${esc(z.nom)}${esExc(z) ? ' (' + esc(z.pos) + ')' : ''}</option>`).join('');
  let h = `<div class="card"><div class="vc-hd"><div class="ct" style="margin:0">${esc(a.nom)} · ${r.ok && r.cen ? 'Viga centradora' : 'Viga de amarre'} ${esc(nomZ(D, a.zI))} a ${esc(nomZ(D, a.zD))}</div>
      <span class="hint">${q.o.sis || 'sin sismo'} · Aa ${fx(q.o.Aa, 2)} · f'c ${esc(X.fc)} · fy ${esc(X.fy)} · rec. ${esc(X.rec)} mm</span></div>
    <div class="fg g4" style="margin-top:8px">
      <div class="f"><label>Nombre</label><input data-vav="nom" value="${esc(a.nom)}" ${ro}/></div>
      <div class="f"><label>Une la zapata</label><select data-vav="zI" ${ro}>${zOps(a.zI)}</select></div>
      <div class="f"><label>con la zapata</label><select data-vav="zD" ${ro}>${zOps(a.zD)}</select></div>
      <div class="f"><label>La viga va en</label><select data-vav="dir" ${ro}><option value="X" ${a.dir !== 'Y' ? 'selected' : ''}>dirección x (B de la zapata)</option><option value="Y" ${a.dir === 'Y' ? 'selected' : ''}>dirección y (L de la zapata)</option></select></div>
      <div class="f"><label>Luz entre ejes L (m)</label><input data-vav="L" inputmode="decimal" value="${esc(a.L)}" ${ro}/></div>
      <div class="f"><label>b × h (mm)</label><div style="display:flex;gap:6px"><input data-vav="b" inputmode="decimal" value="${esc(a.b)}" style="width:70px" ${ro} aria-label="Ancho b"/><input data-vav="h" inputmode="decimal" value="${esc(a.h)}" style="width:70px" ${ro} aria-label="Altura h"/></div></div>
      <div class="f"><label>Barras arriba / abajo</label><div style="display:flex;gap:6px"><input data-vav="sup" value="${esc(a.sup)}" style="width:90px" ${ro} aria-label="Barras arriba"/><input data-vav="inf" value="${esc(a.inf)}" style="width:90px" ${ro} aria-label="Barras abajo"/></div></div>
      <div class="f"><label>Estribo · ramas · s (mm)</label><div style="display:flex;gap:6px"><select data-vav="est" ${ro}>${['#3', '#4'].map(k => `<option ${(a.est || X.est) === k ? 'selected' : ''}>${k}</option>`).join('')}</select><input data-vav="ramas" inputmode="numeric" value="${esc(a.ramas || 2)}" style="width:46px" ${ro} aria-label="Ramas"/><input data-vav="s" inputmode="decimal" value="${esc(a.s || '')}" placeholder="${r.ok ? fx(r.s, 0) : ''}" style="width:60px" ${ro} aria-label="Separación de estribos"/></div></div>
      <div class="f"><label>Excentricidad e (m)</label><input data-vav="e" inputmode="decimal" value="${esc(a.e ?? '')}" placeholder="${fx(q.eAutoV, 2)}" ${ro}/><div class="hint">Vacío = automática (0 si ninguna zapata es medianera o esquinera)</div></div>
      <div class="f" style="align-self:end">${esIng() ? '<button type="button" class="btn sm" id="vaProp">Proponer refuerzo</button> <button type="button" class="btn sm danger" id="vaDel">Eliminar</button>' : ''}</div>
    </div>
    ${r.ok ? svgAma(a, q, r) : `<div class="note red">${esc(r.err)}</div>`}</div>`;
  if(r.ok){
    h += `<div class="card"><div class="ct">Fuerzas de diseño</div><div class="tw"><table class="t"><thead><tr><th>Concepto</th><th class="n">Valor</th><th>De dónde sale</th></tr></thead><tbody>
      <tr><td>Pu de ${esc(nomZ(D, a.zI))}</td><td class="n">${fx(q.pI.Pu, 1)} kN</td><td>${esc(q.pI.txt)}</td></tr>
      <tr><td>Pu de ${esc(nomZ(D, a.zD))}</td><td class="n">${fx(q.pD.Pu, 1)} kN</td><td>${esc(q.pD.txt)}</td></tr>
      <tr><td>Fuerza axial 0.25·Aa·Pu (tensión y compresión)</td><td class="n">${fx(r.T, 1)} kN</td><td>C.15.13.1 y A.3.6.4.2, con la columna más cargada</td></tr>
      <tr><td>Peso propio mayorado</td><td class="n">${fx(r.wu, 2)} kN/m</td><td>1.2 × 24 kN/m³ × b × h · Mu = ${fx(r.Mg, 1)} kN·m</td></tr>
      ${r.cen ? `<tr><td>Viga centradora: Mu = Pu·e · Vu = Mu/(L − e)</td><td class="n">${fx(r.Mc, 1)} kN·m · ${fx(r.Vu - r.Vg, 1)} kN</td><td>e = ${fx(r.e, 2)} m (${a.e !== '' && a.e != null ? 'escrita' : 'zapata ' + esc(q.exc.z?.nom || '')}), Pu = ${fx(r.PuE, 1)} kN</td></tr>` : ''}
      </tbody></table></div><p class="hint">d = ${fx(r.d, 1)} mm · φMn arriba ${fx(r.fS.phiMn, 1)} / abajo ${fx(r.fI.phiMn, 1)} kN·m · φTn = ${fx(r.phiTn, 1)} kN · φPn,máx = ${fx(r.phiPn, 0)} kN · Vc = ${fx(r.VcN, 1)} kN (con la tensión) · φVn = ${fx(r.phiVn, 1)} kN.</p></div>`;
    const fmtv = (c, v) => c.fmt === 0 ? fx(v, 0) : fx(v, 2);
    const mal = r.chk.filter(c => !c.ok);
    h += `<div class="card"><div class="ct">Chequeos ${okPVC(r.cumple, r.ratio)}${mal.length && esIng() ? bulbHTML(sugAma(X, a, q, mal)) : ''}</div>
      <div class="vc-req">${r.chk.map(c => `<div class="${c.ok ? 'ok' : 'no'}"><span>${c.ok ? '✓' : '✗'}</span><div>${esc(c.t)}<small>${c.ratio != null ? `relación ${fx(c.ratio, 2)} · ` : ''}${c.inv ? `${fmtv(c, c.dem)} ≤ ${fmtv(c, c.cap)}` : `${fmtv(c, c.cap)} ≥ ${fmtv(c, c.dem)}`} ${esc(c.u || '')} · ${esc(c.ref)}</small></div></div>`).join('')}</div>
      <p class="hint">La tensión se suma a la flexión de forma lineal (T/φTn + Mu/φMn ≤ 1, del lado seguro). Estribos cerrados en toda la longitud.</p></div>`;
  }
  box.innerHTML = h;
  activarEdAma(X, a, D, R, M);
}
function sugAma(X, a, q, malos){
  const ops = [], prueba = (t, c) => { const r = VigasC.amarre({ ...q.o, ...c }); if(r.ok) ops.push({ t, r:r.ratio, todo:r.cumple }); };
  const P = VigasC.proponerAmarre(q.o);
  if(P) prueba(`Refuerzo propuesto: arriba ${P.sup}, abajo ${P.inf}, estribo ${P.est} (botón «Proponer refuerzo»)`, P);
  for(const dh of [100, 200, 300]){ const P2 = VigasC.proponerAmarre({ ...q.o, h:+q.o.h + dh }); if(P2){ prueba(`Altura h = ${+q.o.h + dh} mm con arriba ${P2.sup}, abajo ${P2.inf}`, { ...P2, h:+q.o.h + dh }); break; } }
  const P3 = VigasC.proponerAmarre({ ...q.o, b:+q.o.b + 100, h:+q.o.h + 200 }); if(P3) prueba(`Sección ${+q.o.b + 100}×${+q.o.h + 200} mm con arriba ${P3.sup}, abajo ${P3.inf}`, { ...P3, b:+q.o.b + 100, h:+q.o.h + 200 });
  const cum = ops.filter(o => o.todo); if(cum.length) cum[0].mejor = true;
  return { tit:malos[0].t.toLowerCase(), por:malos.map(c => esc(c.t)).join('<br>'), ops };
}
function activarAma(X, D, R, M){
  const n = $('#vaNueva'); if(n) n.onclick = () => { const k = X.ama.reduce((m, a) => Math.max(m, +(String(a.nom).match(/\d+$/)?.[0] || 0)), 0) + 1;
    const a = { id:'a' + Date.now().toString(36), nom:`VA-${k}`, zI:D.zap[0].id, zD:D.zap[1].id, dir:'X', L:5, b:300, h:400, sup:'2#5', inf:'2#5', est:X.est, ramas:2, s:'', e:'' };
    const P = VigasC.proponerAmarre(datosAma(X, a, D, R, M).o); if(P) Object.assign(a, P);
    X.ama.push(a); selAma = a.id; guardarMemoria(); paneAnexoD(); };
  $$('[data-selva]').forEach(b => b.onclick = () => { selAma = b.dataset.selva; $('#vaLista').innerHTML = listaAma(X, D); activarAma(X, D, R, M); pintarEdAma(X, D, R, M); });
}
function activarEdAma(X, a, D, R, M){
  const re = () => { refrescarZapAma(X, D, R); guardarMemoria(); pintarEdAma(X, D, R, M); const l = $('#vaLista'); if(l){ l.innerHTML = listaAma(X, D); activarAma(X, D, R, M); } };
  $$('[data-vav]').forEach(i => i.onchange = () => { const k = i.dataset.vav; a[k] = ['L', 'b', 'h', 'e', 's', 'ramas'].includes(k) ? i.value.trim().replace(',', '.') : i.value.trim(); re(); });
  const p = $('#vaProp'); if(p) p.onclick = () => { const P = VigasC.proponerAmarre(datosAma(X, a, D, R, M).o); if(!P) return toast('Con esta sección no hay refuerzo que cumpla: toque el 💡 para ver la sección que hace falta.', 6000); Object.assign(a, P); re(); };
  const d = $('#vaDel'); if(d) d.onclick = () => { if(!confirm(`¿Eliminar ${a.nom}?`)) return; X.ama = X.ama.filter(q => q !== a); selAma = X.ama[0]?.id; guardarMemoria(); paneAnexoD(); };
}
