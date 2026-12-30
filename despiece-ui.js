/* Despiece del refuerzo del pórtico de concreto (31-dic, maqueta aprobada por Amo) — pestaña «Despiece» del Anexo D.
   Vigas de entrepiso (alzado con barras, bastones, ganchos, traslapos y estribos), columnas (elevación por línea de columnas),
   vigas de amarre y zapatas. Cartilla con marcas «VG3-1», forma y medidas; resumen de kilos y varillas de 6 m (largo editable);
   descarga en Excel (.xlsx) y CSV para Revit. Cálculo en calc/despiece.js. */
let selDesp = '';   // elemento que se dibuja ('' = el primero)

function datosDesp(){ const X = datosDC(); X.desp = X.desp || { Lmax:6 }; return X; }

// Arma todas las piezas del proyecto (async: las zapatas necesitan las reacciones del modelo)
async function armarDespiece(){
  const X = datosDesp(), D = datosD(), o = { rec:+X.rec || 40, fc:+X.fc || 21, fy:+X.fy || 420, est:X.est, ramas:X.ramas, Lmax:(+X.desp.Lmax || 6) * 1000, parse:VigasC.parseBarras };
  const out = { piezas:[], vigas:[], cols:[], avisos:[] };
  for(const v of X.vigas || []){ let R = null; try{ R = calcVC(X, v); }catch(e){ console.warn(e); }
    if(!v.sup && !v.inf){ out.avisos.push(`${v.nom}: sin refuerzo escrito.`); continue; }
    const r = Despiece.viga({ ...v, fc:v.fc || X.fc }, R, { ...o, fc:+(v.fc || X.fc) || 21 }); out.piezas.push(...r.piezas); out.vigas.push({ v, dib:r.dib }); }
  // columnas: líneas por planta (misma x, y), de abajo hacia arriba
  const lin = new Map();
  for(const c of X.cols || []){ const k = String(c.key || '').split('|').slice(0, 2).join('|') || c.id; if(!lin.has(k)) lin.set(k, []); lin.get(k).push(c); }
  for(const L of lin.values()){ L.sort((a, b) => a.z0 - b.z0);
    const cs = L.map(c => { let R = null; try{ R = calcCol(X, c); }catch(e){ console.warn(e); } return { c, R }; });
    const r = Despiece.lineaColumnas(cs, o); out.piezas.push(...r.piezas); out.cols.push({ L, dib:r.dib }); }
  for(const a of X.ama || []){ const zI = D.zap.find(z => z.id === a.zI), zD = D.zap.find(z => z.id === a.zD);
    const med = z => ((a.dir === 'Y' ? +z?.by : +z?.bx) || 0.4) * 500;
    if(!a.sup || !a.inf || !(+a.L > 0)){ out.avisos.push(`${a.nom}: falta el refuerzo o la luz.`); continue; }
    out.piezas.push(...Despiece.amarre({ ...a, ubic:`${zI?.nom || '?'} a ${zD?.nom || '?'}` }, o, med(zI), med(zD)).piezas); }
  if(D.zap.length){ let Rc = null; try{ Rc = await reacModelo(); }catch(e){ console.warn(e); }
    for(const z of D.zap){ let Z = null; try{ Z = calcCim(z, 'zap', D, Rc); }catch(e){ console.warn(e); }
      if(!Z?.ok){ out.avisos.push(`${z.nom}: sin calcular (faltan cargas); no entra en el despiece.`); continue; }
      out.piezas.push(...Despiece.zapata({ ...z, rec:z.rec ?? 0.075 }, Z, o).piezas); } }
  out.filas = Despiece.cartilla(out.piezas); out.compra = Despiece.compra(out.filas, o.Lmax); out.o = o;
  return out;
}

const TIPO_DESP = { VG:'Vigas de entrepiso', CL:'Columnas', VA:'Vigas de amarre', Z:'Zapatas' };
const tipoDeMarca = pref => (pref.match(/^[A-Z]+/) || [''])[0];

