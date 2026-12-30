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


// ═══ Losa maciza (29-dic) ═══
// Tablas C.13.9-1 a C.13.9-4 (método de los coeficientes) de la hoja «-Tab Losa» de Amo, con 4 correcciones de digitación:
// viva + m 1.00 casos 7 y 8 (0.32 → 0.032; «,0,028» → 0.028), negativo m 0.75 caso 9 (0.78 → 0.078), cortante m 0.65 caso 8 qb (0.36 → 0.26).
// Cada fila: [m = la/lb, [Ca casos 1–9], [Cb casos 1–9]] (vacío = no aplica); neg = C.13.9-1, D = C.13.9-2, L = C.13.9-3, V = C.13.9-4 (qa, qb).
const TAB139 = JSON.parse('{"neg":[[1.0,[,0.045,,0.05,0.075,0.071,,0.033,0.061],[,0.045,0.076,0.05,,,0.071,0.061,0.033]],[0.95,[,0.05,,0.055,0.079,0.075,,0.038,0.065],[,0.041,0.072,0.045,,,0.067,0.056,0.029]],[0.9,[,0.055,,0.06,0.08,0.079,,0.043,0.068],[,0.037,0.07,0.04,,,0.062,0.052,0.025]],[0.85,[,0.06,,0.066,0.082,0.083,,0.049,0.072],[,0.031,0.065,0.034,,,0.057,0.046,0.021]],[0.8,[,0.065,,0.071,0.083,0.086,,0.055,0.075],[,0.027,0.061,0.029,,,0.051,0.041,0.017]],[0.75,[,0.069,,0.076,0.085,0.088,,0.061,0.078],[,0.022,0.056,0.024,,,0.044,0.036,0.014]],[0.7,[,0.074,,0.081,0.086,0.091,,0.068,0.081],[,0.017,0.05,0.019,,,0.038,0.029,0.011]],[0.65,[,0.077,,0.085,0.087,0.093,,0.074,0.083],[,0.014,0.043,0.015,,,0.031,0.024,0.008]],[0.6,[,0.081,,0.089,0.088,0.095,,0.08,0.085],[,0.01,0.035,0.011,,,0.024,0.018,0.006]],[0.55,[,0.084,,0.092,0.089,0.096,,0.085,0.086],[,0.007,0.028,0.008,,,0.019,0.014,0.005]],[0.5,[,0.086,,0.094,0.09,0.097,,0.089,0.088],[,0.006,0.022,0.006,,,0.014,0.01,0.003]]],"D":[[1.0,[0.036,0.018,0.018,0.027,0.027,0.033,0.027,0.02,0.023],[0.036,0.018,0.027,0.027,0.018,0.027,0.033,0.023,0.02]],[0.95,[0.04,0.02,0.021,0.03,0.028,0.036,0.031,0.022,0.024],[0.033,0.016,0.025,0.024,0.015,0.024,0.031,0.021,0.017]],[0.9,[0.045,0.022,0.025,0.033,0.029,0.039,0.035,0.025,0.026],[0.029,0.014,0.024,0.022,0.013,0.021,0.028,0.019,0.015]],[0.85,[0.05,0.024,0.029,0.036,0.031,0.042,0.04,0.029,0.028],[0.026,0.012,0.022,0.019,0.011,0.017,0.025,0.017,0.013]],[0.8,[0.056,0.026,0.034,0.039,0.032,0.045,0.045,0.032,0.029],[0.023,0.011,0.02,0.016,0.009,0.015,0.022,0.015,0.01]],[0.75,[0.061,0.028,0.04,0.043,0.033,0.048,0.051,0.036,0.031],[0.019,0.009,0.018,0.013,0.007,0.012,0.02,0.013,0.007]],[0.7,[0.068,0.03,0.046,0.046,0.035,0.051,0.058,0.04,0.033],[0.016,0.007,0.016,0.011,0.005,0.009,0.017,0.011,0.006]],[0.65,[0.074,0.032,0.054,0.05,0.036,0.054,0.065,0.044,0.034],[0.013,0.006,0.014,0.009,0.004,0.007,0.014,0.009,0.005]],[0.6,[0.081,0.034,0.062,0.053,0.037,0.056,0.073,0.048,0.036],[0.01,0.004,0.011,0.007,0.003,0.006,0.012,0.007,0.004]],[0.55,[0.088,0.035,0.071,0.056,0.038,0.058,0.081,0.052,0.037],[0.008,0.003,0.009,0.005,0.002,0.004,0.009,0.005,0.003]],[0.5,[0.095,0.037,0.08,0.059,0.039,0.061,0.089,0.056,0.038],[0.006,0.002,0.007,0.004,0.001,0.003,0.007,0.004,0.002]]],"L":[[1.0,[0.036,0.027,0.027,0.032,0.032,0.035,0.032,0.028,0.03],[0.036,0.027,0.032,0.032,0.027,0.032,0.035,0.03,0.028]],[0.95,[0.04,0.03,0.031,0.035,0.034,0.038,0.036,0.031,0.032],[0.033,0.025,0.029,0.029,0.024,0.029,0.032,0.027,0.025]],[0.9,[0.045,0.034,0.035,0.039,0.037,0.042,0.04,0.035,0.036],[0.029,0.022,0.027,0.026,0.021,0.025,0.029,0.024,0.022]],[0.85,[0.05,0.037,0.04,0.043,0.041,0.046,0.045,0.04,0.039],[0.026,0.019,0.024,0.023,0.019,0.022,0.026,0.022,0.02]],[0.8,[0.056,0.041,0.045,0.048,0.044,0.051,0.051,0.044,0.042],[0.023,0.017,0.022,0.02,0.016,0.019,0.023,0.019,0.017]],[0.75,[0.061,0.045,0.051,0.052,0.047,0.055,0.056,0.049,0.046],[0.019,0.014,0.019,0.016,0.013,0.016,0.02,0.016,0.013]],[0.7,[0.068,0.049,0.057,0.057,0.051,0.06,0.063,0.054,0.05],[0.016,0.012,0.016,0.014,0.011,0.013,0.017,0.014,0.011]],[0.65,[0.074,0.053,0.064,0.062,0.055,0.064,0.07,0.059,0.054],[0.013,0.01,0.014,0.011,0.009,0.01,0.014,0.011,0.009]],[0.6,[0.081,0.058,0.071,0.067,0.059,0.068,0.077,0.065,0.059],[0.01,0.007,0.011,0.009,0.007,0.008,0.011,0.009,0.007]],[0.55,[0.088,0.062,0.08,0.072,0.063,0.073,0.085,0.07,0.063],[0.008,0.006,0.009,0.007,0.005,0.006,0.009,0.007,0.006]],[0.5,[0.095,0.066,0.088,0.077,0.067,0.078,0.092,0.076,0.067],[0.006,0.004,0.007,0.005,0.004,0.005,0.007,0.005,0.004]]],"V":[[1.0,[0.5,0.5,0.17,0.5,0.83,0.71,0.29,0.33,0.67],[0.5,0.5,0.83,0.5,0.17,0.29,0.71,0.67,0.33]],[0.95,[0.55,0.55,0.2,0.55,0.86,0.75,0.33,0.38,0.71],[0.45,0.45,0.8,0.45,0.14,0.25,0.67,0.62,0.29]],[0.9,[0.6,0.6,0.23,0.6,0.88,0.79,0.38,0.43,0.75],[0.4,0.4,0.77,0.4,0.12,0.21,0.62,0.57,0.25]],[0.85,[0.66,0.66,0.28,0.66,0.9,0.83,0.43,0.49,0.79],[0.34,0.34,0.72,0.34,0.1,0.17,0.57,0.51,0.21]],[0.8,[0.71,0.71,0.33,0.71,0.92,0.86,0.49,0.55,0.83],[0.29,0.29,0.67,0.29,0.08,0.14,0.51,0.45,0.17]],[0.75,[0.76,0.76,0.39,0.76,0.94,0.88,0.56,0.61,0.86],[0.24,0.24,0.61,0.24,0.06,0.12,0.44,0.39,0.14]],[0.7,[0.81,0.81,0.45,0.81,0.95,0.91,0.62,0.68,0.89],[0.19,0.19,0.55,0.19,0.05,0.09,0.38,0.32,0.11]],[0.65,[0.85,0.85,0.53,0.85,0.96,0.93,0.69,0.74,0.92],[0.15,0.15,0.47,0.15,0.04,0.07,0.31,0.26,0.08]],[0.6,[0.89,0.89,0.61,0.89,0.97,0.95,0.76,0.8,0.94],[0.11,0.11,0.39,0.11,0.03,0.05,0.24,0.2,0.06]],[0.55,[0.92,0.92,0.69,0.92,0.98,0.96,0.81,0.85,0.95],[0.08,0.08,0.31,0.08,0.02,0.04,0.19,0.15,0.05]],[0.5,[0.94,0.94,0.76,0.94,0.99,0.97,0.86,0.89,0.97],[0.06,0.06,0.24,0.06,0.01,0.03,0.14,0.11,0.03]]]}'.replace(/,(?=[,\]])/g, ',null').replace(/\[,/g, '[null,'));
// Caso según los bordes continuos: nl = bordes largos continuos (limitan la luz corta la), ns = bordes cortos continuos
const CASO139 = { '0,0':1, '2,2':2, '0,2':3, '1,1':4, '2,0':5, '1,0':6, '0,1':7, '1,2':8, '2,1':9 };
function coef139(tab, m, caso, lado){   // interpola entre filas de m (1.00 … 0.50 cada 0.05)
  const T = TAB139[tab], i = caso - 1, k = lado === 'a' ? 1 : 2, mm = Math.max(0.5, Math.min(1, m));
  for(let j = 0; j < T.length - 1; j++){ const [m1, , ] = T[j], m2 = T[j + 1][0];
    if(mm <= m1 + 1e-9 && mm >= m2 - 1e-9){ const v1 = T[j][k][i], v2 = T[j + 1][k][i]; if(v1 == null || v2 == null) return null; return v1 + (v2 - v1) * (m1 - mm) / (m1 - m2); } }
  return T[T.length - 1][k][i];
}
const BAR_L = { '#3':[9.5, 71], '#4':[12.7, 129], '#5':[15.9, 199], '#6':[19.1, 284] };
// Acero por metro: As para Mu [kN·m/m], d [mm]; φ 0.90 (se revisa εt ≥ 0.005 para usar 0.90)
function asLosa(Mu, d, fc, fy){
  const b = 1000, R = Mu * 1e6 / (0.9 * b * d * d), k = 1 - 2 * R / (0.85 * fc);
  if(k < 0) return { As:Infinity, et:0 };
  const As = 0.85 * fc * b * d / fy * (1 - Math.sqrt(k)), a = As * fy / (0.85 * fc * b), c = a / beta1L(fc);
  return { As, et:0.003 * (d - c) / c };
}
const beta1L = fc => fc <= 28 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * (fc - 28) / 7);
// Separación para As con la barra escogida, bajada a múltiplo de 25 mm y ≤ smáx
function sepLosa(As, bar, smax){ const Ab = BAR_L[bar][1], s = Math.floor(Math.min(smax, Ab * 1000 / Math.max(As, 1e-9)) / 25) * 25; return { s, As:Ab * 1000 / Math.max(s, 1) }; }

