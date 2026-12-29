/* ═══ Combinaciones de carga e irregularidades (cálculo puro, sin pantalla) ═══
   NSR-10 A.3.3 (irregularidades → R = φa·φp·φr·R0), B.2.4.2 (resistencia) y B.2.3.1 (servicio).
   Decisiones de Amo: la viva de cubiertas es Lr; el impacto de vehículos va en combinaciones aparte 1.2D + 1.0IMP + 1.0L. */
(function(root){
'use strict';
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const r3 = v => Math.round(v * 1000) / 1000;

const IRR_P = [ // Tabla A.3-6 — irregularidades en planta
  { k:'1aP', n:'Irregularidad torsional', phi:0.9 },
  { k:'1bP', n:'Irregularidad torsional extrema', phi:0.8 },
  { k:'2P',  n:'Retrocesos excesivos en las esquinas', phi:0.9 },
  { k:'3P',  n:'Discontinuidades en el diafragma', phi:0.9 },
  { k:'4P',  n:'Desplazamientos del plano de acción de elementos verticales', phi:0.8 },
  { k:'5P',  n:'Sistemas no paralelos', phi:0.9 },
];
const IRR_A = [ // Tabla A.3-7 — irregularidades en altura
  { k:'1aA', n:'Piso flexible (irregularidad en rigidez)', phi:0.9 },
  { k:'1bA', n:'Piso flexible (irregularidad extrema en rigidez)', phi:0.8 },
  { k:'2A',  n:'Irregularidad en la distribución de las masas', phi:0.9 },
  { k:'3A',  n:'Irregularidad geométrica', phi:0.9 },
  { k:'4A',  n:'Desplazamientos dentro del plano de acción', phi:0.8 },
  { k:'5aA', n:'Piso débil (discontinuidad en la resistencia)', phi:0.9 },
  { k:'5bA', n:'Piso débil (discontinuidad extrema en la resistencia)', phi:0.8 },
];
const R0S = [ // Tabla A.3-3 — pórticos de acero resistentes a momento (Ω0 = 3.0) · Tabla A.3-2 — sistema combinado (filas 3.a–3.d)
  { k:'des', g:'mom', c:'DES — disipación especial', n:'Pórtico de acero resistente a momento con disipación especial (DES)', R0:7.0, om:3.0, niv:'des', tab:'A.3-3' },
  { k:'dmo', g:'mom', c:'DMO — disipación moderada', n:'Pórtico de acero resistente a momento con disipación moderada (DMO)', R0:5.0, om:3.0, niv:'dmo', tab:'A.3-3' },
  { k:'dmi', g:'mom', c:'DMI — disipación mínima', n:'Pórtico de acero resistente a momento con disipación mínima (DMI)', R0:3.0, om:3.0, niv:'dmi', tab:'A.3-3' },
  { k:'c3a', g:'comb', c:'3.a Diagonales de acero DES', n:'3.a Pórticos de acero con diagonales concéntricas DES (sistema combinado)', R0:5.0, om:2.5, niv:'des', tab:'A.3-2', arr:true },
  { k:'c3b', g:'comb', c:'3.b Diagonales de acero DMI (pórticos sin momento)', n:'3.b Pórticos de acero con diagonales concéntricas DMI, pórticos no resistentes a momentos (sistema combinado)', R0:4.0, om:2.5, niv:'dmi', tab:'A.3-2', arr:true },
  { k:'c3c', g:'comb', c:'3.c Pórticos mixtos, diagonales DES', n:'3.c Pórticos mixtos con diagonales concéntricas DES (sistema combinado)', R0:5.0, om:2.0, niv:'des', tab:'A.3-2', arr:true },
  { k:'c3d', g:'comb', c:'3.d Pórticos mixtos, diagonales DMI', n:'3.d Pórticos mixtos con diagonales concéntricas DMI (sistema combinado)', R0:3.0, om:2.0, niv:'dmi', tab:'A.3-2', arr:true },
  // Pórticos de concreto reforzado resistentes a momento, Tabla A.3-3 (29-dic, módulo de concreto)
  { k:'cdes', g:'con', c:'DES — disipación especial', n:'Pórtico de concreto resistente a momento con disipación especial (DES)', R0:7.0, om:3.0, niv:'des', tab:'A.3-3', con:true },
  { k:'cdmo', g:'con', c:'DMO — disipación moderada', n:'Pórtico de concreto resistente a momento con disipación moderada (DMO)', R0:5.0, om:3.0, niv:'dmo', tab:'A.3-3', con:true },
  { k:'cdmi', g:'con', c:'DMI — disipación mínima', n:'Pórtico de concreto resistente a momento con disipación mínima (DMI)', R0:2.5, om:3.0, niv:'dmi', tab:'A.3-3', con:true },
  { k:'otro', g:'otro', c:'Escribir R0 y Ω0', n:'Otro sistema (escribir R0 y Ω0)', R0:null, om:null, niv:'', tab:'' },
];
// Símbolos de carga y su nombre
const SIMB = { D:'Muerta', L:'Viva de entrepiso', Lr:'Viva de cubierta', W:'Viento', Ex:'Sismo X', Ey:'Sismo Y', Tx:'Torsión X', Ty:'Torsión Y', IMPx:'Impacto X', IMPy:'Impacto Y' };

function defaults(){
  return { irrP:{}, irrA:{}, notasIrr:{}, redundante:true, sisR:'dmo', R0:'', Om0:'', dosSis:false, sisY:'dmo', R0y:'', Om0y:'', ortoR:false,
    conL:false, fL:'1', conW:true,                              // conL: hay viva de entrepiso L (concreto); fL: factor de L en U3, U5 y U7; conW: lleva viento
    pat:{ D:'DEAD, DEAD SI', L:'LIVE', Lr:'LIVE', W:'WIND', Ex:'Fx', Ey:'Fy', Tx:'Tx', Ty:'Ty', IMPx:'IMPx', IMPy:'IMPy' }, patAuto:true,
    tor:{ nudos:'', nudosY:'', casoX:'', casoY:'', res:null }, redCalc:'', redImg:'', redNota:'',
    metodoE:'env', nomEX:'100% X 30% Y', nomEY:'30% X 100% Y',
    orto:true, servicio:true, servicioSismo:false, derivas:true, impacto:true, off:[], otras:[] };
}

// Patrones de SAP para cada símbolo, propuestos desde el modelo del Anexo C (si existe)
function patronesDeModelo(M, categoria, conL){
  if(!M?.patrones?.length) return null;
  const c = p => categoria(p.n, p.tipo), ps = M.patrones;
  const de = f => ps.filter(f).map(p => p.n).join(', ');
  const xy = (cat, re, eje) => ps.filter(p => c(p) === cat && re.test(p.n) && new RegExp(eje + '$', 'i').test(p.n)).map(p => p.n).join(', ');
  // Con viva de entrepiso (concreto): los patrones vivos con «R», «ROOF» o «CUB» al final o en el nombre son Lr, los demás L
  const esLr = p => /(^LR$|ROOF|CUB|^L\s*R\b|LR$)/i.test(p.n);
  return { D:de(p => c(p) === 'D'), ...(conL ? { L:de(p => c(p) === 'L' && !esLr(p)), Lr:de(p => c(p) === 'L' && esLr(p)) } : { Lr:de(p => c(p) === 'L') }), W:de(p => c(p) === 'W'),
    Ex:xy('E', /^(F|S|E)/i, 'x'), Ey:xy('E', /^(F|S|E)/i, 'y'), Tx:xy('E', /^T/i, 'x'), Ty:xy('E', /^T/i, 'y'),
    IMPx:xy('N', /^IMP/i, 'x'), IMPy:xy('N', /^IMP/i, 'y') };
}

// Irregularidad torsional (Tabla A.3-6, 1aP / 1bP) con los desplazamientos de dos nudos extremos
// Δ = √(U1² + U2²); 1aP si Δmáx > 1.2·prom (φp 0.9); 1bP si Δmáx > 1.4·prom (φp 0.8)
function torsion(n1, n2){
  if(!n1 || !n2) return null;
  const d = n => Math.hypot(num(n.U1), num(n.U2)), D1 = d(n1), D2 = d(n2), prom = (D1 + D2) / 2, max = Math.max(D1, D2);
  const l12 = 1.2 * prom, l14 = 1.4 * prom;
  return { D1, D2, prom, max, l12, l14, tipo: max > l14 ? '1bP' : max > l12 ? '1aP' : null };
}

// R = φa · φp · φr · R0
function coefR(K){
  const pres = (lista, sel) => lista.filter(i => sel[i.k]);
  const p = pres(IRR_P, K.irrP || {}), a = pres(IRR_A, K.irrA || {});
  const phiP = p.length ? Math.min(...p.map(i => i.phi)) : 1, phiA = a.length ? Math.min(...a.map(i => i.phi)) : 1;
  const phiR = K.redundante === false ? 0.75 : 1;
  // Un sistema por sentido (27-nov, Amo): X = sisR, Y = sisY si dosSis; sin dosSis los dos sentidos usan sisR
  const sisDe = k => R0S.find(s => s.k === k) || R0S[1];
  const dos = !!K.dosSis, sis = sisDe(K.sisR), sisY = dos ? sisDe(K.sisY || K.sisR) : sis;
  const R0 = sis.R0 ?? num(K.R0), R0y = dos ? (sisY.R0 ?? num(K.R0y)) : R0;
  const Om0x = sis.om ?? num(K.Om0), Om0y = dos ? (sisY.om ?? num(K.Om0y)) : Om0x, f = phiA * phiP * phiR;
  const Rx = r3(f * R0), Ry = r3(f * R0y);
  return { p, a, phiP, phiA, phiR, R0, R0y, R:Rx, Rx, Ry, Om0x, Om0y, dos, dif: Rx !== Ry, irregular: !!(p.length || a.length), sis, sisY };
}

const T = (k, f, lbl) => ({ k, f, lbl });   // k = símbolo, o '@Nombre' para usar otra combinación de SAP
const fmtF = f => (Math.round(f * 1000) / 1000).toString();
// Expresión legible: 1.2D + 1.6Lr − 0.3Ey
const expr = ts => ts.map((t, i) => `${t.f < 0 ? (i ? ' − ' : '−') : (i ? ' + ' : '')}${Math.abs(t.f) === 1 ? '' : fmtF(Math.abs(t.f)) + (t.lbl ? '·' : '')}${t.lbl || t.k}`).join('');

// Genera la lista completa (antes de quitar las desactivadas)
function generar(K, conSismo){
  const R = coefR(K), out = [];
  const add = (id, grupo, ref, ts, nota, tipo) => out.push({ id, grupo, ref, ts:ts.filter(t => t.f), nota, tipo:tipo || 'Linear Add' });
  const env = K.metodoE !== 'lineal';
  // Casos de sismo: E = ±Ex ± Tx ± 0.3Ey ± 0.3Ty (y viceversa), todo dividido por R (corrección de Amo 24-nov:
  // el 30 % ortogonal es del efecto completo de la otra dirección, con su torsión accidental; 16 por dirección = 32,
  // con los mismos nombres de su modelo, p. ej. «FX+TX+0.3FY+0.3TY» y «0.3FX+0.3TX+FY+TY»).
  // La torsión accidental se toma con los dos signos (excentricidad ±5 %, A.3.6.7); el 30 % ortogonal según A.3.6.3.
  const casosE = [], sg = (v, first) => v < 0 ? '-' : first ? '' : '+';
  // Con un sistema por sentido cada parte se divide por el R de su sentido (Ex, Tx por Rx; Ey, Ty por Ry).
  const Rd = { x:R.Rx, y:R.Ry }, dirT = k => k.slice(-1).toLowerCase();
  if(conSismo && R.Rx > 0 && R.Ry > 0){
    for(const [P, S] of [['x','y'], ['y','x']])
      for(const sp of [1, -1]) for(const st of [1, -1]) for(const ss of (K.orto ? [1, -1] : [0])) for(const sq of (K.orto ? [1, -1] : [0])){
        const ts = [T('E' + P, sp / Rd[P]), T('T' + P, st / Rd[P])];
        if(ss) ts.push(T('E' + S, ss * 0.3 / Rd[S]), T('T' + S, sq * 0.3 / Rd[S]));
        const p1 = `${sg(sp, P === 'x')}F${P.toUpperCase()}${sg(st)}T${P.toUpperCase()}`, p2 = ss ? `${sg(ss, P === 'y')}0.3F${S.toUpperCase()}${sg(sq)}0.3T${S.toUpperCase()}` : '';
        casosE.push({ P:P.toUpperCase(), sp, st, ss, sq, ts, nom:P === 'x' ? p1 + p2 : p2 + (p2 ? p1.replace(/^(?=F)/, '+') : p1) });
      }
  }
  // Resistencia B.2.4.2. Cubiertas (metálico): L = 0 y la viva es Lr. Con viva de entrepiso (concreto, conL): L y Lr por separado,
  // y L con factor fL (1.0, o 0.5 si la viva es ≤ 4.8 kN/m² y no es garaje ni sitio de reunión) en B.2.4-3, -4 y -5.
  const cW = K.conW !== false, cL = !!K.conL, fL = num(K.fL) === 0.5 ? 0.5 : 1, L = f => cL ? [T('L', f)] : [];
  add('U1', 'Resistencia', 'B.2.4-1', [T('D', 1.4)]);
  add('U2', 'Resistencia', 'B.2.4-2', [T('D', 1.2), ...(cL ? [T('L', 1.6)] : []), T('Lr', 0.5)]);
  add('U3', 'Resistencia', 'B.2.4-3', [T('D', 1.2), T('Lr', 1.6), ...L(fL)]);
  if(cW) add('U4', 'Resistencia', 'B.2.4-3', [T('D', 1.2), T('Lr', 1.6), T('W', 0.8)]);
  if(cW) add('U5', 'Resistencia', 'B.2.4-4', [T('D', 1.2), T('W', 1.6), ...L(fL), T('Lr', 0.5)]);
  if(cW) add('U6', 'Resistencia', 'B.2.4-6', [T('D', 0.9), T('W', 1.6)]);
  // Método de envolventes (el de Amo): componentes sin reducir → envolvente por dirección → 1.2D / 0.9D + ENV/R
  const nomE = { X:(K.nomEX || '100% X 30% Y').trim(), Y:(K.nomEY || '30% X 100% Y').trim() };
  if(env && casosE.length){
    const cont = { X:0, Y:0 };
    casosE.forEach(c => { const n = K.orto ? c.nom : `S${c.P}${++cont[c.P]}`; c.id = n;
      // Sin reducir (método de Amo: 1.0 y 0.3). Con dos sistemas y «ortoR» el 0.3 ortogonal se ajusta a 0.3·R_principal/R_ortogonal
      // para que, al multiplicar la envolvente por 1/R del sentido, cada parte quede dividida por su propio R.
      const aj = R.dif && K.ortoR, P = c.P.toLowerCase();
      add(n, 'Sismo: componentes', 'A.3.6.3', c.ts.map(t => T(t.k, t.f * (aj ? Rd[P] : Rd[dirT(t.k)]))), aj ? 'sin reducir; 30 % ajustado a Rx/Ry' : 'sin reducir'); out[out.length - 1].dir = c.P; });
    for(const P of ['X','Y']) add(nomE[P], 'Sismo: envolventes', 'A.3.6.3', casosE.filter(c => c.P === P).map(c => T('@' + c.id, 1, c.id)), 'derivas y torsión', 'Envelope');
    const eE = P => 1 / Rd[P.toLowerCase()], nR = P => R.dos ? `E = envolvente / R${P.toLowerCase()}` : 'E = envolvente / R';
    for(const P of ['X','Y']) add(`U7${P}`, 'Resistencia', 'B.2.4-5', [T('D', 1.2), ...L(fL), T('@' + nomE[P], eE(P), 'E' + P)], nR(P));
    for(const P of ['X','Y']) add(`U8${P}`, 'Resistencia', 'B.2.4-7', [T('D', 0.9), T('@' + nomE[P], eE(P), 'E' + P)], nR(P));
  } else {
    casosE.forEach((c, i) => add(`U7-${i+1}`, 'Resistencia', 'B.2.4-5', [T('D', 1.2), ...L(fL), ...c.ts], 'E = Fs/R'));
    casosE.forEach((c, i) => add(`U8-${i+1}`, 'Resistencia', 'B.2.4-7', [T('D', 0.9), ...c.ts], 'E = Fs/R'));
  }
  // Servicio B.2.3.1
  if(K.servicio){
    let ns = 0; const sv = (ref, ts) => add(`S${++ns}`, 'Servicio', ref, ts);
    sv('B.2.3-1', [T('D', 1)]);
    if(cL) sv('B.2.3-2', [T('D', 1), T('L', 1)]);
    sv('B.2.3-3', [T('D', 1), T('Lr', 1)]);
    if(cL) sv('B.2.3-4', [T('D', 1), T('L', 0.75), T('Lr', 0.75)]);
    if(cW) sv('B.2.3-5', [T('D', 1), T('W', 1)]);
    if(cW) sv('B.2.3-6', [T('D', 1), T('W', 0.75), ...(cL ? [T('L', 0.75)] : []), T('Lr', 0.75)]);
    if(cW) sv('B.2.3-7', [T('D', 0.6), T('W', 1)]);
    const n1 = ns + 1, n2 = ns + 2;
    if(K.servicioSismo && env && casosE.length) for(const P of ['X','Y']){
      add(`S${n1}${P}`, 'Servicio', 'B.2.3-5', [T('D', 1), T('@' + nomE[P], 0.7 / Rd[P.toLowerCase()], 'E' + P)], '0.7E');
      add(`S${n2}${P}`, 'Servicio', 'B.2.3-8', [T('D', 0.6), T('@' + nomE[P], 0.7 / Rd[P.toLowerCase()], 'E' + P)], '0.7E'); }
    if(K.servicioSismo && !env) casosE.forEach((c, i) => add(`S${n1}-${i+1}`, 'Servicio', 'B.2.3-5', [T('D', 1), ...c.ts.map(t => T(t.k, t.f * 0.7))], '0.7E'));
    if(K.servicioSismo && !env) casosE.forEach((c, i) => add(`S${n2}-${i+1}`, 'Servicio', 'B.2.3-8', [T('D', 0.6), ...c.ts.map(t => T(t.k, t.f * 0.7))], '0.7E'));
  }
  // Derivas (A.6): fuerzas sísmicas sin dividir por R
  if(K.derivas && casosE.length && !env){
    const cd = { X:0, Y:0 };
    casosE.filter(c => c.sp === 1).forEach(c => add(`DER${c.P}-${++cd[c.P]}`, 'Derivas', 'A.6', c.ts.map(t => T(t.k, t.f * Rd[dirT(t.k)])), 'Fs sin dividir por R'));
  }
  // Impacto de vehículos (combinación aparte, criterio de Amo)
  if(K.impacto){
    for(const [s, ax] of [[1, 'x'], [-1, 'x'], [1, 'y'], [-1, 'y']])
      add(`IMP${ax.toUpperCase()}${s > 0 ? '+' : '-'}`, 'Impacto', 'Criterio del diseñador', [T('D', 1.2), T('IMP' + ax, s), T(cL ? 'L' : 'Lr', 1.0)]);
  }
  // Otras escritas a mano: "1.2D + 1.0IMPx"
  (K.otras || []).forEach((o, i) => { const ts = leerExpr(o.txt); if(ts.length) add(o.nom || `OTRA${i+1}`, 'Otras', 'Criterio del diseñador', ts); });
  return { lista:out, R, nE:casosE.length };
}

function leerExpr(txt){
  const ts = [], re = /([+\-−]?)\s*(\d*[.,]?\d*)\s*\*?\s*(IMPx|IMPy|Lr|L|Ex|Ey|Tx|Ty|D|W)\b/gi;
  let m; while((m = re.exec(String(txt || '')))){
    const sg = m[1] === '-' || m[1] === '−' ? -1 : 1, f = m[2] ? num(m[2]) : 1;
    const k = Object.keys(SIMB).find(s => s.toLowerCase() === m[3].toLowerCase());
    if(k) ts.push(T(k, sg * f));
  }
  return ts;
}

// Lista final con los factores por patrón de SAP
function calcular(K, conSismo){
  const G = generar(K, conSismo), off = new Set(K.off || []);
  const pats = Object.fromEntries(Object.keys(SIMB).map(k => [k, String(K.pat?.[k] || '').split(',').map(s => s.trim()).filter(Boolean)]));
  const faltaPat = new Set();
  const lista = G.lista.map(c => {
    const sap = {};
    for(const t of c.ts){
      if(t.k[0] === '@'){ const n = t.k.slice(1); sap[n] = r3((sap[n] || 0) + t.f); continue; }
      if(!pats[t.k].length) faltaPat.add(t.k); for(const p of pats[t.k]) sap[p] = r3((sap[p] || 0) + t.f); }
    const txt = c.tipo === 'Envelope' ? `Envolvente de ${c.ts[0].lbl} a ${c.ts[c.ts.length-1].lbl}` : expr(c.ts);
    return { ...c, txt, sap, on:!off.has(c.id) };
  });
  return { ...G, lista, activas:lista.filter(c => c.on), pats, faltaPat:[...faltaPat] };
}

// Texto para pegar en Excel / SAP (Load Combination Definitions)
// Tabla para pegar en «Interactive Database Editing → Combination Definitions» del software (27-nov, captura de Amo, v24.2):
// mismas columnas y en el mismo orden que muestra esa ventana; ComboType, AutoDesign y los diseños solo en la primera fila de cada combinación.
// El tipo de caso (patrón o combinación) lo deduce el software por el nombre. Componentes antes de las envolventes que las usan.
function tablaSAP(lista, op = {}){
  const filas = [['ComboName', 'ComboType', 'AutoDesign', 'CaseName', 'ModeNumber', 'ScaleFactor', 'SteelDesign', 'ConcDesign', 'AlumDesign', 'ColdDesign']];
  for(const c of lista){
    const res = c.grupo === 'Resistencia' || c.grupo === 'Impacto' || c.grupo === 'Otras';
    Object.entries(c.sap).forEach(([p, f], i) => filas.push(i === 0
      ? [c.id, c.tipo || 'Linear Add', 'No', p, '', f, res && !op.conc ? 'Strength' : 'None', res && op.conc ? 'Strength' : 'None', 'None', 'None']
      : [c.id, '', '', p, '', f, '', '', '', '']));
  }
  return filas.map(r => r.join('\t')).join('\n');
}

// Archivo para importar en el software (5-dic, Amo confirmó que File → Import → .s2k «agregar al modelo existente» funciona en su v24.2):
// tabla «COMBINATION DEFINITIONS» con el mismo formato del archivo que exporta el software (sin GUID; el software los crea al importar).
// CaseType = «Response Combo» si el término es otra combinación de la lista (envolventes, U7/U8…), si no «Linear Static» (caso de carga).
function s2kSAP(lista, op = {}){
  const q = v => /^[A-Za-z0-9_.+\-]+$/.test(String(v)) ? String(v) : `"${String(v).replace(/"/g, "'")}"`, ids = new Set(lista.map(c => c.id));
  const L = ['TABLE:  "COMBINATION DEFINITIONS"'];
  for(const c of lista){
    const res = c.grupo === 'Resistencia' || c.grupo === 'Impacto' || c.grupo === 'Otras';
    Object.entries(c.sap).forEach(([p, f], i) => {
      const ct = `CaseType=${q(ids.has(p) ? 'Response Combo' : 'Linear Static')}   CaseName=${q(p)}   ScaleFactor=${f}`;
      L.push(i === 0 ? `   ComboName=${q(c.id)}   ComboType=${q(c.tipo || 'Linear Add')}   AutoDesign=No   ${ct}   SteelDesign=${res && !op.conc ? 'Strength' : 'None'}   ConcDesign=${res && op.conc ? 'Strength' : 'None'}   AlumDesign=None   ColdDesign=None`
        : `   ComboName=${q(c.id)}   ${ct}`);
    });
  }
  L.push(' ', 'END TABLE DATA', '');
  return L.join('\r\n');
}

// Compara con las combinaciones que trae el modelo de SAP (Anexo C)
function compararSAP(lista, combosSAP){
  const firma = o => Object.entries(o).filter(([, f]) => f).map(([p, f]) => `${p.toUpperCase()}:${r3(f)}`).sort().join('|');
  const sapF = new Map((combosSAP || []).map(c => [firma(c.casos), c.n]));
  return lista.map(c => ({ id:c.id, txt:c.txt, en:sapF.get(firma(c.sap)) || null }));
}


// ═══ Revisión numérica de las irregularidades (pedido de Amo 24-nov; Figuras A.3-1 y A.3-2) ═══
// Datos en K.irrD = { '2P':{A,B,C,D}, '3P':{caso,A,B,C,D,E}, '4A':{a,b}, pisos:[{n,V,d,m,a,R}] } (pisos de abajo hacia arriba).
// Devuelve, por cada revisión con datos completos, { claves:{k:true|false}, txt, filas? }.
const nn = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : null; };
const f2 = x => (Math.round(x * 100) / 100).toString();
function irregularidades(K){
  const D = K.irrD || {}, out = {};
  { const d = D['2P'] || {}, A = nn(d.A), B = nn(d.B), C = nn(d.C), Dd = nn(d.D);
    if(A && B && C && Dd){ const s = A > 0.15 * B && C > 0.15 * Dd;
      out['2P'] = { claves:{ '2P':s }, txt:`Retrocesos: A = ${f2(A)} m ${A > 0.15 * B ? '>' : '≤'} 0.15·B = ${f2(0.15 * B)} m y C = ${f2(C)} m ${C > 0.15 * Dd ? '>' : '≤'} 0.15·D = ${f2(0.15 * Dd)} m → ${s ? 'hay' : 'no hay'} irregularidad 2P.` }; } }
  { const d = D['3P'] || {}, A = nn(d.A), B = nn(d.B), C = nn(d.C), Dd = nn(d.D), E = nn(d.E) || 0, c2 = d.caso === '2';
    if(A && B && C && Dd){ const ab = c2 ? C * Dd + C * E : C * Dd, lim = 0.5 * A * B, s = ab > lim;
      out['3P'] = { claves:{ '3P':s }, txt:`Aberturas del diafragma: ${c2 ? 'C·D + C·E' : 'C·D'} = ${f2(ab)} m² ${s ? '>' : '≤'} 0.5·A·B = ${f2(lim)} m² → ${s ? 'hay' : 'no hay'} irregularidad 3P.` }; } }
  { const d = D['4A'] || {}, a = nn(d.a), b = nn(d.b);
    if(a && b != null){ const s = b > a; out['4A'] = { claves:{ '4A':s }, txt:`Desplazamiento en el plano: b = ${f2(b)} m ${s ? '>' : '≤'} a = ${f2(a)} m → ${s ? 'hay' : 'no hay'} irregularidad 4A.` }; } }
  const P = (D.pisos || []).map((p, i) => ({ n:p.n || `Piso ${i + 1}`, V:nn(p.V), d:nn(p.d), m:nn(p.m), a:nn(p.a), R:nn(p.R) }));
  if(P.length >= 2){
    // 1aA / 1bA: rigidez de cada piso K = V/Δ frente al de arriba y al promedio de los tres de arriba
    const Ks = P.map(p => p.V && p.d ? p.V / p.d : null);
    if(Ks.every(x => x)){ const filas = []; let a = false, b = false;
      for(let i = 0; i < P.length - 1; i++){ const k = Ks[i], k1 = Ks[i + 1], tres = Ks.slice(i + 1, i + 4), pr = tres.length === 3 ? tres.reduce((x, y) => x + y, 0) / 3 : null;
        const r1 = k / k1, r3 = pr ? k / pr : null, eb = r1 < 0.6 || (r3 != null && r3 < 0.7), ea = !eb && (r1 < 0.7 || (r3 != null && r3 < 0.8));
        a = a || ea; b = b || eb; filas.push([P[i].n, f2(k), f2(r1), r3 == null ? '—' : f2(r3), eb ? '1bA' : ea ? '1aA' : 'No']); }
      out['1A'] = { claves:{ '1aA':a && !b, '1bA':b }, filas, cols:['Piso', 'K = V/Δ [kN/mm]', 'K / K arriba', 'K / prom. 3 arriba', 'Resultado'],
        txt:`Rigidez de cada piso K = V/Δ comparada con la del piso de arriba (1aA si < 0.70, 1bA si < 0.60) y con el promedio de los tres de arriba (1aA si < 0.80, 1bA si < 0.70) → ${b ? 'hay irregularidad 1bA' : a ? 'hay irregularidad 1aA' : 'no hay piso flexible'}.` }; }
    // 2A: masa de un piso > 1.5 la de un piso adyacente (la cubierta más liviana no se compara)
    if(P.every(p => p.m)){ const filas = []; let s = false, top = P.length - 1;
      P.forEach((p, i) => { const vec = [i > 0 ? P[i - 1] : null, i + 1 < top ? P[i + 1] : null].filter(Boolean);
        const mx = vec.length ? Math.max(...vec.map(q => p.m / q.m)) : null, e = mx != null && mx > 1.5 && i !== top; s = s || e;
        filas.push([p.n, f2(p.m), mx == null ? '—' : f2(mx), e ? '2A' : 'No']); });
      out['2A'] = { claves:{ '2A':s }, filas, cols:['Piso', 'Masa', 'Mayor relación con un piso vecino', 'Resultado'],
        txt:`Masa de cada piso frente a la de sus pisos vecinos (límite 1.50; la cubierta no se compara) → ${s ? 'hay' : 'no hay'} irregularidad 2A.` }; }
    // 3A: dimensión horizontal del sistema de resistencia sísmica > 1.30 la de un piso adyacente
    if(P.every(p => p.a)){ const filas = []; let s = false;
      P.forEach((p, i) => { const vec = [P[i - 1], P[i + 1]].filter(Boolean), mx = Math.max(...vec.map(q => p.a / q.a)), e = mx > 1.3; s = s || e; filas.push([p.n, f2(p.a), f2(mx), e ? '3A' : 'No']); });
      out['3A'] = { claves:{ '3A':s }, filas, cols:['Piso', 'Dimensión a [m]', 'Mayor relación con un piso vecino', 'Resultado'],
        txt:`Dimensión horizontal del sistema de resistencia sísmica de cada piso frente a la de sus pisos vecinos (límite 1.30) → ${s ? 'hay' : 'no hay'} irregularidad 3A.` }; }
    // 5aA / 5bA: resistencia del piso < 0.80 (< 0.65 extrema) la del piso de arriba
    if(P.every(p => p.R)){ const filas = []; let a = false, b = false;
      for(let i = 0; i < P.length - 1; i++){ const r = P[i].R / P[i + 1].R, eb = r < 0.65, ea = !eb && r < 0.8; a = a || ea; b = b || eb; filas.push([P[i].n, f2(P[i].R), f2(r), eb ? '5bA' : ea ? '5aA' : 'No']); }
      out['5A'] = { claves:{ '5aA':a && !b, '5bA':b }, filas, cols:['Piso', 'Resistencia [kN]', 'R / R arriba', 'Resultado'],
        txt:`Resistencia de cada piso frente a la del piso de arriba (5aA si < 0.80, 5bA si < 0.65) → ${b ? 'hay piso débil extremo 5bA' : a ? 'hay piso débil 5aA' : 'no hay piso débil'}.` }; }
  }
  return out;
}
// Grupo de revisión de cada irregularidad (las que comparten figura y datos)
const GRUPO_IRR = { '1aP':'1P', '1bP':'1P', '2P':'2P', '3P':'3P', '4P':'4P', '5P':'5P', '1aA':'1A', '1bA':'1A', '2A':'2A', '3A':'3A', '4A':'4A', '5aA':'5A', '5bA':'5A' };

const api = { irregularidades, GRUPO_IRR, torsion, IRR_P, IRR_A, R0S, SIMB, defaults, patronesDeModelo, coefR, generar, calcular, leerExpr, expr, tablaSAP, s2kSAP, compararSAP };
if(typeof module !== 'undefined') module.exports = api; else root.Combos = api;
})(typeof window !== 'undefined' ? window : globalThis);