// Dibujo pequeño de la forma de cada barra (cartilla)
function svgFormaDesp(f, w = 64, h = 22){
  const c = '#334155', st = `fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"`;
  if(f.forma === 'est') return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect x="20" y="2" width="22" height="18" ${st}/><path d="M20 6 L27 12" ${st}/></svg>`;
  if(f.forma === 'gS') return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="M12 6 L16 3 L48 3 L48 19 L52 16" ${st}/></svg>`;
  if(f.forma === 'aro') return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><circle cx="32" cy="11" r="9" ${st}/><path d="M32 2 L37 7" ${st}/></svg>`;
  if(f.forma === 'U') return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="M4 18 L4 4 L60 4 L60 18" ${st}/></svg>`;
  if(f.forma === 'L') return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="M4 18 L4 4 L60 4" ${st}/></svg>`;
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="M4 11 L60 11" ${st}/></svg>`;
}
const mDesp = x => x ? fx(x / 1000, 2) : '';
function medidasDesp(f){
  if(f.forma === 'est') return `${mDesp(f.A)} × ${mDesp(f.B)} · gancho 135° de ${mDesp(f.C)}`;
  if(f.forma === 'gS') return `${mDesp(f.B)} · ganchos de ${mDesp(f.A)}`;
  if(f.forma === 'aro') return `Ø ${mDesp(f.B)} · gancho 135° de ${mDesp(f.A)}`;
  return [['A', f.A], ['B', f.B], ['C', f.C]].filter(([, v]) => v).map(([k, v]) => `${k} ${mDesp(v)}`).join(' · ');
}

