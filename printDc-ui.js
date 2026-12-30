/* ═══ Impresión del Anexo D en el pórtico de concreto (30-dic; maqueta aprobada por Amo) ═══
   Orden de las pestañas: D-1 Zapatas, D-2 Vigas de amarre, D-3 Columnas, D-4 Vigas de entrepiso, D-5 Entrepisos,
   D-6 Elementos metálicos, D-7 Pedestales (un tipo sin elementos no sale y los números se corren).
   Decisiones de Amo (30-dic): los elementos con la misma sección y el mismo refuerzo salen AGRUPADOS con el de mayor relación,
   y el cálculo detallado completo solo va en el elemento que controla de cada tipo (en los demás, solo las tablas). */
'use strict';

// tabla de impresión (igual a la del Anexo D metálico)
const tbPD = (cab, filas) => `<table class="ax-tb"><thead><tr>${cab.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${filas.map(r => `<tr>${r.map((x, i) => `<td class="${i ? 'c' : ''}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const resPD = (ok, cumple) => !ok ? 'Sin datos' : cumple ? 'Cumple' : '<b>No cumple</b>';
const boxPD = (r, ok) => `<div class="ax-box">Relación máxima = ${fx(r, 3)} — ${ok ? 'CUMPLE' : 'NO CUMPLE'}</div>`;
const fmtPD = (c, v) => v == null || !isFinite(v) ? '—' : c.fmt === 0 ? fx(v, 0) : c.fmt === 4 ? fx(v, 4) : c.fmt === 1 ? fx(v, 1) : fx(v, 2);
// filas de chequeos de cualquier tipo: {t, dem, cap, u, ref, ok?, ratio?, aviso?, avTxt?}
function chkFilasPD(lista){
  return lista.filter(c => !c.falta).map(c => { const r = c.ratio ?? (c.cap ? c.dem / c.cap : null), ok = c.ok ?? (r != null && r <= 1 + 1e-9);
    return [`${esc(c.t)}${c.ref ? ` <small>(${esc(c.ref)})</small>` : ''}`, `${fmtPD(c, c.dem)} ${esc(c.u || '')}`, `${fmtPD(c, c.cap)} ${esc(c.u || '')}`, r != null && isFinite(r) ? fx(r, 3) : '—',
      c.aviso ? (ok ? 'Cumple' : esc(c.avTxt || 'Aviso')) : ok ? 'Cumple' : '<b>No cumple</b>']; });
}
const chkTbPD = lista => tbPD(['Chequeo', 'Demanda / valor', 'Capacidad / límite', 'Relación', 'Resultado'], chkFilasPD(lista));
// agrupa los elementos iguales: [{ rep (el de mayor relación), todos:[...] }] en el orden de la lista
function agruparPD(items, clave){
  const g = new Map();
  for(const it of items){ const k = clave(it); if(!g.has(k)) g.set(k, []); g.get(k).push(it); }
  return [...g.values()].map(todos => ({ todos, rep:todos.reduce((a, b) => (b.ratio ?? -1) > (a.ratio ?? -1) ? b : a) }));
}
const igualesPD = gr => gr.todos.length > 1 ? ` <span style="font-weight:400">(iguales: ${gr.todos.filter(x => x !== gr.rep).map(x => esc(x.nom)).join(', ')}; se presenta el de mayor relación)</span>` : '';
const controlaPD = grupos => grupos.reduce((a, b) => (b.rep.ratio ?? -1) > (a?.rep.ratio ?? -1) ? b : a, null);
const notaDetPD = (L, ctl) => ctl ? `<p>El cálculo detallado completo se presenta en el elemento que controla de este tipo (${esc(ctl.rep.nom)}); en los demás se presentan las tablas de resultados.</p>` : '';

// ─── Vigas de entrepiso ───
const armVC = (v, q) => VigasC.txtBarras(q?.T?.capas) || '—';
function vigasPrintSec(L, n){
  const X = datosDC(); if(!X.vigas.length) return '';
  const it = X.vigas.map(v => { const R = calcVC(X, v); return { v, R, nom:v.nom, ratio:R.ratio, ok:!R.err && R.ok !== false, cumple:R.cumple }; });
  const clave = ({ v, R }) => JSON.stringify([v.b, v.h, v.fc || X.fc, (v.dem || []).length, R.vanos.map(q => [Object.values(q.fl).map(f => VigasC.txtBarras(f.T.capas)), q.est.map(z => z.sCons)]), v.tor || '', v.torComp || '']);
  const G = agruparPD(it.filter(x => x.ok), clave), ctl = controlaPD(G);
  const grupoDe = x => G.find(g => g.todos.includes(x));
  let h = `<section class="ax-cont"><h3>${L}-${n} Vigas de entrepiso — NSR-10 Título C</h3>
    <p>Las vigas se diseñan con la envolvente de las combinaciones de resistencia del modelo en cada tramo entre apoyos: flexión por compatibilidad de deformaciones en las caras de los apoyos y en el centro (C.10.2), cortante a una distancia d de la cara con el refuerzo transversal colocado (C.11) y, según el sistema de disipación, el cortante por capacidad y los requisitos del Capítulo C.21.</p>
    ${tbPD(['Viga', 'Ubicación', 'Nivel', 'Sección [mm]', 'Relación D/C', 'Resultado'], it.map(x => { const g = grupoDe(x); return [`<b>${esc(x.nom)}</b>${g && g.rep !== x ? ` <small>(igual a ${esc(g.rep.nom)})</small>` : ''}`, esc(x.v.ubic || ''), esc(x.v.nivel || ''), `${esc(x.v.b)} × ${esc(x.v.h)}`, x.ok ? fx(x.ratio, 3) : '—', resPD(x.ok, x.cumple)]; }))}
    ${notaDetPD(L, ctl)}</section>`;
  G.forEach((g, i) => { const { v, R } = g.rep, sis = sisVC(v), full = g === ctl;
    const svg = svgVigaVC(v, R, -1).replace(/<text x="24" y="12"[^>]*>[^<]*<\/text>/, '<text x="24" y="12" class="vc-tx">naranja M(−) · azul M(+) · rayas: estribos (más juntos en la zona de apoyos)</text>');
    const flex = [], est = [], req = [];
    (v.dem || []).forEach((d, k) => { const q = R.vanos[k]; if(!q) return;
      for(const [key, f] of Object.entries(q.fl)){ const c = q.chk.find(c => c.g === 'flex' && c.sk === key && /^Flexión/.test(c.t));
        flex.push([esc(d.nom), esc(f.t), esc(armVC(v, f)), fx(f.Mu, 1), fx(f.F.phiMn, 1), c?.ratio != null ? fx(c.ratio, 3) : '—', q.chk.filter(c => c.sk === key).every(c => c.ok) ? 'Cumple' : '<b>No cumple</b>']); }
      for(const z of q.est) est.push([esc(d.nom), esc(z.nom) + (z.conf ? ' (confinada)' : ''), fx(z.Vu, 1), fx(z.phiVn, 1), `${esc(v.est || X.est)} c/ ${fx(z.sCons, 0)} mm · ${esc(v.ramas || X.ramas)} ramas`, fx(z.ratio, 3), q.chk.filter(c => c.zona === z.nom).every(c => c.ok) ? 'Cumple' : '<b>No cumple</b>']);
      for(const c of q.chk.filter(c => ['sis', 'def'].includes(c.g) || (c.g === 'cort' && !c.zona) || c.g === 'tor')) req.push({ ...c, t:`${d.nom}: ${c.t}` }); });
    const malReq = req.filter(c => !c.ok && !c.aviso);
    h += `<section class="ax-cont"><h4>${L}-${n}.${i + 1} ${esc(v.nom)} — ${esc(v.ubic || '')} · ${esc(v.nivel || '')} · ${esc(v.b)} × ${esc(v.h)} mm${igualesPD(g)}</h4>
      <div class="ax-mapas" style="grid-template-columns:1fr"><figure>${svg}<figcaption>Alzado con la envolvente de momentos y las zonas de estribos</figcaption></figure></div>
      <table class="ax-kv"><tr><td>f'c · fy · recubrimiento</td><td>${esc(v.fc || X.fc)} MPa · ${esc(X.fy)} MPa · ${esc(X.rec)} mm</td></tr>
        <tr><td>Sistema de disipación</td><td>${sis || 'sin requisitos sísmicos'}</td></tr>
        <tr><td>Barras corridas arriba · abajo</td><td>${esc(v.sup || '—')} · ${esc(v.inf || '—')}</td></tr>
        ${R.vanos.some(q => q.tor) ? `<tr><td>Torsión (C.11.5)</td><td>estribos cerrados con gancho de 135°${v.tor ? ` · ${esc(v.tor)} por cara lateral` : ''}${v.torComp === 'si' ? ' · torsión de compatibilidad (C.11.5.2.2)' : ''}</td></tr>` : ''}
        <tr><td>Elementos del modelo</td><td>${esc(v.frames || '')}</td></tr></table>
      <h4>Flexión</h4>${tbPD(['Tramo', 'Sección', 'Barras', 'Mu [kN·m]', 'φMn [kN·m]', 'Relación', 'Resultado'], flex)}
      <h4>Cortante y estribos</h4>${tbPD(['Tramo', 'Zona', 'Vu [kN]', 'φVn [kN]', 'Colocar', 'Relación', 'Resultado'], est)}
      ${full ? `<h4>Requisitos${sis ? ` del sistema ${sis}` : ''} y revisiones</h4>${chkTbPD(req)}` : `<p>Requisitos${sis ? ` del sistema ${sis}` : ''} y revisiones: ${malReq.length ? `no cumplen ${malReq.map(c => esc(c.t)).join('; ')}` : 'todos cumplen'}.</p>`}
      ${boxPD(R.ratio, R.cumple)}
      ${full ? `<h4>Cálculo detallado</h4>${(v.dem || []).map((d, k) => R.vanos[k] ? `<p><b>Tramo ${esc(d.nom)}</b> — L = ${fx(d.L, 2)} m · d = ${fx(R.vanos[k].d, 1)} mm${R.vanos[k].Vsis ? ` · Ve = ${fx(R.vanos[k].Vsis, 1)} + Vg ${fx(R.vanos[k].Vg, 1)} kN (cortante por capacidad)` : ''}</p>${chkTbPD(R.vanos[k].chk)}` : '').join('')}` : ''}</section>`;
  });
  return h;
}

// ─── Columnas ───
const armCol = c => c.forma === 'circ' ? `${c.n}${c.barI}` : `4${c.barE} + ${Math.max(0, 2 * (+c.nb - 2) + 2 * (+c.nh - 2))}${c.barI}`;
function colsPrintSec(L, n){
  const X = datosDC(), cols = X.cols || []; if(!cols.length) return '';
  const it = cols.map(c => { const R = calcCol(X, c); return { c, R, nom:c.nom, ratio:R.ratio, ok:R.ok, cumple:R.cumple }; });
  const clave = ({ c, R }) => JSON.stringify([c.forma, c.b, c.h, c.D, c.fc || X.fc, armCol(c), c.est || X.est, c.conf, c.ramasB, c.ramasH, R.zonas.map(z => z.sCons)]);
  const G = agruparPD(it.filter(x => x.ok), clave), ctl = controlaPD(G), sis = sisCol();
  const grupoDe = x => G.find(g => g.todos.includes(x));
  let h = `<section class="ax-cont"><h3>${L}-${n} Columnas — NSR-10 Título C</h3>
    <p>Las columnas se revisan con cada combinación de resistencia del modelo en los dos extremos de cada tramo (carga axial y momentos que actúan al mismo tiempo), con el diagrama de interacción calculado por compatibilidad de deformaciones en las dos direcciones (C.10.2, C.10.3) y flexión biaxial por el método de Bresler o la suma lineal; cortante con el refuerzo transversal colocado (C.11) y, según el sistema de disipación, el cortante por capacidad y el confinamiento del Capítulo C.21.</p>
    ${tbPD(['Columna', 'Ubicación', 'Tramo', 'Sección [mm]', 'Refuerzo', 'Relación D/C', 'Resultado'], it.map(x => { const g = grupoDe(x); return [`<b>${esc(x.nom)}</b>${g && g.rep !== x ? ` <small>(igual a ${esc(g.rep.nom)})</small>` : ''}`, esc(x.c.ubic || ''), esc(x.c.piso || ''), x.c.forma === 'circ' ? `Ø ${esc(x.c.D)}` : `${esc(x.c.b)} × ${esc(x.c.h)}`, esc(armCol(x.c)), x.ok ? fx(x.ratio, 3) : '—', resPD(x.ok, x.cumple)]; }))}
    ${notaDetPD(L, ctl)}</section>`;
  G.forEach((g, i) => { const { c, R } = g.rep, full = g === ctl, circ = c.forma === 'circ';
    const top = [...R.R].sort((a, b) => b.r - a.r).slice(0, full ? 6 : 3);
    const otros = R.chk.filter(q => (q.g !== 'flex' || /Cuant|Separación libre/.test(q.t)) && !q.zona), mal = otros.filter(q => !q.ok);
    h += `<section class="ax-cont"><h4>${L}-${n}.${i + 1} ${esc(c.nom)} — ${esc(c.ubic || '')} · ${esc(c.piso || '')} · ${circ ? `Ø ${esc(c.D)}` : `${esc(c.b)} × ${esc(c.h)}`} mm${igualesPD(g)}</h4>
      <div class="ax-mapas" style="grid-template-columns:1fr 2fr;align-items:center"><figure>${svgSecCol(c, R)}<figcaption>Sección</figcaption></figure><figure>${svgPMCol(c, R)}<figcaption>Diagrama de interacción φPn–φMn y fuerzas del modelo</figcaption></figure></div>
      <table class="ax-kv"><tr><td>f'c · fy · recubrimiento</td><td>${esc(c.fc || X.fc)} MPa · ${esc(X.fy)} MPa · ${esc(X.rec)} mm</td></tr>
        <tr><td>Refuerzo longitudinal · ρ</td><td>${esc(armCol(c))} · As = ${fx(R.B.Ast, 0)} mm² · ρ = ${fx(R.rho * 100, 2)} %</td></tr>
        <tr><td>Refuerzo transversal</td><td>${esc(c.est || X.est)} ${circ ? (c.conf === 'esp' ? 'en espiral' : 'aros') : `· ${esc(c.ramasB)} ramas ∥ b, ${esc(c.ramasH)} ramas ∥ h`}${R.s0 != null ? ` · primer estribo a ${fx(R.s0, 0)} mm` : ''}</td></tr>
        <tr><td>Altura libre lu · k · k·lu/r</td><td>${esc(c.lu)} m · ${esc(c.k || 1)} · ${fx(R.esb, 1)}${c.pDelta ? ' (el modelo incluye P-Δ)' : ''}</td></tr>
        ${R.amp ? `<tr><td>Amplificación de momentos (C.10.10.7)</td><td>δs máx. ${fx(R.amp.dsMax, 2)} (ΣPc del piso ${fx(R.amp.sPcB, 0)} / ${fx(R.amp.sPcH, 0)} kN, ${R.amp.nCol} columnas)${R.amp.dnsMax > 1 ? ` · δns máx. ${fx(R.amp.dnsMax, 2)}` : ''}; los momentos de diseño ya están amplificados</td></tr>` : ''}
        <tr><td>φPn,máx · sistema</td><td>${fx(R.dgB.phiPnMax, 0)} kN · ${sis || 'sin requisitos sísmicos'}</td></tr></table>
      <h4>Flexocompresión (combinaciones que controlan de ${R.R.length} revisadas)</h4>${tbPD(['Combinación', 'Extremo', 'Pu [kN]', 'Mub [kN·m]', 'Muh [kN·m]', 'Método', 'Relación'], top.map(f => [esc(f.c), esc(f.pos), fx(f.P, 1), fx(Math.abs(f.Mb), 1), fx(Math.abs(f.Mh), 1), esc(f.met), fx(f.r, 3)]))}
      <h4>Cortante y confinamiento</h4>${tbPD(['Zona', 'Vu,b [kN]', 'Vu,h [kN]', 'Colocar', 'φVn b / h [kN]', 'Relación', 'Resultado'], R.zonas.map(z => [esc(z.nom) + (z.conf ? ' (confinada)' : ''), fx(z.Vb, 1), fx(z.Vh, 1), `${esc(c.est || X.est)} c/ ${fx(z.sCons, 0)} mm`, `${fx(z.phiVnB, 0)} / ${fx(z.phiVnH, 0)}`, fx(z.ratio, 3), R.chk.filter(q => q.zona === z.nom).every(q => q.ok) ? 'Cumple' : '<b>No cumple</b>']))}
      ${R.VeB ? `<p>Cortante por capacidad: Ve = 2·${sis === 'DES' ? 'Mpr (1.25fy)' : 'Mn'}/lu = ${fx(R.VeB, 1)} kN (b) y ${fx(R.VeH, 1)} kN (h)${R.sinVc ? '; Vc = 0 en Lo porque Pu < Ag·f\'c/20 (C.21.6.5.2)' : ''}.</p>` : ''}
      ${full ? `<h4>Requisitos${sis ? ` del sistema ${sis}` : ''} y revisiones</h4>${chkTbPD(otros)}` : `<p>Requisitos${sis ? ` del sistema ${sis}` : ''} y revisiones: ${mal.length ? `no cumplen ${mal.map(q => esc(q.t)).join('; ')}` : 'todos cumplen'}.</p>`}
      ${boxPD(R.ratio, R.cumple)}
      ${full ? `<h4>Cálculo detallado — todos los chequeos</h4>${chkTbPD(R.chk)}` : ''}</section>`;
  });
  return h;
}

// ─── Vigas de amarre ───
function amarresPrintSec(L, n, D, Rc){
  const X = datosDC(), ama = X.ama || []; if(!ama.length) return '';
  const M = S.m.anexos?.C?.modelo;
  const it = ama.map(a => { const q = datosAma(X, a, D, Rc, M), r = VigasC.amarre(q.o); return { a, q, r, nom:a.nom, ratio:r.ratio, ok:r.ok, cumple:r.cumple }; });
  const clave = ({ a, r }) => JSON.stringify([a.b, a.h, a.sup, a.inf, a.est || X.est, a.ramas || 2, r.s, !!r.cen]);
  const G = agruparPD(it.filter(x => x.ok), clave), ctl = controlaPD(G);
  const grupoDe = x => G.find(g => g.todos.includes(x));
  let h = `<section class="ax-cont"><h3>${L}-${n} Vigas de amarre — NSR-10 Título C</h3>
    <p>Las vigas de amarre unen las zapatas y resisten una fuerza axial de tensión o compresión igual a 0.25·Aa·Pu de la columna más cargada (C.15.13.1, A.3.6.4.2), con Pu de las combinaciones sin sismo ni viento, junto con su peso propio. Cuando una de las zapatas es medianera o esquinera, la viga trabaja además como centradora y toma el momento Mu = Pu·e. La tensión y la flexión se combinan de forma lineal, del lado seguro.</p>
    ${tbPD(['Viga', 'Une', 'Sección [mm]', 'Refuerzo arriba / abajo', 'Relación D/C', 'Resultado'], it.map(x => { const g = grupoDe(x); return [`<b>${esc(x.nom)}</b>${g && g.rep !== x ? ` <small>(igual a ${esc(g.rep.nom)})</small>` : ''}`, `${esc(nomZ(D, x.a.zI))} – ${esc(nomZ(D, x.a.zD))}${x.r.cen ? ' (centradora)' : ''}`, `${esc(x.a.b)} × ${esc(x.a.h)}`, `${esc(x.a.sup || '—')} / ${esc(x.a.inf || '—')}`, x.ok ? fx(x.ratio, 3) : '—', resPD(x.ok, x.cumple)]; }))}
    ${notaDetPD(L, ctl)}</section>`;
  G.forEach((g, i) => { const { a, q, r } = g.rep, full = g === ctl, mal = r.chk.filter(c => !c.ok);
    h += `<section class="ax-cont"><h4>${L}-${n}.${i + 1} ${esc(a.nom)} — ${r.cen ? 'viga centradora' : 'viga de amarre'} ${esc(nomZ(D, a.zI))} a ${esc(nomZ(D, a.zD))} · ${esc(a.b)} × ${esc(a.h)} mm${igualesPD(g)}</h4>
      <div class="ax-mapas" style="grid-template-columns:1fr"><figure>${svgAma(a, q, r)}<figcaption>Planta de la viga con sus zapatas</figcaption></figure></div>
      <table class="ax-kv"><tr><td>f'c · fy · recubrimiento</td><td>${esc(X.fc)} MPa · ${esc(X.fy)} MPa · ${esc(X.rec)} mm</td></tr>
        <tr><td>Refuerzo arriba · abajo</td><td>${esc(a.sup || '—')} · ${esc(a.inf || '—')}</td></tr>
        <tr><td>Estribos</td><td>${esc(a.est || X.est)} c/ ${fx(r.s, 0)} mm · ${esc(a.ramas || 2)} ramas, cerrados en toda la longitud</td></tr></table>
      <h4>Fuerzas de diseño</h4>${tbPD(['Concepto', 'Valor', 'De dónde sale'], [
        [`Pu de ${esc(nomZ(D, a.zI))}`, `${fx(q.pI.Pu, 1)} kN`, esc(q.pI.txt)], [`Pu de ${esc(nomZ(D, a.zD))}`, `${fx(q.pD.Pu, 1)} kN`, esc(q.pD.txt)],
        ['Fuerza axial 0.25·Aa·Pu', `${fx(r.T, 1)} kN`, `Aa = ${fx(q.o.Aa, 2)}, columna más cargada`], ['Peso propio mayorado', `${fx(r.wu, 2)} kN/m`, `Mu = ${fx(r.Mg, 1)} kN·m`],
        ...(r.cen ? [['Centradora: Mu = Pu·e · Vu', `${fx(r.Mc, 1)} kN·m · ${fx(r.Vu - r.Vg, 1)} kN`, `e = ${fx(r.e, 2)} m, Pu = ${fx(r.PuE, 1)} kN`]] : [])])}
      ${full ? `<h4>Chequeos</h4>${chkTbPD(r.chk)}<p>d = ${fx(r.d, 1)} mm · φMn arriba ${fx(r.fS.phiMn, 1)} / abajo ${fx(r.fI.phiMn, 1)} kN·m · φTn = ${fx(r.phiTn, 1)} kN · φPn,máx = ${fx(r.phiPn, 0)} kN · Vc = ${fx(r.VcN, 1)} kN (con la tensión) · φVn = ${fx(r.phiVn, 1)} kN.</p>`
        : `${tbPD(['Chequeo', 'Relación', 'Resultado'], r.chk.filter(c => c.ratio != null).map(c => [esc(c.t), fx(c.ratio, 3), c.ok ? 'Cumple' : '<b>No cumple</b>']))}${mal.length ? `<p>No cumplen: ${mal.map(c => esc(c.t)).join('; ')}.</p>` : ''}`}
      ${boxPD(r.ratio, r.cumple)}</section>`;
  });
  return h;
}

// ─── Entrepisos ───
function entPrintSec(L, n){
  const X = datosDC(), ent = X.ent || []; if(!ent.length) return '';
  const it = ent.map(e => { const r = calcEP(e); return { e, r, nom:e.nom, ratio:r.ratio, ok:r.ok && !r.pend && !r.chk.some(c => c.falta), cumple:r.cumple }; });
  const campos = { maciza:['dirs', 'bar', 'rec', 'ln', 'tramo', 'nV', 'apExt', 'la', 'lb', 'bA1', 'bA2', 'bB1', 'bB2'], aligerada:['hA', 'hfA', 'bwS', 'bwI', 'sN', 'alig', 'barI', 'barS', 'barL', 'recA', 'ln', 'tramo', 'nV', 'apExt'],
    deck:['luz', 'perf', 't', 'Fy', 'Lv', 'con', 'dP', 'porValle', 'sepV', 'apunt'], colmena:['luz'], placa:['luz'] };
  const clave = ({ e, r }) => JSON.stringify([r.tipo, e.cubModo || '', r.tipo === 'cubierta' ? e.id : '', r.c?.e, r.c?.hd, r.c?.pfT, r.c?.pfAp, r.c?.tp, (campos[r.tipo] || []).map(k => e[k])]);
  const G = agruparPD(it.filter(x => x.ok), clave), ctl = controlaPD(G);
  const grupoDe = x => G.find(g => g.todos.includes(x));
  let h = `<section class="ax-cont"><h3>${L}-${n} Entrepisos — NSR-10 Título C</h3>
    <p>Cada entrepiso se revisa con la carga muerta y la viva de su zona del avalúo de cargas (Anexo A). Las placas de fabricante (placa fácil y lámina de metaldeck) se comparan con las tablas del fabricante; las viguetas metálicas del metaldeck se diseñan como sección cajón de dos perfiles C formados en frío (NSR-10 F.4); las losas macizas con los coeficientes de C.8.3.3 (una dirección) o las Tablas C.13.9 (dos direcciones); y las losas aligeradas como nervios en T según C.8.13. Las deflexiones se revisan con los límites de la Tabla C.9.5(b).</p>
    ${tbPD(['Entrepiso', 'Nivel · zona', 'Tipo', 'Relación D/C', 'Resultado'], it.map(x => { const g = grupoDe(x); return [`<b>${esc(x.nom)}</b>${g && g.rep !== x ? ` <small>(igual a ${esc(g.rep.nom)})</small>` : ''}`, `${esc(x.r.v?.n || '')} · ${esc(x.r.z?.n || '')}`, esc(TIPO_EP[x.r.tipo] || x.r.tipo || ''), x.ok && x.ratio != null ? fx(x.ratio, 3) : x.r.cubModo === 'anexo' ? 'ver anexo' : '—', x.r.cubModo === 'anexo' && x.ok ? 'Calculada aparte' : resPD(x.ok, x.cumple)]; }))}
    ${notaDetPD(L, ctl)}</section>`;
  G.forEach((g, i) => { const { e, r } = g.rep, full = g === ctl, tipo = r.tipo, M = r.mac, A = r.ali, V = r.vig?.ok ? r.vig : null;
    let fig = '', acero = '', pasos = null;
    if(tipo === 'maciza' && M?.ok){ fig = svgTableroEP(e, M).replace(/<div class="hint">[\s\S]*?<\/div>/, ''); pasos = M.pasos;
      acero = tbPD(['Posición', 'Mu [kN·m/m]', 'd [mm]', 'As req. [mm²/m]', 'Rige', 'Refuerzo'], M.pos.map(p => [esc(p.nom), p.Mu ? fx(p.Mu, 2) : '—', fx(p.d, 0), fx(p.req, 0), esc(p.rige), `${esc(e.bar || '#4')} c/ ${p.s} mm`])); }
    else if(tipo === 'aligerada' && A?.ok){ fig = svgAligEP(e, A); pasos = A.pasos;
      acero = tbPD(['Posición', 'Mu [kN·m]', 'd [mm]', 'Sección', 'Refuerzo', 'φMn [kN·m]'], A.pos.map(p => [esc(p.nom), p.Mu ? fx(p.Mu, p.malla ? 3 : 2) : '—', fx(p.d, 0), esc(p.sec), p.malla ? esc(p.bar) : `1 ${esc(p.bar)} por nervio`, p.cap != null ? fx(p.cap, p.malla ? 3 : 2) : '—'])); }
    else if(tipo === 'deck'){ fig = svgDeckEP(e, r); pasos = V?.pasos; }
    else if(tipo === 'cubierta') fig = '';
    else fig = svgCapasCA(datosCA(), r.c);
    const datos = tipo === 'maciza' ? `losa maciza de ${fx(nCA(r.c.e) * 1000, 0)} mm, ${(e.dirs || '2') === '2' ? 'en dos direcciones' : 'en una dirección'}`
      : tipo === 'aligerada' ? `losa aligerada h ${esc(e.hA || 350)} mm, loseta ${esc(e.hfA || 60)} mm, nervios ${esc(e.bwS || 120)}/${esc(e.bwI || 100)} mm cada ${esc(e.sN || 0.8)} m`
      : tipo === 'deck' ? `metaldeck h ${esc(r.c.hd || 100)} mm con viguetas ${V ? `${esc(V.nom)}×${esc(V.t)}` : esc(e.perf)} en cajón cada ${fx(r.luz, 2)} m (${e.con === 'pernos' ? 'con pernos soldados' : 'sin conectores'})`
      : tipo === 'cubierta' ? (r.cubModo === 'anexo' ? `cubierta liviana calculada aparte — ver anexo${r.anx?.desc ? `: ${esc(r.anx.desc)}` : ''}${(r.anx?.archivos || []).length ? ` (${r.anx.archivos.map(a => esc(a.nombre)).join(', ')})` : ''}` : 'cubierta liviana revisada con sus correas (ver «Verificación de correas de la cubierta»)')
      : esc(TIPO_EP[tipo] || tipo);
    h += `<section class="ax-cont"><h4>${L}-${n}.${i + 1} ${esc(e.nom)} — ${esc(r.v?.n || '')} · ${esc(r.z?.n || '')}${igualesPD(g)}</h4>
      <div class="ax-mapas" style="grid-template-columns:1fr${tipo === 'deck' || tipo === 'aligerada' ? ' 1fr' : ''};align-items:start"><figure>${fig}</figure>
        ${tipo === 'aligerada' ? `<figure>${svgTableroEP({ ...e, dirs:'1', tramo:e.tramo || 'extremo' }, null).replace(/<div class="hint">[\s\S]*?<\/div>/, '')}</figure>` : ''}</div>
      <table class="ax-kv"><tr><td>Entrepiso</td><td>${datos}</td></tr><tr><td>D (con la losa) · L</td><td>${fx(r.Z.D, 2)} · ${fx(r.Z.L, 2)} kN/m²</td></tr></table>
      ${acero}
      ${r.cubModo === 'anexo' ? '' : chkTbPD(r.chk)}
      ${r.av.map(a => `<p class="ax-nota">${esc(a)}</p>`).join('')}
      ${r.cubModo === 'anexo' ? '' : boxPD(r.ratio, r.cumple)}
      ${full && pasos?.length ? `<h4>Cálculo detallado</h4>${tbPD(['Paso', 'Cálculo'], pasos.map(([a, b]) => [esc(a), esc(b)]))}` : ''}</section>`;
  });
  return h;
}

// ─── Anexo D completo del pórtico de concreto ───
// HTML del Anexo D de concreto (lo usan «Imprimir anexo» y la memoria completa); null si no hay elementos
async function anexoDConHTML(){
  const D = datosD(), X = datosDC();
  const hay = D.zap.length || D.ped.length || D.met.length || X.vigas.length || (X.cols || []).length || (X.ama || []).length || (X.ent || []).length;
  if(!hay) return null;
  let Rc = null; try{ Rc = await reacModelo(); }catch(e){ console.warn(e); }
  if((X.ama || []).length) refrescarZapAma(X, D, Rc);
  let G = null; if(D.met.length) try{ G = await filasModelo(); }catch(e){ console.warn(e); }
  const Rs = D.met.map(e => ({ e, R:calcMet(e, G) })); if(D.met.length) await calcFlTodos(D.met);
  const L = 'D', partes = []; let n = 0;
  const cim = (el, t) => { try{ return calcCim(el, t, D, Rc); }catch(e){ console.warn(e); return { ok:false }; } };
  const zs = D.zap.map(z => ({ z, X:cim(z, 'zap') })).filter(x => x.X.ok);
  const ps = D.ped.map(p => ({ p, X:cim(p, 'ped') })).filter(x => x.X.ok);
  if(zs.length) partes.push(await zapPrintSec(zs, D, L, ++n));
  let s;
  if((s = amarresPrintSec(L, n + 1, D, Rc))) { n++; partes.push(s); }
  if((s = colsPrintSec(L, n + 1))) { n++; partes.push(s); }
  if((s = vigasPrintSec(L, n + 1))) { n++; partes.push(s); }
  if((s = entPrintSec(L, n + 1))) { n++; partes.push(s); }
  if(Rs.length){ n++; partes.push(metPrintSec(Rs, L, n)); }
  if(ps.length) partes.push(pedPrintSec(ps, D, L, ++n));
  if((s = await despPrintSec(L, n + 1))) { n++; partes.push(s); }
  guardarMemoria();
  const m = S.m, f = m.ficha, c = S.cfg;
  const fecha = f.fecha ? new Date(f.fecha + 'T12:00').toLocaleDateString('es-CO', { month:'long', year:'numeric' }) : '';
  return `<div class="ax"><section>
    <div class="ax-hd"><div class="ax-t">ANEXO ${L} - DISEÑO DE ELEMENTOS</div><div class="ax-n">NSR-10 Título C${Rs.length ? ' y Título F' : ''}</div><div class="ax-n2">Pórtico de concreto reforzado</div>
      <table class="ax-id"><tr><td><b>Proyecto:</b></td><td>${esc(f.proyecto || m.titulo || '')}</td><td><b>Ingeniero:</b></td><td>${esc((c.nombre_firma || '').replace(/^ING\.\s*/, ''))}</td></tr>
      <tr><td><b>Proyecto No.:</b></td><td>${esc(m.consecutivo)}</td><td><b>Fecha:</b></td><td>${esc(fecha)}</td></tr></table></div>
    <p>Este anexo presenta el diseño de los elementos de la estructura en este orden: ${['zapatas', 'vigas de amarre', 'columnas', 'vigas de entrepiso', 'entrepisos', 'elementos metálicos', 'pedestales'].filter((_, k) => [zs.length, (X.ama || []).length, (X.cols || []).length, X.vigas.length, (X.ent || []).length, Rs.length, ps.length][k]).join(', ')}. Los elementos con la misma sección y el mismo refuerzo se agrupan y se presenta el de mayor relación demanda/capacidad.</p></section>
    ${partes.join('')}</div>`;
}
async function imprimirDCon(){
  toast('Calculando todos los elementos…', 20000);
  const h = await anexoDConHTML(); if(!h) return toast('No hay elementos para imprimir.');
  $('#print-area').innerHTML = h;
  await document.fonts.ready; toast('Listo.', 800); imprimirConMargen(`${S.m.consecutivo}_ANEXO_D`);
}
