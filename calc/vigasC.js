/* ═══ Anexo D (concreto) — Vigas de pórticos de concreto reforzado (cálculo puro, sin pantalla) ═══
   Correcciones aprobadas por Amo (29-dic) frente a su plantilla DISEÑO_VIGAS.xlsx:
   V1 acero mínimo de vigas C.10.5.1 · V2 acero requerido con la fórmula cerrada · V3 φ según εt (C.9.3.2) y εt ≥ 0.004 (C.10.3.5)
   V4 φMn por compatibilidad de deformaciones (C.10.2) con barras arriba y abajo y una o dos capas · V5 separación mínima C.7.6.1 y máxima C.10.6.4
   V6 d = h − rec − estribo − barra/2 con el mismo recubrimiento en todo · V7 separación máxima C.11.4.5 · V8 Vs ≤ 0.66√f'c·bw·d (C.11.4.7.9)
   V9 Av,mín C.11.4.6.3 · V10 φVn con la separación constructiva · V11 umbral de torsión C.11.5.1
   V12 requisitos DMI (C.21.2), DMO (C.21.3) y DES (C.21.5) · V13 cortante por capacidad · V14 fuerzas por eje y nivel · V15 propuesta de barras · V16 altura mínima C.9.5(a)
   Unidades: mm, MPa, N internamente; kN y kN·m en la entrada y la salida. */