// Alzado de una viga con su refuerzo
function svgVigaDesp(v, dib, filas){
  const W = 760, ml = 30, mr = 30, span = dib.x1 - dib.x0, k = (W - ml - mr) / span, X = x => ml + (x - dib.x0) * k;
  const yT = 58, hB = 64, yB = yT + hB, az = '#1d4ed8', na = '#c2410c', ve = '#15803d', gr = '#64748b';
  const marca = (pos, bar) => filas.filter(f => f.pref === v.nom.replace(/[^A-Za-z0-9]/g, '') && f.bar === bar && f.pos.startsWith(pos)).map(f => f.marca).join(', ');
  let s = `<svg viewBox="0 0 ${W} 236" width="100%" style="max-width:${W}px" font-family="system-ui,sans-serif">
    <rect x="${X(dib.x0)}" y="${yT}" width="${span * k}" height="${hB}" fill="#f8fafc" stroke="#94a3b8"/>`;
  // apoyos (columnas) y ejes
  dib.tr.forEach((t, i) => { const pon = (xa, a) => { s += `<rect x="${X(xa - a)}" y="${yB}" width="${2 * a * k}" height="22" fill="#e2e8f0" stroke="#94a3b8"/><rect x="${X(xa - a)}" y="${yT - 18}" width="${2 * a * k}" height="18" fill="#e2e8f0" stroke="#94a3b8"/>`; };
    if(t.tipo !== 'volI') pon(t.x, t.aI); if(i === dib.tr.length - 1 && t.tipo !== 'volD') pon(t.x + t.L, t.aD);
    s += `<line x1="${X(t.x)}" y1="${yB + 30}" x2="${X(t.x + t.L)}" y2="${yB + 30}" stroke="${gr}"/><line x1="${X(t.x)}" y1="${yB + 26}" x2="${X(t.x)}" y2="${yB + 34}" stroke="${gr}"/><line x1="${X(t.x + t.L)}" y1="${yB + 26}" x2="${X(t.x + t.L)}" y2="${yB + 34}" stroke="${gr}"/>
      <text x="${X(t.x + t.L / 2)}" y="${yB + 44}" font-size="10" text-anchor="middle" fill="${gr}">${fx(t.L / 1000, 2)} m · ${esc(t.nom || '')}</text>`; });
  // estribos
  for(const e of dib.est){ const M = e.marcas, paso = Math.max(1, Math.ceil(M.length / 70)); M.forEach((m, i) => { if(i % paso) return; s += `<line x1="${X(m.x)}" y1="${yT + 3}" x2="${X(m.x)}" y2="${yB - 3}" stroke="${ve}" stroke-width=".8" opacity=".75"/>`; });
    const t = dib.tr[e.k]; s += `<text x="${X(t.x + t.L / 2)}" y="${yB + 58}" font-size="9.5" text-anchor="middle" fill="${ve}">E${esc(dib.est0 || '')} c/ ${e.sA} en ${fx(e.zona / 1000, 2)} m${e.sC ? ` · c/ ${e.sC} centro` : ''}</text>`; }
  // barras
  const yDe = { sup:yT + 6, sup2:yT + 12, inf:yB - 6, inf2:yB - 12, med:yT + hB / 2 };
  const etiq = []; 
  for(const b of dib.barras){ const y = yDe[b.y], col = b.arriba ? na : az, dash = b.tipo === 'bas' ? ' stroke-dasharray="6 3"' : '', g = b.arriba ? 1 : -1;
    const x0 = X(b.x0), x1 = X(b.x1);
    if(b.partes > 1 && b.lap){ const ms = b.laps?.length ? b.laps : [...Array(b.partes - 1)].map((_, i) => b.x0 + (b.x1 - b.x0) * (i + 1) / b.partes), l = b.lap / 2;
      const cortes = [b.x0, ...ms.flatMap(m => [m + l, m - l]), b.x1];
      for(let i = 0; i < cortes.length; i += 2) s += `<line x1="${X(cortes[i])}" y1="${y + (i / 2 % 2 ? 3 * g : 0)}" x2="${X(cortes[i + 1])}" y2="${y + (i / 2 % 2 ? 3 * g : 0)}" stroke="${col}" stroke-width="2"${dash}/>`;
      ms.forEach(m => { s += `<text x="${X(m)}" y="${y + (b.arriba ? 16 : -8)}" font-size="8.5" text-anchor="middle" fill="${col}">traslapo ${fx(b.lap / 1000, 2)}</text>`; }); }
    else s += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${col}" stroke-width="2"${dash}/>`;
    if(b.tipo === 'corr' || Math.abs(b.x0 - (dib.x0 + 40)) < 1 || Math.abs(b.x1 - (dib.x1 - 40)) < 1){ const p = 10 * g;
      if(b.tipo === 'corr' || Math.abs(b.x0 - (dib.x0 + 40)) < 1) s += `<line x1="${x0}" y1="${y}" x2="${x0}" y2="${y + p}" stroke="${col}" stroke-width="2"/>`;
      if(b.tipo === 'corr' || Math.abs(b.x1 - (dib.x1 - 40)) < 1) s += `<line x1="${x1}" y1="${y}" x2="${x1}" y2="${y + p}" stroke="${col}" stroke-width="2"/>`; }
    etiq.push({ x:b.tipo === 'corr' ? Math.min(x0 + 90, (x0 + x1) / 2) : (x0 + x1) / 2, arriba:b.arriba, t:`${marca(b.pos, b.bar)} ${b.n}${b.bar}`, col }); }
  // etiquetas: arriba de la viga las superiores y abajo las inferiores, en filas para que no se monten
  const filasE = { true:[[], [], []], false:[[], [], []] };
  for(const e of etiq){ const w = e.t.length * 5.4 + 8, a = e.x - w / 2, c = e.x + w / 2, F = filasE[e.arriba];
    let r = F.findIndex(L => L.every(([p, q]) => c < p || a > q)); if(r < 0) r = F.length - 1; F[r].push([a, c]);
    const y = e.arriba ? yT - 26 - r * 11 : yB + 70 + r * 12; s += `<text x="${e.x}" y="${y}" font-size="9.5" text-anchor="middle" fill="${e.col}">${esc(e.t)}</text>`; }
  return s + `<text x="${W - 4}" y="232" font-size="9" text-anchor="end" fill="${gr}">Sin escala vertical. Naranja: arriba · azul: abajo · punteado: bastones · verde: estribos.</text></svg>`;
}

