/* Despiece del acero de refuerzo (31-dic, maqueta aprobada por Amo; decisiones: varillas de 6 m, marcas «elemento-número»
   (VG3-1), ganchos y traslapos de la norma: gancho de 90° con 12 db (C.7.1.2), estribos con gancho de 135° y 6 db ≥ 75 mm
   (C.7.1.3c / C.21.1), traslapo clase B = 1.3·ld (C.12.15) redondeado a 5 cm, ld de C.12.2.2 (ψt = 1.3 en barras superiores)).
   Cálculo puro: recibe piezas con su geometría y devuelve la cartilla (marcas, formas, largos, pesos) y la compra de varillas.
   Longitudes en mm dentro del cálculo; la cartilla sale en m. */
(function(root){
'use strict';
const BAR = { '#2':[6.4, 32], '#3':[9.5, 71], '#4':[12.7, 129], '#5':[15.9, 199], '#6':[19.1, 284], '#7':[22.2, 387], '#8':[25.4, 510], '#9':[28.7, 645], '#10':[32.3, 819] };
// nombres en pulgadas (zapatas y pedestales) → número de barra
const PULG = { '3/8"':'#3', '1/2"':'#4', '5/8"':'#5', '3/4"':'#6', '7/8"':'#7', '1"':'#8', '1-1/8"':'#9', '1-1/4"':'#10' };
const barDe = b => BAR[b] ? b : PULG[b] || null;
const kgm = b => BAR[b][1] * 0.00785;                                    // kg/m = A [mm²] × 7850 kg/m³
const up = (x, p) => Math.ceil(x / p - 1e-9) * p;
// longitud de desarrollo recta C.12.2.2 (λ = 1, ψe = 1) y traslapo clase B
function ld(b, fy, fc, arriba){ const db = BAR[b][0], k = db <= 19.1 ? 2.1 : 1.7; return Math.max(300, fy * (arriba ? 1.3 : 1) / (k * Math.sqrt(fc)) * db); }
const traslapo = (b, fy, fc, arriba) => up(1.3 * ld(b, fy, fc, arriba), 50);
// gancho estándar: desarrollo C.12.5.2 y pata de 12 db (C.7.1.2) redondeada a cm
const ldh = (b, fy, fc) => { const db = BAR[b][0]; return Math.max(8 * db, 150, 0.24 * fy / Math.sqrt(fc) * db); };
const pata = b => up(12 * BAR[b][0], 10);
const extEst = b => up(Math.max(6 * BAR[b][0], 75), 10);                // extensión del gancho de 135° de estribos y ganchos

// Parte una barra de largo recto Lr con patas pI y pD en piezas ≤ Lmax con traslapos. Devuelve [{forma, A, B, C}] (mm).
function partir(Lr, pI, pD, lap, Lmax){
  const tot = Lr + pI + pD;
  const f = (a, b, c) => a && c ? { forma:'U', A:a, B:b, C:c } : a ? { forma:'L', A:a, B:b } : c ? { forma:'L', A:c, B:b } : { forma:'recta', B:b };
  if(tot <= Lmax + 1) return [f(pI, Lr, pD)];
  const n = Math.ceil((tot - lap) / (Lmax - lap) - 1e-9), P = (tot + (n - 1) * lap) / n, out = [];
  let usado = 0;
  for(let i = 0; i < n; i++){
    const a = i === 0 ? pI : 0, c = i === n - 1 ? pD : 0;
    let b = i === n - 1 ? Lr + (n - 1) * lap - usado : Math.floor((P - a - c) / 10) * 10;
    usado += b; out.push(f(a, Math.round(b), c));
  }
  return out;
}

// Igual que partir, pero los traslapos van centrados en los puntos permitidos (cs, medidos desde el inicio de la parte recta):
// arriba en el centro de los vanos y abajo en los apoyos. Si no se puede, reparte igual (partir). Devuelve { segs, laps }.
function partirEn(Lr, pI, pD, lap, Lmax, cs){
  const tot = Lr + pI + pD;
  if(tot <= Lmax + 1 || !cs?.length) return { segs:partir(Lr, pI, pD, lap, Lmax), laps:null };
  const segs = [], laps = []; let ini = 0;
  for(let g = 0; g < 50; g++){
    const a = segs.length ? 0 : pI, cab = Lmax - a;
    if(Lr - ini + pD <= cab + 1){ segs.push({ ini, fin:Lr, a, c:pD }); break; }
    const ok = cs.filter(c => c - ini > lap && c + lap / 2 - ini <= cab && c + lap / 2 < Lr);
    if(!ok.length) return { segs:partir(Lr, pI, pD, lap, Lmax), laps:null };
    const c = Math.max(...ok); segs.push({ ini, fin:c + lap / 2, a, c:0 }); laps.push(c); ini = c - lap / 2;
  }
  const f = (a, b, c) => a && c ? { forma:'U', A:a, B:b, C:c } : a ? { forma:'L', A:a, B:b } : c ? { forma:'L', A:c, B:b } : { forma:'recta', B:b };
  return { segs:segs.map(q => f(q.a, Math.round(q.fin - q.ini), q.c)), laps };
}

// Cartilla: une las piezas iguales de cada elemento y les pone la marca «VG3-1»
// pieza: { elem, pref (VG3), grupo, pos, bar, forma, A, B, C, D (estribo: lado 2), n, ubic }
function cartilla(piezas){
  const filas = [], por = new Map();
  for(const p of piezas){
    const largo = p.forma === 'est' ? 2 * (p.A + p.B) + 2 * p.C : p.forma === 'gS' ? p.B + 2 * p.A : p.forma === 'aro' ? Math.PI * p.B + 2 * p.A : (p.A || 0) + (p.B || 0) + (p.C || 0);
    const pos = String(p.pos || '').replace(/ \(tramo \d+ de \d+\)/, ''), k = [p.pref, p.bar, p.forma, p.A || 0, p.B || 0, p.C || 0, pos].join('|');
    if(por.has(k)) { por.get(k).n += p.n; continue; }
    const f = { ...p, pos, largo:Math.round(largo / 10) * 10 }; por.set(k, f); filas.push(f);
  }
  const cnt = {};
  for(const f of filas){ cnt[f.pref] = (cnt[f.pref] || 0) + 1; f.marca = `${f.pref}-${cnt[f.pref]}`; f.kg = f.n * f.largo / 1000 * kgm(f.bar); }
  return filas;
}

// Compra: piezas cortadas de varillas de Lmax (ajuste por el primer hueco, de la más larga a la más corta)
function compra(filas, Lmax){
  const out = {};
  for(const f of filas){ const o = out[f.bar] = out[f.bar] || { bar:f.bar, piezas:[], neto:0 };
    for(let i = 0; i < f.n; i++) o.piezas.push(f.largo); o.neto += f.kg; }
  for(const o of Object.values(out)){
    const L = o.piezas.sort((a, b) => b - a), bins = [];
    for(const p of L){ const pz = Math.min(p, Lmax); let bn = null, rest = Infinity;
      for(const x of bins){ const r = x.libre - pz; if(r >= 0 && r < rest){ rest = r; bn = x; } }
      if(bn) bn.libre -= pz; else bins.push({ libre:Lmax - pz }); }
    o.varillas = bins.length; o.comprado = bins.length * Lmax / 1000 * kgm(o.bar); o.desp = o.comprado > 0 ? 1 - o.neto / o.comprado : 0;
    delete o.piezas;
  }
  const L = Object.values(out).sort((a, b) => BAR[a.bar][0] - BAR[b.bar][0]);
  const neto = L.reduce((s, o) => s + o.neto, 0), comp = L.reduce((s, o) => s + o.comprado, 0);
  return { porBar:L, neto, comprado:comp, varillas:L.reduce((s, o) => s + o.varillas, 0), desp:comp > 0 ? 1 - neto / comp : 0 };
}

// ── Generadores por tipo de elemento ──
// Barras de un texto «3#5 + 2#4 / 2#4» → [{n, b}]
function grupos(txt, parse){ const P = parse(txt); return P.capas.flat().filter(g => g.n > 0).map(g => ({ n:g.n, b:g.b })); }

// Viga de entrepiso: v (datos), R (VigasC.disenarViga), o {rec, fc, fy, Lmax, parse}
function viga(v, R, o){
  const pref = v.nom.replace(/[^A-Za-z0-9]/g, ''), rec = o.rec, b = +v.b, h = +v.h, P = [], dib = { barras:[], est:[], ap:[] };
  const dem = v.dem || [], Lax = dem.reduce((s, D) => s + D.L * 1000, 0); if(!dem.length) return { piezas:P, dib };
  const x0 = dem[0].tipo === 'volI' ? 0 : -dem[0].aI * 1000, xL = dem[dem.length - 1].tipo === 'volD' ? Lax : Lax + dem[dem.length - 1].aD * 1000;
  dib.x0 = x0; dib.x1 = xL; dib.h = h; let acc = 0; dib.tr = dem.map(D => { const t = { x:acc, L:D.L * 1000, aI:D.aI * 1000, aD:D.aD * 1000, tipo:D.tipo, nom:D.nom }; acc += D.L * 1000; return t; });
  const add = (pos, b_, n, segs, arriba, ubic, linea) => { segs.forEach((s, i) => P.push({ elem:v.nom, pref, pos:pos + (segs.length > 1 ? ` (tramo ${i + 1} de ${segs.length})` : ''), bar:b_, n, ...s, ubic }));
    if(linea) dib.barras.push({ ...linea, pos, bar:b_, n, partes:segs.length, arriba }); };
  // corridas arriba y abajo, de cara exterior a cara exterior con gancho de 90° en cada extremo
  for(const [txt, arriba] of [[v.sup, true], [v.inf, false]]) for(const g of grupos(txt, o.parse)){
    const lap = traslapo(g.b, o.fy, o.fc, arriba), pa = pata(g.b), Lr = xL - x0 - 2 * rec, b0 = x0 + rec;
    // traslapos: arriba en el centro de los vanos; abajo sobre los apoyos interiores
    const cs = (arriba ? dib.tr.filter(t => t.tipo === 'vano').map(t => t.x + t.L / 2) : dib.tr.slice(1).map(t => t.x)).map(x => x - b0);
    const q = partirEn(Lr, pa, pa, lap, o.Lmax, cs);
    add(arriba ? 'Corrida superior' : 'Corrida inferior', g.b, g.n, q.segs, arriba, v.ubic, { x0:b0, x1:xL - rec, y:arriba ? 'sup' : 'inf', tipo:'corr', lap, laps:q.laps?.map(c => c + b0) }); }
  // barras de torsión en las caras laterales (por cara)
  if(v.tor) for(const g of grupos(v.tor, o.parse)){ const lap = traslapo(g.b, o.fy, o.fc, false), pa = pata(g.b);
    add('Torsión, caras laterales', g.b, 2 * g.n, partir(xL - x0 - 2 * rec, pa, pa, lap, o.Lmax), false, v.ubic, { x0:x0 + rec, x1:xL - rec, y:'med', tipo:'corr', lap }); }
  // bastones superiores en los apoyos: ln/3 desde la cara a cada lado (apoyo extremo: gancho dentro de la columna); voladizo hasta la punta
  const vn = v.vanos || [];
  for(let k = 0; k <= dem.length; k++){
    const izq = dem[k - 1], der = dem[k], txt = izq ? vn[k - 1]?.supD : vn[k]?.supI; if(!txt || (!izq && der?.tipo === 'volI') || (!der && izq?.tipo === 'volD')) continue;
    const xa = dib.tr[k] ? dib.tr[k].x : Lax;
    const ln = D => (D.L - D.aI - D.aD) * 1000;
    let a, c, pI = 0, pD = 0;
    if(!izq){ a = x0 + rec; } else if(izq.tipo === 'volI'){ a = rec; } else a = xa - izq.aD * 1000 - ln(izq) / 3;
    if(!der){ c = xL - rec; } else if(der.tipo === 'volD'){ c = Lax - rec; } else c = xa + der.aI * 1000 + ln(der) / 3;
    for(const g of grupos(txt, o.parse)){ const lap = traslapo(g.b, o.fy, o.fc, true), pa = pata(g.b);
      pI = !izq || izq.tipo === 'volI' ? pa : 0; pD = !der || der.tipo === 'volD' ? pa : 0;
      const Lr = up(c - a, 50);
      add(`Bastón superior, apoyo ${izq && der ? 'interior' : 'extremo'}`, g.b, g.n, partir(Lr, pI, pD, lap, o.Lmax), true, v.ubic, { x0:a, x1:a + Lr, y:'sup2', tipo:'bas', lap }); }
  }
  // bastones inferiores en el centro de cada vano: 0.75 ln centrados
  dem.forEach((D, k) => { const txt = vn[k]?.infC; if(!txt || D.tipo !== 'vano') return;
    const t = dib.tr[k], a0 = t.x + t.aI, ln = t.L - t.aI - t.aD, Lr = up(0.75 * ln, 50), a = a0 + (ln - Lr) / 2;
    for(const g of grupos(txt, o.parse)) add('Bastón inferior, centro del vano', g.b, g.n, partir(Lr, 0, 0, traslapo(g.b, o.fy, o.fc, false), o.Lmax), false, v.ubic, { x0:a, x1:a + Lr, y:'inf2', tipo:'bas' }); });
  // estribos cerrados con gancho de 135°: zona de apoyos 2h desde cada cara (primer estribo a s0) y centro
  const est = v.est || o.est || '#3', ramas = Math.max(2, Math.round(+(v.ramas || o.ramas || 2))), e = extEst(est), s0 = +(v.s0 || 50);
  const A = b - 2 * rec, B_ = h - 2 * rec; let nE = 0;
  dem.forEach((D, k) => { const q = R?.vanos?.[k], t = dib.tr[k], ln = t.L - t.aI - t.aD, zs = q?.est || []; if(!zs.length) return;
    const sA = zs[0].sCons, sC = zs[1]?.sCons;
    const marcas = []; const pon = (x0_, x1_, s, z) => { if(!(s > 0) || x1_ <= x0_) return 0; let n = 0; for(let x = x0_; x <= x1_ + 0.5; x += s){ marcas.push({ x, z }); n++; } return n; };
    if(D.tipo !== 'vano'){ const ini = D.tipo === 'volI' ? t.x + rec : t.x + t.aI + s0, fin = D.tipo === 'volI' ? t.x + t.L - t.aD - s0 : t.x + t.L - rec; nE += pon(ini, fin, sA, 'a'); }
    else { const z = Math.min(2 * h, ln / 2); nE += pon(t.x + t.aI + s0, t.x + t.aI + z, sA, 'a'); nE += pon(t.x + t.L - t.aD - z, t.x + t.L - t.aD - s0, sA, 'a');
      if(sC && ln > 2 * z){ const nc = Math.max(0, Math.ceil((ln - 2 * z) / sC) - 1); for(let i = 1; i <= nc; i++) marcas.push({ x:t.x + t.aI + z + i * (ln - 2 * z) / (nc + 1), z:'c' }); nE += nc; } }
    dib.est.push({ k, sA, sC, s0, zona:Math.min(2 * h, ln / 2), marcas });
  });
  if(nE){ P.push({ elem:v.nom, pref, pos:'Estribo cerrado (gancho 135°)', bar:est, forma:'est', A, B:B_, C:e, n:nE, ubic:v.ubic });
    if(ramas > 2) P.push({ elem:v.nom, pref, pos:'Gancho suplementario (fleje en S)', bar:est, forma:'gS', A:e, B:B_, n:nE * (ramas - 2), ubic:v.ubic }); }
  dib.nE = nE; dib.est0 = est;
  return { piezas:P, dib };
}

// Columnas: una línea de columnas (tramos de abajo hacia arriba en la misma planta). cs[i] = { c (datos), R (ColumnasC.disenar) }
function lineaColumnas(cs, o){
  const P = [], dib = { tramos:[] };
  cs.forEach(({ c, R }, i) => {
    const pref = c.nom.replace(/[^A-Za-z0-9]/g, ''), H = (c.z1 - c.z0) * 1000, base = i === 0 && c.z0 < 0.15, tope = i === cs.length - 1;
    const circ = c.forma === 'circ', est = c.est || o.est || '#3', e = extEst(est), rec = o.rec;
    const lista = circ ? [{ n:Math.round(+c.n || 6), b:c.barI || c.barE || '#5' }]
      : (() => { const nb = Math.max(2, Math.round(+c.nb || 2)), nh = Math.max(2, Math.round(+c.nh || 2)), nt = 2 * nb + 2 * nh - 4;
          const bE = c.barE || '#5', bI = c.barI || bE; return bE === bI ? [{ n:nt, b:bE }] : [{ n:4, b:bE }, ...(nt > 4 ? [{ n:nt - 4, b:bI }] : [])]; })();
    const tr = { nom:c.nom, ubic:c.ubic, piso:c.piso, z0:c.z0, z1:c.z1, H, barras:[], Lo:R?.Lo || 0, lu:(R?.lu || H), conf:(R?.zonas || []).some(z => z.conf) };
    for(const g of lista){ const lap = traslapo(g.b, o.fy, o.fc, false), pa = pata(g.b);
      // abajo: en la base, gancho dentro de la cimentación con su largo de desarrollo; arriba: traslapo con la de arriba o gancho en la cubierta
      const extA = base ? up(ldh(g.b, o.fy, o.fc), 50) : 0, extT = tope ? -rec : lap;
      const segs = partir(H + extA + extT, base ? pa : 0, tope ? pa : 0, lap, o.Lmax);
      segs.forEach((s, j) => P.push({ elem:c.nom, pref, pos:`Longitudinal${g.n === 4 && lista.length > 1 ? ' (esquinas)' : lista.length > 1 ? ' (intermedias)' : ''}${segs.length > 1 ? ` (tramo ${j + 1} de ${segs.length})` : ''}`, bar:g.b, n:g.n, ...s, ubic:`${c.ubic} · ${c.piso}` }));
      tr.barras.push({ bar:g.b, n:g.n, lap:tope ? 0 : lap, extA, base, tope, partes:segs.length }); }
    // estribos: Lo arriba y abajo a sLo (primer estribo a s0), centro a sC y dentro del nudo a sLo
    const zs = R?.zonas || [], zLo = zs.find(z => z.conf), zC = zs.find(z => !z.conf) || zs[0];
    const sLo = zLo?.sCons, sC = zC?.sCons || 150, s0 = R?.s0 || 50, lu = tr.lu, hv = Math.max(0, H - lu), Lo = zLo ? Math.min(R.Lo, lu / 2) : 0;
    let n = 0;
    if(zLo){ n += 2 * (Math.floor((Lo - s0) / sLo) + 1); const mid = lu - 2 * Lo; if(mid > 0) n += Math.max(0, Math.ceil(mid / sC) - 1); n += Math.floor(hv / sLo); }
    else n += Math.floor((lu - s0) / sC) + 1 + Math.floor(hv / sC);
    tr.nEst = n; tr.sLo = sLo; tr.sC = sC; tr.s0 = s0; tr.hv = hv;
    if(circ){ const Dc = +c.D - 2 * rec; P.push({ elem:c.nom, pref, pos:c.conf === 'esp' ? 'Espiral (contada como aros)' : 'Aro (gancho 135°)', bar:est, forma:'aro', A:e, B:Dc, n, ubic:`${c.ubic} · ${c.piso}` }); }
    else { const A = +c.b - 2 * rec, B_ = +c.h - 2 * rec;
      P.push({ elem:c.nom, pref, pos:'Estribo cerrado (gancho 135°)', bar:est, forma:'est', A, B:B_, C:e, n, ubic:`${c.ubic} · ${c.piso}` });
      const rB = Math.max(2, Math.round(+c.ramasB || 2)), rH = Math.max(2, Math.round(+c.ramasH || 2));
      if(rB > 2) P.push({ elem:c.nom, pref, pos:'Gancho suplementario paralelo a b', bar:est, forma:'gS', A:e, B:A, n:n * (rB - 2), ubic:`${c.ubic} · ${c.piso}` });
      if(rH > 2) P.push({ elem:c.nom, pref, pos:'Gancho suplementario paralelo a h', bar:est, forma:'gS', A:e, B:B_, n:n * (rH - 2), ubic:`${c.ubic} · ${c.piso}` }); }
    dib.tramos.push(tr);
  });
  return { piezas:P, dib };
}

// Viga de amarre entre dos zapatas: corridas con gancho dentro del pedestal; estribos uniformes entre caras
function amarre(a, o, aI, aD){
  const pref = a.nom.replace(/[^A-Za-z0-9]/g, ''), rec = o.rec, L = +a.L * 1000, P = [], ubic = a.ubic || '';
  const x0 = -aI, x1 = L + aD;
  for(const [txt, arriba] of [[a.sup, true], [a.inf, false]]) for(const g of grupos(txt, o.parse)){
    const pa = pata(g.b); partir(x1 - x0 - 2 * rec, pa, pa, traslapo(g.b, o.fy, o.fc, arriba), o.Lmax).forEach((s, j, A_) => P.push({ elem:a.nom, pref, pos:`Corrida ${arriba ? 'superior' : 'inferior'}${A_.length > 1 ? ` (tramo ${j + 1} de ${A_.length})` : ''}`, bar:g.b, n:g.n, ...s, ubic })); }
  const est = a.est || '#3', s = +a.s || 150, libre = L - aI - aD, n = Math.max(2, Math.floor((libre - 100) / s) + 1);
  P.push({ elem:a.nom, pref, pos:'Estribo cerrado (gancho 135°)', bar:est, forma:'est', A:+a.b - 2 * rec, B:+a.h - 2 * rec, C:extEst(est), n, ubic });
  const ramas = Math.max(2, Math.round(+a.ramas || 2)); if(ramas > 2) P.push({ elem:a.nom, pref, pos:'Gancho suplementario (fleje en S)', bar:est, forma:'gS', A:extEst(est), B:+a.h - 2 * rec, n:n * (ramas - 2), ubic });
  return { piezas:P, dib:{ L, aI, aD, nE:n, s } };
}

// Zapata: parrilla inferior en x y en y; con gancho hacia arriba si el cálculo lo pide (anclaje «con gancho»)
function zapata(z, X, o){
  const pref = z.nom.replace(/[^A-Za-z0-9]/g, ''), rec = (+z.rec || 0.075) * 1000, P = [];
  const B = +z.B * 1000, L = +z.L * 1000, h = +z.h * 1000;
  const par = (dir, bar0, n, largo, ganch) => { const b = barDe(bar0) || '#4'; if(!(n > 0)) return;
    const pa = ganch ? Math.min(up(12 * BAR[b][0], 10), h - 2 * rec) : 0;
    partir(largo - 2 * rec, pa, pa, traslapo(b, o.fy, o.fc, false), o.Lmax).forEach((s, j, A_) => P.push({ elem:z.nom, pref, pos:`Parrilla inferior en ${dir}${A_.length > 1 ? ` (tramo ${j + 1} de ${A_.length})` : ''}`, bar:b, n, ...s, ubic:z.ubic || '' })); };
  par('x', z.barX, X?.fx?.n, B, X?.fx?.anclaje && X.fx.anclaje !== 'recta');
  par('y', z.barY, X?.fy?.n, L, X?.fy?.anclaje && X.fy.anclaje !== 'recta');
  return { piezas:P };
}

const api = { BAR, PULG, barDe, kgm, ld, ldh, traslapo, pata, extEst, partir, partirEn, cartilla, compra, viga, lineaColumnas, amarre, zapata };
if(typeof module !== 'undefined' && module.exports) module.exports = api;
root.Despiece = api;
})(typeof window !== 'undefined' ? window : globalThis);
