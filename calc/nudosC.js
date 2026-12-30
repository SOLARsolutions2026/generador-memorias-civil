/* Nudos del pórtico de concreto (31-dic, procedimiento y maqueta aprobados por Amo; sin plantilla).
   NSR-10 C.21.6.2.2 columna fuerte – viga débil (ΣMnc ≥ 1.2ΣMnb), C.21.7.4 cortante del nudo (φ 0.85, γ 1.7 / 1.25 / 1.0 √f'c·Aj),
   C.21.7.5.1 anclaje con gancho ldh = fy·db/(5.4√f'c) ≥ 8db y 150 mm, C.21.7.2.3 columna ≥ 20 db de las barras que pasan,
   C.21.7.3 estribos en el nudo (los de Lo; mitad, ≤ 150 mm, con 4 caras confinadas). Obligatorios en DES; en DMO y DMI quedan de
   referencia (decisión de Amo). Usa VigasC.flexion y ColumnasC.diagrama. Unidades: mm, MPa, kN, kN·m. */
(function(root){
'use strict';
const num = (v, d = 0) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : d; };

// Mn nominal de la columna con la carga axial P (sobre el diagrama nominal; P fuera del diagrama → 0)
function mnEnP(dg, P){ const p = dg.pts; let best = null;
  for(let i = 1; i < p.length; i++){ const a = p[i - 1], b = p[i];
    if((P - a.Pn) * (P - b.Pn) <= 0 && b.Pn !== a.Pn){ const t = (P - a.Pn) / (b.Pn - a.Pn), m = a.Mn + t * (b.Mn - a.Mn); best = best == null ? m : Math.max(best, m); } }
  return best ?? 0; }

// Junta las barras de dos textos ya leídos (corridas + bastón) capa por capa
function juntar(a, b){ if(!b?.As) return a; if(!a?.As) return b;
  const capas = []; for(let i = 0; i < Math.max(a.capas.length, b.capas.length); i++) capas.push([...(a.capas[i] || []), ...(b.capas[i] || [])]);
  return { capas, As:a.As + b.As, n:a.n + b.n, dbMax:Math.max(a.dbMax, b.dbMax), dbMin:Math.min(a.dbMin || 1e9, b.dbMin || 1e9), err:'' }; }

// Arma los nudos: columna de abajo (termina en la cota de las vigas), columna de arriba (si sigue) y las vigas que llegan en X y en Y
// vigas: datos guardados (con aps = coordenadas de los apoyos); cols: datos guardados (key x|y|z en cm)
function armar(vigas, cols, parse){
  const out = [], pos = c => { const k = String(c.key || '').split('|'); return { x:num(k[0]) / 100, y:num(k[1]) / 100 }; };
  for(const c of cols){
    const p = pos(c), arriba = cols.find(q => q !== c && q.key && Math.abs(pos(q).x - p.x) < 0.03 && Math.abs(pos(q).y - p.y) < 0.03 && Math.abs(q.z0 - c.z1) < 0.12) || null;
    const lados = { X:[], Y:[] };
    for(const v of vigas){ if(!v.aps || Math.abs(num(v.z) - c.z1) > 0.12) continue;
      const i = v.aps.findIndex(a => Math.abs(a.x - p.x) < 0.03 && Math.abs(a.y - p.y) < 0.03); if(i < 0) continue;
      const dem = v.dem || [], o = dem[0]?.tipo === 'volI' ? 1 : 0, tL = i === 0 ? (o ? 0 : -1) : i - 1 + o, tR = i + o < dem.length ? i + o : -1;
      const sup = parse(v.sup), inf = parse(v.inf), van = v.vanos || [];
      const cara = (k, lado) => k < 0 || !dem[k] ? null : { v, lado, tramo:dem[k].nom, b:num(v.b), h:num(v.h), est:v.est,
        top:juntar(sup, parse(lado === 'i' ? van[k]?.supD : van[k]?.supI)), bot:inf };
      const ci = cara(tL, 'i'), cd = cara(tR, 'd');
      for(const q of [ci, cd]) if(q){ q.pasa = !!(ci && cd); lados[v.dir === 'Y' ? 'Y' : 'X'].push(q); } }
    if(!lados.X.length && !lados.Y.length) continue;
    out.push({ key:c.key, col:c, arriba, z:c.z1, ubic:c.ubic, piso:String(c.piso || '').split(' a ').pop(), lados });
  }
  return out.sort((a, b) => b.z - a.z || String(a.ubic).localeCompare(String(b.ubic), 'es', { numeric:true }));
}

// Revisión de un nudo. n = salida de armar; o = { fc, fy, rec, sis, VC (VigasC), CC (ColumnasC), sCol(c) → datos de ColumnasC, Rab (diseño de la columna de abajo) }
function revisar(n, o){
  const fy = num(o.fy, 420), sis = o.sis || '', des = sis === 'DES', rec = num(o.rec, 40);
  const c = n.col, bC = num(c.b), hC = num(c.h), circ = c.forma === 'circ', D = num(c.D);
  const fc = num(c.fc || o.fc, 21), sq = Math.sqrt(fc), chk = [], pasos = [];
  const add = (g, t, dem, cap, ok, x = {}) => chk.push({ g, t, dem, cap, ok, ref:!des, ...x });
  // caras confinadas: viga con ancho ≥ 3/4 del lado de la columna en esa cara
  const ancho = d => circ ? D : d === 'X' ? hC : bC, prof = d => circ ? D : d === 'X' ? bC : hC;
  const conf = d => n.lados[d].filter(q => q.b >= 0.75 * ancho(d)).length;
  const caras = conf('X') + conf('Y'), opuestas = conf('X') === 2 || conf('Y') === 2;
  const gamma = caras >= 4 ? 1.7 : caras === 3 || opuestas ? 1.25 : 1.0;
  pasos.push(['Caras confinadas', `${caras} (viga con ancho ≥ 3/4 del lado de la columna) → γ = ${gamma}`]);
  const sAb = o.sCol(c), dgAb = { b:o.CC.diagrama(sAb, 'b', fy), h:o.CC.diagrama(sAb, 'h', fy) };
  const sAr = n.arriba ? o.sCol(n.arriba) : null, dgAr = sAr ? { b:o.CC.diagrama(sAr, 'b', fy), h:o.CC.diagrama(sAr, 'h', fy) } : null;
  const Ps = (col, posi) => (col.filas || []).filter(f => f.pos === posi).map(f => num(f.P));
  const PsAb = Ps(c, 'arriba'), PsAr = n.arriba ? Ps(n.arriba, 'abajo') : [];
  const Ag = circ ? Math.PI * D * D / 4 : bC * hC, PmaxAb = Math.max(0, ...PsAb);
  const H = num(c.H) || (c.z1 - c.z0) || 3;
  const res = {};
  for(const d of ['X', 'Y']){ const L = n.lados[d]; if(!L.length) continue;
    const eje = d === 'X' ? 'b' : 'h', hc = prof(d), bc = ancho(d), r = res[d] = { d, hc, bc };
    const secOf = q => ({ b:q.b, h:q.h, fc:num(q.v.fc || o.fc, fc), fy, rec, de:o.VC.BAR[q.est || o.est || '#3']?.[0] || 9.5 });
    const Mn = (q, top, f) => o.VC.flexion(secOf(q), top ? q.top : q.bot, top ? q.bot : q.top, f).Mn;
    const qi = L.find(q => q.lado === 'i') || null, qd = L.find(q => q.lado === 'd') || null;
    // ① columna fuerte – viga débil
    const swA = (qi ? Mn(qi, true) : 0) + (qd ? Mn(qd, false) : 0), swB = (qd ? Mn(qd, true) : 0) + (qi ? Mn(qi, false) : 0);
    const Mnb = Math.max(swA, swB);
    const mnc = (dg, P) => P.length ? Math.min(...P.map(x => mnEnP(dg, x))) : mnEnP(dg, 0);
    const McAb = mnc(dgAb[eje], PsAb), McAr = dgAr ? mnc(dgAr[eje], PsAr) : 0, Mnc = McAb + McAr;
    Object.assign(r, { Mnb, McAb, McAr, Mnc });
    pasos.push([`${d}: ΣMnb`, `${(swA >= swB ? 'Mn− izq. + Mn+ der.' : 'Mn− der. + Mn+ izq.')} = ${Mnb.toFixed(1)} kN·m`]);
    pasos.push([`${d}: ΣMnc`, `abajo ${McAb.toFixed(1)}${n.arriba ? ` + arriba ${McAr.toFixed(1)}` : ' (no hay columna arriba)'} = ${Mnc.toFixed(1)} kN·m (con la carga axial que da el menor Mn)`]);
    const exento = !n.arriba && PmaxAb * 1000 < Ag * fc / 10;
    if(exento) add('scwb', `Columna fuerte – viga débil en ${d}`, 1.2 * Mnb, Mnc, true, { u:'kN·m', aviso:true, ref:true, cita:'C.21.6.2.2', nota:'nudo de cubierta sin columna arriba y Pu < Ag·f\'c/10: no se exige (criterio de ACI 318-14 18.7.3.1)' });
    else add('scwb', `Columna fuerte – viga débil en ${d} (1.2ΣMnb ≤ ΣMnc)`, 1.2 * Mnb, Mnc, 1.2 * Mnb <= Mnc + 1e-6, { u:'kN·m', ratio:Mnc > 0 ? 1.2 * Mnb / Mnc : 99, cita:'C.21.6.2.2' });
    // ② cortante del nudo: Vj = T1 + C2 − Vcol (1.25fy en las barras de las vigas)
    const T = q => 1.25 * fy * (q.top.As || 0) / 1000, C = q => 1.25 * fy * (q.bot.As || 0) / 1000;
    const Mpr = (q, top) => Mn(q, top, 1.25 * fy);
    const vjDe = (a, b) => { const Tt = a ? T(a) : 0, Cc = b ? C(b) : 0, Mp = (a ? Mpr(a, true) : 0) + (b ? Mpr(b, false) : 0), Vcol = Mp / H; return { Vj:Tt + Cc - Vcol, Tt, Cc, Vcol, Mp }; };
    const vA = vjDe(qi, qd), vB = vjDe(qd, qi), vj = vA.Vj >= vB.Vj ? vA : vB;
    const bw = Math.max(...L.map(q => q.b)), bj = Math.min(bc, bw + hc), Aj = hc * bj, phiVn = 0.85 * gamma * sq * Aj / 1000;
    Object.assign(r, { vj, bj, Aj, phiVn, gamma });
    pasos.push([`${d}: Vj`, `T = 1.25·fy·As,sup = ${vj.Tt.toFixed(1)} kN, C = 1.25·fy·As,inf = ${vj.Cc.toFixed(1)} kN, Vcol = ΣMpr/H = ${vj.Mp.toFixed(1)}/${H.toFixed(2)} = ${vj.Vcol.toFixed(1)} kN → Vj = ${vj.Vj.toFixed(1)} kN`]);
    pasos.push([`${d}: φVn`, `0.85·${gamma}·√${fc}·Aj; Aj = ${hc} × ${Math.round(bj)} = ${Math.round(Aj)} mm² → ${phiVn.toFixed(1)} kN`]);
    add('cort', `Cortante del nudo en ${d}`, vj.Vj, phiVn, vj.Vj <= phiVn + 1e-6, { u:'kN', ratio:vj.Vj / phiVn, cita:'C.21.7.4' });
    // ③ anclaje con gancho de las vigas que terminan en el nudo; ④ columna ≥ 20 db de las barras que pasan
    for(const q of L){
      const db = Math.max(q.top.dbMax || 0, q.bot.dbMax || 0); if(!db) continue;
      if(!q.pasa){ const ldh = Math.max(fy * db / (5.4 * sq), 8 * db, 150), disp = hc - rec - 10;
        add('ancl', `Anclaje con gancho de ${q.v.nom} (${d}, db ${db} mm)`, ldh, disp, ldh <= disp + 0.5, { u:'mm', fmt:0, ratio:ldh / disp, cita:'C.21.7.5.1', nota:'ldh = fy·db/(5.4√f\'c) ≥ 8db y 150 mm; disponible = lado de la columna − recubrimiento − estribo' }); }
      else if(q.lado === 'i'){ const req = 20 * db; add('dim', `Lado de la columna ≥ 20 db de las barras de ${q.v.nom} que pasan (${d})`, req, hc, hc >= req - 0.5, { u:'mm', fmt:0, ratio:req / hc, cita:'C.21.7.2.3' }); }
    }
  }
  // ⑤ estribos dentro del nudo: los de la zona confinada de la columna de abajo
  const R = o.Rab, zLo = (R?.zonas || []).find(z => z.conf);
  if(R?.ok && zLo && isFinite(R.so)){ const red = caras >= 4, req = red ? Math.min(2 * R.so, 150) : R.so, prov = zLo.sCons;
    add('est', `Estribos dentro del nudo${red ? ' (4 caras confinadas: se permite la mitad)' : ''}`, prov, req, prov <= req + 0.5, { u:'mm', fmt:0, inv:true, ratio:prov / req, cita:'C.21.7.3', nota:`los de Lo de ${c.nom}: c/ ${prov} mm` }); }
  const cuentan = chk.filter(x => !x.ref && x.ratio != null && isFinite(x.ratio));
  const ratio = cuentan.length ? Math.max(...cuentan.map(x => x.ratio)) : (chk.length ? Math.max(0, ...chk.filter(x => isFinite(x.ratio)).map(x => x.ratio)) : null);
  const malos = chk.filter(x => !x.ok && !x.ref && !x.aviso);
  return { ok:true, des, sis, gamma, caras, res, chk, pasos, ratio, cumple:!malos.length, malos:malos.length, fc };
}

// 💡 cambios que arreglan el nudo (se recalculan con las mismas fuerzas)
function sugerir(n, o, R){
  const op = [], prueba = (txt, cambioCol, fcN) => { const c2 = { ...n.col, ...cambioCol }; const n2 = { ...n, col:c2 };
    const q = revisar(n2, { ...o, fc:fcN || o.fc, sCol:col => o.sCol(col === n.col ? c2 : col) }); if(q.cumple) op.push({ txt, ratio:q.ratio }); return q.cumple; };
  if(R.chk.some(x => !x.ok && !x.ref && (x.g === 'cort' || x.g === 'scwb' || x.g === 'dim' || x.g === 'ancl'))){
    for(const dd of [50, 100, 150]) if(prueba(`Columna ${n.col.nom} de ${num(n.col.b) + dd} × ${num(n.col.h) + dd} mm (cámbiela también en el modelo)`, { b:num(n.col.b) + dd, h:num(n.col.h) + dd })) break;
    for(const f of [28, 35]) if(f > num(n.col.fc || o.fc, 21) && prueba(`Concreto de la columna f'c = ${f} MPa`, { fc:f }, f)) break; }
  if(R.chk.some(x => !x.ok && !x.ref && x.g === 'scwb')) op.push({ txt:'Más acero en la columna (pestaña Columnas) sube ΣMnc; menos acero en las vigas baja ΣMnb' });
  if(R.chk.some(x => !x.ok && !x.ref && x.g === 'cort') && R.caras < 4) op.push({ txt:'Vigas que confinen más caras (ancho ≥ 3/4 del lado de la columna) suben γ' });
  if(R.chk.some(x => !x.ok && !x.ref && x.g === 'est')) op.push({ txt:'Baje la separación de los estribos en Lo de la columna (pestaña Columnas)' });
  return op;
}

const api = { mnEnP, juntar, armar, revisar, sugerir };
if(typeof module !== 'undefined' && module.exports) module.exports = api;
root.NudosC = api;
})(typeof window !== 'undefined' ? window : globalThis);
