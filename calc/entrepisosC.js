/* ═══ Entrepisos — viguetas metálicas del metaldeck (29-dic; maqueta aprobada por Amo) ═══
   Vigueta = cajón de dos perfiles C formados en frío con pestaña, unidos punta con punta (NSR-10 F.4 = AISI S100-07):
     sección efectiva por anchos efectivos (B2.1 elementos atiesados, B2.3 almas con gradiente, B3.2 pestañas), Mn = Se·Fy (C3.1.1, procedimiento I),
     cortante C3.2.1 (φ 0.95), aplastamiento del alma C3.4.1 (Tabla C3.4.1-2, secciones armadas, apoyo extremo, φ 0.75).
   Supuesto: las dos pestañas soldadas en el centro atiesan el ala (cada mitad del ala se toma como elemento atiesado, k = 4).
   El ala superior queda arriostrada por la lámina atornillada (sin pandeo lateral-torsional; además el cajón es una sección cerrada).
   Conectores (decisión de Amo 29-dic): pernos soldados = sección compuesta (F.2.9 = AISC 360-10 cap. I: Qn I8-1 con Rg = 1, Rp = 0.6,
     ancho efectivo I3.1a, método elástico I3.2a(b) con la superposición de esfuerzos si la vigueta no se apuntala; plástico solo si
     h/tw ≤ 3.76√(E/Fy) y el eje neutro queda en la losa); los tornillos autoperforantes fijan la lámina y arriostran el ala, sin acción compuesta.
   Deflexiones con los límites de la Tabla C.9.5(b): viva inmediata y la parte que ocurre después de colocar los elementos no estructurales
     (en la compuesta, el flujo plástico con n × 2 sobre las cargas sostenidas, Ief = 0.75·Ieq, comentario de I3.2). */