// Elevación de una línea de columnas (tramos de abajo hacia arriba)
function svgColDesp(dib){
  const T = dib.tramos, Ht = T.reduce((s, t) => s + t.H, 0) || 1, Hpx = 300, k = Hpx / Ht, W = 520, x0 = 150, w = 40, yb = Hpx + 30, na = '#c2410c', ve = '#15803d', gr = '#64748b';
  let s = `<svg viewBox="0 0 ${W} ${Hpx + 60}" width="100%" style="max-width:${W}px" font-family="system-ui,sans-serif">`;
  let z = 0;
  T.forEach((t, i) => { const y1 = yb - z * k, y0 = yb - (z + t.H) * k, lu = t.lu, hv = t.H - lu;
    s += `<rect x="${x0}" y="${y0}" width="${w}" height="${y1 - y0}" fill="#f8fafc" stroke="#94a3b8"/>`;
    if(hv > 0) s += `<rect x="${x0 - 30}" y="${y0}" width="${w + 60}" height="${hv * k}" fill="#e2e8f0" stroke="#94a3b8"/>`;
    if(t.conf && t.Lo){ s += `<rect x="${x0}" y="${y1 - t.Lo * k}" width="${w}" height="${t.Lo * k}" fill="#fef3c7" opacity=".8"/><rect x="${x0}" y="${y0 + hv * k}" width="${w}" height="${t.Lo * k}" fill="#fef3c7" opacity=".8"/>`; }
    const b0 = t.barras[0], lap = b0?.lap || 0, xa = x0 + 8, xb = x0 + w - 8;
    for(const xx of [xa, xb]){ s += `<line x1="${xx}" y1="${y1 + (t.barras[0]?.base ? 14 : 0)}" x2="${xx}" y2="${y0 - lap * k + (t.barras[0]?.tope ? 4 : 0)}" stroke="${na}" stroke-width="2"/>`;
      if(b0?.base) s += `<line x1="${xx}" y1="${y1 + 14}" x2="${xx + (xx === xa ? -14 : 14)}" y2="${y1 + 14}" stroke="${na}" stroke-width="2"/>`;
      if(b0?.tope) s += `<line x1="${xx}" y1="${y0 + 4}" x2="${xx + (xx === xa ? 12 : -12)}" y2="${y0 + 4}" stroke="${na}" stroke-width="2"/>`; }
    const n = Math.min(40, t.nEst || 0); for(let j = 1; j <= n; j++){ const y = y1 - (t.H * k) * j / (n + 1); s += `<line x1="${x0 + 3}" y1="${y}" x2="${x0 + w - 3}" y2="${y}" stroke="${ve}" stroke-width=".7"/>`; }
    const barTxt = t.barras.map(b => `${b.n}${b.bar}`).join(' + ');
    s += `<text x="${x0 + w + 40}" y="${(y0 + y1) / 2 - 8}" font-size="10" fill="#0f172a">${esc(t.nom)} · ${esc(t.piso)}</text>
      <text x="${x0 + w + 40}" y="${(y0 + y1) / 2 + 5}" font-size="9.5" fill="${na}">${esc(barTxt)}${lap ? ` · traslapo ${fx(lap / 1000, 2)} m arriba` : ''}</text>
      <text x="${x0 + w + 40}" y="${(y0 + y1) / 2 + 17}" font-size="9.5" fill="${ve}">${t.nEst} E · ${t.conf ? `c/ ${t.sLo} en Lo = ${fx(t.Lo / 1000, 2)} m, c/ ${t.sC} centro` : `c/ ${t.sC}`}</text>
      <text x="${x0 - 36}" y="${y1 - 3}" font-size="9" text-anchor="end" fill="${gr}">+${fx(t.z0, 2)}</text>`;
    if(i === T.length - 1) s += `<text x="${x0 - 36}" y="${y0 + 9}" font-size="9" text-anchor="end" fill="${gr}">+${fx(t.z1, 2)}</text>`;
    z += t.H; });
  return s + `<text x="4" y="${Hpx + 56}" font-size="9" fill="${gr}">Sin escala. Amarillo: zona confinada Lo · gris: nudo con la viga.</text></svg>`;
}

