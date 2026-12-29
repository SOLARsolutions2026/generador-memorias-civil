/* ═══ Anexo D — Elementos de concreto: zapatas aisladas y pedestales (NSR-10 Título C). Cálculo puro. ═══
   Unidades internas: N, mm, MPa. Fuerzas de entrada en kN y kN·m (reacciones del modelo: F3 + = compresión).
   Decisiones de Amo (27-oct-2026):
   Zapatas — método clásico NSR-10 + momento del modelo como comparación: presión con cargas de servicio vs qa (e en el núcleo),
   cortante en una dirección y punzonamiento (αs 40/30/20 según la posición del pedestal), flexión en la cara con el momento total,
   As mín 0.0018·b·h, s ≤ mín(3h, 450) con (n−1), d por capa, Ld contra lo disponible y gancho, aplastamiento.
   Pedestales — diagrama P–M por compatibilidad (φ variable, Pn,máx = 0.80·φ·Po, concreto desplazado, β1 según f'c),
   relación por carga, biaxial (Bresler), esbeltez klu/r ≤ 22, cortante (d correcto, Vc con Nu, Vs, s, Av,mín),
   confinamiento C.21.3.5 (Lo ≥ 500, Ash con Ach y bc correctos, ÷ s), cargas simultáneas por combinación y anclaje en la zapata.
   Cuantía mínima 1 % de Ag (C.10.9.1) es chequeo (Amo, 28-oct-2026); la máxima 4 % solo se informa. */