// o = { h [m], rec [mm, 20], bar, fc, fy, D, L [kN/m²], dirs '1'|'2',
//   1 dirección: ln [m luz libre], tramo simple|extremo|interior|voladizo, nV 2|3 (vanos), apExt libre|viga|columna;
//   2 direcciones: la, lb [m luces libres], bA1, bA2 (bordes largos, limitan la luz corta), bB1, bB2 (bordes cortos): true = continuo }
function maciza(o){
  const h = n0(o.h) * 1000, rec = n0(o.rec) || 20, bar = BAR_L[o.bar] ? o.bar : '#4', db = BAR_L[bar][0], fc = n0(o.fc) || 21, fy = n0(o.fy) || 420;
  const D = n0(o.D), L = n0(o.L), wu = Math.max(1.2 * D + 1.6 * L, 1.4 * D), wD = wu === 1.4 * D ? 1.4 * D : 1.2 * D, wL = wu === 1.4 * D ? 0 : 1.6 * L;
  if(!(h > 0)) return { ok:false, err:'Falta el espesor de la losa (Anexo A, «lo común del piso»).' };
  const Asmin = 0.0018 * 1000 * h, chk = [], pasos = [], av = [], pos = [];
  const add = (g, t, dem, cap, u, ref, x = {}) => chk.push({ g, t, dem, cap, u, ref, ratio:cap > 0 ? dem / cap : 99, ...x });
  const fyF = 0.4 + fy / 700;
  pasos.push(['Cargas', `D = ${D.toFixed(2)} kN/m² (con la losa) · L = ${L.toFixed(2)} kN/m² · wu = máx(1.2D + 1.6L; 1.4D) = ${wu.toFixed(2)} kN/m²`]);
  // diseña una posición: Mu [kN·m/m], d, smáx → barra y separación
  const pon = (nom, Mu, d, smax, ref) => { const r = asLosa(Mu, d, fc, fy), req = Math.max(r.As, Asmin), sp = sepLosa(req, bar, smax);
    pos.push({ nom, Mu, d, As:r.As, req, s:sp.s, AsP:sp.As, et:r.et, ref, rige:r.As >= Asmin ? 'flexión' : '0.0018·b·h' });
    if(!isFinite(r.As)) add('flex', `${nom}: la sección no alcanza`, Mu, 0, 'kN·m/m', ref); else if(r.As > Asmin) add('flex', `${nom}: εt ≥ 0.005 (φ = 0.90)`, 0.005, r.et, '', 'C.10.3.4', { fmt:4 });
    if(sp.s < 75) add('flex', `${nom}: separación ${sp.s} mm con barra ${bar}`, 75, sp.s, 'mm', 'práctica constructiva', { fmt:0 }); return pos[pos.length - 1]; };
  // ── Deflexiones (C.9.5.2): Ie de Branson con el momento de servicio D + L (C.9.5.2.3), promedio en luces continuas (C.9.5.2.4),
  // Δ = 5ℓ²/(48EcIe)·[Mm − 0.1(M1 + M2)] (voladizo M·ℓ²/(4EcIe)); diferida λ = ξ/(1 + 50ρ') sobre D + % de L sostenida (C.9.5.2.5, ρ' = 0 del lado seguro)
  const Ec = 4700 * Math.sqrt(fc), fr = 0.62 * Math.sqrt(fc), Ig = 1000 * h ** 3 / 12, Mcr = fr * Ig / (h / 2) / 1e6, nE = 200000 / Ec;
  const Icr = (As, d) => { if(!(As > 0)) return Ig; const nA = nE * As, kd = (-nA + Math.sqrt(nA * nA + 2 * 1000 * nA * d)) / 1000; return 1000 * kd ** 3 / 3 + nA * (d - kd) ** 2; };
  const IeDe = (Ma, As, d) => { if(!(Ma > Mcr)) return Ig; const r = (Mcr / Ma) ** 3; return Math.min(Ig, r * Ig + (1 - r) * Icr(As, d)); };
  const xi = n0(o.xi) || 2.0, sust = (o.sust === '' || o.sust == null ? 25 : n0(o.sust)) / 100, noEst = o.noEst || 'dano';
  const deflex = (l, mom, ref) => {   // mom(wD, wL) → { Mm, M1, M2, cant }; secciones { m:{As,d}, e1, e2 }
    const t = mom(D, L), Iem = IeDe(Math.abs(t.Mm), ref.m.As, ref.m.d), Ie1 = t.M1 ? IeDe(t.M1, ref.e1.As, ref.e1.d) : null, Ie2 = t.M2 ? IeDe(t.M2, ref.e2.As, ref.e2.d) : null;
    const Ie = t.cant ? Iem : Ie1 && Ie2 ? 0.70 * Iem + 0.15 * (Ie1 + Ie2) : Ie1 || Ie2 ? 0.85 * Iem + 0.15 * (Ie1 || Ie2) : Iem;
    const dl = (wd, wl) => { const q = mom(wd, wl), L2 = (l * 1000) ** 2; return q.cant ? q.Mm * 1e6 * L2 / (4 * Ec * Ie) : 5 * L2 / (48 * Ec * Ie) * (q.Mm - 0.1 * ((q.M1 || 0) + (q.M2 || 0))) * 1e6; };
    const dT = dl(D, L), dD = dl(D, 0), dL = dT - dD, dS = dl(D, sust * L), lam = xi / (1 + 50 * 0), dAfter = lam * dS + dL, lmm = (t.cant ? 2 : 1) * l * 1000;
    add('def', 'Deflexión inmediata por la viva', dL, lmm / 360, 'mm', `Tabla C.9.5(b) · ℓ/360${t.cant ? ' (ℓ = 2 × voladizo)' : ''}`, { inv:true, fmt:1 });
    if(noEst !== 'no') add('def', `Deflexión después de colocar los elementos no estructurales (λ·Δ sostenida + Δ viva)`, dAfter, lmm / (noEst === 'dano' ? 480 : 240), 'mm', `Tabla C.9.5(b) · ℓ/${noEst === 'dano' ? 480 : 240}`, { inv:true, fmt:1 });
    pasos.push(['Deflexiones', `Ec = 4700√f'c = ${Ec.toFixed(0)} MPa · Ig = ${(Ig / 1e6).toFixed(1)}×10⁶ mm⁴/m · Mcr = fr·Ig/yt = ${Mcr.toFixed(2)} kN·m/m (fr = 0.62√f'c) · Ma (D + L) = ${Math.abs(t.Mm).toFixed(2)} kN·m/m${t.M1 || t.M2 ? ` en el centro, ${[t.M1, t.M2].filter(x => x).map(x => x.toFixed(2)).join(' y ')} en los apoyos` : ''} · Ie = ${(Ie / 1e6).toFixed(1)}×10⁶ mm⁴/m${Ie1 || Ie2 ? ' (promedio C.9.5.2.4)' : ''} · Δ D + L = ${dT.toFixed(1)} mm, Δ D = ${dD.toFixed(1)}, Δ L = ${dL.toFixed(1)} · diferida: λ = ξ/(1 + 50ρ') = ${lam.toFixed(2)} (ξ = ${xi}, ρ' = 0) sobre D + ${(sust * 100).toFixed(0)} % de L = ${dS.toFixed(1)} mm → ${(lam * dS).toFixed(1)} mm`]);
    return { Ie, dT, dD, dL, dS, lam, dAfter };
  };
  if(o.dirs !== '2'){
    const ln = n0(o.ln), tr = o.tramo || 'simple', d = h - rec - db / 2;
    if(!(ln > 0)) return { ok:false, err:'Escriba la luz libre de la losa.' };
    const w = wu, l2 = w * ln * ln, mas3 = (+o.nV || 2) > 2, ext = o.apExt || 'libre';
    let Mp, Mi, Me, V, hmin, nCont;
    if(tr === 'simple'){ Mp = l2 / 8; Mi = 0; Me = 0; V = w * ln / 2; hmin = ln * 1000 / 20; nCont = 'simplemente apoyada (wl²/8)'; }
    else if(tr === 'voladizo'){ Mp = 0; Mi = l2 / 2; Me = 0; V = w * ln; hmin = ln * 1000 / 10; nCont = 'voladizo (wl²/2)'; }
    else if(tr === 'extremo'){ Mp = l2 / (ext === 'libre' ? 11 : 14); Mi = ln <= 3 ? l2 / 12 : l2 / (mas3 ? 10 : 9); Me = ext === 'libre' ? 0 : l2 / (ext === 'viga' ? 24 : 16); V = 1.15 * w * ln / 2; hmin = ln * 1000 / 24;
      nCont = `vano extremo, ${mas3 ? 'más de dos' : 'dos'} vanos (C.8.3.3): M+ wl²/${ext === 'libre' ? 11 : 14}, M− interior ${ln <= 3 ? 'wl²/12 (luces ≤ 3 m)' : 'wl²/' + (mas3 ? 10 : 9)}${ext === 'libre' ? '' : ', M− exterior wl²/' + (ext === 'viga' ? 24 : 16)}`; }
    else { Mp = l2 / 16; Mi = ln <= 3 ? l2 / 12 : l2 / 11; Me = 0; V = w * ln / 2; hmin = ln * 1000 / 28; nCont = `vano interior (C.8.3.3): M+ wl²/16, M− ${ln <= 3 ? 'wl²/12' : 'wl²/11'}`; }
    hmin *= fyF;
    pasos.push(['Momentos (franja de 1 m)', `${nCont} · ln = ${ln.toFixed(2)} m`]);
    const smax = Math.min(3 * h, 450);
    const pP = Mp > 0 ? pon('Acero inferior (M+)', Mp, d, smax, 'C.8.3.3') : null;
    const pI = Mi > 0 ? pon(tr === 'voladizo' ? 'Acero superior en el apoyo' : 'Acero superior en el apoyo interior (M−)', Mi, d, smax, 'C.8.3.3') : null;
    const pE = Me > 0 ? pon('Acero superior en el apoyo exterior (M−)', Me, d, smax, 'C.8.3.3') : null;
    const k = x => x / l2;   // coeficiente del momento (× w·ln²)
    const sec = p => p ? { As:p.AsP, d } : { As:0, d };
    const DEF1 = deflex(ln, (wd, wl) => { const ws = (wd + wl) * ln * ln;
      return tr === 'voladizo' ? { Mm:k(Mi) * ws, cant:true } : { Mm:k(Mp) * ws, M1:k(Mi) * ws, M2:k(Me) * ws }; },
      tr === 'voladizo' ? { m:sec(pI) } : { m:sec(pP), e1:sec(pI), e2:sec(pE) });
    const sT = sepLosa(Asmin, bar, Math.min(5 * h, 450));
    pos.push({ nom:'Acero de repartición y temperatura (perpendicular)', Mu:0, d, As:0, req:Asmin, s:sT.s, AsP:sT.As, rige:'0.0018·b·h (C.7.12)' });
    const Vc = 0.75 * 0.17 * Math.sqrt(fc) * 1000 * d / 1000;
    add('cor', `Cortante (franja de 1 m${tr === 'extremo' ? ', 1.15wl/2 en el primer apoyo interior' : ''})`, V, Vc, 'kN/m', 'C.11.2.1');
    add('esp', 'Espesor mínimo sin calcular deflexiones (las deflexiones se calculan igual)', hmin, h, 'mm', `Tabla C.9.5(a) · l/${tr === 'simple' ? 20 : tr === 'voladizo' ? 10 : tr === 'extremo' ? 24 : 28}${fy !== 420 ? ' × (0.4 + fy/700)' : ''}`, { fmt:0, inv:true, aviso:true, avTxt:'Ver deflexiones' });
    return { ok:true, dirs:'1', h, d, wu, pos, chk, pasos, av, def:DEF1, ratio:Math.max(...chk.filter(c => !c.aviso).map(c => c.ratio)), Asmin };
  }
  // ── Dos direcciones: método de los coeficientes (C.13.9) ──
  let la = n0(o.la), lb = n0(o.lb), cA1 = !!o.bA1, cA2 = !!o.bA2, cB1 = !!o.bB1, cB2 = !!o.bB2;
  if(!(la > 0 && lb > 0)) return { ok:false, err:'Escriba las dos luces libres del tablero.' };
  if(la > lb){ [la, lb] = [lb, la]; [cA1, cA2, cB1, cB2] = [cB1, cB2, cA1, cA2]; av.push('Se tomó la como la luz corta.'); }
  const m = la / lb, nl = +cA1 + +cA2, ns = +cB1 + +cB2, caso = CASO139[nl + ',' + ns];
  if(m < 0.5) av.push(`m = la/lb = ${m.toFixed(2)} < 0.5: la losa trabaja en una dirección; se diseña como losa en una dirección según la luz corta.`);
  const da = h - rec - db / 2, dbb = da - db;
  const Can = coef139('neg', m, caso, 'a'), Cbn = coef139('neg', m, caso, 'b');
  const CaD = coef139('D', m, caso, 'a'), CbD = coef139('D', m, caso, 'b'), CaL = coef139('L', m, caso, 'a'), CbL = coef139('L', m, caso, 'b');
  const qa = coef139('V', m, caso, 'a'), qb = coef139('V', m, caso, 'b');
  const MaP = (CaD * wD + CaL * wL) * la * la, MbP = (CbD * wD + CbL * wL) * lb * lb;
  pasos.push(['Tablero', `la = ${la.toFixed(2)} m (corta), lb = ${lb.toFixed(2)} m, m = ${m.toFixed(3)} · bordes continuos: ${nl} largo(s), ${ns} corto(s) → caso ${caso} (Tablas C.13.9)`]);
  pasos.push(['Coeficientes', `negativo Ca ${Can == null ? '—' : Can.toFixed(4)}, Cb ${Cbn == null ? '—' : Cbn.toFixed(4)} · muerta Ca ${CaD.toFixed(4)}, Cb ${CbD.toFixed(4)} · viva Ca ${CaL.toFixed(4)}, Cb ${CbL.toFixed(4)} · cortante qa ${qa.toFixed(2)}, qb ${qb.toFixed(2)}`]);
  pasos.push(['Momentos', `Ma+ = (Ca,D·${wD.toFixed(2)} + Ca,L·${wL.toFixed(2)})·la² = ${MaP.toFixed(2)} · Mb+ = ${MbP.toFixed(2)} kN·m/m${Can != null ? ` · Ma− = Ca·wu·la² = ${(Can * wu * la * la).toFixed(2)}` : ''}${Cbn != null ? ` · Mb− = ${(Cbn * wu * lb * lb).toFixed(2)}` : ''} · en bordes discontinuos M− = M+/3`]);
  const smax = Math.min(2 * h, 450);
  const pA = pon('Dirección corta (la), acero inferior', MaP, da, smax, 'C.13.9-2/3');
  pon('Dirección larga (lb), acero inferior', MbP, dbb, smax, 'C.13.9-2/3');
  const pAn = Can != null ? pon('Bordes largos continuos, acero superior (dirección la)', Can * wu * la * la, da, smax, 'C.13.9-1') : null;
  if(nl < 2) pon('Bordes largos discontinuos, acero superior (M+/3)', MaP / 3, da, smax, 'C.13.9');
  if(Cbn != null) pon('Bordes cortos continuos, acero superior (dirección lb)', Cbn * wu * lb * lb, dbb, smax, 'C.13.9-1');
  if(ns < 2) pon('Bordes cortos discontinuos, acero superior (M+/3)', MbP / 3, dbb, smax, 'C.13.9');
  const Va = qa * wu * la / 2, Vb = qb * wu * lb / 2, Vc = d => 0.75 * 0.17 * Math.sqrt(fc) * d;
  add('cor', 'Cortante en los bordes largos (qa·wu·la/2)', Va, Vc(da), 'kN/m', 'C.13.9-4 · C.11.2.1');
  add('cor', 'Cortante en los bordes cortos (qb·wu·lb/2)', Vb, Vc(dbb), 'kN/m', 'C.13.9-4 · C.11.2.1');
  const beta = lb / la, hmin = Math.max(90, lb * 1000 * (0.8 + fy / 1400) / (36 + 9 * beta));
  add('esp', 'Espesor mínimo sin calcular deflexiones (con vigas en los bordes; las deflexiones se calculan igual)', hmin, h, 'mm', 'C.9.5.3.3 (c) · ln(0.8 + fy/1400)/(36 + 9β)', { fmt:0, inv:true, aviso:true, avTxt:'Ver deflexiones' });
  // deflexión de la franja central en la luz corta con los momentos de los coeficientes en servicio (vigas de borde rígidas)
  const DEF = deflex(la, (wd, wl) => { const mm = (CaD * wd + CaL * wl) * la * la, mn = Can != null ? Can * (wd + wl) * la * la : 0;
    return { Mm:mm, M1:cA1 ? mn : 0, M2:cA2 ? mn : 0 }; }, { m:{ As:pA.AsP, d:da }, e1:{ As:pAn?.AsP || 0, d:da }, e2:{ As:pAn?.AsP || 0, d:da } });
  pasos.push(['Deflexión en dos direcciones', 'Franja central en la luz corta con los momentos de servicio de las Tablas C.13.9 (vigas de borde sin deformarse)']);
  return { ok:true, dirs:'2', def:DEF, h, d:da, da, db:dbb, la, lb, m, caso, nl, ns, wu, wD, wL, qa, qb, Va, Vb, pos, chk, pasos, av, ratio:Math.max(...chk.filter(c => !c.aviso).map(c => c.ratio)), Asmin };
}