(function(root){
'use strict';
const E = 200000, G_AC = 77;   // MPa, kN/m³
// Perfiles C con pestaña [nombre, A (alto), B (ala), C (pestaña) en mm, peso kg/m por espesor] — catálogo que mandó Amo (29-dic); largo estándar 6.00 m
const PERF_C = [['C 100×50', 100, 50, 15, { 3:5.06, 2.5:4.22, 2:3.38, 1.5:2.53 }], ['C 120×60', 120, 60, 15, { 3:6.12, 2.5:5.10, 2:4.08, 1.5:3.06 }],
  ['C 150×50', 150, 50, 17, { 3:6.31, 2.5:5.26, 2:4.21, 1.5:3.16 }], ['C 160×60', 160, 60, 20, { 3:7.16, 2.5:5.97, 2:4.77, 1.5:3.58 }],
  ['C 203×67', 203, 67, 19, { 3:8.43, 2.5:7.03, 2:5.62, 1.5:4.21 }], ['C 220×80', 220, 80, 20, { 3:9.56, 2.5:7.97, 2:6.37, 1.5:4.78 }],
  ['C 254×67', 254, 67, 18, { 3:9.56, 2.5:7.97, 2:6.37, 1.5:4.78 }], ['C 305×80', 305, 80, 25, { 3:11.73, 2.5:9.77, 2:7.82, 1.5:5.86 }],
  ['C 355×110', 355, 110, 25, { 3:14.25, 2.5:11.87, 2:9.50 }]];
const ESP_C = [1.5, 2.0, 2.5, 3.0];
const n0 = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
const perfC = nom => PERF_C.find(p => p[0] === nom) || PERF_C[5];
const espDe = nom => ESP_C.filter(t => perfC(nom)[4][t] != null);

const rho = (w, t, f, k) => { if(!(f > 0) || !(w > 0)) return 1; const l = 1.052 / Math.sqrt(k) * (w / t) * Math.sqrt(f / E); return l <= 0.673 ? 1 : Math.max(0, (1 - 0.22 / l) / l); };

// Sección del cajón: f = esfuerzo en la fibra más alejada del eje neutro (MPa); f = 0 → sección bruta
function cajon(H, B, c, t, f){
  let yc = H / 2, out = null;
  for(let it = 0; it < 30; it++){
    const ymax = Math.max(yc, H - yc), fc = f > 0 ? f * yc / ymax : 0, el = [];   // el = [área, y del centro, I propio]
    const rect = (b, h, y) => el.push([b * h, y, b * h ** 3 / 12]);
    // alas: dos mitades de largo B (incluye las esquinas); parte plana w = B − 2t
    const w = B - 2 * t, beT = rho(w, t, fc * Math.max(0, yc - t / 2) / Math.max(yc, 1e-9), 4) * w;
    rect(2 * (beT + 2 * t), t, t / 2); rect(2 * B, t, H - t / 2);
    // pestañas: arriba (comprimidas: elemento no atiesado, k 0.43, la parte efectiva junto al ala) y abajo (tensión)
    const dl = c - t, fl = fc * Math.max(0, yc - t) / Math.max(yc, 1e-9), deT = dl * (yc >= c ? rho(dl, t, fl, 0.43) : 1);
    rect(2 * t, deT, t + deT / 2); rect(2 * t, dl, H - t - dl / 2);
    // almas (2): parte plana h = H − 2t con gradiente de esfuerzos
    const h = H - 2 * t, hc = Math.max(0, Math.min(h, yc - t)), f1 = fc * hc / Math.max(yc, 1e-9), f2 = fc * (h - hc) / Math.max(yc, 1e-9);
    let b1 = h, b2 = 0, ok = true;
    if(f > 0 && hc > 0 && hc < h){ const psi = f2 / Math.max(f1, 1e-9), k = 4 + 2 * (1 + psi) ** 3 + 2 * (1 + psi), be = rho(h, t, f1, k) * h;
      b1 = be / (3 + psi); b2 = psi > 0.236 ? be / 2 : be - b1; ok = b1 + b2 >= hc - 1e-9; }
    if(ok || !(f > 0)) rect(2 * t, h, t + h / 2);
    else { rect(2 * t, b1, t + b1 / 2); const y2 = t + hc - b2; rect(2 * t, b2 + (h - hc), y2 + (b2 + h - hc) / 2); }
    const A = el.reduce((s, e) => s + e[0], 0), y = el.reduce((s, e) => s + e[0] * e[1], 0) / A;
    const I = el.reduce((s, e) => s + e[2] + e[0] * (e[1] - y) ** 2, 0);
    out = { A, y, I, ymax:Math.max(y, H - y), S:I / Math.max(y, H - y), Stop:I / y, Sbot:I / (H - y), beT, deT, alma:ok ? null : { b1, b2, hc }, fc };
    if(Math.abs(y - yc) < 0.01) break; yc = y;
  }
  return out;
}

// Revisión de la vigueta. o = { perf, t, Fy, Fu, L [m], s [m], D [kN/m² total de la zona, incluye la losa], Dlosa [kN/m² de la losa], L_ [kN/m² viva],
//   h [mm losa total], hr [mm nervio 51], fc [MPa], con 'no'|'pernos', dP [mm], porValle, sepV [mm], apunt bool, N [mm apoyo], noEst 'dano'|'nodano'|'no', sust [% de L] }
function vigueta(o){
  const [nom, H, B, c, kgT] = perfC(o.perf), t = n0(o.t) || 2, Fy = n0(o.Fy) || 340, L = n0(o.L), s = n0(o.s);
  if(!(L > 0) || !(s > 0)) return { ok:false, err:'Escriba la luz de la vigueta y su separación.' };
  if(kgT[t] == null) return { ok:false, err:`El ${nom} no se fabrica en ${t} mm (catálogo).` };
  const G = cajon(H, B, c, t, 0), Se = cajon(H, B, c, t, Fy), Ag = G.A;
  const wv = 2 * kgT[t] * 9.81 / 1000;                           // kN/m: dos C con el peso del catálogo
  const Dt = n0(o.D) * s + wv, Lt = n0(o.L_) * s, D1 = n0(o.Dlosa) * s + wv;   // D1 = losa + vigueta (sobre el acero solo si no se apuntala)
  const comb = [{ n:'1.2D + 1.6L', d:1.2, l:1.6 }, { n:'1.4D', d:1.4, l:0 }];
  const M = w => w * L * L / 8, V = w => w * L / 2;
  const chk = [], av = [], pasos = [];
  const add = (g, tt, dem, cap, u, ref, extra = {}) => chk.push({ g, t:tt, dem, cap, u, ref, ratio:cap > 0 ? dem / cap : 99, ...extra });
  const phiMs = 0.9 * Se.S * Fy / 1e6;                             // kN·m
  const cu = comb.map(k => ({ ...k, w:k.d * Dt + k.l * Lt, w1:k.d * D1 })).reduce((a, b) => b.w > a.w ? b : a);
  const Mu = M(cu.w), Vu = V(cu.w);
  pasos.push(['Vigueta', `${nom}×${t} en cajón (2 C): A = ${Ag.toFixed(0)} mm², Ix bruto = ${(G.I / 1e6).toFixed(2)}×10⁶ mm⁴, peso 2 × ${kgT[t]} kg/m (catálogo) = ${wv.toFixed(3)} kN/m`]);
  pasos.push(['Sección efectiva con Fy (F.4 · B2)', `ala comprimida efectiva ${Se.beT.toFixed(1)} de ${(B - 2 * t).toFixed(1)} mm por mitad · Se = ${(Se.S / 1e3).toFixed(1)}×10³ mm³ · φMn = 0.90·Se·Fy = ${phiMs.toFixed(2)} kN·m`]);
  pasos.push(['Cargas por vigueta', `D = ${n0(o.D).toFixed(2)} kN/m² × ${s.toFixed(2)} m + ${wv.toFixed(3)} = ${Dt.toFixed(2)} kN/m · L = ${Lt.toFixed(2)} kN/m · wu = ${cu.n} = ${cu.w.toFixed(2)} kN/m`]);
  // ── Flexión ──
  let comp = null;
  if(o.con === 'pernos'){
    const fc = n0(o.fc) || 21, Ec = 4700 * Math.sqrt(fc), n = E / Ec, hr = n0(o.hr) || 51, tc = Math.max(0, (n0(o.h) || 100) - hr);
    const beff = Math.min(L * 1000 / 4, s * 1000);                // I3.1a: L/8 a cada lado y medio vano entre viguetas
    const d = n0(o.dP) || 12.7, Asc = Math.PI * d * d / 4, Fu = n0(o.Fu) || 450;
    const Qn = Math.min(0.5 * Asc * Math.sqrt(fc * Ec), 1.0 * 0.6 * Asc * Fu) / 1000;   // kN
    const nPer = Math.floor(L * 1000 / 2 / (n0(o.sepV) || 305)) * Math.max(1, n0(o.porValle) || 1);
    const Cf = Math.min(0.85 * fc * beff * tc, Ag * Fy) / 1000, SQ = nPer * Qn, eta = Math.min(1, SQ / Cf);
    // sección transformada (losa sobre el nervio; los nervios van perpendiculares a la vigueta y no cuentan)
    const Act = beff * tc / n, yct = -hr - tc / 2, yna = (Act * yct + Ag * G.y) / (Act + Ag);
    const Itr = G.I + Ag * (G.y - yna) ** 2 + beff * tc ** 3 / 12 / n + Act * (yct - yna) ** 2;
    const Str = Itr / (H - yna), Ss = G.I / (H - G.y), Seff = Ss + Math.sqrt(eta) * (Str - Ss), Ieq = G.I + Math.sqrt(eta) * (Itr - G.I);
    comp = { fc, Ec, n, hr, tc, beff, Qn, nPer, SQ, Cf, eta, Itr, Ieq, yna };
    pasos.push(['Sección compuesta (F.2.9 / AISC I3)', `b efectivo = ${beff.toFixed(0)} mm, losa sobre el nervio tc = ${tc.toFixed(0)} mm, n = Es/Ec = ${n.toFixed(2)} · Qn = mín(0.5·Asc·√(f'c·Ec); Rg·Rp·Asc·Fu) = ${Qn.toFixed(2)} kN (Rg 1.0, Rp 0.6) · ${nPer} pernos en media luz → ΣQn = ${SQ.toFixed(1)} kN · Cf = ${Cf.toFixed(1)} kN → ${(eta * 100).toFixed(0)} % de acción compuesta`]);
    if(eta < 0.25){ av.push(`Con ${nPer} pernos la acción compuesta es de ${(eta * 100).toFixed(0)} % (< 25 %): se diseña como vigueta sola.`); comp = null; }
    if(d > 2.5 * t) av.push(`Perno de Ø ${d.toFixed(1)} mm sobre lámina de ${t} mm: AISC I8.1 pide d ≤ 2.5·t (${(2.5 * t).toFixed(1)} mm) salvo que el perno quede sobre el alma. Coloque los pernos sobre la unión central de las dos C o verifique la soldadura con el proveedor.`);
    if(comp){
      const lim = 3.76 * Math.sqrt(E / Fy), hw = (H - 2 * t) / t, plast = hw <= lim && SQ >= Ag * Fy / 1000 && 0.85 * fc * beff * tc / 1000 >= Ag * Fy / 1000;
      if(plast){
        const C = Ag * Fy / 1000, a = C * 1000 / (0.85 * fc * beff), Mn = C * (G.y + hr + tc - a / 2) / 1000;
        add('vig', 'Flexión de la sección compuesta (plástica, eje neutro en la losa)', Mu, 0.9 * Mn, 'kN·m', 'AISC I3.2a(a)');
        comp.metodo = 'plástico';
      } else {
        // elástico: la losa y la vigueta (si no se apuntala) las toma el acero solo; el resto, la sección compuesta
        const M1 = o.apunt ? 0 : M(cu.w1), M2 = Mu - M1, SsE = Se.Sbot;
        const fb = M1 * 1e6 / SsE + M2 * 1e6 / Seff, fcon = M2 * 1e6 * (yna + hr + tc) / (n * Itr);
        add('vig', `Flexión: esfuerzo en el ala inferior (método elástico${o.apunt ? '' : ', sin apuntalar'})`, fb, 0.9 * Fy, 'MPa', 'AISC I3.2a(b)', { inv:true });
        add('vig', 'Flexión: compresión en el concreto', fcon, 0.9 * 0.85 * fc, 'MPa', 'AISC I3.2a(b)', { inv:true });
        comp.metodo = `elástico (h/t = ${hw.toFixed(0)} ${hw <= lim ? '≤' : '>'} 3.76√(E/Fy) = ${lim.toFixed(0)})`;
        pasos.push(['Esfuerzos (método elástico)', `M sobre el acero solo = ${M1.toFixed(2)} kN·m · M sobre la compuesta = ${M2.toFixed(2)} kN·m · Seff (inferior) = ${(Seff / 1e3).toFixed(1)}×10³ mm³ (Ss + √(ΣQn/Cf)·(Str − Ss)) · f ala inferior = ${fb.toFixed(1)} MPa · f concreto = ${fcon.toFixed(2)} MPa`]);
      }
    }
  }
  if(!comp) add('vig', o.con === 'pernos' ? 'Flexión (vigueta sola)' : 'Flexión (sección efectiva; ala arriostrada por la lámina)', Mu, phiMs, 'kN·m', 'F.4 · C3.1.1');
  // Etapa de construcción: la vigueta sola carga la losa fresca y 1.0 kN/m² de construcción
  if(!o.apunt){ const wc = 1.2 * D1 + 1.6 * 1.0 * s; add('con', 'Construcción: losa fresca + 1.0 kN/m² sobre la vigueta sola', M(wc), phiMs, 'kN·m', 'F.4 · C3.1.1'); }
  // ── Cortante del alma (C3.2.1, 2 almas, sin atiesadores kv = 5.34) ──
  const h = H - 2 * t, ht = h / t, kv = 5.34, r1 = Math.sqrt(E * kv / Fy);
  const Vn1 = ht <= r1 ? 0.6 * Fy * h * t : ht <= 1.51 * r1 ? 0.6 * t * t * Math.sqrt(kv * Fy * E) : 0.904 * E * kv * t ** 3 / h;
  add('vig', 'Cortante del alma (2 almas)', Vu, 0.95 * 2 * Vn1 / 1000, 'kN', 'F.4 · C3.2.1');
  // ── Aplastamiento del alma en el apoyo (C3.4.1, Tabla C3.4.1-2: armada, fijada al apoyo, extremo, carga en un ala) ──
  const N = n0(o.N) || 100, R = 2 * t;
  const Pn1 = 10 * t * t * Fy * (1 - 0.14 * Math.sqrt(R / t)) * (1 + 0.28 * Math.sqrt(N / t)) * (1 - 0.001 * Math.sqrt(ht));
  add('vig', `Aplastamiento del alma en el apoyo (N = ${N} mm)`, Vu, 0.75 * 2 * Pn1 / 1000, 'kN', 'F.4 · C3.4.1');
  if(ht > 200) av.push(`h/t = ${ht.toFixed(0)} > 200: fuera del alcance de C3.2 y C3.4 sin atiesadores.`);
  // ── Deflexiones (Tabla C.9.5(b)) ──
  const ws = Dt + Lt, Ms = M(ws);
  let Ie = G.I; for(let i = 0; i < 6; i++){ const sec = cajon(H, B, c, t, Ms * 1e6 * Math.max(G.y, H - G.y) / Ie); Ie = sec.I; }
  const dlt = (w, I) => 5 * w * (L * 1000) ** 4 / (384 * E * I);   // w en kN/m = N/mm
  const Ief = comp ? 0.75 * comp.Ieq : Ie;
  const dL = dlt(Lt, Ief), sust = n0(o.sust ?? 25) / 100, wSo = (n0(o.D) - n0(o.Dlosa)) * s + sust * Lt;
  let dCr = 0;
  if(comp){ const n2 = comp.n * 2, Act2 = comp.beff * comp.tc / n2, yct = -comp.hr - comp.tc / 2, y2 = (Act2 * yct + Ag * G.y) / (Act2 + Ag);
    const I2 = G.I + Ag * (G.y - y2) ** 2 + comp.beff * comp.tc ** 3 / 12 / n2 + Act2 * (yct - y2) ** 2, Ieq2 = G.I + Math.sqrt(comp.eta) * (I2 - G.I);
    dCr = Math.max(0, dlt(wSo, 0.75 * Ieq2) - dlt(wSo, Ief)); }
  const Lmm = L * 1000;
  add('def', 'Deflexión inmediata por la viva', dL, Lmm / 360, 'mm', 'Tabla C.9.5(b) · ℓ/360', { inv:true, fmt:1 });
  const ne = o.noEst || 'dano';
  if(ne !== 'no') add('def', `Deflexión después de colocar los elementos no estructurales (viva${comp ? ' + flujo plástico de las cargas sostenidas' : ''})`, dL + dCr, Lmm / (ne === 'dano' ? 480 : 240), 'mm', `Tabla C.9.5(b) · ℓ/${ne === 'dano' ? 480 : 240}`, { inv:true, fmt:1 });
  const dD1 = o.apunt ? 0 : dlt(D1, G.I);
  pasos.push(['Deflexiones', `I efectiva en servicio = ${(Ief / 1e6).toFixed(2)}×10⁶ mm⁴${comp ? ' (0.75·Ieq)' : ' (sección efectiva con el momento de servicio)'} · ΔL = 5wL⁴/384EI = ${dL.toFixed(1)} mm${comp ? ` · flujo plástico (n × 2, ${(sust * 100).toFixed(0)} % de L sostenida) = ${dCr.toFixed(1)} mm` : ''}${dD1 ? ` · losa fresca sobre la vigueta sola ${dD1.toFixed(1)} mm (contraflecha opcional)` : ''}`]);
  if(!(t >= 1.5)) av.push('Espesor menor de 1.5 mm.');
  const cuenta = chk.filter(x => !x.aviso), ratio = Math.max(...cuenta.map(x => x.ratio));
  return { ok:true, nom, H, B, c, t, Fy, G, Se, Ag, wv, Dt, Lt, D1, cu, Mu, Vu, phiMs, comp, chk, av, pasos, ratio, cumple:ratio <= 1 + 1e-9, dL, dCr, dD1, Ief };
}

// Vigueta más liviana que cumple (para el 💡 y «Proponer»)
function proponerVig(o){
  const ops = [];
  for(const p of PERF_C) for(const t of ESP_C.filter(t => p[4][t] != null)){ const r = vigueta({ ...o, perf:p[0], t }); if(r.ok && r.cumple) ops.push({ perf:p[0], t, kg:r.wv / 9.81 * 1000, r:r.ratio }); }
  return ops.sort((a, b) => a.kg - b.kg)[0] || null;
}

const api = { PERF_C, ESP_C, espDe, cajon, vigueta, proponerVig, perfC };
if(typeof module !== 'undefined') module.exports = api; else root.EntrepisosC = api;
})(typeof window !== 'undefined' ? window : globalThis);