function cartillaHTML(filas, pref){
  const L = pref ? filas.filter(f => f.pref === pref) : filas;
  return `<div class="tw"><table class="t"><thead><tr><th>Marca</th><th>Ø</th><th class="n">Cant.</th><th>Forma</th><th>Medidas (m)</th><th class="n">Largo (m)</th><th class="n">Peso (kg)</th><th>Posición</th><th>Ubicación</th></tr></thead><tbody>
    ${L.map(f => `<tr><td><b>${esc(f.marca)}</b></td><td>${esc(f.bar)}</td><td class="n">${f.n}</td><td>${svgFormaDesp(f)}</td><td>${esc(medidasDesp(f))}</td><td class="n">${fx(f.largo / 1000, 2)}</td><td class="n">${fx(f.kg, 1)}</td><td>${esc(f.pos)}</td><td>${esc(f.ubic || '')}</td></tr>`).join('')}
    </tbody></table></div>`;
}
function resumenDespHTML(r){
  const C = r.compra, Lm = r.o.Lmax / 1000, porTipo = {};
  for(const f of r.filas){ const t = TIPO_DESP[tipoDeMarca(f.pref)] || tipoDeMarca(f.pref); porTipo[t] = (porTipo[t] || 0) + f.kg; }
  return `<div class="tw"><table class="t"><thead><tr><th>Ø</th><th class="n">Kilos netos</th><th class="n">Varillas de ${fx(Lm, 0)} m</th><th class="n">Kilos comprados</th><th class="n">Desperdicio</th></tr></thead><tbody>
    ${C.porBar.map(o => `<tr><td>${esc(o.bar)}</td><td class="n">${fx(o.neto, 1)}</td><td class="n">${o.varillas}</td><td class="n">${fx(o.comprado, 1)}</td><td class="n">${fx(o.desp * 100, 1)} %</td></tr>`).join('')}
    <tr style="font-weight:600"><td>Total</td><td class="n">${fx(C.neto, 1)}</td><td class="n">${C.varillas}</td><td class="n">${fx(C.comprado, 1)}</td><td class="n">${fx(C.desp * 100, 1)} %</td></tr></tbody></table></div>
    <div class="tw" style="margin-top:8px"><table class="t"><thead><tr><th>Tipo de elemento</th><th class="n">Kilos netos</th></tr></thead><tbody>${Object.entries(porTipo).map(([t, k]) => `<tr><td>${esc(t)}</td><td class="n">${fx(k, 1)}</td></tr>`).join('')}</tbody></table></div>`;
}

