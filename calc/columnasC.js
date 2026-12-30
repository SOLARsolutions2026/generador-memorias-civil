/* ═══ Anexo D (concreto) — Columnas de pórticos de concreto reforzado (cálculo puro, sin pantalla) ═══
   Plantilla COLUMNASV2.xlsm de Amo; correcciones C1–C15 aprobadas el 29-dic:
   C1 φPn,máx = 0.80φPo (estribos) / 0.85φPo (espiral) C.10.3.6 · C2 centro de la barra = rec + estribo + db/2, rec. del proyecto · C3 barras por cara / en círculo
   C4 se resta el concreto desplazado por las barras a compresión · C5 sin el MIN(φMn; φPn,máx) · C6 relación numérica por combinación · C7 Bresler (rectangular) o resultante (circular)
   C8 cuantía 1–4 % · C9 esbeltez C.10.10 · C10 cortante con Nu y por capacidad · C11 confinamiento DMI/DMO/DES/espiral · C12 dimensiones mínimas · C13 desde el modelo · C14 propuesta
   Unidades internas: mm, MPa, N. Entrada y salida: kN, kN·m, mm, m (lu). */
(function(root){
'use strict';
const num = (v, d = 0) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : d; };
const numO = v => { if(v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const BAR = { '#3':[9.5, 71], '#4':[12.7, 129], '#5':[15.9, 199], '#6':[19.1, 284], '#7':[22.2, 387], '#8':[25.4, 510], '#9':[28.7, 645], '#10':[32.3, 819] };
const bar = k => BAR[k] || BAR['#5'];
const ES = 200000;
const beta1 = fc => Math.max(0.65, Math.min(0.85, 0.85 - 0.05 * (fc - 28) / 7));

// ─── Barras (C2, C3) ───
// rectangular: b en X, h en Y; nb = barras por cara paralela a b (incluye esquinas), nh = por cara paralela a h; circular: n barras en el círculo
function barras(s){
  const rec = num(s.rec, 40), de = bar(s.est)[0], out = [];
  if(s.forma === 'circ'){
    const D = num(s.D), n = Math.max(6, Math.round(num(s.n, 6))), [db, A] = bar(s.barI || s.barE), R = D / 2 - rec - de - db / 2;
    for(let i = 0; i < n; i++){ const t = 2 * Math.PI * i / n; out.push({ x:D / 2 + R * Math.cos(t), y:D / 2 + R * Math.sin(t), A, db, esq:false }); }
    return { bars:out, Ast:n * A, db, dbMin:db, de, n, rB:R };
  }
  const b = num(s.b), h = num(s.h), [dE, AE] = bar(s.barE || s.barI), [dI, AI] = bar(s.barI || s.barE);
  const nb = Math.max(2, Math.round(num(s.nb, 3))), nh = Math.max(2, Math.round(num(s.nh, 3)));
  const c = d => rec + de + d / 2;
  const x0 = c(dE), x1 = b - c(dE), y0 = c(dE), y1 = h - c(dE);
  const put = (x, y, db, A, esq) => out.push({ x, y, A, db, esq });
  put(x0, y0, dE, AE, true); put(x1, y0, dE, AE, true); put(x0, y1, dE, AE, true); put(x1, y1, dE, AE, true);
  for(let i = 1; i < nb - 1; i++){ const x = x0 + (x1 - x0) * i / (nb - 1); put(x, c(dI), dI, AI); put(x, h - c(dI), dI, AI); }
  for(let j = 1; j < nh - 1; j++){ const y = y0 + (y1 - y0) * j / (nh - 1); put(c(dI), y, dI, AI); put(b - c(dI), y, dI, AI); }
  const nI = out.length - 4;
  return { bars:out, Ast:out.reduce((a, r) => a + r.A, 0), db:Math.max(dE, nI ? dI : dE), dbMin:Math.min(dE, nI ? dI : dE), de, nb, nh, sepB:(x1 - x0) / (nb - 1), sepH:(y1 - y0) / (nh - 1) };
}

// ─── Diagrama de interacción por compatibilidad (C1, C4, C5) ───
// eje 'b' = flexión con el peralte a lo largo de b (compresión en x = 0); 'h' = a lo largo de h. Circular: un solo diagrama.
function diagrama(s, eje, fyF){
  const fc = num(s.fc, 21), fy = fyF || num(s.fy, 420), ey = num(s.fy, 420) / ES, b1 = beta1(fc), esp = s.conf === 'esp';
  const B = barras(s), circ = s.forma === 'circ';
  const D = circ ? num(s.D) : eje === 'b' ? num(s.b) : num(s.h), W = circ ? num(s.D) : eje === 'b' ? num(s.h) : num(s.b);
  const Ag = circ ? Math.PI * D * D / 4 : D * W;
  const pos = B.bars.map(r => ({ y:circ ? r.x : eje === 'b' ? r.x : r.y, A:r.A }));
  const Po = 0.85 * fc * (Ag - B.Ast) + fy * B.Ast;
  const phiC = esp ? 0.75 : 0.65, kMax = esp ? 0.85 : 0.80;            // C.9.3.2.2 y C.10.3.6
  const PnMax = kMax * Po, dt = Math.max(...pos.map(r => r.y));
  // bloque de compresión: rectángulo o segmento circular de profundidad a
  const bloque = a => {
    if(!circ){ const aa = Math.min(a, D); return { A:aa * W, yc:aa / 2 }; }
    const R = D / 2, aa = Math.min(a, D), th = Math.acos(Math.max(-1, Math.min(1, (R - aa) / R)));
    const A = R * R * (th - Math.sin(th) * Math.cos(th)); if(A <= 0) return { A:0, yc:0 };
    const yb = 2 * Math.pow(R * Math.sin(th), 3) / (3 * A);   // distancia del centro al centroide del segmento
    return { A, yc:R - yb };
  };
  const punto = c => {
    const a = b1 * c, k = bloque(a), Cc = 0.85 * fc * k.A;
    let Pn = Cc, Mn = Cc * (D / 2 - k.yc);
    for(const r of pos){ const es = 0.003 * (c - r.y) / c; let fs = Math.max(-fy, Math.min(fy, es * ES));
      if(r.y < Math.min(a, D)) fs -= 0.85 * fc;                          // C4: concreto que ocupa la barra
      Pn += fs * r.A; Mn += fs * r.A * (D / 2 - r.y); }
    const et = 0.003 * (dt - c) / c;
    const phi = et >= 0.005 ? 0.9 : et <= ey ? phiC : phiC + (et - ey) * (0.9 - phiC) / (0.005 - ey);
    return { c, Pn:Pn / 1000, Mn:Mn / 1e6, et, phi, phiPn:Math.min(phi * Pn, phiC * PnMax) / 1000, phiMn:phi * Mn / 1e6 };
  };
  const pts = [];
  for(let i = 1; i <= 80; i++) pts.push(punto(D * 0.02 + D * 2.5 * Math.pow(i / 80, 1.6)));
  const Tn = -fy * B.Ast / 1000; pts.unshift({ c:0, Pn:Tn, Mn:0, et:1, phi:0.9, phiPn:0.9 * Tn, phiMn:0 });
  pts.sort((p, q) => p.phiPn - q.phiPn);
  return { eje, D, W, Ag, Ast:B.Ast, Po:Po / 1000, PnMax:PnMax / 1000, phiPnMax:phiC * PnMax / 1000, phiTn:0.9 * Tn, phiC, pts };
}
// φMn para un Pu (kN) en la rama del diagrama
function phiMnEn(dg, Pu){
  if(Pu > dg.phiPnMax + 1e-9 || Pu < dg.phiTn - 1e-9) return 0;
  let best = 0; const p = dg.pts;
  for(let i = 1; i < p.length; i++){ const a = p[i - 1], b = p[i];
    if((Pu - a.phiPn) * (Pu - b.phiPn) <= 0 && b.phiPn !== a.phiPn){ const t = (Pu - a.phiPn) / (b.phiPn - a.phiPn); best = Math.max(best, a.phiMn + t * (b.phiMn - a.phiMn)); } }
  return best;
}
// Mn nominal máximo dentro de un rango de carga axial (para el cortante por capacidad)
function mnMaxEn(dg, P0, P1){ let m = 0; for(const q of dg.pts) if(q.Pn >= P0 - 1e-6 && q.Pn <= P1 + 1e-6) m = Math.max(m, q.Mn);
  return m || Math.max(...dg.pts.filter(q => q.Pn >= 0).map(q => q.Mn).slice(0, 1), 0); }
// Pn nominal sobre la recta M = e·P (Bresler)
function pnEn(dg, e){
  const p = dg.pts.filter(q => q.Pn > 0).sort((a, b) => b.Pn - a.Pn);
  for(let i = 1; i < p.length; i++){ const a = p[i - 1], b = p[i], fa = a.Mn - e * a.Pn, fb = b.Mn - e * b.Pn;
    if(fa * fb <= 0){ const t = fa / (fa - fb || 1); return Math.min(dg.PnMax, a.Pn + t * (b.Pn - a.Pn)); } }
  return Math.min(dg.PnMax, p[0]?.Pn || 0);
}
// relación de una fila: uniaxial (Mu/φMn a la misma carga), Bresler o resultante (C6, C7)
function relFila(s, dgB, dgH, Pu, Mb, Mh){
  const circ = s.forma === 'circ', Ag = dgB.Ag, fc = num(s.fc, 21);
  if(Pu > dgB.phiPnMax) return { r:Pu / dgB.phiPnMax, met:'Pu > φPn,máx' };
  if(Pu < dgB.phiTn) return { r:Pu / dgB.phiTn, met:'Tensión mayor que φTn' };
  if(circ){ const M = Math.hypot(Mb, Mh), m = phiMnEn(dgB, Pu); return { r:m > 0 ? M / m : (M > 0.01 ? 9 : 0), met:'Momento resultante', mb:m, mh:m }; }
  const mb = phiMnEn(dgB, Pu), mh = phiMnEn(dgH, Pu);
  if(Pu >= 0.1 * fc * Ag / 1000 && Mb > 0.01 && Mh > 0.01){
    const Pnb = pnEn(dgB, Mb / Math.max(Pu, 1e-3)), Pnh = pnEn(dgH, Mh / Math.max(Pu, 1e-3));
    const Pni = 1 / (1 / Pnb + 1 / Pnh - 1 / dgB.Po); return { r:Pu / (dgB.phiC * Pni), met:'Bresler', mb, mh }; }
  return { r:(Mb > 0.01 ? (mb > 0 ? Mb / mb : 9) : 0) + (Mh > 0.01 ? (mh > 0 ? Mh / mh : 9) : 0), met:Mb > 0.01 && Mh > 0.01 ? 'Mub/φMnb + Muh/φMnh' : 'Uniaxial', mb, mh };
}

// ─── Diseño completo de una columna ───
// ─── C9b Amplificación de momentos (C.10.10.6 y C.10.10.7), pórticos no arriostrados ───
// Pc = π²·EI/(k·lu)² con EI = 0.4·Ec·Ig/(1 + βd) (C.10.10.6.1); Ig del eje: 'b' = peralte a lo largo de b → h·b³/12
function pcCol(s){
  const circ = s.forma === 'circ', fc = num(s.fc, 21), b = circ ? num(s.D) : num(s.b), h = circ ? num(s.D) : num(s.h), lu = num(s.lu) * 1000, k = num(s.k, 1), bd = num(s.betaD, 0);
  if(!(b > 0 && h > 0 && lu > 0)) return null;
  const Ec = 4700 * Math.sqrt(fc), Ig = e => circ ? Math.PI * Math.pow(b, 4) / 64 : e === 'b' ? h * b * b * b / 12 : b * h * h * h / 12;
  const pc = (e, kk) => Math.PI * Math.PI * 0.4 * Ec * Ig(e) / (1 + bd) / Math.pow(kk * lu, 2) / 1000;   // kN
  return { b:pc('b', k), h:pc('h', k), b1:pc('b', 1), h1:pc('h', 1) };
}
// s.amp = { sumPu:{combo: ΣPu del piso}, sumPcB, sumPcH, nCol } (lo arma la pantalla con las columnas del mismo piso); sin él, la columna sola
function ampMomentos(s, filas, b, h, lu, circ, fc, Ag){
  const k = num(s.k, 1), r = e => circ ? 0.25 * b : 0.3 * (e === 'b' ? b : h);
  const esb = Math.max(k * lu / r('b'), k * lu / r('h'));
  if(!(esb > 22) || s.pDelta || !(lu > 0)) return null;
  const pc = pcCol(s); if(!pc) return null;
  const A = s.amp || {}, sPcB = num(A.sumPcB) || pc.b, sPcH = num(A.sumPcH) || pc.h;
  let dsMax = 1, dnsMax = 1, dTot = 1;
  const ds = (f, e) => { const sPu = A.sumPu?.[f.c] ?? Math.max(0, f.P), q = sPu / (0.75 * (e === 'b' ? sPcB : sPcH)); return q >= 0.99 ? 99 : Math.max(1, 1 / (1 - q)); };
  // a lo largo del elemento (C.10.10.7.4 → C.10.10.6): si lu/r > 35/√(Pu/(f'c·Ag)), δns con Cm = 1 y k = 1 (lado seguro)
  const dns = (f, e) => { const P = Math.max(0, f.P); if(!(P > 0)) return 1; const lim = 35 / Math.sqrt(P * 1000 / (fc * Ag)); if(!(lu / r(e) > lim)) return 1;
    const q = P / (0.75 * (e === 'b' ? pc.b1 : pc.h1)); return q >= 0.99 ? 99 : Math.max(1, 1 / (1 - q)); };
  const del = (f, e) => { const a = ds(f, e), c = dns(f, e), t = a * c; dsMax = Math.max(dsMax, a); dnsMax = Math.max(dnsMax, c); dTot = Math.max(dTot, t); return t; };
  for(const f of filas){ del(f, 'b'); del(f, 'h'); }
  return { del, dsMax, dnsMax, dTot, pc, sPcB, sPcH, nCol:num(A.nCol) || 1, esb };
}

// s = { forma rect|circ, b, h, D, rec, fc, fy, barE, barI, nb, nh, n, est, conf est|esp, ramasB, ramasH, sLo, sC, paso, lu [m], k, pDelta, s0 }
// filas = [{ c, pos, P (+ compresión, kN), Mb, Mh (kN·m), Vb, Vh (kN) }]  (Mb: peralte a lo largo de b, Vb: cortante a lo largo de b)
function disenar(s, filas, sis){
  const circ = s.forma === 'circ', fc = num(s.fc, 21), fy = num(s.fy, 420), fyt = fy, rec = num(s.rec, 40), sq = Math.sqrt(fc);
  const b = circ ? num(s.D) : num(s.b), h = circ ? num(s.D) : num(s.h), lu = num(s.lu) * 1000;
  if(!(b > 0 && h > 0)) return { ok:false, err:'Faltan las medidas de la columna.' };
  if(!filas?.length) return { ok:false, err:'Faltan las fuerzas (cree las columnas desde el modelo).' };
  const B = barras(s), dgB = diagrama(s, 'b'), dgH = circ ? dgB : diagrama(s, 'h'), Ag = dgB.Ag;
  const chk = [], add = (g, t, dem, cap, ok, o) => chk.push({ g, t, dem, cap, ok, ...(o || {}) });
  const esp = circ && s.conf === 'esp', [de, Ae] = bar(s.est);
  // C9b amplificación de momentos (31-dic, pedido de Amo): si k·lu/r > 22 y el modelo no incluye P-Δ
  const amp = ampMomentos(s, filas, b, h, lu, circ, fc, Ag);
  // C6/C7: cada fila (con los momentos amplificados si aplica)
  const R = filas.map(f => { const dB = amp ? amp.del(f, 'b') : 1, dH = amp ? amp.del(f, 'h') : 1;
    const q = relFila(s, dgB, dgH, f.P, Math.abs(f.Mb) * dB, Math.abs(f.Mh) * dH); return { ...f, Mb0:f.Mb, Mh0:f.Mh, Mb:Math.abs(f.Mb) * dB, Mh:Math.abs(f.Mh) * dH, dB, dH, ...q }; });
  const gob = R.reduce((a, q) => q.r > a.r ? q : a, R[0]);
  add('flex', `Flexocompresión (${gob.met}) — ${gob.c}${gob.pos ? ' · ' + gob.pos : ''}`, gob.r, 1, gob.r <= 1 + 1e-9, { ratio:gob.r, u:'', ref:'C.10.3 / C.10.2', fmt:2, inv:true });
  // C8 cuantía
  const rho = B.Ast / Ag;
  add('flex', 'Cuantía mínima ρ ≥ 1 %', 0.01, rho, B.Ast >= 0.995 * 0.01 * Ag, { u:'', fmt:4, ref:sis === 'DES' ? 'C.21.6.3.1' : 'C.10.9.1' });
  add('flex', 'Cuantía máxima ρ ≤ 4 %', rho, 0.04, rho <= 0.04, { u:'', fmt:4, inv:true, ref:sis === 'DES' ? 'C.21.6.3.1' : 'C.10.9.1' });
  // separación libre entre barras ≥ máx(1.5db; 40 mm) (C.7.6.3)
  const libMin = Math.max(1.5 * B.db, 40);
  const libre = circ ? (2 * Math.PI * B.rB / B.n - B.db) : Math.min(B.sepB, B.sepH) - B.db;
  add('flex', 'Separación libre entre barras', libMin, libre, libre >= libMin - 0.5, { u:'mm', fmt:0, ref:'C.7.6.3' });
  if(!circ && B.nb * 1 + B.nh * 1 < 4) void 0;
  // C9 esbeltez (C.10.10.1): k·lu/r ≤ 22 (pórtico no arriostrado); r = 0.3·dimensión (0.25·D circular)
  const k = num(s.k, 1), rB = circ ? 0.25 * b : 0.3 * b, rH = circ ? 0.25 * h : 0.3 * h, esb = Math.max(k * lu / rB, k * lu / rH);
  const pD = !!s.pDelta;
  add('esb', `Esbeltez k·lu/r ≤ ${amp ? 100 : 22}${pD ? ' (el modelo incluye P-Δ)' : amp ? ' (con momentos amplificados)' : ''}`, esb, amp || pD ? 100 : 22, esb <= 22 || ((pD || amp) && esb <= 100), { u:'', fmt:1, inv:true, ref:amp ? 'C.10.10.1 / C.10.10.7' : 'C.10.10.1',
    nota:esb > 100 ? 'con k·lu/r > 100 se exige análisis de segundo orden (C.10.10.1)' : amp ? `δs máx. ${amp.dsMax.toFixed(2)}${amp.dnsMax > 1 ? ` · δns máx. ${amp.dnsMax.toFixed(2)}` : ''}` : '' });
  if(amp){
    add('esb', 'Amplificación del pórtico δs ≤ 1.5', amp.dsMax, 1.5, amp.dsMax <= 1.5, { u:'', fmt:2, inv:true, ratio:amp.dsMax / 1.5, ref:'C.10.10.7',
      nota:amp.dsMax > 1.5 ? 'con δs > 1.5 hay que hacer el análisis de segundo orden: active P-Δ en el modelo y marque la casilla' : `ΣPu/(0.75ΣPc) del piso (${amp.nCol} columna${amp.nCol === 1 ? '' : 's'}) con EI = 0.4·Ec·Ig/(1 + βds)` });
    add('esb', 'Momento de segundo orden ≤ 1.4 × el de primer orden', amp.dTot, 1.4, amp.dTot <= 1.4, { u:'', fmt:2, inv:true, ratio:amp.dTot / 1.4, ref:'C.10.10.2.1', nota:'si no cumple: rigidice el pórtico (secciones más grandes)' });
  }
  // C10 cortante: Vc con la carga axial, Ve por capacidad
  const Pmin = Math.min(...filas.map(f => f.P)), Pmax = Math.max(...filas.map(f => f.P));
  const zonas = [], cort = [];
  const dB = b - rec - de - B.db / 2, dH = h - rec - de - B.db / 2;
  const capVe = dg => { if(!(sis === 'DMO' || sis === 'DES') || !(lu > 0)) return 0;
    const g = sis === 'DES' ? diagrama(s, dg.eje, 1.25 * fy) : dg; return 2 * mnMaxEn(g, Pmin, Pmax) / (lu / 1000); };
  const VeB = capVe(dgB), VeH = circ ? VeB : capVe(dgH);
  const rB_ = Math.max(2, Math.round(num(s.ramasB, 2))), rH_ = Math.max(2, Math.round(num(s.ramasH, 2)));
  // ramas que trabajan a cortante: las paralelas a la fuerza (Vb a lo largo de b → ramas paralelas a b = ramasB)
  const AvB = (circ ? 2 : rB_) * Ae, AvH = (circ ? 2 : rH_) * Ae;
  const sinVc = sis === 'DES' && Pmin < Ag * fc / 20 / 1000;
  const zonaCort = (nom, sTxt, sAuto, Vb, Vh, conf) => {
    const una = (V, d, bw, Av, dir) => { const Vc = sinVc && conf ? 0 : 0.17 * (1 + Math.max(0, Pmin) * 1000 / (14 * Ag)) * sq * bw * d / 1000;
      const Vsmax = 0.66 * sq * bw * d / 1000, Vs = Math.max(0, V / 0.75 - Vc);
      const sMax = Vs > 0.33 * sq * bw * d / 1000 ? Math.min(d / 4, 300) : Math.min(d / 2, 600);
      const sReq = Vs > 0 ? Av * fyt * d / (Vs * 1000) : Infinity;
      return { dir, V, Vc, Vsmax, sMax, sReq, d, bw, Av }; };
    const qB = una(Vb, dB, h, AvB, 'b'), qH = una(Vh, dH, b, AvH, 'h');
    const avMinS = q => q.V > 0.5 * 0.75 * q.Vc ? q.Av * fyt / (Math.max(0.062 * sq, 0.35) * q.bw) : Infinity;   // C.11.4.6.1 y C.11.4.6.3
    const sCalc = Math.min(qB.sReq, qH.sReq, qB.sMax, qH.sMax, avMinS(qB), avMinS(qH), sAuto);
    const sC = numO(sTxt) ?? Math.max(50, Math.floor(sCalc / 25 + 1e-9) * 25);
    const pv = q => 0.75 * (q.Vc + Math.min(q.Av * fyt * q.d / sC / 1000, q.Vsmax));
    const rb = qB.V / pv(qB), rh = qH.V / pv(qH), r = Math.max(rb, rh);
    zonas.push({ nom, Vb, Vh, sCalc, sCons:sC, man:numO(sTxt) != null, phiVnB:pv(qB), phiVnH:pv(qH), ratio:r, conf, VcB:qB.Vc, VcH:qH.Vc });
    add('cort', `Cortante — ${nom}`, Math.max(qB.V, qH.V), Math.min(pv(qB), pv(qH)), r <= 1 + 1e-9, { ratio:r, u:'kN', ref:'C.11' + (VeB ? (sis === 'DES' ? ' / C.21.6.5' : ' / C.21.3.3') : ''), zona:nom });
    for(const q of [qB, qH]) if(q.V / 0.75 - q.Vc > q.Vsmax + 1e-9) add('cort', `Vs ≤ 0.66√f'c·bw·d (${q.dir}) — ${nom}`, q.V / 0.75 - q.Vc, q.Vsmax, false, { u:'kN', ref:'C.11.4.7.9', zona:nom });
    for(const q of [qB, qH]) if(isFinite(avMinS(q)) && sC > avMinS(q) + 0.5) add('cort', `Estribo mínimo Av,mín (${q.dir}) — ${nom}`, sC, avMinS(q), false, { u:'mm', fmt:0, inv:true, ref:'C.11.4.6.3', zona:nom });
    add('cort', `Separación máxima por cortante — ${nom}`, sC, Math.min(qB.sMax, qH.sMax), sC <= Math.min(qB.sMax, qH.sMax) + 0.5, { u:'mm', fmt:0, inv:true, ref:'C.11.4.5', zona:nom });
    return sC; };
  const VuB = Math.max(...filas.map(f => Math.abs(f.Vb))), VuH = Math.max(...filas.map(f => Math.abs(f.Vh)));
  // C11 confinamiento según el sistema
  const bcB = b - 2 * rec, bcH = h - 2 * rec, Ach = circ ? Math.PI * Math.pow(b - 2 * rec, 2) / 4 : bcB * bcH, minDim = Math.min(b, h), maxDim = Math.max(b, h);
  let Lo = 0, so = Infinity, sFuera, conf = sis === 'DMO' || sis === 'DES';
  const ashS = (bc, k1, k2) => Math.max(k1 * bc * fc / fyt * (Ag / Ach - 1), k2 * bc * fc / fyt);
  let sAsh = Infinity, rhoS = null;
  if(esp){
    const Dc = b - 2 * rec, kk = Math.max(0.45 * (Ag / Ach - 1), sis === 'DES' ? 0.12 : 0) * fc / fyt;   // C.10.9.3 y C.21.6.4.4
    rhoS = kk; sAsh = 4 * Ae / (Dc * kk);
  } else if(sis === 'DES'){ sAsh = Math.min(rB_ * Ae / ashS(bcH, 0.3, 0.09), rH_ * Ae / ashS(bcB, 0.3, 0.09)); }
  else if(sis === 'DMO'){ sAsh = Math.min(rB_ * Ae / ashS(bcH, 0.2, 0.06), rH_ * Ae / ashS(bcB, 0.2, 0.06)); }
  // hx: separación de barras apoyadas lateralmente (para so en DES)
  const hx = circ ? 0 : Math.max(bcB / Math.max(1, rH_ - 1), bcH / Math.max(1, rB_ - 1));
  if(sis === 'DES'){ const soX = Math.min(150, Math.max(100, 100 + (350 - hx) / 3)); so = Math.min(minDim / 4, 6 * B.dbMin, soX); Lo = Math.max(maxDim, lu / 6, 450); sFuera = Math.min(6 * B.dbMin, 150); }
  else if(sis === 'DMO'){ so = Math.min(8 * B.dbMin, 16 * de, minDim / 3, 150); Lo = Math.max(lu / 6, maxDim, 500); sFuera = Math.min(dB / 2, dH / 2, 16 * B.dbMin, 48 * de, minDim); }
  else { sFuera = Math.min(16 * B.dbMin, 48 * de, minDim); }
  if(esp){ sFuera = Math.min(sFuera ?? 75, 75); so = Math.min(so, 75); }
  const sTieMax = Math.min(16 * B.dbMin, 48 * de, minDim);   // C.7.10.5.2
  const sLo = conf ? zonaCort(`Lo = ${Math.round(Lo)} mm (arriba y abajo)`, s.sLo, Math.min(so, sAsh), Math.max(VuB, VeB), Math.max(VuH, VeH), true) : null;
  const sC = zonaCort(conf ? 'Centro' : 'Toda la columna', s.sC, Math.min(sFuera, sTieMax, esp ? sAsh : Infinity), Math.max(VuB, VeB), Math.max(VuH, VeH), false);
  if(conf){
    add('sis', `Separación en Lo (so) — ${esp ? 'espiral' : 'estribos'}`, sLo, so, sLo <= so + 0.5, { u:'mm', fmt:0, inv:true, ref:sis === 'DES' ? 'C.21.6.4.3' : 'C.21.3.5.6', nota:sis === 'DES' ? 'b/4, 6db y so' : '8db, 16de, b/3 y 150 mm' });
    if(isFinite(sAsh)) add('sis', esp ? 'Cuantía de la espiral ρs' : 'Área de confinamiento Ash', sLo, sAsh, sLo <= sAsh + 0.5, { u:'mm', fmt:0, inv:true, ref:esp ? (sis === 'DES' ? 'C.21.6.4.4' : 'C.10.9.3') : sis === 'DES' ? 'C.21.6.4.4' : 'C.21.3.5', nota:'separación máxima que da el área de confinamiento' });
    add('sis', 'Separación fuera de Lo', sC, sFuera, sC <= sFuera + 0.5, { u:'mm', fmt:0, inv:true, ref:sis === 'DES' ? 'C.21.6.4.5' : 'C.21.3.5.6' });
    const s0 = numO(s.s0) ?? Math.min(50, Math.floor(so / 2 / 5) * 5);
    add('sis', 'Primer estribo a ≤ so/2 de la cara', s0, so / 2, s0 <= so / 2 + 0.5, { u:'mm', fmt:0, inv:true, ref:sis === 'DES' ? 'C.21.6.4.3' : 'C.21.3.5.6' });
  } else {
    add('cort', 'Separación de estribos (C.7.10.5)', sC, sTieMax, sC <= sTieMax + 0.5, { u:'mm', fmt:0, inv:true, ref:'C.7.10.5.2' });
    if(esp && rhoS) add('cort', 'Cuantía de la espiral ρs', sC, sAsh, sC <= sAsh + 0.5, { u:'mm', fmt:0, inv:true, ref:'C.10.9.3' });
  }
  // barras sin apoyo lateral: ninguna a más de 150 mm libres de una apoyada (C.7.10.5.3); DES hx ≤ 350
  if(!circ){
    const libreSin = (n, r, sep) => { const kpas = Math.ceil((n - 1) / Math.max(1, r - 1)); return kpas <= 1 ? 0 : Math.floor(kpas / 2) * sep - B.db; };
    const lB = libreSin(B.nb, rB_, B.sepB), lH = libreSin(B.nh, rH_, B.sepH), lm = Math.max(lB, lH);
    add('cort', 'Barras sin apoyo lateral a ≤ 150 mm de una apoyada', lm, 150, lm <= 150, { u:'mm', fmt:0, inv:true, ref:'C.7.10.5.3', nota:'agregue ramas o flejes' });
    if(sis === 'DES') add('sis', 'hx ≤ 350 mm', hx, 350, hx <= 350, { u:'mm', fmt:0, inv:true, ref:'C.21.6.4.2' });
  }
  if(esp) add('cort', 'Espiral: paso libre entre 25 y 75 mm', sC - de, 75, sC - de >= 25 && sC - de <= 75, { u:'mm', fmt:0, inv:true, ref:'C.7.10.4.3' });
  // C12 dimensiones mínimas
  if(sis === 'DMO') add('sis', 'Dimensión mínima ≥ 250 mm', 250, minDim, minDim >= 250, { u:'mm', fmt:0, ref:'C.21.3.5.1' });
  if(sis === 'DES'){ add('sis', 'Dimensión mínima ≥ 300 mm', 300, minDim, minDim >= 300, { u:'mm', fmt:0, ref:'C.21.6.1.1' });
    if(!circ) add('sis', 'Relación de lados ≥ 0.4', 0.4, minDim / maxDim, minDim / maxDim >= 0.4 - 1e-9, { u:'', fmt:2, ref:'C.21.6.1.2' }); }
  const ratio = Math.max(gob.r, ...zonas.map(z => z.ratio));
  const malos = chk.filter(c => !c.ok);
  const s0v = conf ? (numO(s.s0) ?? Math.min(50, Math.floor(so / 2 / 5) * 5)) : null;
  return { ok:true, s0:s0v, circ, b, h, Ag, B, rho, dgB, dgH, R, gob, zonas, chk, ratio, cumple:!malos.length, malos:malos.length, Lo, so, sFuera, sAsh, VeB, VeH, sinVc, esb, lu, hx, amp:amp ? { dsMax:amp.dsMax, dnsMax:amp.dnsMax, dTot:amp.dTot, pc:amp.pc, sPcB:amp.sPcB, sPcH:amp.sPcH, nCol:amp.nCol } : null };
}

// ─── Propuesta (C14): diámetro y número de barras + estribos ───
function proponer(s, filas, sis){
  const circ = s.forma === 'circ', base = { ...s, sLo:'', sC:'' }, op = [];
  const dbs = ['#5', '#6', '#7', '#8'];
  for(const k of dbs){
    if(circ){ for(let n = 6; n <= 24; n++) op.push({ ...base, barE:k, barI:k, n }); }
    else for(let nb = 2; nb <= 7; nb++) for(let nh = 2; nh <= 7; nh++) op.push({ ...base, barE:k, barI:k, nb, nh });
  }
  const costo = o => { const B = barras(o); return B.Ast + (circ ? 0 : 2 * Math.abs(B.sepB - B.sepH)); };   // prefiere barras repartidas parejo
  op.sort((a, b) => costo(a) - costo(b));
  // ramas para apoyar las barras: una por medio (y todas si quedan a más de 150 mm)
  const ramas = o => { if(circ) return o; const B = barras(o); const r = n => { for(let q = 2; q <= n; q++){ const kp = Math.ceil((n - 1) / (q - 1)); if(kp <= 1 || Math.floor(kp / 2) * (n === B.nb ? B.sepB : B.sepH) - B.db <= 150) return q; } return n; };
    return { ...o, ramasB:r(B.nh), ramasH:r(B.nb) }; };
  for(const o0 of op){
    const o = ramas(o0), R = disenar(o, filas, sis); if(!R.ok) continue;
    const flex = R.chk.filter(c => c.g === 'flex').every(c => c.ok);
    if(!flex) continue;
    // estribos: #3, y #4 si con #3 no alcanza
    for(const est of ['#3', '#4']){ const o2 = { ...o, est }; const R2 = disenar(o2, filas, sis); if(R2.cumple || est === '#4') return { barE:o2.barE, barI:o2.barI, nb:o2.nb, nh:o2.nh, n:o2.n, est, ramasB:o2.ramasB, ramasH:o2.ramasH, sLo:'', sC:'', cumple:R2.cumple }; }
  }
  return null;
}

// ─── Columnas del modelo por ejes y piso (C13) ───
// op { niveles:[{n, z}], res:[combos] } → [{ key, ubic, piso, z0, z1, forma, b, h, D, fc, ang, L, lu, frames, filas }]
function leerColumnas(texto, op = {}){
  const AC = root.AnexoC; if(!AC) return { cols:[] };
  const T = AC.leer(texto), J = {};
  for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const sec = {}; for(const r of T['FRAME SECTION ASSIGNMENTS'] || []) sec[r.Frame] = r.AnalSect || r.DesignSect || '?';
  const fcM = {}; for(const r of T['MATERIAL PROPERTIES 03B - CONCRETE DATA'] || []) fcM[r.Material] = num(r.Fc) / 1000;
  const SP = {}; for(const r of T['FRAME SECTION PROPERTIES 01 - GENERAL'] || []) SP[r.SectionName] = { shape:r.Shape || '', t3:num(r.t3), t2:num(r.t2), mat:r.Material };
  const tAx = Object.keys(T).find(n => /^FRAME LOCAL AXES ASSIGNMENTS 1/i.test(n)), ang = {}; for(const r of tAx ? T[tAx] : []) ang[r.Frame] = num(r.Angle);
  const G = AC.ejesDe ? AC.ejesDe(T) : null;
  const zs = Object.values(J).map(p => p[2]), z0 = zs.length ? Math.min(...zs) : 0;
  const fr = [], porNudo = {};
  for(const r of T['CONNECTIVITY - FRAME'] || []){ const a = J[r.JointI], b = J[r.JointJ]; if(!a || !b) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if(!(L > 0)) continue;
    const vz = Math.abs(b[2] - a[2]) / L, f = { F:r.Frame, i:r.JointI, j:r.JointJ, a, b, L, fn:vz > 0.9 ? 'col' : vz < 0.15 ? 'viga' : 'diag', s:SP[sec[r.Frame]], sec:sec[r.Frame] };
    fr.push(f); (porNudo[r.JointI] = porNudo[r.JointI] || []).push(f); (porNudo[r.JointJ] = porNudo[r.JointJ] || []).push(f); }
  const okSec = s => s && ((/rect/i.test(s.shape) && s.t2 > 0 && s.t3 > 0) || (/circ/i.test(s.shape) && s.t3 > 0));
  const cols = fr.filter(f => f.fn === 'col' && okSec(f.s));
  // niveles (cotas desde el nudo más bajo): los del avalúo o las cotas de los extremos de las columnas
  let niv = (op.niveles || []).map(q => ({ n:q.n, z:num(q.z) })).filter(q => q.z > 0);
  const cotas = [...new Set(cols.flatMap(f => [f.a[2], f.b[2]].map(z => Math.round((z - z0) * 100) / 100)))].sort((a, b) => a - b);
  if(!niv.length) niv = cotas.filter(z => z > 0).map(z => ({ n:`Nivel +${z.toFixed(2)}`, z }));
  const nivDe = z => niv.find(q => Math.abs(q.z - z) <= 0.1);
  // agrupar por posición en planta y unir tramos verticales hasta encontrar un nivel
  const porXY = {};
  for(const f of cols){ const k = `${Math.round(f.a[0] * 50)}|${Math.round(f.a[1] * 50)}`; (porXY[k] = porXY[k] || []).push(f); }
  const usar = op.res?.length ? new Set(op.res) : null, enCol = new Set(cols.map(f => f.F)), FR = {};
  for(const r of T['ELEMENT FORCES - FRAMES'] || []){ if(!enCol.has(r.Frame) || (usar && !usar.has(r.OutputCase))) continue;
    (FR[r.Frame] = FR[r.Frame] || []).push({ c:r.OutputCase + (r.StepType && !/^$/.test(r.StepType) ? ` (${r.StepType})` : ''), st:num(r.Station), P:num(r.P), V2:num(r.V2), V3:num(r.V3), M2:num(r.M2), M3:num(r.M3) }); }
  const out = [];
  for(const lista of Object.values(porXY)){
    const seg = lista.map(f => { const lo = f.a[2] <= f.b[2] ? f.a : f.b, hi = f.a[2] <= f.b[2] ? f.b : f.a; return { ...f, zLo:lo[2] - z0, zHi:hi[2] - z0, iBajo:f.a[2] <= f.b[2] }; }).sort((p, q) => p.zLo - q.zLo);
    let cur = null;
    const cerrar = () => { if(cur) out.push(cur); cur = null; };
    for(const f of seg){
      if(!cur) cur = { segs:[], zLo:f.zLo };
      cur.segs.push(f); cur.zHi = f.zHi;
      if(nivDe(f.zHi) || f === seg[seg.length - 1]) cerrar();
    }
  }
  const res = [];
  for(const c of out){
    const f0 = c.segs[0], S = f0.s, th = (ang[f0.F] || 0) * Math.PI / 180, x = f0.a[0], y = f0.a[1];
    const circ = /circ/i.test(S.shape);
    // dimensiones en X y Y globales: el eje local 2 de una columna vertical va en X (girado el ángulo); t3 es el peralte a lo largo del eje 2
    const c2 = Math.abs(Math.cos(th)) >= Math.abs(Math.sin(th));
    const bX = circ ? S.t3 : (c2 ? S.t3 : S.t2), hY = circ ? S.t3 : (c2 ? S.t2 : S.t3);
    // luz libre: altura del tramo menos el peralte mayor de las vigas que llegan arriba
    const jTop = c.segs[c.segs.length - 1].iBajo ? c.segs[c.segs.length - 1].j : c.segs[c.segs.length - 1].i;
    const hv = Math.max(0, ...(porNudo[jTop] || []).filter(v => v.fn === 'viga' && v.s).map(v => v.s.t3));
    const H = c.zHi - c.zLo, lu = Math.max(0.1, H - hv);
    // filas en los extremos del tramo (abajo = primera estación del segmento inferior, arriba = última del superior)
    const filas = [];
    const map = r => { const b_ = c2 ? 'M3' : 'M2', h_ = c2 ? 'M2' : 'M3', vb = c2 ? 'V2' : 'V3', vh = c2 ? 'V3' : 'V2';
      return { P:Math.round(-r.P * 100) / 100, Mb:Math.round(r[b_] * 100) / 100, Mh:Math.round(r[h_] * 100) / 100, Vb:Math.round(r[vb] * 100) / 100, Vh:Math.round(r[vh] * 100) / 100 }; };
    const ext = (f, arriba) => { const rows = FR[f.F] || []; if(!rows.length) return;
      const st = rows.map(r => r.st), stI = Math.min(...st), stJ = Math.max(...st), stE = (arriba === f.iBajo) ? stJ : stI;
      for(const r of rows) if(Math.abs(r.st - stE) < 1e-6) filas.push({ c:r.c, pos:arriba ? 'arriba' : 'abajo', ...map(r) }); };
    ext(c.segs[0], false); ext(c.segs[c.segs.length - 1], true);
    const nT = nivDe(c.zHi), nB = nivDe(c.zLo);
    const piso = `${nB ? nB.n : (c.zLo < 0.1 ? 'Base' : '+' + c.zLo.toFixed(2))} a ${nT ? nT.n : '+' + c.zHi.toFixed(2)}`;
    const ubic = G && AC.ubicar ? AC.ubicar(G, [x, y, 0]) : `(${x.toFixed(2)}, ${y.toFixed(2)})`;
    res.push({ key:`${Math.round(x * 100)}|${Math.round(y * 100)}|${Math.round(c.zLo * 100)}`, ubic, piso, z0:Math.round(c.zLo * 100) / 100, z1:Math.round(c.zHi * 100) / 100,
      forma:circ ? 'circ' : 'rect', b:Math.round(bX * 1000), h:Math.round(hY * 1000), D:circ ? Math.round(S.t3 * 1000) : null, fc:fcM[S.mat] || null, sec:f0.sec,
      ang:ang[f0.F] || 0, H:Math.round(H * 100) / 100, lu:Math.round(lu * 100) / 100, frames:AC.rangos ? AC.rangos(c.segs.map(q => q.F)) : c.segs.map(q => q.F).join(', '), filas });
  }
  res.sort((a, b) => b.z0 - a.z0 || a.ubic.localeCompare(b.ubic, 'es', { numeric:true }));
  return { cols:res, n:cols.length, otras:fr.filter(f => f.fn === 'col' && !okSec(f.s)).length, hayFuerzas:!!(T['ELEMENT FORCES - FRAMES'] || []).length };
}

const api = { BAR, barras, diagrama, pcCol, phiMnEn, pnEn, relFila, disenar, proponer, leerColumnas, beta1 };
if(typeof module !== 'undefined') module.exports = api; else root.ColumnasC = api;
})(typeof window !== 'undefined' ? window : globalThis);