(function(root){
'use strict';
const num = (v, d=0) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : d; };
const BARRAS = { '3/8"':[9.5, 71], '1/2"':[12.7, 129], '5/8"':[15.9, 199], '3/4"':[19.1, 284], '7/8"':[22.2, 387], '1"':[25.4, 510], '1-1/8"':[28.7, 645], '1-1/4"':[32.3, 819] };
const barra = n => BARRAS[n] || BARRAS['1/2"'];
const beta1 = fc => Math.max(0.65, Math.min(0.85, 0.85 - 0.05*(fc - 28)/7));
const ALFA_S = { centrada:40, medianera:30, esquinera:20 };

// Longitud de desarrollo en tensión (C.12.2.2) y gancho estándar (C.12.5.2), λ = ψt = ψe = 1
function ld(db, fy, fc){ return Math.max(300, (db <= 19.1 ? fy/(2.1*Math.sqrt(fc)) : fy/(1.7*Math.sqrt(fc)))*db); }
function ldh(db, fy, fc){ return Math.max(8*db, 150, 0.24*fy/Math.sqrt(fc)*db); }
function ldc(db, fy, fc){ return Math.max(200, 0.24*fy/Math.sqrt(fc)*db, 0.043*fy*db); }

// Acero de una franja de ancho b [mm] para Mu [N·mm]
function aceroFranja(Mu, b, d, h, fc, fy, bar, rec){
  const [db, Ab] = barra(bar), phi = 0.9;
  const Rn = Mu/(phi*b*d*d), m = fy/(0.85*fc), disc = 1 - 2*m*Rn/fy;
  const Asreq = disc > 0 ? (1 - Math.sqrt(disc))/m*b*d : Infinity;
  const Asmin = 0.0018*b*h, smax = Math.min(3*h, 450);
  let n = Math.max(2, Math.ceil(Math.max(Asreq, Asmin)/Ab));
  const sep = n => (b - 2*rec - db)/(n - 1);
  while(sep(n) > smax) n++;
  const As = n*Ab, a = As*fy/(0.85*fc*b), c = a/beta1(fc), et = 0.003*(d - c)/c, phiMn = phi*As*fy*(d - a/2);
  return { db, Ab, Asreq, Asmin, smax, n, s:sep(n), As, a, c, et, phiMn, rige: Asreq >= Asmin ? 'resistencia' : 'mínimo 0.0018·b·h' };
}

// ═══ Zapata aislada ═══
// z: { B, L, h [m], bx, by [m] pedestal, Hp [m] altura del pedestal sobre la zapata, Df [m] profundidad de la base,
//      pos 'centrada'|'medianera'|'esquinera', qa [kN/m²], gs [kN/m³] suelo, gc 24, qsup [kN/m²] sobre el terreno,
//      fc, fy [MPa], rec [m], barX, barY, Mmx, Mmy [kN·m/m] momento leído del modelo (opcional) }
function zapata(z, servicio, resistencia){
  const B = num(z.B)*1000, L = num(z.L)*1000, h = num(z.h)*1000, bx = num(z.bx)*1000, by = num(z.by)*1000;
  const Hp = num(z.Hp)*1000, Df = num(z.Df)*1000, rec = num(z.rec, 0.075)*1000, fc = num(z.fc, 21), fy = num(z.fy, 420);
  const qa = num(z.qa), gs = num(z.gs, 18), gc = num(z.gc, 24), qsup = num(z.qsup), pos = ALFA_S[z.pos] ? z.pos : 'centrada';
  const falta = [['B', B], ['L', L], ['h', h], ['pedestal bx', bx], ['pedestal by', by], ['qa', qa]].filter(x => !(x[1] > 0)).map(x => x[0]);
  if(falta.length) return { ok:false, error:'Faltan: ' + falta.join(', ') };
  if(!servicio.length || !resistencia.length) return { ok:false, error:'Faltan reacciones de servicio o de resistencia.' };
  const A = B*L/1e6;                                                   // m²
  // Posición del pedestal respecto al centro de la zapata (excentricidad propia)
  const xc = pos === 'centrada' ? 0 : (B - bx)/2, yc = pos === 'esquinera' ? (L - by)/2 : 0;
  // Pesos propios [kN]: zapata, pedestal y suelo encima, más sobrecarga en superficie
  const hs = Math.max(0, Df - h);                                      // altura de relleno sobre la zapata
  const Wz = gc*A*h/1000, Wp = gc*(bx*by/1e6)*(Math.max(0, Hp)/1000), Ws = gs*(A - bx*by/1e6)*hs/1000, Wq = qsup*A;
  const brazoS = (Hp + h)/1000, brazoU = Hp/1000;                      // m: el cortante del apoyo se traslada a la base (suelo) o a la cara superior (concreto)
  const cargas = (f, brazo) => ({ P:Math.max(0, f.F3), Mx:Math.abs(f.M1) + Math.abs(f.F2)*brazo, My:Math.abs(f.M2) + Math.abs(f.F1)*brazo });
  // Viga centradora (29-dic, pedido de Amo): z.cent = [{ dir 'X'|'Y', e [m] (columna al centro de la zapata), L [m] (entre ejes de columnas), nom }].
  // La viga toma el momento P·e de la excentricidad del pedestal en su dirección y la zapata recibe R = P·L/(L − e) centrada:
  // se quita P·xc (X) o P·yc (Y) y se suma ΔP = P·e/(L − e) a la carga de la columna en cada fila.
  const cent = (Array.isArray(z.cent) ? z.cent : []).map(c => ({ ...c, e:num(c.e), Lv:num(c.L) })).filter(c => pos !== 'centrada' && c.e > 0 && c.Lv > c.e && (c.dir === 'X' || (c.dir === 'Y' && pos === 'esquinera')));
  const cX = cent.some(c => c.dir === 'X'), cY = cent.some(c => c.dir === 'Y'), fDP = cent.reduce((a, c) => a + c.e/(c.Lv - c.e), 0);
  const exc = P => ({ Mx:cY ? 0 : P*yc/1000, My:cX ? 0 : P*xc/1000, dP:P*fDP });

  // Presión del suelo SIN tracción (28-nov, corrección pedida por Amo): si la resultante sale del núcleo (6ex/B + 6ey/L > 1),
  // q = P/A·(1 ± …) supondría que el suelo jala; se busca el plano q = q0 + a·x + b·y recortado en 0 que equilibra P, Mx y My
  // (Newton sobre una malla de 60 × 60). Uniaxial coincide con q = 2P/(3·L·(B/2 − e)). Sin solución = la resultante sale de la zapata.
  const sinTraccion = (P, Mx, My) => {
    const Bm = B/1000, Lm = L/1000, kx = 6*(My/P)/Bm, ky = 6*(Mx/P)/Lm, k = kx + ky;
    if(!(P > 0)) return { qmax:0, qmin:0, k, cont:1, lineal:true };
    if(k <= 1 + 1e-9) return { qmax:P/A*(1 + k), qmin:P/A*(1 - k), k, cont:1, lineal:true };
    // Uniaxial: fórmula exacta (triángulo de presiones)
    if(Math.abs(Mx) < 1e-6*P*Lm){ const e = Math.abs(My/P); return e < Bm/2 ? { qmax:2*P/(3*Lm*(Bm/2 - e)), qmin:0, k, cont:Math.min(1, 3*(Bm/2 - e)/Bm), lineal:false } : { qmax:Infinity, qmin:0, k, cont:0, lineal:false, fuera:true }; }
    if(Math.abs(My) < 1e-6*P*Bm){ const e = Math.abs(Mx/P); return e < Lm/2 ? { qmax:2*P/(3*Bm*(Lm/2 - e)), qmin:0, k, cont:Math.min(1, 3*(Lm/2 - e)/Lm), lineal:false } : { qmax:Infinity, qmin:0, k, cont:0, lineal:false, fuera:true }; }
    const n = 40, dxg = Bm/n, dyg = Lm/n, dA = dxg*dyg;
    let q0 = P/A, a = 12*My/(Bm**3*Lm), b = 12*Mx/(Lm**3*Bm), ok = false;
    // La resultante fuera de la zapata no tiene solución: se descarta sin iterar
    if(Math.abs(My/P) >= Bm/2 || Math.abs(Mx/P) >= Lm/2 ) return { qmax:Infinity, qmin:0, k, cont:0, lineal:false, fuera:true };
    for(let it = 0; it < 40 && !ok; it++){
      let F = [0, 0, 0], J = [[0,0,0],[0,0,0],[0,0,0]];
      for(let i = 0; i < n; i++) for(let j = 0; j < n; j++){
        const x = -Bm/2 + (i + 0.5)*dxg, y = -Lm/2 + (j + 0.5)*dyg, q = q0 + a*x + b*y;
        if(q <= 0) continue; const v = [1, x, y];
        for(let r = 0; r < 3; r++){ F[r] += q*v[r]*dA; for(let c = 0; c < 3; c++) J[r][c] += v[r]*v[c]*dA; }
      }
      const R = [F[0] - P, F[1] - My, F[2] - Mx];
      if(Math.abs(R[0]) < 1e-4*P && Math.abs(R[1]) < 1e-4*P*Bm && Math.abs(R[2]) < 1e-4*P*Lm){ ok = true; break; }
      const det = m => m[0][0]*(m[1][1]*m[2][2] - m[1][2]*m[2][1]) - m[0][1]*(m[1][0]*m[2][2] - m[1][2]*m[2][0]) + m[0][2]*(m[1][0]*m[2][1] - m[1][1]*m[2][0]);
      const D = det(J); if(!(Math.abs(D) > 1e-18)) break;
      const sol = [0, 1, 2].map(c => det(J.map((row, r) => row.map((v, cc) => cc === c ? R[r] : v))) / D);
      q0 -= sol[0]; a -= sol[1]; b -= sol[2];
      if(!isFinite(q0 + a + b)) break;
    }
    if(!ok) return { qmax:Infinity, qmin:0, k, cont:0, lineal:false, fuera:true };
    let qm = 0, nc = 0;
    for(const sx of [-1, 1]) for(const sy of [-1, 1]) qm = Math.max(qm, q0 + a*sx*Bm/2 + b*sy*Lm/2);
    for(let i = 0; i < n; i++) for(let j = 0; j < n; j++) if(q0 + a*(-Bm/2 + (i + 0.5)*dxg) + b*(-Lm/2 + (j + 0.5)*dyg) > 0) nc++;
    return { qmax:qm, qmin:0, k, cont:nc/(n*n), lineal:false };
  };
  // Z1 — presión de contacto con cargas de servicio (q = P/A ± 6M/…; e dentro del núcleo)
  // La presión lineal P/A·(1 + k) nunca supera a la real sin tracción: se resuelve sin tracción solo en las filas que pueden controlar
  // (de mayor a menor presión lineal, hasta que la siguiente ya no pueda superar la mayor encontrada). 29-nov: antes se resolvía en todas
  // las filas y con la 💡 (que recalcula la zapata muchas veces) la pantalla quedaba en «Calculando…».
  const peor = lista => { let mejor = null;
    lista.sort((a, b) => b.qlin - a.qlin);
    for(const x of lista){ if(mejor && x.qlin <= mejor.qmax) break;
      const st = x.k <= 1 + 1e-9 ? { qmax:x.qlin, qmin:x.P/A*(1 - x.k), k:x.k, cont:1, lineal:true } : sinTraccion(x.P, x.Mx, x.My);
      const r = { ...x, qmax:st.qmax, qmin:st.qmin, sinT:!st.lineal, cont:st.cont, fuera:!!st.fuera };
      if(!mejor || r.qmax > mejor.qmax) mejor = r; if(r.fuera) break; }
    return mejor; };
  const lsS = servicio.map(f => { const c = cargas(f, brazoS), ex0 = exc(c.P), P = c.P + ex0.dP + Wz + Wp + Ws + Wq;
    const Mx = c.Mx + ex0.Mx, My = c.My + ex0.My;                     // + momento por la excentricidad del pedestal (sin la parte que toma la viga centradora)
    const k = 6*(My/P)/(B/1000) + 6*(Mx/P)/(L/1000); return { f, P, Mx, My, ex:My/P, ey:Mx/P, k, qlin:P/A*(1 + k) }; });
  const serv = peor(lsS);
  if(serv){ serv.nucleo = lsS.every(x => x.k <= 1 + 1e-9) ? true : serv.k <= 1 + 1e-9; serv.rel = serv.qmax/qa; }
  // Presión última neta (cargas mayoradas del apoyo, sin pesos propios que se cancelan con el suelo)
  const dx = h - rec - barra(z.barX)[0]/2, dy = h - rec - barra(z.barX)[0] - barra(z.barY)[0]/2, dm = (dx + dy)/2;
  const lsU = resistencia.map(f => { const c = cargas(f, brazoU), ex0 = exc(c.P), P = c.P + ex0.dP, Mx = c.Mx + ex0.Mx, My = c.My + ex0.My;
    const k = P > 0 ? 6*(My/P)/(B/1000) + 6*(Mx/P)/(L/1000) : 0; return { f, P, Mx, My, k, qlin:P > 0 ? P/A*(1 + k) : 0 }; });
  // Con cargas mayoradas netas (sin pesos propios) una fila de sismo o impacto con poca carga vertical puede sacar la resultante de la zapata
  // (qu = ∞ → cortante y flexión NaN y la pantalla quedaba en «Calculando…», 29-nov): esas filas se diseñan con la presión lineal, como antes.
  const fueraZ = x => x.P > 0 && (Math.abs(x.My/x.P) >= B/2000 || Math.abs(x.Mx/x.P) >= L/2000);
  const lsU2 = lsU.map(x => x.k > 1 + 1e-9 && fueraZ(x) ? { ...x, k:0.999999, _lin:true } : x);
  let uu = peor(lsU2); if(uu && uu.fuera) uu = { ...lsU.reduce((a, b) => b.qlin > a.qlin ? b : a), _lin:true };
  const ult = uu && { f:uu.f, P:uu.P, Mx:uu.Mx, My:uu.My, qu:uu._lin ? uu.qlin : uu.qmax, quMin:uu._lin ? uu.P/A*(1 - lsU.find(x => x.f === uu.f).k) : uu.qmin, sinT:uu._lin ? false : uu.sinT, cont:uu.cont, fuera:false, lin:!!uu._lin };
  const qu = ult.qu/1000;                                              // kN/m² → N/mm²·… (qu en MPa = kN/m² /1000)
  // Voladizos desde la cara del pedestal (si el pedestal está en un borde, el voladizo es el lado largo)
  const vx = pos === 'centrada' ? (B - bx)/2 : B - bx, vy = pos === 'esquinera' ? L - by : (L - by)/2;
  // Z2 — cortante en una dirección a d de la cara (C.11.2), presión uniforme qu,máx (conservador)
  const corte = (v, ancho, d) => { const Vu = qu*ancho*Math.max(0, v - d), phiVc = 0.75*0.17*Math.sqrt(fc)*ancho*d; return { Vu, phiVc, rel:Vu/phiVc, d }; };
  const cx = corte(vx, L, dx), cy = corte(vy, B, dy);
  // Z2 — punzonamiento a d/2 (C.11.11.2.1)
  const d = dm, alfa = ALFA_S[pos];
  let bo, Ain;
  if(pos === 'centrada'){ bo = 2*(bx + d) + 2*(by + d); Ain = (bx + d)*(by + d); }
  else if(pos === 'medianera'){ bo = 2*(bx + d/2) + (by + d); Ain = (bx + d/2)*(by + d); }
  else { bo = (bx + d/2) + (by + d/2); Ain = (bx + d/2)*(by + d/2); }
  const beta = Math.max(bx, by)/Math.min(bx, by), sq = Math.sqrt(fc);
  const vc1 = 0.17*(1 + 2/beta)*sq, vc2 = 0.083*(alfa*d/bo + 2)*sq, vc3 = 0.33*sq;
  const vc = Math.min(vc1, vc2, vc3), phiVcP = 0.75*vc*bo*d;
  const VuP = Math.max(0, ult.P*1000*(1 - Ain/(B*L)));            // alivio con la presión promedio dentro de bo
  const punz = { bo, d, alfa, beta, vc1, vc2, vc3, vc, phiVc:phiVcP, Vu:VuP, rel:VuP/phiVcP };
  // Z3 — flexión en la cara del pedestal con el momento total de la franja; Z6 — comparación con el modelo
  const flex = (v, ancho, dd, Mmod, bar) => {
    const Mcl = qu*ancho*v*v/2, Mmo = num(Mmod) > 0 ? num(Mmod)*1e6/1000*ancho : 0;   // kN·m/m × ancho
    const Mu = Math.max(Mcl, Mmo), a = aceroFranja(Mu, ancho, dd, h, fc, fy, bar, rec);
    // Z4 — desarrollo: disponible = voladizo − recubrimiento
    const disp = v - rec, lD = ld(a.db, fy, fc), lH = ldh(a.db, fy, fc);
    return { Mcl, Mmo, Mu, rigeM: Mmo > Mcl ? 'modelo' : 'método clásico', ...a, rel:Mu/a.phiMn, disp, ld:lD, ldh:lH,
      anclaje: lD <= disp ? 'recta' : lH <= disp ? 'con gancho' : 'no alcanza', anclOk: lH <= disp };
  };
  const fxz = flex(vx, L, dx, z.MmX, z.barX), fyz = flex(vy, B, dy, z.MmY, z.barY);   // barras en x (paralelas a B) resisten el voladizo en x
  // Z5 — aplastamiento del pedestal sobre la zapata (C.10.14)
  const A1 = bx*by, A2 = Math.min(B, bx + 4*h)*Math.min(L, by + 4*h), fac = Math.min(2, Math.sqrt(A2/A1));
  const apl = { A1, A2, fac, phiBn:0.65*0.85*fc*A1*fac, Pu:ult.P*1000 }; apl.rel = apl.Pu/apl.phiBn;
  const checks = { suelo:serv.rel, nucleo:serv.nucleo ? 0 : 99, corteX:cx.rel, corteY:cy.rel, punz:punz.rel, flexX:fxz.rel, flexY:fyz.rel, apl:apl.rel,
    anclX:fxz.anclOk ? 0 : 99, anclY:fyz.anclOk ? 0 : 99 };
  const ratio = Math.max(serv.rel, cx.rel, cy.rel, punz.rel, fxz.rel, fyz.rel, apl.rel);
  return { ok:true, B, L, h, bx, by, Hp, Df, rec, fc, fy, qa, A, xc, yc, pos, cent, fDP, pesos:{ Wz, Wp, Ws, Wq, hs }, serv, ult, dx, dy, vx, vy, cx, cy, punz, fx:fxz, fy:fyz, apl,
    ratio, cumple: ratio <= 1 && serv.nucleo && fxz.anclOk && fyz.anclOk, checks };
}

// ═══ Pedestal ═══
// p: { b, h [mm] (b en x, h en y), Hp [m], rec [mm], fc, fy, bar, nx (barras por cara paralela a x, incluye esquinas), ny, est (estribo), ramasX, ramasY,
//      sConf, sFuera [mm], k (esbeltez), hz [mm] altura de la zapata, recZ [mm], barZ (barra de la zapata) }
function barrasPed(p){
  // Dos diámetros (opción A de Amo, 28-oct): p.barEsq = barra de las 4 esquinas (vacío = igual a p.bar); p.bar = barras intermedias
  const b = num(p.b), h = num(p.h), rec = num(p.rec, 50), de = barra(p.est)[0];
  const [dbI, AbI] = barra(p.bar), [dbE, AbE] = barra(p.barEsq || p.bar);
  const nx = Math.max(2, Math.round(num(p.nx, 3))), ny = Math.max(2, Math.round(num(p.ny, 3)));
  const c = d => rec + de + d/2;                                     // centro de una barra apoyada en el estribo
  const xE0 = c(dbE), xE1 = b - c(dbE), yE0 = c(dbE), yE1 = h - c(dbE), out = [];
  const put = (x, y, d, A, esq) => out.push({ x, y, A, db:d, esq });
  put(xE0, yE0, dbE, AbE, true); put(xE1, yE0, dbE, AbE, true); put(xE0, yE1, dbE, AbE, true); put(xE1, yE1, dbE, AbE, true);
  for(let i = 1; i < nx - 1; i++){ const x = xE0 + (xE1 - xE0)*i/(nx - 1); put(x, c(dbI), dbI, AbI); put(x, h - c(dbI), dbI, AbI); }
  for(let j = 1; j < ny - 1; j++){ const y = yE0 + (yE1 - yE0)*j/(ny - 1); put(c(dbI), y, dbI, AbI); put(b - c(dbI), y, dbI, AbI); }
  const nI = out.length - 4, Ast = out.reduce((a, r) => a + r.A, 0);
  return { bars:out, db:Math.max(dbE, nI ? dbI : dbE), dbMin:Math.min(dbE, nI ? dbI : dbE), dbE, dbI, AbE, AbI, nE:4, nI, de, Ast, dos:!!p.barEsq && p.barEsq !== p.bar, nomE:p.barEsq || p.bar, nomI:p.bar };
}
// Diagrama de interacción alrededor de un eje: dim = peralte en la dirección de flexión, ancho = la otra dimensión
function diagrama(p, eje){
  const b = num(p.b), h = num(p.h), fc = num(p.fc, 21), fy = num(p.fy, 420), Es = 200000, ey = fy/Es, b1 = beta1(fc);
  const { bars, Ast } = barrasPed(p);
  const D = eje === 'x' ? h : b, W = eje === 'x' ? b : h;              // flexión alrededor de x: el peralte es h (dirección y)
  const pos = bars.map(r => ({ y: eje === 'x' ? r.y : r.x, A:r.A }));   // distancia desde la fibra comprimida
  const Ag = b*h, Po = 0.85*fc*(Ag - Ast) + fy*Ast, PnMax = 0.80*Po;
  const dt = Math.max(...pos.map(r => r.y));
  const pts = [];
  const punto = c => {
    const a = Math.min(b1*c, D), Cc = 0.85*fc*a*W;
    let Pn = Cc, Mn = Cc*(D/2 - a/2), et = 0;
    for(const r of pos){
      const es = 0.003*(c - r.y)/c; let fs = Math.max(-fy, Math.min(fy, es*Es));
      if(r.y < a) fs -= 0.85*fc;                                        // concreto desplazado por la barra
      Pn += fs*r.A; Mn += fs*r.A*(D/2 - r.y);
    }
    et = 0.003*(dt - c)/c;
    const phi = et >= 0.005 ? 0.9 : et <= ey ? 0.65 : 0.65 + (et - ey)*0.25/(0.005 - ey);
    return { c, Pn, Mn, et, phi, phiPn:Math.min(phi*Pn, 0.65*PnMax), phiMn:phi*Mn };
  };
  for(let i = 1; i <= 60; i++) pts.push(punto(D*1.4*i/60));
  const Tn = -fy*Ast; pts.unshift({ c:0, Pn:Tn, Mn:0, et:1, phi:0.9, phiPn:0.9*Tn, phiMn:0 });
  pts.sort((a, b) => a.phiPn - b.phiPn);
  return { eje, D, W, Ag, Ast, Po, PnMax, phiPnMax:0.65*PnMax, phiTn:0.9*Tn, pts, b1 };
}
// φMn para un Pu dado (interpolando en la rama del diagrama)
function phiMnEn(dg, Pu){
  const pts = dg.pts; if(Pu >= dg.phiPnMax) return 0; if(Pu <= dg.phiTn) return 0;
  let best = 0;
  for(let i = 1; i < pts.length; i++){ const a = pts[i-1], b = pts[i];
    if((Pu - a.phiPn)*(Pu - b.phiPn) <= 0 && b.phiPn !== a.phiPn){ const t = (Pu - a.phiPn)/(b.phiPn - a.phiPn); best = Math.max(best, a.phiMn + t*(b.phiMn - a.phiMn)); } }
  return best;
}
// Pn nominal para una excentricidad e = M/P (para Bresler): intersección de la recta M = e·P con el diagrama nominal
function pnEn(dg, e){
  const pts = dg.pts.filter(q => q.Pn > 0).sort((a, b) => b.Pn - a.Pn);
  for(let i = 1; i < pts.length; i++){ const a = pts[i-1], b = pts[i], fa = a.Mn - e*a.Pn, fb = b.Mn - e*b.Pn;
    if(fa*fb <= 0){ const t = fa/(fa - fb); return Math.min(dg.PnMax, a.Pn + t*(b.Pn - a.Pn)); } }
  return Math.min(dg.PnMax, pts[0]?.Pn || 0);
}

function pedestal(p, resistencia){
  const b = num(p.b), h = num(p.h), fc = num(p.fc, 21), fy = num(p.fy, 420), rec = num(p.rec, 50), Hp = num(p.Hp)*1000;
  if(!(b > 0 && h > 0)) return { ok:false, error:'Faltan las dimensiones del pedestal.' };
  if(!resistencia.length) return { ok:false, error:'Faltan las reacciones de resistencia.' };
  const B = barrasPed(p), dgx = diagrama(p, 'x'), dgy = diagrama(p, 'y'), Ag = b*h, sq = Math.sqrt(fc);
  const rho = B.Ast/Ag, rhoOk = B.Ast >= 0.995*0.01*Ag;   // cuantía mínima 1 % de Ag (C.10.9.1, pedido de Amo 28-oct) con tolerancia de 0.5 % (aprobada por Amo); la máxima 4 % queda informativa
  // Esbeltez (C.10.10.1): k·lu/r ≤ 22, r = 0.3·dimensión
  const k = num(p.k, 2), esbX = k*Hp/(0.3*h), esbY = k*Hp/(0.3*b);
  // Cortante (C.11): d = dim − rec − estribo − db/2
  const de = B.de, Ae = barra(p.est)[1], dX = b - rec - de - B.db/2, dY = h - rec - de - B.db/2;
  const rx = Math.max(2, num(p.ramasX, 2)), ry = Math.max(2, num(p.ramasY, 2));
  const sConf = num(p.sConf), sFuera = num(p.sFuera);
  // Confinamiento C.21.3.5 (DMO)
  const so = Math.min(8*B.dbMin, 16*de, Math.min(b, h)/3, 150);     // 8 db de la barra longitudinal más delgada
  const Lo = Math.max(Hp/6, Math.max(b, h), 500);
  const bcX = b - 2*rec, bcY = h - 2*rec, Ach = bcX*bcY;
  const ashS = bc => Math.max(0.2*bc*fc/fy*(Ag/Ach - 1), 0.06*bc*fc/fy);   // Ash/s requerido [mm²/mm]
  const sAshX = rx*Ae/ashS(bcY), sAshY = ry*Ae/ashS(bcX);                    // ramas paralelas a x confinan el núcleo de alto bc_y
  const sConfMax = Math.min(so, sAshX, sAshY);
  const sFueraMax = Math.min(dX/2, dY/2, 16*B.dbMin, 48*de, Math.min(b, h));
  // Anclaje de las barras del pedestal dentro de la zapata (C.15.8 / C.12.5 y C.12.3)
  const hz = num(p.hz), disp = hz > 0 ? hz - num(p.recZ, 75) - 2*barra(p.barZ)[0] : 0;
  const anc = { disp, ldh:ldh(B.db, fy, fc), ldc:ldc(B.db, fy, fc) }; anc.ok = disp > 0 && Math.max(anc.ldh, anc.ldc) <= disp;
  // Revisión por combinación (fuerzas del mismo instante); momentos en la base = M + V·Hp
  const filas = [];
  for(const f of resistencia){
    const Pu = f.F3*1000, Mux = (Math.abs(f.M1) + Math.abs(f.F2)*Hp/1000)*1e6, Muy = (Math.abs(f.M2) + Math.abs(f.F1)*Hp/1000)*1e6;
    const Vx = Math.abs(f.F1)*1000, Vy = Math.abs(f.F2)*1000;
    const mx = phiMnEn(dgx, Pu), my = phiMnEn(dgy, Pu);
    let rel, met;
    if(Pu > dgx.phiPnMax){ rel = Pu/dgx.phiPnMax; met = 'Pu > φPn,máx'; }
    else if(Pu >= 0.1*fc*Ag && Mux > 0 && Muy > 0){
      const Pnx = pnEn(dgx, Mux/Math.max(Pu, 1)), Pny = pnEn(dgy, Muy/Math.max(Pu, 1)), Po = dgx.Po;
      const Pni = 1/(1/Pnx + 1/Pny - 1/Po); rel = Pu/(0.65*Pni); met = 'Bresler (C.10.3)';
    } else { rel = (mx > 0 ? Mux/mx : 9) + (my > 0 ? Muy/my : 9); met = 'Mux/φMnx + Muy/φMny'; }
    const vc = (dd, bw) => 0.17*(1 + Math.max(0, Pu)/(14*Ag))*sq*bw*dd;
    const cort = (V, dd, bw, ramas) => { const Vc = vc(dd, bw), Vs = Math.max(0, V/0.75 - Vc), Av = ramas*Ae;
      const sReq = Vs > 0 ? Av*fy*dd/Vs : Infinity, sMax = Vs > 0.33*sq*bw*dd ? dd/4 : dd/2, Avmin = Math.max(0.062*sq*bw/fy, 0.35*bw/fy);
      return { Vu:V, Vc, phiVc:0.75*Vc, Vs, VsMax:0.66*sq*bw*dd, sReq, sMax, Avmin, Av, rel:V/(0.75*(Vc + Av*fy*dd/Math.max(sFuera || sMax, 1))) }; };
    filas.push({ f, Pu, Mux, Muy, Vx, Vy, mx, my, rel, met, cx:cort(Vx, dX, h, ry), cy:cort(Vy, dY, b, rx) });
  }
  const gob = filas.reduce((a, c) => c.rel > a.rel ? c : a, filas[0]);
  const gobV = filas.reduce((a, c) => Math.max(c.cx.rel, c.cy.rel) > Math.max(a.cx.rel, a.cy.rel) ? c : a, filas[0]);
  const relV = Math.max(gobV.cx.rel, gobV.cy.rel);
  const sOk = sConf > 0 ? sConf <= sConfMax + 0.5 : null, sfOk = sFuera > 0 ? sFuera <= sFueraMax + 0.5 : null;
  const ratio = Math.max(gob.rel, relV);
  return { ok:true, b, h, Hp, rec, fc, fy, Ag, ...B, rho, rx, ry, est:p.est, dgx, dgy, esbX, esbY, esbOk:Math.max(esbX, esbY) <= 22, dX, dY, so, Lo, bcX, bcY, Ach, ashX:ashS(bcY), ashY:ashS(bcX),
    sAshX, sAshY, sConfMax, sFueraMax, sConf, sFuera, sOk, sfOk, anc, filas, gob, gobV, relV, ratio, rhoOk, AstMin:0.01*Ag,
    cumple: ratio <= 1 && rhoOk && Math.max(esbX, esbY) <= 22 && sOk !== false && sfOk !== false && (hz > 0 ? anc.ok : true) };
}

const api = { BARRAS, ALFA_S, beta1, ld, ldh, ldc, zapata, pedestal, diagrama, barrasPed, phiMnEn, pnEn };
if(typeof module !== 'undefined') module.exports = api; else root.Concreto = api;
})(typeof window !== 'undefined' ? window : globalThis);