async function paneDespiece(pre = ''){
  const X = datosDesp();
  pane(pre + `<div class="card"><div class="ct">Despiece del refuerzo</div><p class="hint">Calculando el despiece…</p></div>`); activarTabsD();
  let r; try{ r = await armarDespiece(); }catch(e){ console.error(e); pane(pre + `<div class="note" style="border-left:3px solid #b91c1c">No se pudo armar el despiece: ${esc(e.message)}</div>`); return; }
  const ro = esIng() ? '' : 'disabled';
  const els = [...r.vigas.map(x => ({ k:'v:' + x.v.id, t:`${x.v.nom} · ${x.v.ubic || ''}`, pref:x.v.nom.replace(/[^A-Za-z0-9]/g, '') })), ...r.cols.map(x => ({ k:'c:' + x.L[0].id, t:`${x.L.map(c => c.nom).join(', ')} · ${x.L[0].ubic || ''}`, pref:'' }))];
  if(!els.some(e => e.k === selDesp)) selDesp = els[0]?.k || '';
  let dibujo = '';
  if(selDesp.startsWith('v:')){ const x = r.vigas.find(q => 'v:' + q.v.id === selDesp); if(x) dibujo = svgVigaDesp(x.v, x.dib, r.filas); }
  else if(selDesp.startsWith('c:')){ const x = r.cols.find(q => 'c:' + q.L[0].id === selDesp); if(x) dibujo = svgColDesp(x.dib); }
  const selEl = els.find(e => e.k === selDesp);
  let h = pre + `<div class="card"><div class="ct">Despiece del refuerzo</div>
    <div class="fg g4"><div class="f"><label>Largo de la varilla (m)</label><input data-dsp="Lmax" value="${esc(X.desp.Lmax ?? 6)}" ${ro}/><div class="hint">Las barras más largas se parten con traslapo</div></div>
      <div class="f"><label>Recubrimiento libre (mm)</label><div class="in-ro">${esc(X.rec || 40)}</div><div class="hint">El de las vigas del proyecto</div></div></div>
    <p class="hint">Reglas: gancho de 90° con pata de 12 db (C.7.1.2) en los extremos y en la cimentación; estribos cerrados con gancho de 135° de 6 db ≥ 75 mm; traslapo clase B = 1.3·ld (C.12.15, ψt = 1.3 en barras de arriba) redondeado a 5 cm; bastones de arriba hasta ln/3 desde la cara del apoyo; bastones de abajo de 0.75·ln centrados; columnas con traslapo arriba de cada piso y estribos a so dentro de Lo y del nudo. Zapatas: parrilla de cara a cara con gancho si el cálculo lo pide.</p>
    ${r.avisos.map(a => `<div class="note amber">${esc(a)}</div>`).join('')}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn sm pri" id="dspXls">⬇ Excel (cartilla y resumen)</button><button type="button" class="btn sm" id="dspCsv">⬇ CSV para Revit</button></div></div>`;
  if(!r.filas.length){ pane(h + `<div class="note">Todavía no hay elementos con refuerzo. Diseñe las vigas, columnas, amarres o zapatas y vuelva aquí.</div>`); activarDesp(X, r); return; }
  if(els.length) h += `<div class="card"><div class="ct">Dibujo del despiece</div>
    <div class="f" style="max-width:460px"><label>Elemento</label><select id="dspSel">${els.map(e => `<option value="${esc(e.k)}" ${e.k === selDesp ? 'selected' : ''}>${esc(e.t)}</option>`).join('')}</select></div>
    <div style="overflow-x:auto;margin-top:8px">${dibujo}</div>
    ${selEl?.pref ? `<h4 class="sub" style="margin-top:10px">Barras de ${esc(selEl.t.split(' · ')[0])}</h4>${cartillaHTML(r.filas, selEl.pref)}` : ''}</div>`;
  h += `<div class="card"><div class="ct">Resumen de acero</div>${resumenDespHTML(r)}</div>
    <div class="card"><div class="ct">Cartilla de hierros (${r.filas.length} marcas)</div>${cartillaHTML(r.filas)}</div>`;
  pane(h); activarDesp(X, r);
}
function activarDesp(X, r){
  activarTabsD();
  const i = $('[data-dsp="Lmax"]'); if(i) i.onchange = () => { X.desp.Lmax = i.value; guardarMemoria(); paneAnexoD(); };
  const s = $('#dspSel'); if(s) s.onchange = () => { selDesp = s.value; paneAnexoD(); };
  const nom = () => `Despiece ${S.m.consecutivo || ''}`.trim();
  const fil = () => r.filas.map(f => ({ Marca:f.marca, Elemento:f.elem, Tipo:TIPO_DESP[tipoDeMarca(f.pref)] || '', Ubicacion:f.ubic || '', Posicion:f.pos, Diametro:f.bar, db_mm:Despiece.BAR[f.bar][0], Cantidad:f.n,
    Forma:{ recta:'Recta', L:'L (gancho 90°)', U:'U (ganchos 90°)', est:'Estribo cerrado 135°', gS:'Gancho suplementario', aro:'Aro' }[f.forma] || f.forma,
    A_m:f.A ? +(f.A / 1000).toFixed(3) : '', B_m:f.B ? +(f.B / 1000).toFixed(3) : '', C_m:f.C ? +(f.C / 1000).toFixed(3) : '', Largo_m:+(f.largo / 1000).toFixed(3), Peso_kg:+f.kg.toFixed(2) }));
  const c = $('#dspCsv'); if(c) c.onclick = () => { const F = fil(); if(!F.length) return toast('No hay barras.');
    const k = Object.keys(F[0]), q = v => /[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
    const txt = '\ufeff' + [k.join(';'), ...F.map(f => k.map(x => q(typeof f[x] === 'number' ? String(f[x]).replace('.', ',') : f[x])).join(';'))].join('\r\n');
    descargarDesp(new Blob([txt], { type:'text/csv;charset=utf-8' }), nom() + '.csv'); };
  const x = $('#dspXls'); if(x) x.onclick = async () => { const F = fil(); if(!F.length) return toast('No hay barras.');
    const C = r.compra, Lm = r.o.Lmax / 1000;
    const res = [['Diámetro', 'Kilos netos', `Varillas de ${Lm} m`, 'Kilos comprados', 'Desperdicio (%)'], ...C.porBar.map(o => [o.bar, +o.neto.toFixed(1), o.varillas, +o.comprado.toFixed(1), +(o.desp * 100).toFixed(1)]),
      ['Total', +C.neto.toFixed(1), C.varillas, +C.comprado.toFixed(1), +(C.desp * 100).toFixed(1)]];
    try{ const blob = await xlsxDesp([{ nom:'Cartilla', filas:[Object.keys(F[0]), ...F.map(f => Object.values(f))] }, { nom:'Resumen', filas:res }]); descargarDesp(blob, nom() + '.xlsx'); }
    catch(e){ err(e, 'No se pudo armar el Excel'); } };
}
function descargarDesp(blob, nombre){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
// .xlsx mínimo (OOXML con textos en línea) armado con fflate
async function xlsxDesp(hojas){
  const fz = await libZip(), enc = s => fz.strToU8(s), x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; i++; while(i){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const hoja = filas => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${filas.map((f, r) => `<row r="${r + 1}">${f.map((v, c) => {
    const ref = col(c) + (r + 1); return typeof v === 'number' ? `<c r="${ref}"${r === 0 ? ' s="1"' : ''}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t>${x(v ?? '')}</t></is></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const files = {
    '[Content_Types].xml':enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels':enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml':enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet name="${x(h.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels':enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml':enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`),
  };
  hojas.forEach((h, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = enc(hoja(h.filas)); });
  return new Blob([fz.zipSync(files)], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// Impresión: sección del Anexo D de concreto
async function despPrintSec(L, n){
  let r; try{ r = await armarDespiece(); }catch(e){ console.warn(e); return ''; }
  if(!r.filas.length) return '';
  return `<section class="ax-cont"><h3>${L}-${n} Despiece del refuerzo</h3>
    <p>Cartilla de hierros del proyecto con varillas de ${fx(r.o.Lmax / 1000, 0)} m. Ganchos de 90° con pata de 12 db (C.7.1.2); estribos cerrados con gancho de 135° de 6 db y no menos de 75 mm; traslapos clase B = 1.3·ld (C.12.15) redondeados a 5 cm; bastones superiores hasta ln/3 desde la cara del apoyo y bastones inferiores de 0.75·ln centrados en el vano.</p>
    ${r.vigas.map(x => `<h4>${esc(x.v.nom)} — ${esc(x.v.ubic || '')}</h4><figure>${svgVigaDesp(x.v, x.dib, r.filas)}</figure>`).join('')}
    ${r.cols.map(x => `<h4>Columnas ${esc(x.L.map(c => c.nom).join(', '))} — ${esc(x.L[0].ubic || '')}</h4><figure>${svgColDesp(x.dib)}</figure>`).join('')}
    <h4>Resumen de acero</h4>${resumenDespHTML(r).replace(/class="tw"/g, '')}
    <h4>Cartilla de hierros</h4>${cartillaHTML(r.filas).replace(/class="tw"/g, '')}</section>`;
}