(function(root){
'use strict';
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const numO = v => { if(v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const ES = 200000, EPS_CU = 0.003;
// Barras de la plantilla de Amo (designación, diámetro mm, área mm²)
const BAR = { '#2':[6.4, 32], '#3':[9.5, 71], '#4':[12.7, 129], '#5':[15.9, 199], '#6':[19.1, 284], '#7':[22.2, 387], '#8':[25.4, 510], '#9':[28.7, 645], '#10':[32.3, 819] };
const BAR_LONG = ['#4', '#5', '#6', '#7', '#8'];
const beta1 = fc => Math.max(0.65, Math.min(0.85, 0.85 - 0.05 * (fc - 28) / 7));
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;

// ─── Texto del refuerzo: «3#5 + 2#4 / 2#4» = capa 1 (junto a la cara) / capa 2 ───
function parseBarras(t){
  const out = { capas:[], As:0, n:0, dbMax:0, dbMin:0, err:'' }, s = String(t || '').trim();
  if(!s) return out;
  for(const capa of s.split('/')){
    const L = [];
    for(const p of capa.split('+')){ const q = p.trim(); if(!q) continue;
      const m = q.match(/^(\d+)\s*(?:#|N|n|ø|Ø)\s*(\d+)$/);
      if(!m){ out.err = `No entiendo «${q}». Escriba por ejemplo 3#5 + 2#4`; continue; }
      const b = '#' + m[2]; if(!BAR[b]){ out.err = `La barra ${b} no está en la tabla (#2 a #10)`; continue; }
      L.push({ n:+m[1], b, db:BAR[b][0], A:BAR[b][1] }); }
    if(L.length) out.capas.push(L);
  }
  for(const L of out.capas) for(const g of L){ out.As += g.n * g.A; out.n += g.n; out.dbMax = Math.max(out.dbMax, g.db); out.dbMin = out.dbMin ? Math.min(out.dbMin, g.db) : g.db; }
  return out;
}
const txtBarras = capas => capas.map(L => L.filter(g => g.n > 0).map(g => `${g.n}${g.b}`).join(' + ')).filter(Boolean).join(' / ');
// une dos refuerzos en la misma cara (corridas + bastones): las capas se juntan en el mismo orden
function sumar(a, b){
  const capas = []; for(let i = 0; i < Math.max(a.capas.length, b.capas.length); i++) capas.push([...(a.capas[i] || []), ...(b.capas[i] || [])]);
  const o = { capas, As:a.As + b.As, n:a.n + b.n, dbMax:Math.max(a.dbMax, b.dbMax), dbMin:Math.min(a.dbMin || 1e9, b.dbMin || 1e9), err:a.err || b.err };
  if(o.dbMin > 1e8) o.dbMin = 0; return o;
}
// profundidad de cada capa medida desde su cara (centroide de la capa) — capas separadas 25 mm o db libre (C.7.6.2)
function capasY(R, rec, de){
  // centro de la capa i = cara + rec + de + Σ(db anteriores) + Σ(libres) + db_i/2
  const res = []; let acc = rec + de;
  R.capas.forEach((L, i) => { const db = Math.max(...L.map(g => g.db));
    if(i > 0){ const p = Math.max(...R.capas[i - 1].map(g => g.db)); acc += Math.max(25, p, db); }
    res.push({ y:acc + db / 2, A:L.reduce((s, g) => s + g.n * g.A, 0), db }); acc += db; });
  return res;
}
// separación libre entre barras de la capa más llena y separación centro a centro (para C.7.6.1 y C.10.6.4)
function separacion(R, b, rec, de){
  let libreMin = Infinity, ccMax = 0;
  for(const L of R.capas){ const n = L.reduce((s, g) => s + g.n, 0); if(n < 2) continue;
    const sumDb = L.reduce((s, g) => s + g.n * g.db, 0), ancho = b - 2 * (rec + de);
    const libre = (ancho - sumDb) / (n - 1); libreMin = Math.min(libreMin, libre);
    const dbM = Math.max(...L.map(g => g.db)); ccMax = Math.max(ccMax, libre + dbM); }
  return { libre:isFinite(libreMin) ? libreMin : null, cc:ccMax || null };
}

// ─── Flexión por compatibilidad de deformaciones (C.10.2): T = barras de la cara a tensión, C = barras de la cara a compresión ───
// fySobre = esfuerzo del acero a usar (fy para Mn, 1.25fy para Mpr); devuelve Mn en kN·m, c, a, εt, φ, d, dt
function flexion(sec, T, C, fySobre){
  const { b, h, fc } = sec, fy = fySobre || sec.fy, rec = sec.rec, de = sec.de, b1 = beta1(fc);
  if(!T.As) return { Mn:0, phiMn:0, phi:0.9, et:null, c:0, a:0, d:null, dt:null, As:0 };
  // capas a tensión con su profundidad desde la cara a compresión
  const yT = capasY(T, rec, de).map(o => ({ ...o, y:h - o.y })), yC = C?.As ? capasY(C, rec, de) : [];
  const capas = [...yC, ...yT], dt = Math.max(...yT.map(o => o.y));
  const d = yT.reduce((s, o) => s + o.A * o.y, 0) / T.As;
  const N = c => { const a = Math.min(b1 * c, h); let F = 0.85 * fc * b * a;
    for(const o of capas){ const e = EPS_CU * (c - o.y) / c, fs = Math.max(-fy, Math.min(fy, ES * e));
      F += o.A * fs - (o.y < a ? o.A * 0.85 * fc : 0); }
    return F; };
  let lo = 1e-3, hi = 2 * h; for(let k = 0; k < 80; k++){ const m = (lo + hi) / 2; if(N(m) > 0) hi = m; else lo = m; }
  const c = (lo + hi) / 2, a = Math.min(b1 * c, h);
  let M = 0.85 * fc * b * a * (h / 2 - a / 2), fsC = null;
  for(const o of capas){ const e = EPS_CU * (c - o.y) / c, fs = Math.max(-fy, Math.min(fy, ES * e)); const F = o.A * fs - (o.y < a ? o.A * 0.85 * fc : 0);
    M += F * (h / 2 - o.y); if(yC.includes(o)) fsC = fs; }
  const et = EPS_CU * (dt - c) / c;
  const phi = et >= 0.005 ? 0.90 : et <= 0.002 ? 0.65 : 0.65 + (et - 0.002) * 250 / 3;
  return { Mn:M / 1e6, phi, phiMn:phi * M / 1e6, et, c, a, d, dt, As:T.As, Asc:C?.As || 0, fsC };
}
// V2: acero requerido con la fórmula cerrada (una capa, sin acero a compresión) — null si la sección no alcanza
function asReq(Mu, b, d, fc, fy, phi = 0.9){
  if(!(Mu > 0)) return 0;
  const k = 1 - 2 * Mu * 1e6 / (phi * 0.85 * fc * b * d * d);
  if(k < 0) return null;
  return 0.85 * fc * b * d / fy * (1 - Math.sqrt(k));
}
const asMin = (b, d, fc, fy) => Math.max(0.25 * Math.sqrt(fc), 1.4) / fy * b * d;   // C.10.5.1

// ─── Cortante (C.11) ───
const Vc0 = (b, d, fc) => 0.17 * Math.sqrt(fc) * b * d / 1000;   // kN, λ = 1
function cortanteZona(o){   // o { b, d, fc, fyt, Av, s, Vu, Vc (kN) }
  const Vs = o.Av * o.fyt * o.d / o.s / 1000, Vsmax = 0.66 * Math.sqrt(o.fc) * o.b * o.d / 1000;
  const phiVn = 0.75 * (o.Vc + Math.min(Vs, Vsmax));
  const lim = 0.33 * Math.sqrt(o.fc) * o.b * o.d / 1000;
  const sReqVs = Math.max(0, o.Vu / 0.75 - o.Vc);
  const smax = sReqVs > lim ? Math.min(o.d / 4, 300) : Math.min(o.d / 2, 600);
  const avMin = Math.max(0.062 * Math.sqrt(o.fc), 0.35) * o.b * o.s / o.fyt;
  return { Vs, Vsmax, phiVn, smax, avMin, necAvMin:o.Vu > 0.5 * 0.75 * o.Vc, sReq: sReqVs > 0 ? o.Av * o.fyt * o.d / (sReqVs * 1000) : Infinity, VsReq:sReqVs };
}
const redondearS = (s, paso = 25) => Math.max(50, Math.floor(s / paso + 1e-9) * paso);

// ─── Sistema de disipación (del paso Combinaciones): '' | 'DMI' | 'DMO' | 'DES' ───
const SIS = { cdes:'DES', cdmo:'DMO', cdmi:'DMI', des:'DES', dmo:'DMO', dmi:'DMI' };
const sisDe = k => SIS[k] || '';

// ─── Diseño de una viga: todos sus vanos con las barras escritas ───
// V = { b, h, rec, fc, fy, fyt, est, ramas, sup, inf, s0, vanos:[{ supI, supD, infC, sA, sC }] }, dem = [{ L, aI, aD, tipo, s[], Mmax[], Mmin[], V[], T, VgI, VgD }], sis
function interp(xs, ys, x){ if(!xs?.length) return 0; if(x <= xs[0]) return ys[0]; for(let i = 1; i < xs.length; i++) if(x <= xs[i]){ const t = (x - xs[i - 1]) / ((xs[i] - xs[i - 1]) || 1); return ys[i - 1] + t * (ys[i] - ys[i - 1]); } return ys[ys.length - 1]; }
function maxEn(xs, ys, a, b){ let m = -Infinity; for(let i = 0; i < xs.length; i++) if(xs[i] >= a - 1e-6 && xs[i] <= b + 1e-6) m = Math.max(m, ys[i]); return Math.max(m, interp(xs, ys, a), interp(xs, ys, b)); }
function minEn(xs, ys, a, b){ let m = Infinity; for(let i = 0; i < xs.length; i++) if(xs[i] >= a - 1e-6 && xs[i] <= b + 1e-6) m = Math.min(m, ys[i]); return Math.min(m, interp(xs, ys, a), interp(xs, ys, b)); }

function disenarViga(V, dem, sis){
  const b = num(V.b), h = num(V.h), fc = num(V.fc) || 21, fy = num(V.fy) || 420, fyt = num(V.fyt) || fy, rec = numO(V.rec) ?? 40;
  const est = BAR[V.est] ? V.est : '#3', de = BAR[est][0], ramas = Math.max(2, Math.round(num(V.ramas) || 2)), Av = ramas * BAR[est][1];
  const sec = { b, h, fc, fy, rec, de }, out = { vanos:[], ok:true, err:'', ratio:0, cumple:true, sis };
  if(!(b > 0 && h > 0)) return { ...out, ok:false, err:'Falta el ancho b y la altura h de la viga.' };
  const SUP = parseBarras(V.sup), INF = parseBarras(V.inf);
  if(SUP.err || INF.err) return { ...out, ok:false, err:SUP.err || INF.err };
  const s0 = numO(V.s0) ?? 50;
  dem.forEach((D, k) => {
    const v = V.vanos?.[k] || {}, voI = D.tipo === 'volI', voD = D.tipo === 'volD';
    const BI = parseBarras(v.supI), BD = parseBarras(v.supD), BC = parseBarras(v.infC);
    const chk = [], add = (g, t, dem_, cap, ok, extra) => chk.push({ g, t, dem:dem_, cap, ok, ...(extra || {}) });
    const err = BI.err || BD.err || BC.err;
    const L = D.L, ln = Math.max(0.01, L - D.aI - D.aD), xI = D.aI, xD = L - D.aD;   // m
    // refuerzo por sección
    const R = { supI:sumar(SUP, BI), supC:SUP, supD:sumar(SUP, BD), infI:INF, infC:sumar(INF, BC), infD:INF };
    if(voI){ R.supI = SUP; R.supD = sumar(SUP, BD); }   // voladizo a la izquierda: el apoyo es la derecha
    if(voD){ R.supD = SUP; R.supI = sumar(SUP, BI); }
    // demandas (kN·m): negativos en las caras, positivo en el centro y en las caras (inversión por sismo)
    const Mneg = x => Math.max(0, -interp(D.s, D.Mmin, x)), Mpos = x => Math.max(0, interp(D.s, D.Mmax, x));
    const MuNegI = voI ? 0 : Mneg(xI), MuNegD = voD ? 0 : Mneg(xD);
    const MuNegC = Math.max(0, -minEn(D.s, D.Mmin, xI + 0.25 * ln, xD - 0.25 * ln));
    const MuPosC = Math.max(0, maxEn(D.s, D.Mmax, xI, xD)), MuPosI = voI ? 0 : Mpos(xI), MuPosD = voD ? 0 : Mpos(xD);
    // voladizos: momento negativo en la cara del apoyo
    const MuVol = voI ? Mneg(xD) : voD ? Mneg(xI) : 0;
    const secs = [
      { k:'supI', t:voI ? 'Punta del voladizo · arriba' : 'Apoyo izquierdo · arriba', T:R.supI, C:R.infI, Mu:voD ? MuVol : MuNegI, neg:true, cara:!voI },
      { k:'infC', t:'Centro · abajo', T:R.infC, C:R.supC, Mu:MuPosC, neg:false, cara:false, skip:voI || voD },
      { k:'supD', t:voD ? 'Punta del voladizo · arriba' : 'Apoyo derecho · arriba', T:R.supD, C:R.infD, Mu:voI ? MuVol : MuNegD, neg:true, cara:!voD },
      { k:'infI', t:'Apoyos · abajo (inversión)', T:R.infI, C:R.supI, Mu:Math.max(MuPosI, MuPosD), neg:false, cara:true, skip:voI || voD },
      { k:'supC', t:'Centro · arriba', T:R.supC, C:R.infC, Mu:MuNegC, neg:true, cara:false, skip:voI || voD || !(MuNegC > 0.01) }
    ].filter(x => !x.skip);
    const fl = {};
    for(const x of secs){
      const F = flexion(sec, x.T, x.C), d = F.d || (h - rec - de - 8), Ar = asReq(x.Mu, b, d, fc, fy), Am = asMin(b, d, fc, fy);
      // C.10.5.3: no hace falta el mínimo si el acero colocado es ≥ 4/3 del requerido
      const minOk = !(x.Mu > 0.01) || F.As >= Am - 1e-6 || (Ar != null && F.As >= 4 / 3 * Ar - 1e-6);
      const sep = separacion(x.T, b, rec, de), libMin = Math.max(25, x.T.dbMax || 0);
      const cc = rec + de, smaxF = Math.min(380 - 2.5 * cc, 300);   // C.10.6.4 con fs = 2/3·fy = 280 MPa
      const r = F.phiMn > 0 ? x.Mu / F.phiMn : (x.Mu > 0.01 ? Infinity : 0);
      fl[x.k] = { ...x, F, d, Ar, Am, minOk, sep, libMin, smaxF, ratio:r };
      add('flex', `Flexión — ${x.t}`, x.Mu, F.phiMn, r <= 1 + 1e-9, { u:'kN·m', ratio:r, ref:'C.9.3.2 / C.10.2', sk:x.k });
      if(x.T.As){
        add('flex', `εt ≥ 0.004 — ${x.t}`, 0.004, F.et, F.et >= 0.004 - 1e-9, { u:'', ref:'C.10.3.5', sk:x.k, fmt:4 });
        if(x.Mu > 0.01) add('flex', `Acero mínimo — ${x.t}`, Am, F.As, minOk, { u:'mm²', ref:'C.10.5.1' + (F.As < Am && minOk ? ' (C.10.5.3: ≥ 4/3 del requerido)' : ''), sk:x.k, fmt:0 });
        if(sep.libre != null){ add('flex', `Separación libre entre barras — ${x.t}`, libMin, sep.libre, sep.libre >= libMin - 0.5, { u:'mm', ref:'C.7.6.1', sk:x.k, fmt:0 });
          add('flex', `Separación máxima (fisuración) — ${x.t}`, sep.cc, smaxF, sep.cc <= smaxF + 0.5, { u:'mm', ref:'C.10.6.4', sk:x.k, fmt:0, inv:true }); }
      }
    }
    if(sis === 'DMO' || sis === 'DES'){ const ro = Object.values(fl).map(f => ({ r:f.F.As / (b * f.d), t:f.t })).sort((a, b) => b.r - a.r)[0];
      if(ro) add('sis', `Cuantía máxima ρ ≤ 0.025 (${ro.t})`, ro.r, 0.025, ro.r <= 0.025, { u:'', ref:sis === 'DES' ? 'C.21.5.2.1' : 'C.21.3.4', fmt:4, inv:true }); }
    // ─ cortante: capacidad (V13) y estribos por zona ─
    const d = fl.supI?.d || fl.supD?.d || fl.infC?.d || (h - rec - de - 8);
    const Mn = (T, C, f) => flexion(sec, T, C, f).Mn;
    const VgI = num(D.VgI), VgD = num(D.VgD), Vg = Math.max(VgI, VgD);
    let Vsis = 0, Mp = null;
    if((sis === 'DMO' || sis === 'DES') && !voI && !voD){
      const f = sis === 'DES' ? 1.25 * fy : fy;
      Mp = { negI:Mn(R.supI, R.infI, f), posI:Mn(R.infI, R.supI, f), negD:Mn(R.supD, R.infD, f), posD:Mn(R.infD, R.supD, f), f };
      Vsis = Math.max(Mp.negI + Mp.posD, Mp.posI + Mp.negD) / ln;
    }
    const zona = sis === 'DMO' || sis === 'DES' ? 2 * h / 1000 : 2 * h / 1000;   // m (zona de apoyos)
    const VuMod = x => Math.max(0, interp(D.s, D.V, x));
    const VuA = voI ? VuMod(xD - d / 1000) : voD ? VuMod(xI + d / 1000) : Math.max(VuMod(xI + d / 1000), VuMod(xD - d / 1000));
    const VuCm = voI || voD ? VuA : Math.max(VuMod(xI + zona), VuMod(xD - zona));
    const VeA = Vsis ? Vsis + Vg : 0, VeC = Vsis ? Vsis + Vg * Math.max(0, 1 - 2 * zona / ln) : 0;
    const VuAz = Math.max(VuA, VeA), VuCz = Math.max(VuCm, VeC);
    const VcN = Vc0(b, d, fc), Vc0A = sis === 'DES' && Vsis >= 0.5 * VeA ? 0 : VcN;   // C.21.5.4.2
    const est_ = [];
    // ─ torsión C.11.5 (31-dic, pedido de Amo: calcular el refuerzo si hace falta) ─
    const Acp = b * h, pcp = 2 * (b + h), Tu0 = num(D.T);
    const Tth = 0.75 * 0.083 * Math.sqrt(fc) * Acp * Acp / pcp / 1e6;
    let tor = null;
    if(Tu0 > Tth + 1e-9){
      const x1 = b - 2 * rec - de, y1 = h - 2 * rec - de, Aoh = x1 * y1, ph = 2 * (x1 + y1), Ao = 0.85 * Aoh;
      const comp = V.torComp === 'si', Tred = 0.75 * 0.33 * Math.sqrt(fc) * Acp * Acp / pcp / 1e6;
      const Tu = comp ? Math.min(Tu0, Tred) : Tu0;
      const Ats = Tu * 1e6 / (0.75 * 2 * Ao * fyt);            // mm²/mm por rama (θ = 45°)
      const Al0 = Ats * ph * fyt / fy, AlMin = Math.max(0, 0.42 * Math.sqrt(fc) * Acp / fy - Math.max(Ats, 0.175 * b / fyt) * ph * fyt / fy);
      tor = { Tu0, Tu, Tth, Tred, comp, x1, y1, Aoh, ph, Ao, Ats, Al0, AlMin, Al:Math.max(Al0, AlMin) };
    }
    const zonaCalc = (nom, Vu, Vc, sTxt, conf) => {
      let sNec = cortanteZona({ b, d, fc, fyt, Av, s:100, Vu, Vc }).sReq;
      const c0 = cortanteZona({ b, d, fc, fyt, Av, s:100, Vu, Vc });
      let sLim = c0.smax, sConf = null, sT = null;
      if(tor){   // rama exterior del estribo cerrado: Av/s de cortante repartido en las ramas + At/s de torsión (C.11.5.3.8)
        const Avs = Math.max(0, Vu / 0.75 - Vc) * 1000 / (fyt * d), Ab = BAR[est][1];
        sT = Ab / (Avs / ramas + tor.Ats); sNec = Math.min(sNec, sT); sLim = Math.min(sLim, tor.ph / 8, 300); }
      if(conf){ sConf = Math.min(d / 4, 8 * (Math.min(R.supI.dbMin || 99, R.infI.dbMin || 99, R.supD.dbMin || 99)), 24 * de, 300); sLim = Math.min(sLim, sConf); }
      // Av,mín → s ≤ Av·fyt / (máx(0.062√f'c; 0.35)·b)
      const sAvMin = Av * fyt / (Math.max(0.062 * Math.sqrt(fc), 0.35) * b);
      const sCalc = Math.min(sNec, sLim, c0.necAvMin ? sAvMin : Infinity);
      const sCons = numO(sTxt) ?? redondearS(sCalc);
      const z = cortanteZona({ b, d, fc, fyt, Av, s:sCons, Vu, Vc });
      const r = Vu / z.phiVn;
      est_.push({ nom, Vu, Vc, sCalc, sCons, man:numO(sTxt) != null, phiVn:z.phiVn, ratio:r, conf, sConf, smax:z.smax, sT });
      if(tor){
        const v1 = Vu * 1000 / (b * d), v2 = tor.Tu * 1e6 * tor.ph / (1.7 * tor.Aoh * tor.Aoh), lhs = Math.hypot(v1, v2), rhs = 0.75 * (Vc * 1000 / (b * d) + 0.66 * Math.sqrt(fc));
        add('tor', `Sección suficiente (cortante + torsión) — ${nom}`, lhs, rhs, lhs <= rhs + 1e-9, { u:'MPa', ratio:lhs / rhs, ref:'C.11.5.3.1', zona:nom, nota:'si no cumple hay que agrandar la sección' });
        add('tor', `Estribo cerrado: separación requerida por cortante y torsión — ${nom}`, sCons, sT, sCons <= sT + 0.5, { u:'mm', ratio:sCons / sT, ref:'C.11.5.3.6 / C.11.5.3.8', zona:nom, fmt:0, inv:true, nota:`At/s = ${tor.Ats.toFixed(3)} mm²/mm por rama` });
        add('tor', `Separación máxima con torsión (ph/8 y 300) — ${nom}`, sCons, Math.min(tor.ph / 8, 300), sCons <= Math.min(tor.ph / 8, 300) + 0.5, { u:'mm', ref:'C.11.5.6.1', zona:nom, fmt:0, inv:true });
        const AvtMin = Math.max(0.062 * Math.sqrt(fc), 0.35) * b * sCons / fyt;
        add('tor', `Av + 2At mínimo — ${nom}`, AvtMin, Av, Av >= AvtMin - 1e-6, { u:'mm²', ref:'C.11.5.5.2', zona:nom, fmt:0 });
      }
      add('cort', `Cortante — ${nom}`, Vu, z.phiVn, r <= 1 + 1e-9, { u:'kN', ratio:r, ref:'C.11.1.1' + (Vsis ? (sis === 'DES' ? ' / C.21.5.4' : ' / C.21.3.3') : ''), zona:nom });
      add('cort', `Vs ≤ 0.66√f'c·bw·d — ${nom}`, Math.max(0, Vu / 0.75 - Vc), z.Vsmax, Vu / 0.75 - Vc <= z.Vsmax + 1e-9, { u:'kN', ref:'C.11.4.7.9', zona:nom });
      add('cort', `Separación máxima — ${nom}`, sCons, z.smax, sCons <= z.smax + 0.5, { u:'mm', ref:'C.11.4.5', zona:nom, fmt:0, inv:true });
      if(z.necAvMin) add('cort', `Estribo mínimo Av,mín — ${nom}`, z.avMin, Av, Av >= z.avMin - 1e-6, { u:'mm²', ref:'C.11.4.6.3', zona:nom, fmt:0 });
      if(conf) add('sis', `Separación en la zona confinada — ${nom}`, sCons, sConf, sCons <= sConf + 0.5, { u:'mm', ref:sis === 'DES' ? 'C.21.5.3.2' : 'C.21.3.4.6', zona:nom, fmt:0, inv:true, nota:'d/4, 8db, 24 de y 300 mm' });
    };
    const conf = sis === 'DMO' || sis === 'DES';
    zonaCalc(voI || voD ? 'Voladizo' : `Apoyos (${r2(zona)} m desde la cara)`, VuAz, Vc0A, v.sA, conf && !voI && !voD);
    if(!voI && !voD) zonaCalc('Centro', VuCz, VcN, v.sC, false);
    if(conf && !voI && !voD) add('sis', 'Primer estribo a ≤ 50 mm de la cara', s0, 50, s0 <= 50, { u:'mm', ref:sis === 'DES' ? 'C.21.5.3.2' : 'C.21.3.4.6', fmt:0, inv:true });
    // torsión (V11): Tu ≤ φ·0.083√f'c·Acp²/pcp → se puede despreciar
    if(Tu0 > 0.01 && !tor) add('tor', 'Torsión despreciable (umbral)', Tu0, Tth, true, { u:'kN·m', ref:'C.11.5.1', nota:'no hace falta refuerzo a torsión' });
    if(tor){
      if(tor.comp) add('tor', 'Torsión de compatibilidad: Tu reducido', tor.Tu0, tor.Tred, true, { u:'kN·m', ref:'C.11.5.2.2', aviso:true, nota:`se diseña con Tu = ${r2(tor.Tu)} kN·m; el momento que se libera debe redistribuirse a los elementos vecinos` });
      // acero longitudinal: barras de torsión en las caras laterales + lo que sobra del de flexión arriba y abajo en la cara del apoyo
      const BT = parseBarras(V.tor), lados = 2 * (BT.As || 0);
      const sob = k => fl[k] && fl[k].Ar != null ? Math.max(0, fl[k].F.As - fl[k].Ar) : 0;
      const sobra = Math.min(sob('supI') || 0, sob('supD') || sob('supI') || 0) + (fl.infI ? sob('infI') : sob('infC'));
      tor.AlT = lados; tor.AlSob = sobra;
      add('tor', 'Acero longitudinal a torsión Al', tor.Al, lados + sobra, lados + sobra >= tor.Al - 1e-6, { u:'mm²', ratio:lados + sobra > 0 ? tor.Al / (lados + sobra) : 99, ref:'C.11.5.3.7 / C.11.5.5.3', fmt:0, nota:`${BT.As ? `${V.tor} por cara lateral (${Math.round(lados)} mm²)` : 'sin barras de torsión en las caras'} + sobrante del acero de flexión (${Math.round(sobra)} mm²)` });
      const libV = h - 2 * (rec + de) - (R.supI.dbMax || 0) - (R.infI.dbMax || 0), nLado = BT.capas.length ? BT.capas.reduce((m, c) => Math.max(m, c.reduce((q, g) => q + g.n, 0)), 0) : 0;
      const sepV = libV / (nLado + 1);
      add('tor', 'Separación de las barras longitudinales en el perímetro ≤ 300 mm', sepV, 300, sepV <= 300 + 0.5, { u:'mm', ref:'C.11.5.6.2', fmt:0, inv:true, nota:sepV > 300 ? `ponga barras en las caras laterales (${Math.ceil(libV / 300) - 1} por cara)` : '' });
      if(BT.As){ const dbT = BT.dbMin, sMx = Math.max(...est_.map(z => z.sCons)), dbMin = Math.max(0.042 * sMx, 9.5);
        add('tor', 'Diámetro de las barras de torsión ≥ 0.042s y ≥ #3', dbMin, dbT, dbT >= dbMin - 0.05, { u:'mm', ref:'C.11.5.6.2', fmt:1 }); }
    }
    // ─ requisitos sísmicos (V12) ─
    const dos = R.supC.capas[0]?.reduce((s, g) => s + g.n, 0) >= 2 && R.infI.capas[0]?.reduce((s, g) => s + g.n, 0) >= 2;
    if(sis) add('sis', 'Al menos 2 barras continuas arriba y abajo', 2, Math.min(SUP.n, INF.n), dos, { u:'barras', ref:sis === 'DES' ? 'C.21.5.2.1' : sis === 'DMO' ? 'C.21.3.4' : 'C.21.2.2', fmt:0 });
    if((sis === 'DMO' || sis === 'DES') && !voI && !voD){
      const kf = sis === 'DES' ? 0.5 : 1 / 3, ks = sis === 'DES' ? 0.25 : 0.2;
      const cap = k => fl[k]?.F.phiMn ?? flexion(sec, R[k], null).phiMn;
      const pI = flexion(sec, R.infI, R.supI).phiMn, pD = flexion(sec, R.infD, R.supD).phiMn, nI = cap('supI'), nD = cap('supD');
      add('sis', `M(+) en la cara izquierda ≥ ${sis === 'DES' ? '½' : '⅓'} M(−)`, kf * nI, pI, pI >= kf * nI - 1e-6, { u:'kN·m', ref:sis === 'DES' ? 'C.21.5.2.2' : 'C.21.3.4' });
      add('sis', `M(+) en la cara derecha ≥ ${sis === 'DES' ? '½' : '⅓'} M(−)`, kf * nD, pD, pD >= kf * nD - 1e-6, { u:'kN·m', ref:sis === 'DES' ? 'C.21.5.2.2' : 'C.21.3.4' });
      const mx = Math.max(nI, nD, pI, pD), mn = Math.min(flexion(sec, R.supC, R.infC).phiMn, flexion(sec, R.infC, R.supC).phiMn, pI, pD, nI, nD);
      add('sis', `Toda sección ≥ ${sis === 'DES' ? '¼' : '⅕'} del mayor en las caras`, ks * mx, mn, mn >= ks * mx - 1e-6, { u:'kN·m', ref:sis === 'DES' ? 'C.21.5.2.2' : 'C.21.3.4' });
    }
    if(sis === 'DES'){
      add('sis', 'Ancho bw ≥ 250 mm', 250, b, b >= 250, { u:'mm', ref:'C.21.5.1.3', fmt:0 });
      add('sis', 'bw ≥ 0.3·h', 0.3 * h, b, b >= 0.3 * h - 1e-6, { u:'mm', ref:'C.21.5.1.3', fmt:0 });
      if(!voI && !voD) add('sis', 'Luz libre ≥ 4d', 4 * d / 1000, ln, ln >= 4 * d / 1000 - 1e-6, { u:'m', ref:'C.21.5.1.2' });
    }
    // ─ altura mínima (V16) Tabla C.9.5(a): l/16, l/18.5, l/21, l/8 ─
    const div = voI || voD ? 8 : D.cont === 2 ? 21 : D.cont === 1 ? 18.5 : 16;
    const lDef = voI || voD ? ln : L;
    const hMin = lDef * 1000 / div;
    add('def', `Altura mínima l/${div} (sin calcular la deflexión)`, hMin, h, h >= hMin - 0.5, { u:'mm', ref:'Tabla C.9.5(a)', fmt:0, aviso:true, nota:'si no cumple hay que calcular la deflexión; tampoco aplica si la viga sostiene muros que se puedan dañar' });
    const malos = chk.filter(c => !c.ok && !c.aviso), ratio = Math.max(0, ...chk.filter(c => c.ratio != null && isFinite(c.ratio)).map(c => c.ratio));
    out.vanos.push({ k, L, ln, aI:D.aI, aD:D.aD, tipo:D.tipo, d, fl, est:est_, chk, err, Vsis, Mp, Vg, ratio, cumple:!err && !malos.length && chk.every(c => c.ratio == null || isFinite(c.ratio)), malos:malos.length, R, tor });
  });
  out.ratio = Math.max(0, ...out.vanos.map(v => v.ratio));
  out.cumple = out.vanos.every(v => v.cumple);
  out.err = out.vanos.find(v => v.err)?.err || '';
  return out;
}

// ─── Propuesta de refuerzo (V15): la app escoge barras y estribos; Amo las cambia ───
// opciones de UNA barra por grupo: n barras del diámetro b que caben en una capa con las que ya hay
function caben(nTot, db, b, rec, de){ if(nTot < 2) return true; return (b - 2 * (rec + de) - nTot * db) / (nTot - 1) >= Math.max(25, db) - 0.5; }
function escoger(As, o){   // As = número o función del diámetro (mm²); o { b, rec, de, nMin, yaN, yaDb, dbs }
  let mejor = null;
  for(const k of o.dbs || BAR_LONG){ const [db, A] = BAR[k], need = typeof As === 'function' ? As(db) : As; let n = Math.max(o.nMin || 0, Math.ceil(need / A - 1e-9)); if(n <= 0) continue;
    const una = caben((o.yaN || 0) + n, Math.max(db, o.yaDb || 0), o.b, o.rec, o.de);
    const c = { txt:`${n}${k}`, n, k, As:n * A, una, cost:n * A + (una ? 0 : 1e5) + n * 2 };
    if(!mejor || c.cost < mejor.cost) mejor = c; }
  return mejor;
}
function proponer(V, dem, sis){
  const b = num(V.b), h = num(V.h), fc = num(V.fc) || 21, fy = num(V.fy) || 420, rec = numO(V.rec) ?? 40;
  const est = BAR[V.est] ? V.est : '#3', de = BAR[est][0], base = { b, rec, de };
  if(!(b > 0 && h > 0)) return null;
  const dDe = db => h - rec - de - db / 2;
  // acero requerido con la d de ese diámetro, 1 % de margen; sin solución (sección chica) = enorme
  const req = (Mu, db) => { if(!(Mu > 0.01)) return 0; const r = asReq(Mu, b, dDe(db), fc, fy); return r == null ? 1e9 : 1.01 * r; };
  const Am = db => asMin(b, dDe(db), fc, fy);
  const neg = [], pos = [], posF = [], negC = [];
  dem.forEach(D => { const xI = D.aI, xD = D.L - D.aD, ln = xD - xI, vol = D.tipo !== 'vano';
    neg.push([Math.max(0, -interp(D.s, D.Mmin, xI)), Math.max(0, -interp(D.s, D.Mmin, xD))]);
    pos.push(vol ? 0 : Math.max(0, maxEn(D.s, D.Mmax, xI, xD)));
    posF.push(vol ? 0 : Math.max(0, interp(D.s, D.Mmax, xI), interp(D.s, D.Mmax, xD)));
    negC.push(vol ? 0 : Math.max(0, -minEn(D.s, D.Mmin, xI + 0.25 * ln, xD - 0.25 * ln))); });
  const negMax = Math.max(0, ...neg.flat()), posMax = Math.max(0, ...pos), negCm = Math.max(0, ...negC), posFm = Math.max(0, ...posF);
  const kf = sis === 'DES' ? 0.5 : sis === 'DMO' ? 1 / 3 : 0, ks = sis === 'DES' ? 0.25 : sis === 'DMO' ? 0.2 : 0;
  // corridas de arriba: 2 barras o más, negativo en el centro (con su mínimo) y la fracción sísmica del mayor
  const sup = escoger(db => Math.max(negCm > 0.01 ? Math.max(req(negCm, db), Am(db)) : 0, ks * req(negMax, db), 1), { ...base, nMin:2 });
  // corridas de abajo: mínimo, inversión en las caras y fracciones sísmicas
  const inf = escoger(db => Math.max(Am(db), req(posFm, db), kf * req(negMax, db), ks * req(Math.max(negMax, posMax), db)), { ...base, nMin:2 });
  const otro = x => ({ ...base, yaN:x.n, yaDb:BAR[x.k][0], dbs:[x.k, ...BAR_LONG.filter(q => q !== x.k)] });
  const extra = (Mu, x) => { if(!(Mu > 0.01)) return '';
    const f = db => Math.max(req(Mu, Math.max(db, BAR[x.k][0])), Am(db)) - x.As;
    if(f(BAR[x.k][0]) <= 1) return '';
    return escoger(f, otro(x))?.txt || ''; };
  const vanos = dem.map((D, k) => {
    const [mI, mD] = neg[k], vol = D.tipo !== 'vano';
    return { supI:D.tipo === 'volI' ? '' : extra(D.tipo === 'volD' ? Math.max(mI, mD) : mI, sup), supD:D.tipo === 'volD' ? '' : extra(D.tipo === 'volI' ? Math.max(mI, mD) : mD, sup),
      infC:vol ? '' : extra(pos[k], inf), sA:'', sC:'' };
  });
  // el bastón de un apoyo interior es el mismo a los dos lados: se toma el mayor
  for(let k = 0; k + 1 < vanos.length; k++){ const a = parseBarras(vanos[k].supD), c = parseBarras(vanos[k + 1].supI);
    const m = a.As >= c.As ? vanos[k].supD : vanos[k + 1].supI; vanos[k].supD = m; vanos[k + 1].supI = m; }
  const P = { sup:sup.txt, inf:inf.txt, vanos };
  // DMO/DES: con las barras ya escogidas, M(+) en la cara ≥ ½ o ⅓ del M(−) que quedó colocado (y toda sección ≥ ¼ o ⅕): se sube el refuerzo de abajo
  if(kf){ for(let it = 0; it < 6; it++){
    const R = disenarViga({ ...V, ...P }, dem, sis);
    const mal = R.vanos.flatMap(q => q.chk.filter(c => !c.ok && c.g === 'sis' && /M\(\+\)|Toda sección/.test(c.t)));
    if(!mal.length) break;
    const f = Math.max(...mal.map(c => c.dem / Math.max(c.cap, 1e-6))), A0 = parseBarras(P.inf).As;
    const x = escoger(Math.max(A0 * f * 1.03, A0 + 1), { ...base, nMin:2 }); if(!x || x.txt === P.inf) break; P.inf = x.txt;
    if(/Toda sección/.test(mal[0].t)){ const y = escoger(parseBarras(P.sup).As * f * 1.03, { ...base, nMin:2 }); if(y) P.sup = y.txt; } } }
  // torsión: barras en las caras laterales si hacen falta (Al o separación ≤ 300 mm en el perímetro)
  const torMal = T => disenarViga({ ...V, ...P, tor:T }, dem, sis).vanos.some(q => q.chk.some(c => c.g === 'tor' && !c.ok && !c.aviso && /longitudinal|perímetro|Diámetro/.test(c.t)));
  if(dem.some(D => num(D.T) > 0) && torMal(V.tor || '')){ P.tor = ''; for(const t of ['1#4', '2#4', '2#5', '3#5', '3#6']) if(!torMal(t)){ P.tor = t; break; } }
  return P;
}

// ─── Lectura de las vigas del modelo por eje y nivel (V14) ───
// op { niveles:[{n, z}], res:[combos de resistencia], patD, patL, fL }
function leerVigas(texto, op = {}){
  const AC = root.AnexoC; if(!AC) return { vigas:[], err:'Falta el lector del modelo' };
  const T = AC.leer(texto), J = {};
  for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const sec = {}; for(const r of T['FRAME SECTION ASSIGNMENTS'] || []) sec[r.Frame] = r.AnalSect || r.DesignSect || '?';
  const fcM = {}; for(const r of T['MATERIAL PROPERTIES 03B - CONCRETE DATA'] || []) fcM[r.Material] = num(r.Fc) / 1000;
  const SP = {}; for(const r of T['FRAME SECTION PROPERTIES 01 - GENERAL'] || []) SP[r.SectionName] = { shape:r.Shape || '', t3:num(r.t3), t2:num(r.t2), mat:r.Material };
  const tAx = Object.keys(T).find(n => /^FRAME LOCAL AXES ASSIGNMENTS 1/i.test(n)), ang = {}; for(const r of tAx ? T[tAx] : []) ang[r.Frame] = num(r.Angle);
  const restr = new Set((T['JOINT RESTRAINT ASSIGNMENTS'] || []).filter(r => /yes/i.test(r.U3 || '') || /yes/i.test(r.U1 || '')).map(r => r.Joint));
  const G = AC.ejesDe ? AC.ejesDe(T) : null;
  const zs = Object.values(J).map(p => p[2]), z0 = zs.length ? Math.min(...zs) : 0;
  const fr = [];
  for(const r of T['CONNECTIVITY - FRAME'] || []){ const a = J[r.JointI], b = J[r.JointJ]; if(!a || !b) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if(!(L > 0)) continue;
    const vz = Math.abs(b[2] - a[2]) / L, fn = vz > 0.9 ? 'col' : vz < 0.15 ? 'viga' : 'diag';
    fr.push({ F:r.Frame, i:r.JointI, j:r.JointJ, a, b, L, fn, s:SP[sec[r.Frame]] || null, sec:sec[r.Frame] }); }
  const enNudo = {}; for(const f of fr){ (enNudo[f.i] = enNudo[f.i] || []).push(f); (enNudo[f.j] = enNudo[f.j] || []).push(f); }
  const rect = s => s && /rect/i.test(s.shape) && s.t2 > 0 && s.t3 > 0;
  const vigasF = fr.filter(f => f.fn === 'viga' && rect(f.s));
  // líneas: misma cota, misma dirección y mismo desplazamiento perpendicular
  const L = [];
  for(const f of vigasF){ let ux = f.b[0] - f.a[0], uy = f.b[1] - f.a[1]; const m = Math.hypot(ux, uy); ux /= m; uy /= m;
    if(ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)){ ux = -ux; uy = -uy; }
    const z = (f.a[2] + f.b[2]) / 2 - z0, off = -uy * f.a[0] + ux * f.a[1], an = Math.atan2(uy, ux);
    let g = L.find(q => Math.abs(q.z - z) < 0.1 && Math.abs(q.an - an) < 0.02 && Math.abs(q.off - off) < 0.03);
    if(!g){ g = { z, an, off, ux, uy, f:[] }; L.push(g); }
    const tA = ux * f.a[0] + uy * f.a[1], tB = ux * f.b[0] + uy * f.b[1];
    g.f.push({ ...f, tI:tA, tJ:tB, t0:Math.min(tA, tB), t1:Math.max(tA, tB), dir:tB >= tA ? 1 : -1 }); }
  // filas de fuerzas por elemento y caso
  const lst = x => (Array.isArray(x) ? x : String(x || '').split(',')).map(q => String(q).trim()).filter(Boolean);
  const pD = new Set(lst(op.patD)), pL = new Set(lst(op.patL));
  const usar = op.res?.length ? new Set(op.res) : null, pats = new Set([...pD, ...pL]);
  const enVigas = new Set(vigasF.map(f => f.F)), FR = {};
  for(const r of T['ELEMENT FORCES - FRAMES'] || []){ if(!enVigas.has(r.Frame)) continue;
    const c = r.OutputCase, esRes = !usar || usar.has(c), esPat = pats.has(c); if(!esRes && !esPat) continue;
    const k = c + '|' + (r.StepType || ''), o = FR[r.Frame] = FR[r.Frame] || {}; (o[k] = o[k] || { c, res:esRes, pat:esPat, p:[] }).p.push([num(r.Station), num(r.M3), num(r.V2), Math.abs(num(r.T))]); }
  for(const o of Object.values(FR)) for(const s of Object.values(o)) s.p.sort((x, y) => x[0] - y[0]);
  const enSerie = (p, st) => { if(st < p[0][0] - 1e-3 || st > p[p.length - 1][0] + 1e-3) return null;
    for(let i = 1; i < p.length; i++) if(st <= p[i][0] + 1e-9){ const t = (st - p[i - 1][0]) / ((p[i][0] - p[i - 1][0]) || 1); return [0, 1, 2, 3].map(q => q ? p[i - 1][q] + t * (p[i][q] - p[i - 1][q]) : st); }
    return p[p.length - 1]; };
  const nivelDe = z => { const n = (op.niveles || []).filter(q => num(q.z) > 0).map(q => ({ ...q, d:Math.abs(num(q.z) - z) })).sort((a, b) => a.d - b.d)[0];
    return n && n.d <= 0.1 ? { n:n.n, z:num(n.z), id:n.id } : { n:`Nivel +${z.toFixed(2)}`, z:r2(z), id:null }; };
  const ejeEn = (p, ux) => { if(!G) return null; const Lg = Math.abs(ux) >= 0.707 ? G.X : G.Y, v = Math.abs(ux) >= 0.707 ? p[0] : p[1];
    return Lg?.find(q => Math.abs(q.c - v) <= 0.02)?.id || null; };
  const vigas = [];
  for(const g of L){
    g.f.sort((a, b) => a.t0 - b.t0);
    // cadenas continuas (elementos que se tocan)
    const cad = []; for(const f of g.f){ const u = cad[cad.length - 1]; if(u && f.t0 <= u.t1 + 0.01){ u.f.push(f); u.t1 = Math.max(u.t1, f.t1); } else cad.push({ t0:f.t0, t1:f.t1, f:[f] }); }
    for(const ch of cad){
      const ids = new Set(ch.f.map(f => f.F)), nudos = {};
      for(const f of ch.f){ nudos[f.i] = f.dir > 0 ? f.t0 : f.t1; nudos[f.j] = f.dir > 0 ? f.t1 : f.t0; }
      const pt = t => [g.ux * t - g.uy * g.off, g.uy * t + g.ux * g.off];
      // apoyos: columna que llega, nudo restringido o extremo que llega a otra viga
      const ap = [];
      for(const [jn, t] of Object.entries(nudos)){ const otros = (enNudo[jn] || []).filter(f => !ids.has(f.F));
        const cols = otros.filter(f => f.fn === 'col'), vigOtra = otros.filter(f => f.fn === 'viga'), extremo = Math.abs(t - ch.t0) < 0.01 || Math.abs(t - ch.t1) < 0.01;
        if(!cols.length && !restr.has(jn) && !(extremo && vigOtra.length)) continue;
        let w = 0;   // ancho del apoyo a lo largo de la viga (m)
        for(const c of cols){ if(!rect(c.s)) continue; const th = (ang[c.F] || 0) * Math.PI / 180, d2 = [Math.cos(th), Math.sin(th)], d3 = [-Math.sin(th), Math.cos(th)];
          w = Math.max(w, Math.abs(g.ux * d2[0] + g.uy * d2[1]) * c.s.t3 + Math.abs(g.ux * d3[0] + g.uy * d3[1]) * c.s.t2); }
        if(!cols.length) for(const v of vigOtra) if(rect(v.s)) w = Math.max(w, v.s.t2);
        ap.push({ j:jn, t, w, col:cols.length > 0, eje:ejeEn(J[jn], g.ux) }); }
      ap.sort((a, b) => a.t - b.t);
      if(!ap.length) continue;
      const tramos = [];
      if(ap[0].t > ch.t0 + 0.05) tramos.push({ ta:ch.t0, tb:ap[0].t, tipo:'volI', aI:0, aD:ap[0].w / 2, eI:null, eD:ap[0].eje });
      for(let i = 0; i + 1 < ap.length; i++) tramos.push({ ta:ap[i].t, tb:ap[i + 1].t, tipo:'vano', aI:ap[i].w / 2, aD:ap[i + 1].w / 2, eI:ap[i].eje, eD:ap[i + 1].eje });
      if(ap[ap.length - 1].t < ch.t1 - 0.05){ const u = ap[ap.length - 1]; tramos.push({ ta:u.t, tb:ch.t1, tipo:'volD', aI:u.w / 2, aD:0, eI:u.eje, eD:null }); }
      const nV = tramos.filter(q => q.tipo === 'vano').length;
      // sección (la más común en la cadena)
      const cuenta = {}; for(const f of ch.f) cuenta[f.sec] = (cuenta[f.sec] || 0) + f.L;
      const sNom = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0][0], S0 = SP[sNom];
      const dem = tramos.map((q, iq) => {
        const Lq = q.tb - q.ta, xs = new Set();
        for(let k = 0; k <= 20; k++) xs.add(r2(Lq * k / 20 * 1000) / 1000);
        const h = S0.t3; for(const x of [q.aI, q.aI + 0.8 * h, q.aI + 2 * h, Lq - q.aD, Lq - q.aD - 0.8 * h, Lq - q.aD - 2 * h]) if(x > 0 && x < Lq) xs.add(Math.round(x * 1000) / 1000);
        for(const f of ch.f) for(const t of [f.t0, f.t1]) if(t > q.ta + 1e-3 && t < q.tb - 1e-3) xs.add(Math.round((t - q.ta) * 1000) / 1000);
        const s = [...xs].sort((a, b) => a - b), Mmax = s.map(() => -Infinity), Mmin = s.map(() => Infinity), V = s.map(() => 0);
        let Tm = 0; const pat = { D:s.map(() => 0), L:s.map(() => 0), hayD:false, hayL:false, c:{} };
        for(const f of ch.f){ if(f.t1 < q.ta - 1e-3 || f.t0 > q.tb + 1e-3) continue; const series = FR[f.F] || {};
          for(const se of Object.values(series)) s.forEach((x, k) => { const t = q.ta + x; if(t < f.t0 - 1e-3 || t > f.t1 + 1e-3) return;
            const st = f.dir > 0 ? t - f.tI : f.tI - t, v = enSerie(se.p, st); if(!v) return;
            if(se.res){ Mmax[k] = Math.max(Mmax[k], v[1]); Mmin[k] = Math.min(Mmin[k], v[1]); V[k] = Math.max(V[k], Math.abs(v[2])); Tm = Math.max(Tm, v[3]); }
            if(se.pat){ const P = pD.has(se.c) ? 'D' : 'L'; const kk = se.c + '@' + f.F; const q = pat.c[kk] = pat.c[kk] || { P, v:{} }; q.v[k] = v[2]; pat['hay' + P] = true; } }); }
        // suma de los patrones (puede haber varios de muerta): en cada punto, un valor por patrón (el del elemento que lo cubre)
        const porCaso = {}; for(const [kk, q] of Object.entries(pat.c)){ const c = kk.split('@')[0]; const o = porCaso[c] = porCaso[c] || { P:q.P, v:{} }; Object.assign(o.v, q.v); }
        for(const o of Object.values(porCaso)) for(const [k, val] of Object.entries(o.v)) pat[o.P][k] += val;
        const fix = a => a.map(v => isFinite(v) ? r2(v) : 0);
        // cortante de gravedad en las caras: 1.2D + fL·L de los patrones; sin ellos, el mayor cortante de las combinaciones sin sismo (lado seguro)
        const fL = num(op.fL) || 1, xI = q.aI, xD = Lq - q.aD;
        const Vg = x => pat.hayD ? Math.abs(1.2 * interp(s, pat.D, x) + fL * interp(s, pat.L, x)) : null;
        let VgI = Vg(xI), VgD = Vg(xD), vgSeg = false;
        if(VgI == null){ vgSeg = true; VgI = interp(s, fix(V), xI); VgD = interp(s, fix(V), xD); }
        const iv = tramos.filter(t => t.tipo === 'vano').indexOf(q);
        const cont = q.tipo !== 'vano' ? 0 : nV === 1 ? (tramos.some(t => t.tipo !== 'vano') ? 1 : 0) : (iv === 0 || iv === nV - 1 ? 1 : 2);
        const nom = q.tipo === 'volI' ? `Voladizo${q.eD ? ' antes de ' + q.eD : ''}` : q.tipo === 'volD' ? `Voladizo${q.eI ? ' después de ' + q.eI : ''}` : q.eI && q.eD ? `${q.eI}–${q.eD}` : `Vano ${iv + 1}`;
        void iq;
        return { nom, L:r2(Lq * 1000) / 1000, aI:r2(q.aI * 1000) / 1000, aD:r2(q.aD * 1000) / 1000, tipo:q.tipo, cont, s, Mmax:fix(Mmax), Mmin:fix(Mmin), V:fix(V), T:r2(Tm), VgI:r2(VgI), VgD:r2(VgD), vgSeg };
      });
      const pA = pt(ch.t0), pB = pt(ch.t1), z = g.z + z0, niv = nivelDe(g.z);
      const ubic = G && AC.ubicarTramo ? AC.ubicarTramo(G, [pA[0], pA[1], z], [pB[0], pB[1], z]) : '';
      vigas.push({ key:`${r2(g.z)}|${Math.round(g.an * 180 / Math.PI)}|${r2(g.off)}|${r2(ch.t0)}`, dir:Math.abs(g.ux) >= 0.707 ? 'X' : 'Y', nivel:niv.n, nivelId:niv.id, z:r2(g.z),
        ubic:ubic || `Línea a ${r2(g.off)} m`, sec:sNom, b:Math.round(S0.t2 * 1000), h:Math.round(S0.t3 * 1000), fc:fcM[S0.mat] || null,
        frames:AC.rangos ? AC.rangos([...ids]) : [...ids].join(', '), nF:ids.size, dem, L:r2(ch.t1 - ch.t0),
        aps:ap.map(a => ({ x:Math.round(J[a.j][0] * 100) / 100, y:Math.round(J[a.j][1] * 100) / 100, col:a.col })) });
    }
  }
  vigas.sort((a, b) => b.z - a.z || a.dir.localeCompare(b.dir) || a.ubic.localeCompare(b.ubic, 'es', { numeric:true }));
  const casos = [...new Set((T['ELEMENT FORCES - FRAMES'] || []).map(r => r.OutputCase))];
  return { vigas, nVigasF:vigasF.length, otrasF:fr.filter(f => f.fn === 'viga' && !rect(f.s)).length, casos, hayFuerzas:!!(T['ELEMENT FORCES - FRAMES'] || []).length, hayEjes:!!G };
}


// ─── Viga de amarre de la cimentación (C.15.13; aprobada por Amo 29-dic) ───
// o = { b, h, rec, fc, fy, est, ramas, sup, inf, s (mm, vacío = auto), L (m), Aa, sis, Pu (kN, columna más cargada sin cargas transitorias), e (m, 0 = amarre), PuE (kN, columna excéntrica) }
function amarre(o){
  const b = num(o.b), h = num(o.h), fc = num(o.fc) || 21, fy = num(o.fy) || 420, rec = numO(o.rec) ?? 40, L = num(o.L);
  const est = BAR[o.est] ? o.est : '#3', de = BAR[est][0], ramas = Math.max(2, Math.round(num(o.ramas) || 2)), Av = ramas * BAR[est][1];
  if(!(b > 0 && h > 0 && L > 0)) return { ok:false, err:'Faltan b, h y la luz de la viga.' };
  const SUP = parseBarras(o.sup), INF = parseBarras(o.inf); if(SUP.err || INF.err) return { ok:false, err:SUP.err || INF.err };
  const sec = { b, h, fc, fy, rec, de }, chk = [], add = (g, t, dem, cap, ok, x) => chk.push({ g, t, dem, cap, ok, ...(x || {}) });
  const Ag = b * h, Ast = SUP.As + INF.As, sis = o.sis || '';
  // fuerzas
  const Pu = num(o.Pu), T = 0.25 * num(o.Aa) * Pu;                                  // C.15.13.1 (A.3.6.4.2)
  const wu = 1.2 * 24 * b * h / 1e6, Mg = wu * L * L / 8, Vg = wu * L / 2;             // peso propio
  const e = num(o.e), PuE = num(o.PuE) || Pu, cen = e > 0;
  const Mc = cen ? PuE * e : 0, Vc_ = cen ? Mc / Math.max(0.1, L - e) : 0;           // viga centradora: momento por la excentricidad (tensión arriba)
  const MuSup = cen ? Mc : 0, MuInf = Mg, Vu = Vc_ + Vg;
  // flexión con la fuerza de tensión: T/φTn + Mu/φMn ≤ 1 (lado seguro); compresión ≤ φPn,máx
  const fS = flexion(sec, SUP, INF), fI = flexion(sec, INF, SUP), phiTn = 0.9 * fy * Ast / 1000;
  const r = (Mu, F) => (Mu > 0 ? Mu / Math.max(F.phiMn, 1e-6) : 0) + T / Math.max(phiTn, 1e-6);
  const rS = r(MuSup, fS), rI = r(MuInf, fI);
  add('flex', `Flexión arriba${cen ? ' (Mu = Pu·e)' : ''} + tensión 0.25·Aa·Pu`, MuSup, fS.phiMn, rS <= 1 + 1e-9, { ratio:rS, u:'kN·m', ref:'C.15.13.1 / C.10.3' });
  add('flex', 'Flexión abajo (peso propio) + tensión 0.25·Aa·Pu', MuInf, fI.phiMn, rI <= 1 + 1e-9, { ratio:rI, u:'kN·m', ref:'C.15.13.1 / C.10.3' });
  const Po = (0.85 * fc * (Ag - Ast) + fy * Ast) / 1000, phiPn = 0.65 * 0.80 * Po;
  add('flex', 'Compresión 0.25·Aa·Pu ≤ φPn,máx', T, phiPn, T <= phiPn, { ratio:T / phiPn, u:'kN', ref:'C.10.3.6' });
  if(cen){ const Am = asMin(b, fS.d, fc, fy); add('flex', 'Acero mínimo arriba', Am, SUP.As, SUP.As >= Am - 1e-6, { u:'mm²', fmt:0, ref:'C.10.5.1' }); }
  // cortante: Vc con la tensión (C.11.2.2.3), estribos cerrados en toda la viga
  const d = Math.max(fS.d || 0, fI.d || 0) || (h - rec - de - 8), sq = Math.sqrt(fc);
  const VcN = Math.max(0, 0.17 * (1 - 0.29 * T * 1000 / Ag) * sq * b * d / 1000);
  const Vs = Math.max(0, Vu / 0.75 - VcN), sCort = Vs > 0 ? Av * fy * d / (Vs * 1000) : Infinity;
  const sReg = Math.min(Math.min(b, h) / 2, 300), sMaxC = Vs > 0.33 * sq * b * d / 1000 ? Math.min(d / 4, 300) : Math.min(d / 2, 600);
  const sCalc = Math.min(sCort, sReg, sMaxC);
  const s = numO(o.s) ?? Math.max(50, Math.floor(sCalc / 25 + 1e-9) * 25);
  const phiVn = 0.75 * (VcN + Math.min(Av * fy * d / s / 1000, 0.66 * sq * b * d / 1000)), rV = Vu / phiVn;
  add('cort', 'Cortante', Vu, phiVn, rV <= 1 + 1e-9, { ratio:rV, u:'kN', ref:'C.11' });
  add('cort', 'Separación de estribos ≤ menor dimensión/2 y 300 mm', s, sReg, s <= sReg + 0.5, { u:'mm', fmt:0, inv:true, ref:'C.15.13.4' });
  add('cort', 'Separación máxima por cortante', s, sMaxC, s <= sMaxC + 0.5, { u:'mm', fmt:0, inv:true, ref:'C.11.4.5' });
  // dimensiones mínimas y barras continuas
  const div = sis === 'DES' ? 20 : sis === 'DMO' ? 30 : 40, dMin = L * 1000 / div;
  add('dim', `Lado mayor ≥ luz/${div}`, dMin, Math.max(b, h), Math.max(b, h) >= dMin - 0.5, { u:'mm', fmt:0, ref:'C.15.13.3.1' });
  const n1 = L_ => L_.capas[0]?.reduce((a, g) => a + g.n, 0) || 0;
  add('dim', 'Al menos 2 barras continuas arriba y abajo', 2, Math.min(n1(SUP), n1(INF)), n1(SUP) >= 2 && n1(INF) >= 2, { u:'barras', fmt:0, ref:'C.15.13.2' });
  const sepS = separacion(SUP, b, rec, de), sepI = separacion(INF, b, rec, de), lib = Math.min(sepS.libre ?? 999, sepI.libre ?? 999), libMin = Math.max(25, SUP.dbMax, INF.dbMax);
  if(lib < 999) add('dim', 'Separación libre entre barras', libMin, lib, lib >= libMin - 0.5, { u:'mm', fmt:0, ref:'C.7.6.1' });
  const ratio = Math.max(rS, rI, T / phiPn, rV), malos = chk.filter(c => !c.ok);
  return { ok:true, b, h, L, T, Pu, wu, Mg, Vg, e, PuE, Mc, Vu, cen, MuSup, MuInf, fS, fI, phiTn, Po, phiPn, d, VcN, s, sCalc, sReg, phiVn, dMin, div, chk, ratio, cumple:!malos.length, malos:malos.length };
}
function proponerAmarre(o){
  const base = { ...o, s:'' };
  for(const k of ['#4', '#5', '#6', '#7']) for(let ns = 2; ns <= 5; ns++) for(let ni = 2; ni <= ns; ni++){
    const P = { ...base, sup:`${ns}${k}`, inf:`${ni}${k}` }; const R = amarre(P); if(!R.ok) continue;
    if(R.chk.filter(c => c.g === 'flex' || c.t.startsWith('Separación libre')).every(c => c.ok)){
      for(const est of ['#3', '#4']){ const R2 = amarre({ ...P, est }); if(R2.cumple || est === '#4') return { sup:P.sup, inf:P.inf, est, s:'', cumple:R2.cumple }; } }
  }
  return null;
}

const api = { amarre, proponerAmarre, BAR, BAR_LONG, parseBarras, txtBarras, flexion, asReq, asMin, Vc0, cortanteZona, redondearS, disenarViga, proponer, leerVigas, sisDe, beta1 };
if(typeof module !== 'undefined') module.exports = api; else root.VigasC = api;
})(typeof window !== 'undefined' ? window : globalThis);
