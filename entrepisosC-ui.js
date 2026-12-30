/* ═══ Anexo D (concreto) — pestaña Entrepisos (29-dic; maqueta aprobada por Amo) ═══
   Un entrepiso por zona del avalúo (Anexo A): las cargas D y L y el tipo de losa salen de ahí («lo común del piso»).
   Placa fácil (Colmena / Santafé): se compara con la tabla del fabricante (losaChkCA).
   Metaldeck: ① lámina con la tabla del fabricante (luz = separación de viguetas), ② viguetas de cajón de dos C (EntrepisosC.vigueta),
   sin conectores (tornillos autoperforantes: fijan la lámina y arriostran el ala) o con pernos soldados (sección compuesta), ③ deflexiones.
   Maciza (1 o 2 direcciones, Tablas C.13.9 de la hoja de Amo) y aligerada: siguiente etapa.
   anexos.DC.ent = [{ id, nom EP-n, niv, zona, luz, perf, t, Fy, Lv, con 'no'|'pernos', dP, porValle, sepV, apunt, N, noEst, sust, res }] */
'use strict';
let selEP = null;
const TIPO_EP = { colmena:'Placa fácil Colmena', placa:'Placa fácil Santafé', deck:'Metaldeck', maciza:'Losa maciza', aligerada:'Losa aligerada', cubierta:'Cubierta liviana', otra:'Otra losa' };

function zonaDeEP(e){ const X = datosCA(), v = X.niv.find(n => n.id === e.niv), z = v?.zonas.find(q => q.id === e.zona); return { X, v, z }; }
function calcEP(e){
  const { X, v, z } = zonaDeEP(e);
  if(!v || !z) return { ok:false, err:'El nivel o la zona ya no existen en el Anexo A.' };
  const c = v.com, tipo = c.losa, Z = zonaCA(X, c, z), C = comunCA(X, c);
  const out = { ok:true, tipo, v, z, c, Z, C, chk:[], av:[], vig:null };
  if(z.dl !== '' && z.dl != null) out.av.push('Esta zona tiene su propio piso en el Anexo A («muerta propia»): la losa se revisa con lo común del nivel.');
  const luz = nCA(e.luz) || nCA(c.luz);
  if(['colmena', 'placa', 'deck'].includes(tipo)){
    const lc = losaChkCA(X, { ...c, luz }, { ...z, dl:'' });
    if(lc?.na){ out.chk.push({ g:'losa', t:lc.na, falta:true }); }
    else if(lc){
      const u = 'kgf/m²', ref = tipo === 'deck' ? 'Apéndice 3 Metalco' : tipo === 'colmena' ? 'Ficha técnica Colmena' : 'Manual Santafé';
      out.chk.push({ g:'losa', t:tipo === 'deck' ? `Lámina: carga sobreimpuesta (luz ${fx(luz, 2)} m)` : tipo === 'colmena' ? `Placa: Wu admisible (luz ${fx(luz, 2)} m)` : `Placa: carga viva máxima (luz ${fx(luz, 2)} m)`,
        dem:lc.dem, cap:lc.cap, u, ref, ratio:lc.cap ? lc.dem / lc.cap : 99, nota:lc.txt, inv:true });
      if(tipo === 'deck'){ const M = MD[c.hd || 100];
        out.chk.push({ g:'losa', t:'Lámina: luz sin apuntalar', dem:luz, cap:M.sa, u:'m', ref:'Metalco', ratio:luz / M.sa, aviso:true, avTxt:'Apuntalar', inv:true });
        out.chk.push({ g:'losa', t:'Lámina: luz por vibraciones', dem:luz, cap:M.vib, u:'m', ref:'Metalco', ratio:luz / M.vib, aviso:true, avTxt:'Revisar', inv:true }); }
      out.av.push(...(lc.av || []).filter(a => !/Apuntalar|vibraciones/.test(a) || tipo !== 'deck'));
    }
    out.luz = luz;
  } else if(tipo === 'maciza'){
    const DC = S.m.anexos?.DC || {};
    out.mac = EntrepisosC.maciza({ h:c.e, rec:e.rec || 20, bar:e.bar || '#4', fc:DC.fc || 21, fy:DC.fy || 420, D:Z.D, L:Z.L, dirs:e.dirs || '2',
      ln:e.ln, tramo:e.tramo, nV:e.nV, apExt:e.apExt, la:e.la, lb:e.lb, bA1:e.bA1, bA2:e.bA2, bB1:e.bB1, bB2:e.bB2, noEst:e.noEst, sust:e.sust, xi:e.xi });
    if(out.mac.ok){ out.chk.push(...out.mac.chk); out.av.push(...out.mac.av); } else out.chk.push({ g:'flex', t:out.mac.err, falta:true });
  } else if(tipo === 'aligerada'){
    const DC = S.m.anexos?.DC || {};
    out.ali = EntrepisosC.aligerada({ h:e.hA, hf:e.hfA, bwS:e.bwS, bwI:e.bwI, s:e.sN, wAl:e.alig === 'arcilla' ? e.wAl : 0, ln:e.ln, tramo:e.tramo, nV:e.nV, apExt:e.apExt,
      barI:e.barI, barS:e.barS, barL:e.barL, rec:e.recA, ducto:e.ductoA, fc:DC.fc || 21, fy:DC.fy || 420, D:Z.D, L:Z.L, Dlosa:C.losa, noEst:e.noEst, sust:e.sust, xi:e.xi });
    if(out.ali.ok){ out.chk.push(...out.ali.chk); out.av.push(...out.ali.av);
      const wA = C.losa, wG = out.ali.wGeo; if(wG > wA * 1.03) out.av.unshift(`Con esta geometría la losa pesa ${fx(wG, 2)} kN/m² y en el Anexo A está con ${fx(wA, 2)} kN/m²: las cargas se quedan cortas. Use el botón «Usar este peso en el Anexo A».`);
      out.wDif = Math.abs(wG - wA) > 0.005; }
    else out.chk.push({ g:'flex', t:out.ali.err, falta:true });
  } else if(tipo === 'cubierta'){
    out.cubModo = e.cubModo === 'anexo' ? 'anexo' : 'correas';
    if(out.cubModo === 'anexo'){ const A = e.anx || {}; out.anx = A;
      if(!(A.archivos || []).length) out.chk.push({ g:'cub', t:'Suba el PDF con el cálculo de la cubierta (cercha u otra estructura)', falta:true }); }
    else { const R = S.m.anexos?.R, L = R?.correas || [], ctx = R ? ctxR(R) : null;
      out.cor = [];
      if(!L.length || !L.some(c => c.huella)) out.chk.push({ g:'cub', t:'Calcule las correas en «Cubierta — correas»', falta:true });
      for(const c of L){ if(!c.huella) continue;
        if(c.huella !== huellaCor(R, c)){ out.chk.push({ g:'cub', t:`${c.nom}: cambiaron los datos, vuelva a calcularla`, falta:true }); continue; }
        const q = Correas.revisar(R, c, ctx); if(!q.ok){ out.chk.push({ g:'cub', t:`${c.nom}: faltan datos (${q.faltan.join(', ')})`, falta:true }); continue; }
        out.cor.push({ c, q });
        out.chk.push({ g:'cub', t:`${c.nom} — ${nomSecCor(c)}`, nota:`L = ${fx(Correas.num(c.L), 2)} m · s = ${fx(Correas.num(c.s), 2)} m`, dem:q.max, cap:1, u:'', ref:c.mat === 'mad' ? 'NSR-10 Título G' : 'NSR-10 F.2 / F.4', ratio:q.max, fmt:2 }); } }
  } else out.pend = true;
  if(tipo === 'deck'){
    const o = { perf:e.perf, t:e.t, Fy:e.Fy, L:e.Lv, s:luz, D:Z.D, Dlosa:C.losa, L_:Z.L, h:c.hd || 100, hr:51, fc:S.m.anexos?.DC?.fc || 21,
      con:e.con, dP:e.dP, porValle:e.porValle, sepV:e.sepV, apunt:e.apunt === 'si', N:e.N, noEst:e.noEst, sust:e.sust };
    out.o = o; out.vig = EntrepisosC.vigueta(o);
    if(out.vig.ok){ out.chk.push(...out.vig.chk.map(x => ({ ...x, fmt:x.fmt }))); out.av.push(...out.vig.av); }
    else out.chk.push({ g:'vig', t:out.vig.err, falta:true });
  }
  const cu = out.chk.filter(x => !x.aviso && !x.falta);
  out.ratio = cu.length ? Math.max(...cu.map(x => x.ratio)) : null;
  out.cumple = !out.pend && cu.length > 0 && !out.chk.some(x => x.falta) && out.ratio <= 1 + 1e-9;
  if(out.cubModo === 'anexo'){ out.ratio = null; out.cumple = !out.chk.some(x => x.falta); }
  return out;
}
const resEP = r => !r.ok ? { ok:false, error:r.err } : r.pend ? { ok:false, error:'en construcción' } : r.chk.some(x => x.falta) ? { ok:false, error:'faltan datos' } : r.cubModo === 'anexo' ? { ok:true, ratio:null, cumple:true, anexo:true } : { ok:true, ratio:+(r.ratio ?? 0).toFixed(3), cumple:r.cumple };
function estadoEntrepisos(){ const L = S.m.anexos?.DC?.ent || []; if(!L.length) return null; return L.every(e => e.res?.ok && e.res.cumple); }