// ── Losa aligerada (nervada) en una dirección, C.8.13 (29-dic, decisiones de Amo: solo una dirección, UNA barra por nervio abajo y una
// arriba en los apoyos, flejes en S solo de armado → el cortante lo toma el concreto con 1.1·Vc). Límites de C.8.13 confirmados con el texto (Amo).
// o = { h, hf, bwS, bwI [mm], s [m entre ejes], alig casetón|icopor|arcilla, wAl [kN/m² del aligeramiento], ln [m luz libre], tramo, nV, apExt,
//   barI, barS, barL (malla de la loseta), rec [mm, 20], ducto [mm, ducto embebido en la loseta], fc, fy, D, L [kN/m²], noEst, sust, xi }
const BAR_N = { '#3':[9.5, 71], '#4':[12.7, 129], '#5':[15.9, 199], '#6':[19.1, 284], '#7':[22.2, 387] };
const MALLA_L = { 'Ø4':[4, 12.6], 'Ø5':[5, 19.6], 'Ø6':[6, 28.3], '#3':[9.5, 71] };
function aligerada(o){
  const h = n0(o.h) || 350, hf = n0(o.hf) || 50, bwS = n0(o.bwS) || 120, bwI = n0(o.bwI) || 100, sM = n0(o.s) || 0.8, s = sM * 1000;
  const rec = n0(o.rec) || 20, fc = n0(o.fc) || 21, fy = n0(o.fy) || 420, dS = 6.4;
  const bI = BAR_N[o.barI] ? o.barI : '#4', bS = BAR_N[o.barS] ? o.barS : '#4', [dbI, AsI] = BAR_N[bI], [dbS, AsS] = BAR_N[bS];
  const ln = n0(o.ln), tr = o.tramo || 'extremo', mas3 = (+o.nV || 3) > 2, ext = o.apExt || 'viga';
  if(!(ln > 0)) return { ok:false, err:'Escriba la luz libre de los nervios.' };
  if(!(h > hf && s > bwS)) return { ok:false, err:'Revise la geometría: h debe ser mayor que la loseta y la separación mayor que el ancho del nervio.' };
  const bwP = (bwS + bwI) / 2, hw = h - hf, chk = [], pasos = [], av = [], pos = [];
  const add = (g, t, dem, cap, u, ref, x = {}) => chk.push({ g, t, dem, cap, u, ref, ratio:cap > 0 ? dem / cap : 99, ...x });
  // peso propio con esta geometría (para comparar con el Anexo A)
  const wGeo = 24 * (hf + hw * bwP / s) / 1000 + n0(o.wAl);
  const D = n0(o.D), L = n0(o.L), wu = Math.max(1.2 * D + 1.6 * L, 1.4 * D), w = wu * sM, l2 = w * ln * ln;   // kN/m por nervio
  pasos.push(['Cargas por nervio', `D = ${D.toFixed(2)} kN/m² (con la losa) · L = ${L.toFixed(2)} kN/m² · wu = máx(1.2D + 1.6L; 1.4D) = ${wu.toFixed(2)} kN/m² × s ${sM.toFixed(2)} m = ${w.toFixed(2)} kN/m`]);
  pasos.push(['Peso propio con esta geometría', `24 × [loseta ${hf} mm + nervio ${hw} mm × ${bwP.toFixed(0)}/${s.toFixed(0)}] ${n0(o.wAl) ? `+ aligeramiento ${n0(o.wAl).toFixed(2)}` : ''} = ${wGeo.toFixed(2)} kN/m²`]);
  // momentos C.8.3.3 (sirven para vigas y nervios)
  let Mp, Mi, Me, V, hminK, nCont;
  if(tr === 'simple'){ Mp = l2 / 8; Mi = 0; Me = 0; V = w * ln / 2; hminK = 16; nCont = 'simplemente apoyado (wl²/8)'; }
  else if(tr === 'voladizo'){ Mp = 0; Mi = l2 / 2; Me = 0; V = w * ln; hminK = 8; nCont = 'voladizo (wl²/2)'; }
  else if(tr === 'extremo'){ Mp = l2 / (ext === 'libre' ? 11 : 14); Mi = l2 / (mas3 ? 10 : 9); Me = ext === 'libre' ? 0 : l2 / (ext === 'viga' ? 24 : 16); V = 1.15 * w * ln / 2; hminK = 18.5;
    nCont = `vano extremo, ${mas3 ? 'más de dos' : 'dos'} vanos: M+ wl²/${ext === 'libre' ? 11 : 14}, M− interior wl²/${mas3 ? 10 : 9}${ext === 'libre' ? '' : ', M− exterior wl²/' + (ext === 'viga' ? 24 : 16)}, V = 1.15wl/2`; }
  else { Mp = l2 / 16; Mi = l2 / 11; Me = 0; V = w * ln / 2; hminK = 21; nCont = 'vano interior: M+ wl²/16, M− wl²/11'; }
  pasos.push(['Momentos por nervio (C.8.3.3)', `${nCont} · ln = ${ln.toFixed(2)} m`]);
  const b1 = fc <= 28 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * (fc - 28) / 7);
  const phiDe = et => et >= 0.005 ? 0.9 : et <= 0.002 ? 0.65 : 0.65 + (et - 0.002) * 250 / 3;
  const beff = Math.min(s, ln * 1000 / 4, bwS + 16 * hf);
  // φMn con una barra: positivo = sección T (ala = loseta), negativo = rectángulo del ancho de abajo
  const momT = (As, d) => { let a = As * fy / (0.85 * fc * beff), Mn, c;
    if(a <= hf){ Mn = As * fy * (d - a / 2); c = a / b1; }
    else { const Cf = 0.85 * fc * (beff - bwS) * hf; a = (As * fy - Cf) / (0.85 * fc * bwS); Mn = Cf * (d - hf / 2) + (As * fy - Cf) * (d - a / 2); c = a / b1; }
    const et = 0.003 * (d - c) / c; return { Mn:Mn / 1e6, phi:phiDe(et), et, a, T:a > hf }; };
  const momR = (As, d, b) => { const a = As * fy / (0.85 * fc * b), c = a / b1, et = 0.003 * (d - c) / c; return { Mn:As * fy * (d - a / 2) / 1e6, phi:phiDe(et), et, a }; };
  // As mín. (C.10.5.1), sin pasar de 4/3 del requerido (C.10.5.3); As req. ≈ As de la barra × Mu/φMn
  const Asmin = (d, b, As, Mu, cap) => Math.min(Math.max(0.25 * Math.sqrt(fc) / fy, 1.4 / fy) * b * d, 4 / 3 * As * Mu / Math.max(cap, 1e-9));
  const dI = h - rec - dS - dbI / 2, dSup = h - rec - dS - dbS / 2;   // la loseta lleva la malla: el bastón va debajo en el nervio (se toma el mismo recubrimiento)
  const ponP = () => { const r = momT(AsI, dI), cap = r.phi * r.Mn;
    pos.push({ nom:'Abajo, centro de la luz (M+)', Mu:Mp, d:dI, bar:bI, As:AsI, cap, phi:r.phi, et:r.et, sec:`T: ala ${beff.toFixed(0)} × ${hf} mm${r.T ? ' (el bloque baja al nervio)' : ''}` });
    add('flex', `Abajo (M+): 1 barra ${bI} por nervio`, Mp, cap, 'kN·m', 'C.10.2 · sección T (C.8.12)');
    add('flex', 'Abajo (M+): acero mínimo', Asmin(dI, bwP, AsI, Mp, cap), AsI, 'mm²', 'C.10.5.1 y C.10.5.3', { fmt:0 });
    if(r.et < 0.004) add('flex', 'Abajo (M+): εt ≥ 0.004', 0.004, r.et, '', 'C.10.3.5', { fmt:4 });
    return { As:AsI, d:dI }; };
  const ponN = (nom, Mu) => { const r = momR(AsS, dSup, bwI), cap = r.phi * r.Mn;
    pos.push({ nom, Mu, d:dSup, bar:bS, As:AsS, cap, phi:r.phi, et:r.et, sec:`rectángulo ${bwI} mm (abajo, en compresión)` });
    add('flex', `${nom}: 1 barra ${bS} por nervio`, Mu, cap, 'kN·m', 'C.10.2');
    add('flex', `${nom}: acero mínimo`, Asmin(dSup, tr === 'voladizo' ? Math.min(2 * bwP, beff) : bwP, AsS, Mu, cap), AsS, 'mm²', tr === 'voladizo' ? 'C.10.5.2 (voladizo, ala a tensión: mín(2bw, bf)) y C.10.5.3' : 'C.10.5.1 y C.10.5.3', { fmt:0 });
    if(r.et < 0.004) add('flex', `${nom}: εt ≥ 0.004`, 0.004, r.et, '', 'C.10.3.5', { fmt:4 });
    return { As:AsS, d:dSup }; };
  const sP = Mp > 0 ? ponP() : null;
  const sI = Mi > 0 ? ponN(tr === 'voladizo' ? 'Arriba en el apoyo' : 'Arriba, apoyo interior (M−)', Mi) : null;
  const sE = Me > 0 ? ponN('Arriba, apoyo exterior (M−)', Me) : null;
  if(!sP && tr !== 'voladizo') av.push('Sin momento positivo.');
  if(tr !== 'voladizo') pos.push({ nom:'Abajo, corrida en todo el nervio', Mu:0, d:dI, bar:bI, As:AsI, cap:null, sec:'la misma barra del centro, de apoyo a apoyo', info:true });
  // cortante: solo el concreto (1.1·Vc, C.8.13.8), con el ancho promedio del nervio; los flejes en S no se cuentan
  const fuera = bwS < 100 || bwP < 80 || hw > 5 * bwP || s > Math.min(2.5 * h, 1200), k11 = fuera ? 1 : 1.1;   // C.8.13.4: fuera de los límites no hay 10 % extra
  const dV = Math.min(dI, dSup), Vud = Math.max(0, V - w * dV / 1000), phiVc = 0.75 * k11 * 0.17 * Math.sqrt(fc) * bwP * dV / 1000;
  add('cor', `Cortante a d de la cara del apoyo (${fuera ? 'φVc' : '1.1·φVc'}, sin estribos)`, Vud, phiVc, 'kN', fuera ? 'C.11.2.1 (C.8.13.4: sin el 10 %)' : 'C.8.13.8 · C.11.2.1');
  const xMac = Vud > phiVc ? (V - phiVc) / w : 0;
  pasos.push(['Cortante', `V = ${V.toFixed(2)} kN en la cara · Vu a d (${dV.toFixed(0)} mm) = ${Vud.toFixed(2)} kN · φVc = 0.75 × ${k11} × 0.17√f'c × bw ${bwP.toFixed(0)} × d = ${phiVc.toFixed(2)} kN · los flejes en S sostienen las barras; no se cuentan como refuerzo a cortante`]);
  // loseta: losa continua entre nervios con la malla en el centro del espesor
  const DL = D - (o.Dlosa != null && o.Dlosa !== '' ? n0(o.Dlosa) : wGeo) + 24 * hf / 1000, lL = (s - bwS) / 1000, wuL = Math.max(1.2 * DL + 1.6 * L, 1.4 * DL);
  const ML = wuL * lL * lL / 12, mal = MALLA_L[o.barL] ? o.barL : 'Ø5', [dm, Am] = MALLA_L[mal];
  const AsT = 0.0018 * 1000 * hf, sm = Math.floor(Math.min(5 * hf, 450, Am * 1000 / AsT) / 25) * 25, AsTp = Am * 1000 / Math.max(sm, 1);
  const rL = momR(AsTp, hf / 2, 1000), capL = rL.phi * rL.Mn;
  pos.push({ nom:'Loseta: malla de temperatura (en las dos direcciones)', Mu:ML, d:hf / 2, bar:`${mal} c/ ${sm} mm`, As:AsTp, cap:capL, sec:`0.0018·b·hf = ${AsT.toFixed(0)} mm²/m; separación ≤ 5hf y 450`, malla:true });
  add('los', `Loseta entre nervios: wu·l²/12 (l = ${(lL).toFixed(2)} m) con la malla ${mal} c/ ${sm}`, ML, capL, 'kN·m/m', 'C.8.13 · C.7.12');
  pasos.push(['Loseta', `luz libre entre nervios ${lL.toFixed(2)} m · wu = ${wuL.toFixed(2)} kN/m² (carga sobre la loseta, sin el nervio) · Mu = ${ML.toFixed(3)} kN·m/m · malla en el centro (d = ${(hf / 2).toFixed(0)} mm)`]);
  // requisitos C.8.13 (texto confirmado por Amo 29-dic)
  add('geo', 'Ancho del nervio arriba ≥ 100 mm', 100, bwS, 'mm', 'C.8.13.2', { fmt:0, inv:true });
  add('geo', 'Ancho promedio del nervio ≥ 80 mm', 80, bwP, 'mm', 'C.8.13.2', { fmt:0, inv:true });
  add('geo', 'Altura del nervio (bajo la loseta) ≤ 5 × ancho promedio', hw, 5 * bwP, 'mm', 'C.8.13.2', { fmt:0 });
  add('geo', 'Separación entre ejes ≤ 2.5h y ≤ 1.20 m', s, Math.min(2.5 * h, 1200), 'mm', 'C.8.13.3', { fmt:0 });
  const perm = o.alig === 'arcilla', libre = s - bwS;   // C.8.13.5: aligeramiento permanente de arcilla o concreto con resistencia ≥ f'c
  const hfMin = perm ? Math.max(40, libre / 20) : Math.max(50, libre / 12);
  add('geo', perm ? 'Loseta ≥ 1/20 de la distancia libre y ≥ 40 mm (sobre bloque permanente)' : 'Loseta ≥ 1/12 de la distancia libre y ≥ 50 mm (casetón o icopor)', hfMin, hf, 'mm', perm ? 'C.8.13.5.2' : 'C.8.13.6.1', { fmt:0, inv:true });
  const duc = n0(o.ducto); if(duc > 0) add('geo', `Loseta ≥ ducto embebido (${duc.toFixed(0)} mm) + 25 mm`, duc + 25, hf, 'mm', 'C.8.13.7', { fmt:0, inv:true });
  if(perm) av.push('Bloque de arcilla: solo vale C.8.13.5 si su resistencia a la compresión es al menos el f\'c de las viguetas; si no, la loseta debe cumplir C.8.13.6 (1/12 y 50 mm). La pared del bloque no se cuenta en la resistencia (del lado seguro, C.8.13.5.1).');
  const sRio = Math.min(10 * h / 1000, 4.0), nRio = Math.max(0, Math.ceil(ln / sRio) - 1);
  // riostras (C.8.13.3.1–3): misma sección y barras del nervio; llevan la carga total de un nervio (wu·ln) a los dos vecinos:
  // viga simple de luz 2s con la carga en el centro (método confirmado por Amo 30-dic; M = P·2s/4, V = P/2)
  let rio = null;
  if(nRio){ const P = w * ln, Lr = 2 * sM, Mr = P * Lr / 4, Vr = P / 2, rT = momT(AsI, dI), capR = rT.phi * rT.Mn;
    rio = { n:nRio, sep:sRio, P, Mr, Vr };
    add('rio', `Riostra: flexión con 1 barra ${bI} abajo (P = carga total de un nervio en el centro de 2s)`, Mr, capR, 'kN·m', 'C.8.13.3.2');
    add('rio', `Riostra: cortante con ${fuera ? 'φVc' : '1.1·φVc'}`, Vr, phiVc, 'kN', 'C.8.13.3.2 · C.8.13.8');
    pasos.push(['Riostras', `${nRio} riostra(s) a no más de ${sRio.toFixed(2)} m libres (10h ≤ 4.0 m) · P = wu·ln = ${P.toFixed(2)} kN (carga total de un nervio) llevada a los dos nervios vecinos: luz 2s = ${Lr.toFixed(2)} m, M = P·2s/4 = ${Mr.toFixed(2)} kN·m, V = P/2 = ${Vr.toFixed(2)} kN`]);
    av.push(`Riostras (viguetas transversales de repartición): ${nRio} en esta luz, a no más de ${sRio.toFixed(2)} m libres (C.8.13.3.1), con la misma sección y las mismas barras arriba y abajo. Las vigas donde se apoyan sus extremos se cargan con el doble de la carga de un nervio típico (C.8.13.3.3).`); }
  else av.push(`No necesita riostras: la luz libre (${ln.toFixed(2)} m) no pasa de 10h ≤ 4.0 m (${sRio.toFixed(2)} m).`);
  if(fuera) av.unshift('La losa no cumple las limitaciones de C.8.13.1 a C.8.13.3: según C.8.13.4 debe diseñarse como losa y vigas (sin el 10 % adicional de Vc).');
  const hmin = ln * 1000 / hminK * (0.4 + fy / 700);
  add('esp', 'Altura mínima sin calcular deflexiones (las deflexiones se calculan igual)', hmin, h, 'mm', `Tabla C.9.5(a) · losas nervadas en una dirección l/${hminK}`, { fmt:0, inv:true, aviso:true, avTxt:'Ver deflexiones' });
  // ── deflexiones: sección T bruta y fisurada (Branson), promedio en luces continuas, diferida con ρ' = 0
  const Ec = 4700 * Math.sqrt(fc), fr = 0.62 * Math.sqrt(fc), nE = 200000 / Ec;
  const Af = beff * hf, Aw = bwP * hw, yb = (Af * (h - hf / 2) + Aw * hw / 2) / (Af + Aw);
  const Ig = beff * hf ** 3 / 12 + Af * (h - hf / 2 - yb) ** 2 + bwP * hw ** 3 / 12 + Aw * (hw / 2 - yb) ** 2;
  const McrP = fr * Ig / yb / 1e6, McrN = fr * Ig / (h - yb) / 1e6;
  const IcrT = (As, d) => { const nA = nE * As; let kd = (-nA + Math.sqrt(nA * nA + 2 * beff * nA * d)) / beff;
    if(kd <= hf) return beff * kd ** 3 / 3 + nA * (d - kd) ** 2;
    const A = bwS / 2, B = (beff - bwS) * hf + nA, C = -((beff - bwS) * hf * hf / 2 + nA * d); kd = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
    return (beff - bwS) * hf ** 3 / 12 + (beff - bwS) * hf * (kd - hf / 2) ** 2 + bwS * kd ** 3 / 3 + nA * (d - kd) ** 2; };
  const IcrR = (As, d) => { const nA = nE * As, kd = (-nA + Math.sqrt(nA * nA + 2 * bwI * nA * d)) / bwI; return bwI * kd ** 3 / 3 + nA * (d - kd) ** 2; };
  const Ie = (Ma, Mcr, Icr) => !(Ma > Mcr) ? Ig : Math.min(Ig, (Mcr / Ma) ** 3 * Ig + (1 - (Mcr / Ma) ** 3) * Icr);
  const xi = n0(o.xi) || 2.0, sust = (o.sust === '' || o.sust == null ? 25 : n0(o.sust)) / 100, noEst = o.noEst || 'dano';
  const k = x => x / l2, cant = tr === 'voladizo';
  const mom = (wd, wl) => { const ws = (wd + wl) * sM * ln * ln; return cant ? { Mm:k(Mi) * ws } : { Mm:k(Mp) * ws, M1:k(Mi) * ws, M2:k(Me) * ws }; };
  const t = mom(D, L);
  const Iem = cant ? Ie(t.Mm, McrN, IcrR(AsS, dSup)) : Ie(t.Mm, McrP, IcrT(AsI, dI));
  const Ie1 = !cant && t.M1 ? Ie(t.M1, McrN, IcrR(AsS, dSup)) : null, Ie2 = !cant && t.M2 ? Ie(t.M2, McrN, IcrR(AsS, dSup)) : null;
  const IeU = cant ? Iem : Ie1 && Ie2 ? 0.70 * Iem + 0.15 * (Ie1 + Ie2) : Ie1 || Ie2 ? 0.85 * Iem + 0.15 * (Ie1 || Ie2) : Iem;
  const dl = (wd, wl) => { const q = mom(wd, wl), L2 = (ln * 1000) ** 2; return cant ? q.Mm * 1e6 * L2 / (4 * Ec * IeU) : 5 * L2 / (48 * Ec * IeU) * (q.Mm - 0.1 * ((q.M1 || 0) + (q.M2 || 0))) * 1e6; };
  const dT = dl(D, L), dD = dl(D, 0), dL = dT - dD, dSu = dl(D, sust * L), lam = xi, dAfter = lam * dSu + dL, lmm = (cant ? 2 : 1) * ln * 1000;
  add('def', 'Deflexión inmediata por la viva', dL, lmm / 360, 'mm', `Tabla C.9.5(b) · ℓ/360${cant ? ' (ℓ = 2 × voladizo)' : ''}`, { inv:true, fmt:1 });
  if(noEst !== 'no') add('def', 'Deflexión después de colocar los elementos no estructurales (λ·Δ sostenida + Δ viva)', dAfter, lmm / (noEst === 'dano' ? 480 : 240), 'mm', `Tabla C.9.5(b) · ℓ/${noEst === 'dano' ? 480 : 240}`, { inv:true, fmt:1 });
  pasos.push(['Deflexiones (un nervio)', `Sección T: ala ${beff.toFixed(0)} mm, yb = ${yb.toFixed(0)} mm, Ig = ${(Ig / 1e6).toFixed(1)}×10⁶ mm⁴ · Mcr+ = ${McrP.toFixed(2)}, Mcr− = ${McrN.toFixed(2)} kN·m · Ma (D + L) = ${Math.abs(t.Mm).toFixed(2)} kN·m · Ie = ${(IeU / 1e6).toFixed(1)}×10⁶ mm⁴${Ie1 || Ie2 ? ' (promedio C.9.5.2.4)' : ''} · Δ D + L = ${dT.toFixed(1)} mm, Δ L = ${dL.toFixed(1)} · diferida λ = ξ/(1 + 50ρ') = ${lam.toFixed(2)} sobre D + ${(sust * 100).toFixed(0)} % de L = ${dSu.toFixed(1)} mm`]);
  const ratio = Math.max(...chk.filter(c => !c.aviso).map(c => c.ratio));
  return { ok:true, h, hf, bwS, bwI, bwP, s, beff, dI, dSup, w, wu, wGeo, V, Vud, phiVc, xMac, nRio, sRio, rio, hfMin, pos, chk, pasos, av, ratio, cumple:ratio <= 1 + 1e-9,
    def:{ Ie:IeU, dT, dD, dL, dS:dSu, lam, dAfter } };
}

const api = { PERF_C, ESP_C, espDe, maciza, coef139, TAB139, CASO139, BAR_L, BAR_N, MALLA_L, aligerada, cajon, vigueta, proponerVig, perfC };
if(typeof module !== 'undefined') module.exports = api; else root.EntrepisosC = api;
})(typeof window !== 'undefined' ? window : globalThis);