function crearEPs(X){
  const CA = datosCA(); let k = X.ent.reduce((m, e) => Math.max(m, +(String(e.nom).match(/\d+$/)?.[0] || 0)), 0), n = 0;
  for(const v of CA.niv) if(nCA(v.z) > 0) for(const z of v.zonas){
    if(X.ent.some(e => e.niv === v.id && e.zona === z.id)) continue;
    X.ent.push(nuevoEP(v, z, ++k)); n++; }
  return n;
}
const nuevoEP = (v, z, k) => ({ id:'e' + Date.now().toString(36) + k, nom:`EP-${k}`, niv:v.id, zona:z.id, luz:'', dirs:'2', bar:'#4', rec:20, tramo:'extremo', nV:3, apExt:'viga', bA1:true, bA2:true, bB1:true, bB2:true, perf:'C 220×80', t:2, Fy:340, Lv:'', con:'no', dP:'12.7', porValle:1, sepV:305, apunt:'no', N:100, noEst:'dano', sust:25,
  hA:350, hfA:60, bwS:120, bwI:100, sN:0.80, alig:'caseton', wAl:'', barI:'#4', barS:'#4', barL:'Ø5', recA:20 });

function paneEntrepisosC(pre = ''){
  const X = datosDC(), CA = datosCA(); X.ent = X.ent || [];
  for(const e of X.ent){ try{ e.res = resEP(calcEP(e)); }catch(err){ console.warn(err); } }
  const gen = `<div class="card"><div class="ct">Entrepisos</div>
    <p class="hint">Uno por zona del avalúo (Anexo A): de ahí salen la carga muerta, la viva y el tipo de losa («lo común del piso»). Placa fácil y metaldeck se comparan con la tabla del fabricante; en el metaldeck se diseñan además las viguetas metálicas (cajón de dos C).</p>
    ${esIng() ? `<div class="nav-btns" style="margin-top:6px"><button type="button" class="btn sm pri" id="epCrear">⚡ Crear uno por zona del Anexo A</button></div>` : ''}</div>`;
  if(!X.ent.length){ pane(pre + gen + '<p class="hint">Aún no hay entrepisos.</p>'); activarTabsD(); activarEP(X); return; }
  if(!selEP || !X.ent.some(e => e.id === selEP)) selEP = X.ent[0].id;
  pane(pre + gen + `<div class="d-grid"><div class="d-lista" id="epLista">${listaEP(X, CA)}</div><div id="epEd"></div></div>`);
  activarTabsD(); activarEP(X); pintarEdEP(X);
}
function listaEP(X, CA){
  let h = '', nivAnt = null;
  const orden = [...X.ent].sort((a, b) => CA.niv.findIndex(v => v.id === a.niv) - CA.niv.findIndex(v => v.id === b.niv));
  for(const e of orden){ const { v, z } = zonaDeEP(e);
    if(e.niv !== nivAnt){ h += `<div class="hint" style="margin:8px 0 4px;text-transform:uppercase;font-size:11px">${esc(v?.n || 'Sin nivel')}</div>`; nivAnt = e.niv; }
    h += `<button type="button" class="d-el ${e.id === selEP ? 'on' : ''}" data-selep="${e.id}"><span><b>${esc(e.nom)}</b> ${esc(TIPO_EP[v?.com?.losa] || '—')}<small>${esc(z?.n || 'zona borrada')}${v?.com?.losa === 'deck' && nCA(e.Lv) ? ` · viguetas ${fx(nCA(e.Lv), 2)} m` : ''}${v?.com?.losa === 'maciza' ? ` · ${(e.dirs || '2') === '2' ? '2 direcciones' : '1 dirección'}` : ''}${v?.com?.losa === 'aligerada' && nCA(e.ln) ? ` · nervios ${fx(nCA(e.ln), 2)} m` : ''}</small></span>${pillRes(e.res)}</button>`; }
  return h;
}
function svgDeckEP(e, r){
  const c = r.c, h = c.hd || 100, vg = r.vig?.ok ? r.vig : null, nom = vg ? `${vg.nom}×${vg.t}` : esc(e.perf);
  let g = `<text x="12" y="18" class="vc-tx" font-weight="600">Corte típico</text>
    <rect x="20" y="40" width="290" height="22" fill="#e5e7eb" stroke="#64748b"/>
    <path d="M20 62 L45 62 L55 84 L85 84 L95 62 L125 62 L135 84 L165 84 L175 62 L205 62 L215 84 L245 84 L255 62 L285 62 L295 84 L310 84" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
    <rect x="146" y="84" width="14" height="58" fill="none" stroke="#0f2a5c" stroke-width="2"/><rect x="160" y="84" width="14" height="58" fill="none" stroke="#0f2a5c" stroke-width="2"/>
    <text x="182" y="112" class="vc-tx">2 C en cajón</text><text x="182" y="125" class="vc-tx">${nom}</text>
    <text x="200" y="34" class="vc-tx">h = ${h} mm (nervio 51)</text>`;
  if(e.con === 'pernos') g += `<line x1="160" y1="64" x2="160" y2="84" stroke="#c026d3" stroke-width="3"/><line x1="158" y1="72" x2="120" y2="104" stroke="#e879f9"/><text x="20" y="108" class="vc-tx" fill="#c026d3">perno Ø ${fx(nCA(e.dP), 1)} mm</text>`;
  else g += `<line x1="160" y1="78" x2="160" y2="92" stroke="#475569" stroke-width="2"/><line x1="160" y1="96" x2="118" y2="104" stroke="#94a3b8"/><text x="20" y="108" class="vc-tx">tornillo autoperforante</text>`;
  g += `<line x1="20" y1="160" x2="310" y2="160" stroke="#cbd5e1"/><text x="12" y="178" class="vc-tx" font-weight="600">Planta</text>
    <rect x="30" y="180" width="270" height="52" fill="none" stroke="#94a3b8" stroke-dasharray="4 3"/>
    <line x1="30" y1="186" x2="30" y2="232" stroke="#0f2a5c" stroke-width="4"/><line x1="300" y1="186" x2="300" y2="232" stroke="#0f2a5c" stroke-width="4"/>
    <line x1="30" y1="194" x2="300" y2="194" stroke="#2563eb" stroke-width="2"/><line x1="30" y1="224" x2="300" y2="224" stroke="#2563eb" stroke-width="2"/>
    <text x="165" y="190" text-anchor="middle" class="vc-tx" fill="#2563eb">viguetas · luz ${fx(nCA(e.Lv), 2)} m</text>
    <text x="165" y="214" text-anchor="middle" class="vc-tx">separación s = ${fx(r.luz, 2)} m</text><text x="40" y="246" class="vc-tx">viga de concreto</text><text x="220" y="246" class="vc-tx">viga de concreto</text>`;
  return `<svg viewBox="0 0 340 255" class="vc-svg" style="max-width:340px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px" role="img" aria-label="Corte y planta del metaldeck con sus viguetas">${g}</svg>`;
}
function chkTablaEP(r){
  const G = { cub:r.cubModo === 'anexo' ? 'Cálculo aparte' : 'Correas de la cubierta', flex:r.tipo === 'aligerada' ? 'Flexión (por nervio)' : 'Flexión', cor:r.tipo === 'aligerada' ? 'Cortante del nervio' : 'Cortante', esp:'Espesor', los:'Loseta', rio:'Riostras (viguetas transversales de repartición)', geo:'Requisitos de la losa nervada (C.8.13)', losa:r.tipo === 'deck' ? 'Lámina' : 'Placa', vig:r.o?.con === 'pernos' && r.vig?.comp ? 'Vigueta (sección compuesta con pernos)' : 'Vigueta (sin conectores)', con:'Etapa de construcción (sin apuntalar)', def:'Deflexiones (Tabla C.9.5(b))' };
  const f = (x, v) => x.fmt === 4 ? fx(v, 4) : x.u === 'm' ? fx(v, 2) : x.u === 'kgf/m²' ? fx(v, 0) : fx(v, x.fmt ?? 2);
  let h = '', gAnt = null;
  const ord = { cub:0, losa:0, flex:0, vig:1, cor:1, los:1.5, rio:1.7, con:2, geo:2, esp:2.5, def:3 };
  for(const x of [...r.chk].sort((a, b) => (ord[a.g] ?? 9) - (ord[b.g] ?? 9))){
    if(x.g !== gAnt){ h += `<tr><td colspan="5" style="font-weight:600;color:#475569;background:#f8fafc">${G[x.g] || ''}</td></tr>`; gAnt = x.g; }
    if(x.falta){ h += `<tr><td colspan="5"><span class="pill pend">!</span> ${esc(x.t)}</td></tr>`; continue; }
    const est = x.aviso ? (x.ratio > 1 ? `<span class="pill pend">${x.avTxt}</span>` : okP(0)) : okP(x.ratio);
    h += `<tr><td>${esc(x.t)}${x.nota ? `<small class="hint" style="display:block">${esc(x.nota)}</small>` : ''}<small class="hint" style="display:block">${esc(x.ref)}</small></td><td class="n">${f(x, x.dem)} ${esc(x.u)}</td><td class="n">${f(x, x.cap)} ${esc(x.u)}</td><td>${barra3(x.ratio)}</td><td>${est}</td></tr>`;
  }
  return `<div class="tw"><table class="t"><thead><tr><th>Chequeo</th><th class="n">Demanda</th><th class="n">Capacidad</th><th>Relación</th><th></th></tr></thead><tbody>${h}</tbody></table></div>`;
}
function pintarEdEP(X){
  const e = X.ent.find(q => q.id === selEP), box = $('#epEd'); if(!e || !box) return;
  const ro = esIng() ? '' : 'disabled', r = calcEP(e); e.res = resEP(r);
  if(!r.ok){ box.innerHTML = `<div class="card"><div class="ct">${esc(e.nom)}</div><div class="note amber">${esc(r.err)}</div>${esIng() ? '<button type="button" class="btn sm danger" id="epDel">Eliminar</button>' : ''}</div>`; activarEdEP(X, e); return; }
  const { v, z, c, Z, C } = r, tipo = r.tipo, inp = (k, ph = '', w = '') => `<input data-epv="${k}" inputmode="decimal" value="${esc(e[k] ?? '')}" placeholder="${esc(ph)}" ${w ? `style="width:${w}"` : ''} ${ro}/>`;
  const sel = (k, ops) => `<select data-epv="${k}" ${ro}>${ops.map(([a, b]) => `<option value="${a}" ${String(e[k]) === String(a) ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  let h = `<div class="card"><div class="vc-hd"><div class="ct" style="margin:0">${esc(e.nom)} · ${esc(v.n)} · ${esc(z.n)}</div>${esIng() ? '<button type="button" class="btn sm danger" id="epDel">Eliminar</button>' : ''}</div>
    <div class="fg g4" style="margin-top:8px">
      <div class="f"><label>Nombre</label><input data-epv="nom" value="${esc(e.nom)}" ${ro}/></div>
      <div class="f"><label>Tipo de entrepiso (Anexo A)</label><div class="in-ro">${esc(TIPO_EP[tipo] || tipo)}${tipo === 'deck' ? ` h ${c.hd || 100}` : ''}</div><div class="hint">Se cambia en «lo común del piso» del Anexo A</div></div>
      <div class="f"><label>D de la zona (con la losa)</label><div class="in-ro">${fx(Z.D, 2)} kN/m² (losa ${fx(C.losa, 2)})</div></div>
      <div class="f"><label>L de la zona</label><div class="in-ro">${fx(Z.L, 2)} kN/m²</div></div>
    </div>`;
  if(tipo === 'aligerada'){ h += aligeradaEdHTML(e, r, ro); box.innerHTML = h; const l = document.querySelector(`[data-selep="${e.id}"] .pill`); if(l) l.outerHTML = pillRes(e.res); activarEdEP(X, e); return; }
  if(tipo === 'maciza'){ h += macizaEdHTML(e, r, ro); box.innerHTML = h; const l = document.querySelector(`[data-selep="${e.id}"] .pill`); if(l) l.outerHTML = pillRes(e.res); activarEdEP(X, e); return; }
  if(tipo === 'cubierta'){ h += cubiertaEdHTML(e, r, ro); box.innerHTML = h; const l = document.querySelector(`[data-selep="${e.id}"] .pill`); if(l) l.outerHTML = pillRes(e.res); activarEdEP(X, e); return; }
  if(r.pend){ h += `<div class="note" style="margin-top:10px">La revisión de la ${esc((TIPO_EP[tipo] || 'losa').toLowerCase())} (C.8.3.3 / Tablas C.13.9 / C.8.13) es la siguiente etapa de esta pestaña.</div></div>`; box.innerHTML = h; activarEdEP(X, e); return; }
  h += `<div class="${tipo === 'deck' ? 'ep-two' : ''}"><div>
    <h4 class="sub"><span class="ep-n">1</span>${tipo === 'deck' ? 'Lámina (tabla del fabricante)' : 'Placa (tabla del fabricante)'}</h4>
    <div class="fg g4"><div class="f"><label>${tipo === 'deck' ? 'Luz de la lámina = separación de viguetas (m)' : 'Luz de la losa (m)'}</label>${inp('luz', nCA(c.luz) ? fx(nCA(c.luz), 2) : '')}<div class="hint">Vacío = la del Anexo A</div></div>
    ${tipo === 'colmena' ? `<div class="f"><label>Perfil · apoyo · torta</label><div class="in-ro">${esc(c.pfT || '1.5')} mm · ${(c.pfAp || 's') === 'c' ? 'continuas' : 'simple'} · ${esc(c.tp || 4)} cm</div></div>` : ''}</div>`;
  if(tipo === 'deck'){
    const vg = r.vig;
    h += `<h4 class="sub"><span class="ep-n">2</span>Viguetas metálicas (cajón de dos C formadas en frío, F.4)</h4>
    <div class="fg g4"><div class="f"><label>Perfil C (por lado)</label>${sel('perf', EntrepisosC.PERF_C.map(p => [p[0], `${p[0]} (pestaña ${p[3]})`]))}</div>
      <div class="f"><label>Espesor t (mm)</label>${sel('t', EntrepisosC.espDe(e.perf).map(t => [t, t.toFixed(1)]))}</div>
      <div class="f"><label>Luz de la vigueta (m)</label>${inp('Lv')}</div>
      <div class="f"><label>Fy (MPa)</label>${inp('Fy', '340')}</div>
      <div class="f"><label>Apoyo N (mm)</label>${inp('N', '100')}</div>
      <div class="f"><label>¿Se apuntala al fundir?</label>${sel('apunt', [['no', 'No'], ['si', 'Sí']])}</div></div>
    <div class="f" style="margin-top:8px"><label>¿La vigueta trabaja con la losa?</label>
      <div class="seg-ep">${[['no', 'Sin conectores — tornillos autoperforantes'], ['pernos', 'Con pernos soldados — sección compuesta']].map(([k, t]) => `<button type="button" data-epcon="${k}" class="${e.con === k ? 'on' : ''}" ${ro}>${t}</button>`).join('')}</div></div>
    ${e.con === 'pernos' ? `<div class="fg g4" style="margin-top:8px"><div class="f"><label>Perno Ø (mm)</label>${sel('dP', [['12.7', '½" (12.7)'], ['15.9', '⅝" (15.9)'], ['19.1', '¾" (19.1)']])}</div>
      <div class="f"><label>Pernos por valle</label>${inp('porValle', '1')}</div><div class="f"><label>Separación (mm)</label>${inp('sepV', '305')}<div class="hint">Un valle cada 305 mm en la lámina 2"</div></div></div>`
      : '<p class="hint" style="margin-top:4px">Los tornillos fijan la lámina a la vigueta y arriostran el ala de arriba; no se cuenta acción compuesta.</p>'}
    <h4 class="sub"><span class="ep-n">3</span>Deflexiones (C.9.5)</h4>
    <div class="fg g4"><div class="f"><label>Elementos no estructurales</label>${sel('noEst', [['dano', 'muros que se dañan (ℓ/480)'], ['nodano', 'que no se dañan (ℓ/240)'], ['no', 'no soporta elementos']])}</div>
      <div class="f"><label>Viva sostenida (% de L)</label>${inp('sust', '25')}</div></div>
    ${vg?.ok ? `<div style="margin-top:8px">${esIng() ? '<button type="button" class="btn sm" id="epProp">Proponer vigueta más liviana</button>' : ''}</div>` : ''}`;
  }
  h += `</div>${tipo === 'deck' ? `<div>${svgDeckEP(e, r)}</div>` : `<div style="margin-top:10px;max-width:640px">${svgCapasCA(datosCA(), c)}</div>`}</div>`;
  if(r.av.length) h += r.av.map(a => `<div class="note amber">${esc(a)}</div>`).join('');
  const mal = r.chk.filter(x => !x.aviso && !x.falta && x.ratio > 1);
  h += `<h4 class="sub" style="margin-top:14px">Chequeos ${r.ratio != null ? okPVC(r.cumple, r.ratio) : ''}${mal.length && esIng() ? bulbHTML(sugEP(e, r, mal)) : ''}</h4>${chkTablaEP(r)}`;
  if(r.vig?.ok) h += `<details class="d-opc" style="margin-top:10px"><summary>Ver cálculo detallado</summary>${tabla(['', ''], r.vig.pasos)}</details>`;
  h += '</div>';
  box.innerHTML = h;
  const l = document.querySelector(`[data-selep="${e.id}"] .pill`); if(l) l.outerHTML = pillRes(e.res);
  activarEdEP(X, e);
}
function sugEP(e, r, malos){
  const ops = [];
  if(r.tipo === 'deck' && r.o){
    const P = EntrepisosC.proponerVig(r.o); if(P) ops.push({ t:`Vigueta ${P.perf}×${P.t} (${fx(P.kg, 1)} kg/m)`, r:P.r, todo:true });
    if(r.o.con !== 'pernos'){ const c2 = EntrepisosC.vigueta({ ...r.o, con:'pernos', dP:12.7, porValle:1, sepV:305 }); if(c2.ok) ops.push({ t:'Con pernos soldados ½" en cada valle (sección compuesta)', r:c2.ratio, todo:c2.cumple }); }
    if(r.o.apunt !== true){ const c3 = EntrepisosC.vigueta({ ...r.o, apunt:true }); if(c3.ok && c3.ratio < r.ratio - 0.01) ops.push({ t:'Apuntalar las viguetas al fundir', r:c3.ratio, todo:c3.cumple }); }
  }
  if(malos.some(x => x.g === 'losa')) ops.push({ t:r.tipo === 'deck' ? 'Acercar las viguetas (menor luz de la lámina) o subir el espesor h en el Anexo A' : 'Reducir la luz de la losa con una viga intermedia, o cambiar el perfil o la torta en el Anexo A' });
  const cum = ops.filter(o => o.todo); if(cum.length) cum[0].mejor = true;
  return { tit:malos[0].t.toLowerCase(), por:malos.map(x => esc(x.t)).join('<br>'), ops };
}
function activarEP(X){
  const c = $('#epCrear'); if(c) c.onclick = () => { const n = crearEPs(X); toast(n ? `Se crearon ${n} entrepisos.` : 'Todas las zonas ya tienen su entrepiso.'); guardarMemoria(); paneAnexoD(); };
  $$('[data-selep]').forEach(b => b.onclick = () => { selEP = b.dataset.selep; $('#epLista').innerHTML = listaEP(X, datosCA()); activarEP(X); pintarEdEP(X); });
}
function activarEdEP(X, e){
  const re = () => { guardarMemoria(); pintarEdEP(X); const l = $('#epLista'); if(l){ l.innerHTML = listaEP(X, datosCA()); activarEP(X); } };
  $$('[data-epv]').forEach(i => i.onchange = () => { const k = i.dataset.epv; e[k] = k === 'nom' ? i.value.trim() : i.value.trim().replace(',', '.');
    if(k === 'perf'){ const es = EntrepisosC.espDe(e.perf); if(!es.includes(+e.t)) e.t = es[es.length - 1]; } re(); });
  $$('[data-epcon]').forEach(b => b.onclick = () => { e.con = b.dataset.epcon; re(); });
  $$('[data-epdir]').forEach(b => b.onclick = () => { e.dirs = b.dataset.epdir; re(); });
  if(esIng()) $$('[data-epb]').forEach(g => g.onclick = () => { const k = g.dataset.epb; e[k] = !e[k]; re(); });
  const pa = $('#epPesoA'); if(pa) pa.onclick = () => { const { v } = zonaDeEP(e), r = calcEP(e); if(!v || !r.ali?.ok) return; v.com.wl = +r.ali.wGeo.toFixed(2); toast(`Anexo A: la losa aligerada de ${v.n} quedó con ${fx(v.com.wl, 2)} kN/m².`); re(); };
  $$('[data-epcub]').forEach(b => b.onclick = () => { e.cubModo = b.dataset.epcub; re(); pintarLateralCon(); });
  const ir = $('#epIrR'); if(ir) ir.onclick = () => { guardarMemoria(); tabD = 'ent'; ir_(`#/m/${S.m.id}/R`); };
  const ad = $('#epAnxDesc'); if(ad) ad.oninput = () => { (e.anx = e.anx || { archivos:[] }).desc = ad.value; guardarMemoria(); };
  $$('[data-epaver]').forEach(b => b.onclick = async () => { const a = e.anx.archivos[+b.dataset.epaver]; const u = await urlDe(a.path); if(u) window.open(u, '_blank', 'noopener'); });
  $$('[data-epadel]').forEach(b => b.onclick = async () => { const L = e.anx.archivos, a = L[+b.dataset.epadel]; if(!confirm(`¿Quitar «${a.nombre}»?`)) return;
    try{ await sb.storage.from(BUCKET).remove([a.path]); }catch(er){ console.warn(er); } L.splice(+b.dataset.epadel, 1); re(); });
  const su = $('#epAnxSub'); if(su) su.onclick = async () => {
    const fs = (await elegirArchivos('application/pdf,.pdf')).filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'); if(!fs.length) return;
    const A = e.anx = e.anx || { archivos:[] }; A.archivos = A.archivos || [];
    for(const f of fs){ if(f.size > 50 * 1024 * 1024){ toast(`«${f.name}» pesa más de 50 MB. Comprímalo antes de subirlo.`, 6000); continue; }
      try{ toast(`Subiendo «${f.name}»…`, 30000); const pags = await contarPaginas(await f.arrayBuffer());
        const path = `${S.m.id}/anexoCub/${Date.now().toString(36)}-${slugArch(f.name)}`; await subir(path, f, 'application/pdf');
        A.archivos.push({ nombre:f.name, path, kb:+(f.size / 1024).toFixed(1), pags, fecha:new Date().toISOString() }); }catch(er){ err(er, `No se pudo subir «${f.name}»`); } }
    toast('Listo.'); re(); };
  const p = $('#epProp'); if(p) p.onclick = () => { const r = calcEP(e), P = r.o && EntrepisosC.proponerVig(r.o); if(!P) return toast('Ningún perfil del catálogo cumple con esta luz: pruebe con pernos o acercando las viguetas.', 6000); e.perf = P.perf; e.t = P.t; re(); };
  const d = $('#epDel'); if(d) d.onclick = () => { if(!confirm(`¿Eliminar ${e.nom}?`)) return; X.ent = X.ent.filter(q => q !== e); selEP = X.ent[0]?.id; guardarMemoria(); paneAnexoD(); };
}

// ── Losa maciza: editor, dibujo del tablero (bordes que se tocan para cambiarlos) y tabla de acero ──
function svgTableroEP(e, M){
  const dos = (e.dirs || '2') === '2';
  if(!dos){ const tr = e.tramo || 'extremo', W = 340, y = 70;
    const ap = x => `<path d="M${x - 8} ${y + 16} L${x} ${y + 2} L${x + 8} ${y + 16} Z" fill="#94a3b8"/>`;
    let g = `<text x="10" y="18" class="vc-tx" font-weight="600">Franja de 1 m (corte)</text>`;
    const vanos = tr === 'simple' ? [[40, 300]] : tr === 'voladizo' ? [[40, 220]] : tr === 'extremo' ? [[40, 190], [190, 320]] : [[20, 120], [120, 230], [230, 330]];
    const resalta = tr === 'interior' ? 1 : 0;
    vanos.forEach(([a, b], i) => g += `<rect x="${a}" y="${y - 10}" width="${b - a}" height="10" fill="${i === resalta ? '#bfdbfe' : '#e5e7eb'}" stroke="#475569"/>`);
    if(tr === 'voladizo') g += `<rect x="20" y="${y - 30}" width="20" height="50" fill="#94a3b8"/>`; else vanos.forEach(([a, b], i) => { if(i === 0) g += tr === 'extremo' && (e.apExt || 'viga') !== 'libre' ? `<rect x="${a - 10}" y="${y - 14}" width="12" height="34" fill="#94a3b8"/>` : ap(a); g += ap(b); });
    g += `<text x="${(vanos[resalta][0] + vanos[resalta][1]) / 2}" y="${y + 34}" text-anchor="middle" class="vc-tx">ln = ${fx(nCA(e.ln), 2)} m (vano que se diseña)</text>`;
    return `<svg viewBox="0 0 ${W} 120" class="vc-svg" style="max-width:340px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px">${g}</svg>`; }
  const la = nCA(e.la) || 4, lb = nCA(e.lb) || 5, k = 220 / Math.max(la, lb), w = lb * k, hh = la * k, x0 = 60, y0 = 34;
  const bord = (key, x1, y1, x2, y2, lbl, lx, ly) => { const on = !!e[key];
    return `<g data-epb="${key}" style="cursor:pointer"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="18"/>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${on ? '#0f2a5c' : '#94a3b8'}" stroke-width="${on ? 6 : 2}" ${on ? '' : 'stroke-dasharray="6 4"'}/>
      <text x="${lx}" y="${ly}" text-anchor="middle" class="vc-tx" fill="${on ? '#0f2a5c' : '#64748b'}">${lbl}: ${on ? 'continuo' : 'discontinuo'}</text></g>`; };
  let g = `<rect x="${x0}" y="${y0}" width="${w}" height="${hh}" fill="#eef2ff" stroke="none"/>`;
  g += bord('bA1', x0, y0, x0 + w, y0, 'Borde largo', x0 + w / 2, y0 - 8) + bord('bA2', x0, y0 + hh, x0 + w, y0 + hh, 'Borde largo', x0 + w / 2, y0 + hh + 16);
  g += bord('bB1', x0, y0, x0, y0 + hh, '', 0, 0) + bord('bB2', x0 + w, y0, x0 + w, y0 + hh, '', 0, 0);
  g += `<text x="${x0 - 8}" y="${y0 + hh / 2}" text-anchor="end" class="vc-tx">${e.bB1 ? 'cont.' : 'disc.'}</text><text x="${x0 + w + 8}" y="${y0 + hh / 2}" class="vc-tx">${e.bB2 ? 'cont.' : 'disc.'}</text>`;
  g += `<text x="${x0 + w / 2}" y="${y0 + hh / 2 - 4}" text-anchor="middle" class="vc-tx">la = ${fx(la, 2)} · lb = ${fx(lb, 2)} m</text>`;
  if(M?.ok) g += `<text x="${x0 + w / 2}" y="${y0 + hh / 2 + 12}" text-anchor="middle" class="vc-tx" font-weight="600">caso ${M.caso} · m = ${fx(M.m, 2)}</text>`;
  return `<svg viewBox="0 0 ${x0 * 2 + w} ${y0 + hh + 30}" class="vc-svg" style="max-width:360px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px" role="img" aria-label="Tablero de la losa: toque un borde para cambiarlo">${g}</svg>
    <div class="hint">Toque un borde para cambiarlo entre continuo (línea gruesa) y discontinuo.</div>`;
}
function macizaEdHTML(e, r, ro){
  const c = r.c, M = r.mac, inp = (k, ph = '') => `<input data-epv="${k}" inputmode="decimal" value="${esc(e[k] ?? '')}" placeholder="${esc(ph)}" ${ro}/>`;
  const sel = (k, ops, def) => `<select data-epv="${k}" ${ro}>${ops.map(([a, b]) => `<option value="${a}" ${String(e[k] ?? def) === String(a) ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  const dos = (e.dirs || '2') === '2';
  let h = `<div class="ep-two"><div>
    <h4 class="sub"><span class="ep-n">1</span>Losa maciza de ${fx(nCA(c.e) * 1000, 0)} mm (Anexo A)</h4>
    <div class="f"><label>¿Cómo trabaja?</label><div class="seg-ep">${[['1', 'Una dirección (C.8.3.3)'], ['2', 'Dos direcciones (Tablas C.13.9)']].map(([k, t]) => `<button type="button" data-epdir="${k}" class="${(e.dirs || '2') === k ? 'on' : ''}" ${ro}>${t}</button>`).join('')}</div></div>
    <div class="fg g4" style="margin-top:8px">`;
  if(dos) h += `<div class="f"><label>Luz libre corta la (m)</label>${inp('la')}</div><div class="f"><label>Luz libre larga lb (m)</label>${inp('lb')}</div>`;
  else h += `<div class="f"><label>Luz libre ln (m)</label>${inp('ln')}</div><div class="f"><label>Vano</label>${sel('tramo', [['simple', 'simplemente apoyado'], ['extremo', 'extremo de una losa continua'], ['interior', 'interior'], ['voladizo', 'voladizo']], 'extremo')}</div>
      ${(e.tramo || 'extremo') === 'extremo' ? `<div class="f"><label>Número de vanos</label>${sel('nV', [['2', 'dos'], ['3', 'más de dos']], '3')}</div><div class="f"><label>Apoyo exterior</label>${sel('apExt', [['libre', 'sin restricción (muro)'], ['viga', 'viga de borde'], ['columna', 'columna']], 'viga')}</div>` : ''}`;
  h += `<div class="f"><label>Barra</label>${sel('bar', [['#3', '#3 (3/8")'], ['#4', '#4 (1/2")'], ['#5', '#5 (5/8")']], '#4')}</div><div class="f"><label>Recubrimiento (mm)</label>${inp('rec', '20')}</div></div>
    <h4 class="sub" style="margin-top:12px"><span class="ep-n">2</span>Deflexiones (C.9.5.2: Ie y diferidas)</h4>
    <div class="fg g4"><div class="f"><label>Elementos no estructurales</label>${sel('noEst', [['dano', 'muros que se dañan (ℓ/480)'], ['nodano', 'que no se dañan (ℓ/240)'], ['no', 'no soporta elementos']], 'dano')}</div>
      <div class="f"><label>Viva sostenida (% de L)</label>${inp('sust', '25')}</div>
      <div class="f"><label>Tiempo (ξ)</label>${sel('xi', [['1', '3 meses (1.0)'], ['1.2', '6 meses (1.2)'], ['1.4', '12 meses (1.4)'], ['2', '5 años o más (2.0)']], '2')}</div></div>
    ${!dos ? '<p class="hint" style="margin-top:4px">Coeficientes de C.8.3.3: dos o más vanos parecidos (el mayor no más de 20 % más largo que el menor), carga uniforme y L ≤ 3D.</p>' : ''}
    </div><div>${svgTableroEP(e, M)}</div></div>`;
  if(r.av.length) h += r.av.map(a => `<div class="note amber">${esc(a)}</div>`).join('');
  if(M?.ok){
    h += `<h4 class="sub" style="margin-top:14px">Acero (franja de 1 m)</h4><div class="tw"><table class="t"><thead><tr><th>Posición</th><th class="n">Mu (kN·m/m)</th><th class="n">d (mm)</th><th class="n">As req. (mm²/m)</th><th>Rige</th><th>Refuerzo</th></tr></thead><tbody>
      ${M.pos.map(p => `<tr><td>${esc(p.nom)}</td><td class="n">${p.Mu ? fx(p.Mu, 2) : '—'}</td><td class="n">${fx(p.d, 0)}</td><td class="n">${fx(p.req, 0)}</td><td>${esc(p.rige)}</td><td><b>${esc(e.bar || '#4')} c/ ${p.s} mm</b> <small class="hint">(${fx(p.AsP, 0)} mm²/m)</small></td></tr>`).join('')}</tbody></table></div>
      <p class="hint">As mín. = 0.0018·b·h = ${fx(M.Asmin, 0)} mm²/m · separación máxima ${dos ? '2h (C.13.3.2)' : '3h (C.7.6.5)'} y 450 mm; temperatura 5h y 450 mm.</p>`;
  }
  const mal = r.chk.filter(x => !x.aviso && !x.falta && x.ratio > 1);
  h += `<h4 class="sub" style="margin-top:14px">Chequeos ${r.ratio != null ? okPVC(r.cumple, r.ratio) : ''}${mal.length && esIng() ? bulbHTML(sugMacEP(e, r, mal)) : ''}</h4>${chkTablaEP(r)}`;
  if(M?.ok) h += `<details class="d-opc" style="margin-top:10px"><summary>Ver cálculo detallado</summary>${tabla(['', ''], M.pasos)}</details>`;
  return h + '</div>';
}
function sugMacEP(e, r, malos){
  const ops = [], M = r.mac;
  if(malos.some(x => x.g === 'esp')){ const hmin = malos.find(x => x.g === 'esp').dem; ops.push({ t:`Subir el espesor a ${Math.ceil(hmin / 10) * 10} mm en el Anexo A (lo común del piso)`, mejor:true }); ops.push({ t:'O calcular las deflexiones (Ie y diferidas, C.9.5.2) para justificar el espesor actual' }); }
  if(malos.some(x => x.g === 'flex')) ops.push({ t:'Usar una barra mayor (sube la separación) o subir el espesor' });
  if(malos.some(x => x.g === 'cor')) ops.push({ t:'Subir el espesor (el concreto toma todo el cortante en losas)' });
  return { tit:malos[0].t.toLowerCase(), por:malos.map(x => esc(x.t)).join('<br>'), ops };
}

// ── Losa aligerada (C.8.13, una dirección): editor, corte con los nervios y 💡 ──
const ALIG_EP = [['caseton', 'Casetón recuperable'], ['icopor', 'Icopor (casetón perdido)'], ['arcilla', 'Bloque de arcilla']];
function svgAligEP(e, A){
  const h = A?.h || nCA(e.hA) || 350, hf = A?.hf || nCA(e.hfA) || 50, bS = A?.bwS || nCA(e.bwS) || 120, bI = A?.bwI || nCA(e.bwI) || 100, s = A?.s || (nCA(e.sN) || 0.8) * 1000;
  const k = 180 / (2 * s), y0 = 36, Y = hh => y0 + hh * k * 1.6, x0 = 45, ali = e.alig || 'caseton';
  let g = `<text x="10" y="18" class="vc-tx" font-weight="600">Corte de la losa (un nervio cada ${fx(s / 1000, 2)} m)</text>`;
  g += `<rect x="${x0 - 30}" y="${y0}" width="${2 * s * k + 60}" height="${hf * k * 1.6}" fill="#cdd2d8" stroke="#64748b"/>`;
  for(let i = 0; i < 3; i++){ const cx = x0 + i * s * k, top = Y(hf), bot = Y(h);
    g += `<path d="M${cx - bS * k / 2} ${top} L${cx + bS * k / 2} ${top} L${cx + bI * k / 2} ${bot} L${cx - bI * k / 2} ${bot} Z" fill="#cdd2d8" stroke="#64748b"/>`;
    g += `<circle cx="${cx}" cy="${bot - 9}" r="3.6" fill="#2563eb"/><circle cx="${cx}" cy="${top + 7}" r="3.6" fill="#ea580c"/>`;
    g += `<path d="M${cx - 5} ${top + 10} A5 5 0 0 1 ${cx + 5} ${top + 7} L${cx - 5} ${bot - 9} A5 5 0 0 0 ${cx + 5} ${bot - 12}" fill="none" stroke="#16a34a" stroke-width="1.6"/>`;
    if(i < 2){ const a = cx + bS * k / 2 + 2, b = cx + s * k - bS * k / 2 - 2;
      g += `<rect x="${a}" y="${top + 1}" width="${b - a}" height="${bot - top - 2}" fill="${ali === 'arcilla' ? '#f4d9c6' : ali === 'icopor' ? '#f8fafc' : 'none'}" stroke="#94a3b8" stroke-dasharray="4 3"/>
        <text x="${(a + b) / 2}" y="${(top + bot) / 2 + 4}" text-anchor="middle" class="vc-tx">${ali === 'arcilla' ? 'bloque' : ali === 'icopor' ? 'icopor' : 'casetón'}</text>`; } }
  const yc = Y(h) + 18, xe = x0 + s * k;
  g += `<line x1="${x0}" y1="${yc}" x2="${xe}" y2="${yc}" stroke="#b91c1c"/><line x1="${x0}" y1="${yc - 4}" x2="${x0}" y2="${yc + 4}" stroke="#b91c1c"/><line x1="${xe}" y1="${yc - 4}" x2="${xe}" y2="${yc + 4}" stroke="#b91c1c"/>
    <text x="${(x0 + xe) / 2}" y="${yc + 14}" text-anchor="middle" class="vc-tx">s = ${fx(s / 1000, 2)} m</text>`;
  const xr = x0 + 2 * s * k + 40;
  g += `<line x1="${xr}" y1="${y0}" x2="${xr}" y2="${Y(h)}" stroke="#b91c1c"/><text x="${xr + 4}" y="${(y0 + Y(h)) / 2}" class="vc-tx">h ${fx(h, 0)}</text>
    <text x="${xr + 4}" y="${y0 + 10}" class="vc-tx">loseta ${fx(hf, 0)}</text>
    <text x="10" y="${Y(h) + 50}" class="vc-tx">nervio ${fx(bS, 0)} arriba / ${fx(bI, 0)} abajo</text>
    <circle cx="16" cy="${Y(h) + 62}" r="3.6" fill="#2563eb"/><text x="24" y="${Y(h) + 66}" class="vc-tx">abajo ${esc(e.barI || '#4')}</text>
    <circle cx="96" cy="${Y(h) + 62}" r="3.6" fill="#ea580c"/><text x="104" y="${Y(h) + 66}" class="vc-tx">arriba ${esc(e.barS || '#4')}</text>
    <line x1="176" y1="${Y(h) + 62}" x2="188" y2="${Y(h) + 62}" stroke="#16a34a" stroke-width="1.6"/><text x="194" y="${Y(h) + 66}" class="vc-tx">fleje en S (armado)</text>`;
  return `<svg viewBox="0 0 340 ${Y(h) + 80}" class="vc-svg" style="max-width:340px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px" role="img" aria-label="Corte de la losa aligerada con nervios, loseta, barras y flejes">${g}</svg>`;
}
function aligeradaEdHTML(e, r, ro){
  const A = r.ali, inp = (k, ph = '') => `<input data-epv="${k}" inputmode="decimal" value="${esc(e[k] ?? '')}" placeholder="${esc(ph)}" ${ro}/>`;
  const sel = (k, ops, def) => `<select data-epv="${k}" ${ro}>${ops.map(([a, b]) => `<option value="${a}" ${String(e[k] ?? def) === String(a) ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  const bars = [['#3', '#3 (3/8")'], ['#4', '#4 (1/2")'], ['#5', '#5 (5/8")'], ['#6', '#6 (3/4")'], ['#7', '#7 (7/8")']];
  const tr = e.tramo || 'extremo';
  let h = `<div class="ep-two"><div>
    <h4 class="sub"><span class="ep-n">1</span>Geometría (losa nervada en una dirección, C.8.13)</h4>
    <div class="fg g4"><div class="f"><label>Altura total h (mm)</label>${inp('hA', '350')}</div><div class="f"><label>Loseta (mm)</label>${inp('hfA', '60')}</div>
      <div class="f"><label>Nervio arriba (mm)</label>${inp('bwS', '120')}</div><div class="f"><label>Nervio abajo (mm)</label>${inp('bwI', '100')}</div>
      <div class="f"><label>Separación entre ejes (m)</label>${inp('sN', '0.80')}</div><div class="f"><label>Aligeramiento</label>${sel('alig', ALIG_EP, 'caseton')}</div>
      ${e.alig === 'arcilla' ? `<div class="f"><label>Peso del bloque (kN/m²)</label>${inp('wAl', '0.60')}<div class="hint">Por m² de losa (ficha del bloque)</div></div>` : ''}
      <div class="f"><label>Ducto en la loseta (mm)</label>${inp('ductoA', 'ninguno')}<div class="hint">Altura del ducto o tubería embebida (C.8.13.7)</div></div>
      <div class="f"><label>Recubrimiento (mm)</label>${inp('recA', '20')}<div class="hint">Libre hasta el fleje</div></div></div>
    ${A?.ok ? `<div class="hint" style="margin-top:4px">Peso con esta geometría: <b>${fx(A.wGeo, 2)} kN/m²</b> · en el Anexo A: ${fx(r.C.losa, 2)} kN/m²${r.wDif && esIng() ? ' <button type="button" class="btn sm" id="epPesoA">Usar este peso en el Anexo A</button>' : ''}</div>` : ''}
    <h4 class="sub" style="margin-top:12px"><span class="ep-n">2</span>Luz y apoyos de los nervios</h4>
    <div class="fg g4"><div class="f"><label>Luz libre ln (m)</label>${inp('ln')}</div><div class="f"><label>Vano</label>${sel('tramo', [['simple', 'simplemente apoyado'], ['extremo', 'extremo de una losa continua'], ['interior', 'interior'], ['voladizo', 'voladizo']], 'extremo')}</div>
      ${tr === 'extremo' ? `<div class="f"><label>Número de vanos</label>${sel('nV', [['2', 'dos'], ['3', 'más de dos']], '3')}</div><div class="f"><label>Apoyo exterior</label>${sel('apExt', [['libre', 'sin restricción (muro)'], ['viga', 'viga de borde'], ['columna', 'columna']], 'viga')}</div>` : ''}</div>
    <h4 class="sub" style="margin-top:12px"><span class="ep-n">3</span>Refuerzo (una barra por nervio)</h4>
    <div class="fg g4"><div class="f"><label>Barra abajo (corrida)</label>${sel('barI', bars, '#4')}</div>${tr !== 'simple' ? `<div class="f"><label>Barra arriba en los apoyos</label>${sel('barS', bars, '#4')}</div>` : ''}
      <div class="f"><label>Malla de la loseta</label>${sel('barL', [['Ø4', 'Ø 4 mm'], ['Ø5', 'Ø 5 mm'], ['Ø6', 'Ø 6 mm'], ['#3', '#3 (3/8")']], 'Ø5')}</div></div>
    <p class="hint" style="margin-top:4px">Los flejes en S solo sostienen las barras en su sitio: no se cuentan en el cortante (lo toma el concreto con 1.1·Vc, C.8.13.8).</p>
    <h4 class="sub" style="margin-top:12px"><span class="ep-n">4</span>Deflexiones (C.9.5.2: Ie y diferidas)</h4>
    <div class="fg g4"><div class="f"><label>Elementos no estructurales</label>${sel('noEst', [['dano', 'muros que se dañan (ℓ/480)'], ['nodano', 'que no se dañan (ℓ/240)'], ['no', 'no soporta elementos']], 'dano')}</div>
      <div class="f"><label>Viva sostenida (% de L)</label>${inp('sust', '25')}</div>
      <div class="f"><label>Tiempo (ξ)</label>${sel('xi', [['1', '3 meses (1.0)'], ['1.2', '6 meses (1.2)'], ['1.4', '12 meses (1.4)'], ['2', '5 años o más (2.0)']], '2')}</div></div>
    </div><div>${svgAligEP(e, A?.ok ? A : null)}<div style="margin-top:8px">${svgTableroEP({ ...e, dirs:'1', tramo:tr }, null)}</div></div></div>`;
  if(r.av.length) h += r.av.map(a => `<div class="note amber">${esc(a)}</div>`).join('');
  if(A?.ok){
    h += `<h4 class="sub" style="margin-top:14px">Acero por nervio · wu = ${fx(A.w, 2)} kN/m por nervio</h4><div class="tw"><table class="t"><thead><tr><th>Posición</th><th class="n">Mu (kN·m)</th><th class="n">d (mm)</th><th>Sección</th><th>Refuerzo</th><th class="n">φMn (kN·m)</th></tr></thead><tbody>
      ${A.pos.map(p => `<tr><td>${esc(p.nom)}</td><td class="n">${p.Mu ? fx(p.Mu, p.malla ? 3 : 2) : '—'}</td><td class="n">${fx(p.d, 0)}</td><td><small>${esc(p.sec)}</small></td><td><b>${p.malla ? esc(p.bar) : `1 ${esc(p.bar)}`}</b></td><td class="n">${p.cap != null ? fx(p.cap, p.malla ? 3 : 2) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const mal = r.chk.filter(x => !x.aviso && !x.falta && x.ratio > 1);
  h += `<h4 class="sub" style="margin-top:14px">Chequeos ${r.ratio != null ? okPVC(r.cumple, r.ratio) : ''}${mal.length && esIng() ? bulbHTML(sugAligEP(e, r, mal)) : ''}</h4>${chkTablaEP(r)}`;
  if(A?.ok) h += `<details class="d-opc" style="margin-top:10px"><summary>Ver cálculo detallado</summary>${tabla(['', ''], A.pasos)}</details>`;
  return h + '</div>';
}
// 💡: cada opción se recalcula con las mismas cargas (el peso nuevo de la losa se suma o resta a D)
function sugAligEP(e, r, malos){
  const A = r.ali, ops = [], DC = S.m.anexos?.DC || {};
  const base = { h:e.hA, hf:e.hfA, bwS:e.bwS, bwI:e.bwI, s:e.sN, wAl:e.alig === 'arcilla' ? e.wAl : 0, ln:e.ln, tramo:e.tramo, nV:e.nV, apExt:e.apExt, barI:e.barI, barS:e.barS, barL:e.barL, rec:e.recA, ducto:e.ductoA,
    fc:DC.fc || 21, fy:DC.fy || 420, L:r.Z.L, noEst:e.noEst, sust:e.sust, xi:e.xi };
  const prueba = (patch, txt) => { const o = { ...base }; for(const [k, v] of Object.entries(patch)) o[{ hA:'h', hfA:'hf', sN:'s' }[k] || k] = v;
    const t0 = EntrepisosC.aligerada({ ...o, D:0, L:0 }), wG = t0.ok ? t0.wGeo : A.wGeo, R = EntrepisosC.aligerada({ ...o, D:r.Z.D - A.wGeo + wG, Dlosa:wG });
    if(R.ok && R.ratio < r.ratio - 0.005) ops.push({ t:txt, r:R.ratio, todo:R.cumple, patch }); };
  const bars = ['#3', '#4', '#5', '#6', '#7'], sube = b => bars[bars.indexOf(b || '#4') + 1];
  if(malos.some(x => /Abajo/.test(x.t)) && sube(e.barI)) prueba({ barI:sube(e.barI) }, `Barra de abajo ${sube(e.barI)}`);
  if(malos.some(x => /Arriba/.test(x.t)) && sube(e.barS)) prueba({ barS:sube(e.barS) }, `Barra de arriba ${sube(e.barS)}`);
  const h0 = nCA(e.hA) || 350; for(const dh of [50, 100]) prueba({ hA:h0 + dh }, `Subir h a ${h0 + dh} mm`);
  if(malos.some(x => x.g === 'cor')){ const b0 = nCA(e.bwS) || 120, b1 = nCA(e.bwI) || 100; for(const db of [30, 50]) prueba({ bwS:b0 + db, bwI:b1 + db }, `Nervio de ${b0 + db}/${b1 + db} mm`);
    if(A.xMac > 0) ops.push({ t:`O macizar los nervios en ${fx(Math.ceil(A.xMac * 20) / 20, 2)} m desde la cara del apoyo (quitar el aligeramiento allí)` }); }
  const lo = malos.find(x => /^Loseta ≥/.test(x.t)); if(lo){ const hn = Math.ceil(lo.dem / 5) * 5; prueba({ hfA:hn }, `Loseta de ${hn} mm`); }
  const s0 = nCA(e.sN) || 0.8; if(malos.some(x => x.g !== 'geo' || /Separación|Loseta/.test(x.t))) prueba({ sN:+(s0 - 0.1).toFixed(2) }, `Acercar los nervios a ${fx(s0 - 0.1, 2)} m`);
  ops.sort((a, b) => (b.todo - a.todo) || (a.r ?? 9) - (b.r ?? 9));
  const cum = ops.filter(o => o.todo); if(cum.length) cum[0].mejor = true;
  return { tit:malos[0].t.toLowerCase(), por:malos.map(x => esc(x.t)).join('<br>'), ops };
}

// ── Cubierta liviana (31-dic, maqueta aprobada por Amo): correas (página de verificación de correas) o cálculo aparte en PDF ──
const ir_ = h => (typeof ir === 'function' ? ir(h) : (location.hash = h));
function pintarLateralCon(){ try{ if(typeof renderWS === 'function' && S.m?.tipo === 'concreto'){ const n = document.getElementById('stepsNav'); if(n) renderWS('DV'); } }catch(e){} }
function cubiertaEdHTML(e, r, ro){
  const modo = r.cubModo;
  let h = `<h4 class="sub" style="margin-top:12px">¿Cómo se revisa la cubierta?</h4>
    <div class="seg-ep">${[['correas', 'Correas (metálicas o de madera)'], ['anexo', 'Cercha u otra calculada aparte (anexo PDF)']].map(([k, t]) => `<button type="button" data-epcub="${k}" class="${modo === k ? 'on' : ''}" ${ro}>${t}</button>`).join('')}</div>`;
  if(modo === 'correas'){
    h += `<p class="hint" style="margin-top:8px">Se usa la misma verificación de correas de la revisión de cubierta: material, viento B.6.5 y cada correa con su 💡. Queda como el paso «Cubierta — correas» de la memoria.</p>`;
    if(r.cor?.length) h += `<div class="tw"><table class="t"><thead><tr><th>Correa</th><th>Luz · separación</th><th>Resultado</th></tr></thead><tbody>${r.cor.map(({ c, q }) => `<tr><td>${esc(c.nom)} · ${esc(nomSecCor(c))}</td><td>L ${fx(Correas.num(c.L), 2)} m · s ${fx(Correas.num(c.s), 2)} m</td><td>${okPVC(q.cumple, q.max)}</td></tr>`).join('')}</tbody></table></div>`;
    h += r.chk.filter(x => x.falta).map(x => `<div class="note amber">${esc(x.t)}</div>`).join('');
    h += `<div style="margin-top:8px"><button type="button" class="btn sm pri" id="epIrR">Abrir la verificación de correas →</button></div>`;
  } else {
    const A = e.anx || {}, L = A.archivos || [];
    h += `<div class="f" style="margin-top:10px"><label>Descripción (sale en la memoria)</label><textarea id="epAnxDesc" rows="2" ${ro} placeholder="Ej.: Cercha metálica tipo Pratt, calculada por separado. Ver anexo.">${esc(A.desc || '')}</textarea></div>
      ${L.length ? `<div class="tw"><table class="t"><thead><tr><th>Archivo</th><th class="n">Páginas</th><th class="n">Tamaño</th><th></th></tr></thead><tbody>${L.map((a, i) => `<tr><td>${esc(a.nombre)}</td><td class="n">${a.pags ?? '—'}</td><td class="n">${kbTxt(a.kb)}</td>
        <td style="white-space:nowrap"><button type="button" class="btn sm" data-epaver="${i}">Ver</button>${esIng() ? ` <button type="button" class="btn sm danger" data-epadel="${i}">Quitar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hint">Aún no hay archivos.</p>'}
      ${esIng() ? '<button type="button" class="btn sm pri" id="epAnxSub" style="margin-top:6px">📎 Subir PDF</button>' : ''}
      <p class="hint" style="margin-top:6px">En el Anexo D sale la fila «Calculada aparte — ver anexo» con esta descripción, y el PDF se pega en el PDF final detrás del Anexo D.</p>`;
  }
  return h + '</div>';
}
