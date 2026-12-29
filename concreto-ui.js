/* ═══ Pórtico de concreto reforzado (tipo de memoria 'concreto', pedido de Amo 29-dic) ═══
   Paso CA = avalúo de cargas por nivel (equivale al Anexo A del módulo metálico). Decisiones de Amo (29-dic):
   - cada nivel tiene lo común del piso (losa, acabado, mortero, cielo raso) y varias zonas con su propia viva
     (habitaciones, pasillo, balcón…); todo por m² de la zona, como en su Excel;
   - los muros se escriben en ml × alto × peso por m² de muro y se pasan a kN/m² de la zona;
   - para el peso sísmico el muro va COMPLETO al nivel que lo sostiene (igual que la masa que saca el
     software de las cargas); el nivel de la base (+0.00) no entra en W;
   - vigas, columnas y tanques van en «elementos aparte»: entran en W; al modelo solo los marcados
     (el software calcula el peso propio de vigas y columnas).
   Datos: anexos.CA = { gm (γ del mortero), losaMod (el modelo calcula el peso de la losa),
     niv:[{ id, n, z, com{losa, wl, e, acab, acabN, mort (mm), cielo, cieloN, otras}, zonas:[{ id, n, uso, L, A, dl, cie, muros:[{ml,h,w}], dx }],
            otros:[{ id, n, t 'conc'|'und', b, h, ml, cant, pu, mod }] }], act }.
   Valores de tabla = de muestra para revisar con Amo (NSR-10 B.3 y B.4); todos se pueden cambiar. */
const G_CONC = 24;
const VIVAS_CA = [   // NSR-10 Tabla B.4.2.1-1 (kN/m²) — POR REVISAR con Amo
  ['Residencial — cuartos privados y sus corredores', 1.8], ['Residencial — escaleras', 3.0], ['Residencial — balcones', 5.0],
  ['Oficinas', 2.0], ['Oficinas — corredores y escaleras', 3.0], ['Educativo — salones de clase', 2.0], ['Educativo — corredores y escaleras', 5.0],
  ['Comercio minorista', 5.0], ['Comercio mayorista', 6.0], ['Reunión — corredores, escaleras y balcones', 5.0], ['Restaurantes', 5.0],
  ['Garaje — automóviles de pasajeros', 2.5], ['Cubierta inclinada no accesible (Lr)', 0.5], ['Otro (escribir la viva)', null] ];
const LOSAS_CA = [   // kN/m² del sistema de losa; placa fácil y metaldeck salen de los manuales (29-dic)
  ['colmena', 'Placa fácil (perfil Colmena)', null], ['placa', 'Placa fácil (Santafé)', null], ['deck', 'Metaldeck 2" cal. 22 (Metalco)', null], ['maciza', 'Maciza (24 kN/m³ × espesor)', null],
  ['aligerada', 'Aligerada', 3.5], ['cubierta', 'Cubierta liviana (lámina)', 0.15], ['otra', 'Otra (escribir el peso)', 0] ];
const ACABADOS_CA = [   // Tabla B.3.4.1-3
  ['', 'Ninguno', 0], ['ceram12', 'Baldosa cerámica (20 mm) sobre 12 mm de mortero', 0.8], ['ceram25', 'Baldosa cerámica (20 mm) sobre 25 mm de mortero', 1.1],
  ['marmol', 'Mármol y mortero sobre concreto', 1.6], ['terrazzo', 'Terrazzo (40 mm) directo sobre la losa', 0.9], ['madera', 'Madera densa, 25 mm', 0.2],
  ['vinilo', 'Piso asfáltico o linóleo, 6 mm', 0.05], ['propia', 'Baldosa propia (tipo y espesor)', null], ['otro', 'Otro (escribir el peso)', 0] ];
// Baldosa propia (29-dic, pedido de Amo): γ en kN/m³ — POR REVISAR (Tabla B.3.2-1 y fichas); el acabado incluye su mortero de pega
const BALDOSAS_CA = [ ['ceram', 'Cerámica', 20], ['porc', 'Porcelanato', 23], ['marmol', 'Mármol', 27], ['granito', 'Granito', 26], ['otra', 'Otra (escribir γ)', null] ];
function acabPropio(X, c){ const b = BALDOSAS_CA.find(x => x[0] === (c.bT || 'ceram')) || BALDOSAS_CA[0];
  const g = c.bG !== '' && c.bG != null ? nCA(c.bG) : (b[2] || 0); return { g, kN:g * nCA(c.bE ?? 10) / 1000 + nCA(X.gm || 22) * nCA(c.bP ?? 12) / 1000 }; }
const CIELOS_CA = [   // Tabla B.3.4.1-1 y fabricantes
  ['', 'Ninguno', 0], ['pvc', 'PVC', 0.05], ['drywall', 'Drywall (tablero de yeso 12 mm)', 0.10], ['canal', 'Canales suspendidas de acero', 0.10],
  ['panete', 'Pañete en yeso o concreto', 0.25], ['entram', 'Entramado metálico afinado en yeso', 0.50], ['otro', 'Otro (escribir el peso)', 0] ];
/* Manuales que mandó Amo (29-dic):
   PlacaFácil Santafé: 166 kg/m² sin vigas (torta de 4 cm), luz máx. 3.80 m, apuntalar si la luz > 2.30 m, perfiles cada 0.89 m;
   tabla de carga viva máxima (kgf/m²) con torta e = 4 cm según carga de acabados (80 o 160 kgf/m²) y de muros divisorios
   (0, 200 o 300 kgf/m²) para luces 2.00–4.00 m. Diafragma rígido hasta 5 pisos.
   Metaldeck 2" cal. 22 Grado 40 (Metalco): peso propio de la losa compuesta por espesor total h (100–150 mm);
   Apéndice 3 = carga total sobreimpuesta admisible (kgf/m², servicio, el peso propio ya incluido; L/360) por luz;
   luz máxima sin apuntalar y por vibraciones; espesor mínimo 100 mm. */
const PF_LUZ = [2.0,2.1,2.2,2.3,2.4,2.5,2.6,2.7,2.8,2.9,3.0,3.1,3.2,3.3,3.4,3.5,3.6,3.7,3.8,3.9,4.0];
const PF_TAB = {   // [acabados kgf/m²][muros kgf/m²] → carga viva máxima por luz (null = fuera de tabla)
  160:{ 300:[1021.1,888.4,772.5,670.7,580.7,501.0,429.8,366.2,308.9,257.3,210.6],
        200:[1096.1,963.4,847.5,745.7,655.7,576.0,504.8,441.2,383.9,332.3,285.6,243.2,204.5],
          0:[1246.1,1113.4,997.5,895.7,805.7,726.0,654.8,591.2,533.9,482.3,435.6,393.2,354.5,319.3,287.0,257.3,229.7,203.9,180.0] },
   80:{ 300:[1081.1,948.4,832.5,730.7,640.7,561.0,489.8,426.2,368.9,317.3,270.6,228.2,189.5],
        200:[1156.1,1023.4,907.5,805.7,715.7,636.0,564.8,501.2,443.9,392.3,345.6,303.2,264.5,229.3,197.0],
          0:[1306.1,1173.4,1057.5,955.7,865.7,786.0,714.8,651.2,593.9,542.3,495.6,453.2,414.5,379.3,347.0,317.3,289.7,263.9,240.0,218.0,197.6] } };
const MD_H = [100, 110, 120, 130, 140, 150];
const MD = {   // espesor total h (mm) → peso kg/m², luz sin apuntalar, luz por vibraciones, sobreimpuesta por luz desde 2.0 m cada 0.1
  100:{ kg:181, sa:2.01, vib:3.00, t:[1006,958,915,875,838,805,765,696,634,579,529] },
  110:{ kg:205, sa:1.92, vib:3.30, t:[1118,1065,1016,972,932,894,860,817,746,681,623,571,523,479] },
  120:{ kg:229, sa:1.84, vib:3.60, t:[1209,1151,1099,1051,1008,967,930,896,862,788,722,661,606,557,511,469,431] },
  130:{ kg:253, sa:1.77, vib:3.90, t:[1280,1219,1164,1113,1067,1024,985,948,914,883,824,755,693,637,585,538,495,450] },
  140:{ kg:278, sa:1.71, vib:4.20, t:[1331,1268,1210,1157,1109,1065,1024,986,951,918,887,852,782,719,661,608,552,493] },
  150:{ kg:302, sa:1.66, vib:4.50, t:[1362,1297,1238,1184,1135,1090,1048,1009,973,939,908,879,851,803,739,671,599,533] } };
/* PlacaFácil COLMENA (ficha técnica que mandó Amo 29-dic; perfil corrugado y rigidizado, separación 0.89 m):
   Wu admisible (kgf/m², CARGA ÚLTIMA = mayor de 1.2D + 1.6L y 1.4D) por luz desde 2.00 m cada 0.10 m, para torta e = 4.0, 4.5, 5.0, 5.5, 6.0 cm;
   perfil de 1.5 mm (luz hasta 4.20 m) y 1.2 mm (hasta 3.00 m), luces simplemente apoyadas o continuas.
   Peso (kg/m²) por e, luz máxima sin apuntalar. */
const COL_E = [4.0, 4.5, 5.0, 5.5, 6.0];
const COL = {
  '1.5s':{ t:[[2711,2474,2266,2084,1922,1779,1651,1536,1433,1340,1255,1179,1109,1045,987,933,884,836,793,753,716,681,649],[2881,2628,2406,2212,2040,1887,1751,1629,1519,1420,1331,1249,1175,1107,1045,988,936,886,840,797,758,722,688],[3050,2781,2546,2340,2158,1996,1851,1722,1606,1501,1406,1320,1241,1170,1104,1044,988,936,887,842,800,762,726],[3220,2935,2687,2468,2275,2104,1952,1815,1692,1582,1482,1391,1308,1232,1163,1099,1041,985,934,887,843,802,764],[3389,3089,2827,2596,2393,2213,2052,1908,1779,1662,1557,1461,1374,1294,1221,1154,1093,1035,981,931,885,843,803]], kg:[167,179,191,203,215], sa:2.70 },
  '1.5c':{ t:[[3389,3092,2833,2605,2403,2223,2063,1920,1791,1675,1569,1474,1386,1306,1233,1166,1104,1046,991,941,895,851,811],[3601,3284,3008,2765,2550,2359,2189,2036,1899,1776,1664,1562,1469,1384,1307,1235,1170,1107,1050,997,948,902,859],[3813,3477,3183,2925,2697,2495,2314,2153,2007,1876,1758,1650,1552,1462,1380,1305,1235,1169,1109,1053,1001,952,908],[4025,3669,3358,3085,2844,2630,2440,2269,2116,1977,1852,1738,1635,1540,1453,1374,1301,1231,1167,1108,1054,1003,956],[4237,3861,3533,3246,2992,2766,2565,2385,2224,2078,1946,1826,1717,1618,1527,1443,1366,1293,1226,1164,1107,1053,1004]], kg:[167,179,191,203,215], sa:3.20 },
  '1.2s':{ t:[[2222,2025,1853,1702,1568,1450,1344,1250,1165,1089,1020],[2357,2148,1965,1804,1662,1537,1425,1324,1235,1153,1080],[2493,2271,2077,1906,1756,1623,1505,1399,1304,1218,1140],[2628,2393,2189,2009,1851,1710,1585,1473,1373,1282,1200],[2764,2516,2301,2111,1945,1797,1665,1548,1442,1347,1261]], kg:[165,178,190,203,214], sa:2.40 },
  '1.2c':{ t:[[2777,2531,2316,2127,1960,1812,1681,1563,1457,1361,1275],[2947,2685,2456,2255,2078,1921,1781,1656,1543,1442,1350],[3116,2838,2596,2383,2196,2029,1881,1749,1630,1522,1425],[3286,2992,2736,2511,2313,2138,1981,1842,1716,1603,1501],[3455,3146,2876,2639,2431,2246,2082,1934,1802,1683,1576]], kg:[165,178,190,202,214], sa:2.90 } };
const KGF = 9.81 / 1000;   // kgf/m² → kN/m²
// Interpola una lista que empieza en 2.0 m cada 0.1 m; null si la luz se sale
function porLuz(t, luz){ if(!(luz > 0)) return null; const x = (luz - 2.0) / 0.1; if(x < 0) return t[0]; const i = Math.floor(x + 1e-9);
  if(i >= t.length - 1) return Math.abs(x - (t.length - 1)) < 1e-6 ? t[t.length - 1] : null; return t[i] + (t[i + 1] - t[i]) * (x - i); }
const pesoPF = c => (166 + 24 * (nCA(c.tp || 4) - 4)) * KGF;   // 2400 kg/m³ × torta adicional
// Interpola por espesor de torta (4.0–6.0 cm); null si se sale
function porE(arr, e){ e = nCA(e || 4); if(e < 4 - 1e-6 || e > 6 + 1e-6) return null; const x = (e - 4) / 0.5, i = Math.min(3, Math.floor(x + 1e-9)); return arr[i] + (arr[i + 1] - arr[i]) * (x - i); }
const colDeCA = c => COL[(c.pfT || '1.5') + (c.pfAp || 's')];
const pesoCOL = c => (porE(colDeCA(c).kg, c.tp || 4) ?? colDeCA(c).kg[0]) * KGF;
const pesoMD = c => (MD[c.hd || 100]?.kg || 181) * KGF;
const MUROS_CA = [ ['1.5', 'Bloque de arcilla pañetado por ambas caras (1.5)'], ['1.3', 'Bloque de arcilla sin pañetar (1.3)'], ['0.5', 'Drywall (0.5)'] ];

const nomNivelCA = X => 'Nivel ' + (Math.max(1, ...X.niv.map(n => +(String(n.n).match(/(\d+)\s*$/) || [0, 0])[1])) + 1);
const idCA = () => Math.random().toString(36).slice(2, 8);
const nCA = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
const fCA = (v, d = 2) => (isFinite(v) ? v : 0).toFixed(d);
function nivelNuevoCA(n, z){
  return { id:idCA(), n, z, com:{ losa:'colmena', pfT:'1.5', pfAp:'s', wl:2.0, e:'', acab:'ceram12', acabV:'', mort:'', cielo:'pvc', cieloV:'', otras:'' },
    zonas:[{ id:idCA(), n:'Zona 1', uso:VIVAS_CA[0][0], L:1.8, A:'', dl:'', cie:true, muros:[], dx:'' }], otros:[] };
}
function datosCA(){
  const m = S.m; m.anexos = m.anexos || {};
  if(!m.anexos.CA) m.anexos.CA = { gm:22, losaMod:false, niv:[nivelNuevoCA('Nivel 2', 3.0)], act:0 };
  const X = m.anexos.CA; X.niv = X.niv || []; if(X.act == null || X.act >= X.niv.length) X.act = 0;
  return X;
}
// Pesos de lo común del piso (kN/m²)
function comunCA(X, c){
  const lo = LOSAS_CA.find(l => l[0] === c.losa) || LOSAS_CA[0];
  const auto = c.losa === 'colmena' ? pesoCOL(c) : c.losa === 'placa' ? pesoPF(c) : c.losa === 'deck' ? pesoMD(c) : null;
  const losa = c.losa === 'maciza' ? G_CONC * nCA(c.e) : auto != null ? (c.wlV !== '' && c.wlV != null ? nCA(c.wlV) : auto) : nCA(c.wl);
  const ac = ACABADOS_CA.find(a => a[0] === (c.acab || '')) || ACABADOS_CA[0], acab = c.acabV !== '' && c.acabV != null ? nCA(c.acabV) : c.acab === 'propia' ? acabPropio(X, c).kN : ac[2];
  const mort = nCA(c.mort) / 1000 * nCA(X.gm || 22);
  const ci = CIELOS_CA.find(a => a[0] === (c.cielo || '')) || CIELOS_CA[0], cielo = c.cieloV !== '' && c.cieloV != null ? nCA(c.cieloV) : ci[2];
  const otras = nCA(c.otras);
  return { losa, auto, losaN:lo[1], acab, mort, cielo, otras, base:losa + acab + mort + otras };
}
function zonaCA(X, c, z){
  const C = comunCA(X, c), A = nCA(z.A);
  const base = z.dl !== '' && z.dl != null ? nCA(z.dl) : C.base;
  const ci = z.cie ? C.cielo : 0;
  const kNm = (z.muros || []).reduce((s, m) => s + nCA(m.ml) * nCA(m.h) * nCA(m.w), 0);
  const mu = A > 0 ? kNm / A : 0, dx = nCA(z.dx);
  const D = base + ci + mu + dx;
  // al modelo: si el software calcula el peso de la losa, se descuenta (solo cuando la zona usa la losa común)
  const Dmod = D - (X.losaMod && !(z.dl !== '' && z.dl != null) ? C.losa : 0);
  return { A, base, ci, mu, kNm, dx, D, Dmod, L:nCA(z.L) };
}
// Revisión de la losa con la tabla del fabricante (solo placa fácil y metaldeck, y solo zonas que usan la losa común)
function losaChkCA(X, c, z){
  if(!['colmena','placa','deck'].includes(c.losa)) return null;
  const C = comunCA(X, c), r = zonaCA(X, c, z), luz = nCA(c.luz);
  if(z.dl !== '' && z.dl != null) return { na:'La zona tiene su propio piso' };
  if(!(luz > 0)) return { na:'Escriba la luz de la losa' };
  const kgf = v => v / KGF, av = [];
  if(c.losa === 'colmena'){
    const T = colDeCA(c), e = nCA(c.tp || 4), Wu = kgf(Math.max(1.2 * r.D + 1.6 * r.L, 1.4 * r.D));
    if(luz > T.sa) av.push(`Apuntalar durante la construcción (luz > ${T.sa.toFixed(2)} m sin apuntalar)`);
    if(e < 4 || e > 6) return { dem:Wu, cap:null, ok:false, txt:'Torta fuera de la tabla (4 a 6 cm)', av };
    const fil = T.t.map(a => porLuz(a, luz)), cap = fil.some(v => v == null) ? null : porE(fil, e);
    return { dem:Wu, cap, ok:cap != null && Wu <= cap + 0.5, txt:`Wu = máx(1.2D + 1.6L; 1.4D) · perfil ${c.pfT || '1.5'} mm, ${(c.pfAp || 's') === 'c' ? 'luces continuas' : 'simplemente apoyada'}, torta ${e} cm`, av };
  }
  if(c.losa === 'placa'){
    const acab = kgf(C.acab + C.mort + C.otras + r.ci), mur = kgf(r.mu + r.dx);
    const ca = acab <= 80.5 ? 80 : acab <= 160.5 ? 160 : null, cm = mur <= 0.5 ? 0 : mur <= 200.5 ? 200 : mur <= 300.5 ? 300 : null;
    if(nCA(c.tp || 4) !== 4) av.push('La tabla es para torta de 4 cm; para otro espesor consulte al fabricante');
    if(luz > 3.8) av.push('Luz mayor a 3.80 m: el manual pide dividirla con una viga intermedia');
    if(luz > 2.3) av.push('Apuntalar durante la construcción (luz > 2.30 m)');
    if(ca == null) return { dem:kgf(r.L), cap:null, ok:false, txt:`Acabados ${Math.round(acab)} kgf/m² > 160: fuera de la tabla`, av };
    if(cm == null) return { dem:kgf(r.L), cap:null, ok:false, txt:`Muros ${Math.round(mur)} kgf/m² > 300: fuera de la tabla`, av };
    const cap = porLuz(PF_TAB[ca][cm], luz);
    return { dem:kgf(r.L), cap, ok:cap != null && kgf(r.L) <= cap + 0.05, txt:`Viva máx. con acabados ${ca} y muros ${cm} kgf/m²`, av, col:{ ca, cm, acab, mur } };
  }
  const M = MD[c.hd || 100], sob = kgf(r.D - C.losa + r.L), cap = porLuz(M.t, luz);
  if(luz > M.sa) av.push(`Apuntalar durante la construcción (luz > ${M.sa} m sin apuntalar)`);
  if(luz > M.vib) av.push(`Luz mayor que la recomendada por vibraciones (${M.vib} m)`);
  return { dem:sob, cap, ok:cap != null && sob <= cap + 0.5, txt:`Sobreimpuesta total (muerta sin la losa + viva) con h = ${c.hd || 100} mm`, av };
}
const otroKN = o => o.t === 'conc' ? G_CONC * nCA(o.b) * nCA(o.h) * nCA(o.ml) : nCA(o.cant) * nCA(o.pu);
function nivelCA(X, v){
  let A = 0, DA = 0, LA = 0; const zs = v.zonas.map(z => { const r = zonaCA(X, v.com, z); A += r.A; DA += r.D * r.A; LA += r.L * r.A; return r; });
  const ot = v.otros.reduce((s, o) => s + otroKN(o), 0);
  return { zs, A, DA, LA, ot, W:DA + ot };
}
function resumenCA(X){
  const filas = X.niv.map(v => ({ v, r:nivelCA(X, v) })).filter(f => nCA(f.v.z) > 0).sort((a, b) => nCA(b.v.z) - nCA(a.v.z));
  const sWh = filas.reduce((s, f) => s + f.r.W * nCA(f.v.z), 0), W = filas.reduce((s, f) => s + f.r.W, 0);
  filas.forEach(f => f.cvx = sWh ? f.r.W * nCA(f.v.z) / sWh : 0);
  return { filas, W, sWh, base:X.niv.filter(v => !(nCA(v.z) > 0)) };
}
function estadoConcretoCA(){
  const X = S.m.anexos?.CA; if(!X) return '';
  return X.niv.length && X.niv.every(v => nCA(v.z) > 0 && v.zonas.length && v.zonas.every(z => nCA(z.A) > 0)) ? 'ok' : 'wip';
}
const STEPS_CON = () => [...STEPS.filter(s => ['ficha','revisiones','portada'].includes(s.id)),
  { id:'CA', ph:'Cargas', n:'A', t:'Avalúo de cargas por nivel', s:'Zonas, muros y peso sísmico' }];

function paneConcretoCA(){
  const X = datosCA(), ro = esIng() ? '' : 'disabled', v = X.niv[X.act], c = v.com, C = comunCA(X, c), R = nivelCA(X, v);
  const opt = (lst, cur) => lst.map(o => `<option value="${esc(o[0])}" ${String(cur ?? '') === String(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('');
  const inC = (k, l, o = {}) => `<div class="f"><label>${l}</label><input data-cac="${k}" inputmode="decimal" value="${esc(c[k] ?? '')}" placeholder="${esc(o.ph ?? '')}" ${ro}/>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`;
  const ac = ACABADOS_CA.find(a => a[0] === (c.acab || '')) || ACABADOS_CA[0], ci = CIELOS_CA.find(a => a[0] === (c.cielo || '')) || CIELOS_CA[0];
  const lo = LOSAS_CA.find(l => l[0] === c.losa) || LOSAS_CA[0];
  const RS = resumenCA(X);
  pane(`
  <div class="card"><div class="ct">Niveles de la edificación</div>
    <div class="ca-pl">${X.niv.map((n, i) => `<button type="button" class="btn sm ${i === X.act ? 'pri' : ''}" data-canv="${i}">${esc(n.n || 'Nivel')} · ${nCA(n.z) > 0 ? '+' + fCA(nCA(n.z)) : 'base'}</button>`).join('')}
      ${esIng() ? `<button type="button" class="btn sm" id="caAdd">＋ Nivel</button><button type="button" class="btn sm" id="caCopy" title="Crea otro nivel igual a este">⧉ Copiar este nivel</button>` : ''}</div>
    <div class="fg g4">
      <div class="f"><label>Nombre del nivel</label><input data-cav="n" value="${esc(v.n)}" ${ro}/></div>
      <div class="f"><label>Altura sobre la base (m)</label><input data-cav="z" inputmode="decimal" value="${esc(v.z)}" ${ro}/><div class="hint">0 = base: no entra en el peso sísmico</div></div>
      <div class="f"><label>γ del mortero (kN/m³)</label><input data-cax="gm" inputmode="decimal" value="${esc(X.gm)}" ${ro}/><div class="hint">Tabla B.3.2-1 (por revisar)</div></div>
      <div class="f" style="align-self:end">${esIng() && X.niv.length > 1 ? `<button type="button" class="btn sm danger" id="caDel">Eliminar este nivel</button>` : ''}</div>
    </div></div>

  <div class="card"><div class="ct">${esc(v.n)} · lo común del piso</div>
    <div class="fg g4">
      <div class="f"><label>Losa</label><select data-cac="losa" ${ro}>${opt(LOSAS_CA, c.losa)}</select></div>
      ${c.losa === 'maciza' ? inC('e', 'Espesor de la losa (m)', { ph:'0.10', h:`= ${fCA(C.losa)} kN/m²` })
        : c.losa === 'colmena' ? `<div class="f"><label>Perfil y apoyos</label><select data-cac="pfTA" ${ro}>${[['1.5s','Perfil 1.5 mm · simplemente apoyada'],['1.5c','Perfil 1.5 mm · luces continuas'],['1.2s','Perfil 1.2 mm · simplemente apoyada'],['1.2c','Perfil 1.2 mm · luces continuas']].map(([v, t]) => `<option value="${v}" ${(c.pfT || '1.5') + (c.pfAp || 's') === v ? 'selected' : ''}>${t}</option>`).join('')}</select><div class="hint">Separación de perfiles 0.89 m</div></div>${inC('tp', 'Torta de concreto (cm)', { ph:'4', h:'Ficha Colmena: 4.0 a 6.0 cm' })}`
        : c.losa === 'placa' ? inC('tp', 'Torta de concreto (cm)', { ph:'4', h:'Manual: 4 a 6 cm (la tabla de cargas es para 4 cm)' })
        : c.losa === 'deck' ? `<div class="f"><label>Espesor total de la losa h</label><select data-cac="hd" ${ro}>${MD_H.map(h => `<option value="${h}" ${+(c.hd || 100) === h ? 'selected' : ''}>${h} mm</option>`).join('')}</select><div class="hint">Mínimo 100 mm (lámina de 2")</div></div>`
        : inC('wl', 'Peso de la losa (kN/m²)')}
      ${C.auto != null ? inC('wlV', 'Peso de la losa (kN/m²)', { ph:fCA(C.auto), h:c.losa === 'colmena' ? `Ficha Colmena: ${Math.round(C.auto / KGF)} kg/m². Vacío = el de la ficha` : c.losa === 'placa' ? `Manual: ${Math.round(C.auto / KGF)} kg/m² sin vigas. Vacío = el del manual` : `Manual: ${MD[c.hd || 100].kg} kg/m². Vacío = el del manual` }) : ''}
      ${C.auto != null ? inC('luz', 'Luz de la losa (m)', { ph:'3.00', h:c.losa === 'colmena' ? `Entre apoyos de los perfiles; tabla hasta ${(c.pfT || '1.5') === '1.2' ? '3.00' : '4.20'} m` : c.losa === 'placa' ? 'Entre apoyos de los perfiles; máx. 3.80 m' : 'Entre apoyos de la lámina' }) : ''}
      <div class="f"><label>Acabado de piso</label><select data-cac="acab" ${ro}>${opt(ACABADOS_CA, c.acab)}</select></div>
      ${c.acab === 'propia' ? (() => { const P = acabPropio(X, c); return `<div class="f"><label>Tipo de baldosa</label><select data-cac="bT" ${ro}>${opt(BALDOSAS_CA, c.bT || 'ceram')}</select></div>
        ${inC('bG', 'γ de la baldosa (kN/m³)', { ph:String((BALDOSAS_CA.find(x => x[0] === (c.bT || 'ceram')) || [])[2] ?? ''), h:'Vacío = el de la lista (por revisar)' })}
        ${inC('bE', 'Espesor de la baldosa (mm)', { ph:'10' })}
        ${inC('bP', 'Mortero de pega (mm)', { ph:'12', h:`Acabado = ${fCA(P.kN)} kN/m² (baldosa + pega)` })}`; })()
        : inC('acabV', 'Peso del acabado (kN/m²)', { ph:fCA(ac[2]), h:'Vacío = el de la Tabla B.3.4.1-3 (ya incluye su mortero de pega)' })}
      ${inC('mort', 'Mortero de nivelación (mm)', { ph:'0', h:`= ${fCA(C.mort)} kN/m². Solo si la torta queda desnivelada; adicional a la pega del acabado` })}
      <div class="f"><label>Cielo raso</label><select data-cac="cielo" ${ro}>${opt(CIELOS_CA, c.cielo)}</select></div>
      ${inC('cieloV', 'Peso del cielo raso (kN/m²)', { ph:fCA(ci[2]), h:'Vacío = el de la tabla' })}
      ${inC('otras', 'Otras muertas (kN/m²)', { ph:'0', h:'Ductos, instalaciones…' })}
    </div>
    <div class="wtot">Losa + acabado + mortero + otras = <b>${fCA(C.base)} kN/m²</b> para todas las zonas · cielo raso ${fCA(C.cielo)} kN/m² en las zonas que lo tienen</div>
  </div>

  <div class="card"><div class="ct">Zonas del ${esc(v.n)}</div>
    <p class="hint" style="margin:0 0 6px">Cada zona tiene su propia viva. Los muros se escriben en metros lineales × alto × peso por m² de muro y se reparten en el área de la zona. «Piso» vacío = lo común del piso.</p>
    <div class="ca-wrap"><table class="t ca-z"><colgroup><col class="w1"><col class="w2"><col class="w3"><col class="w4"><col class="w5"><col class="w6"><col class="w7"><col class="w8"><col class="w9">${esIng() ? '<col class="wx">' : ''}</colgroup>
      <tr><th>Zona</th><th>Uso (viva)</th><th class="n">Área m²</th><th class="n">Piso kN/m²</th><th>Cielo</th><th>Muros</th><th class="n">Otra D</th><th class="n">D kN/m²</th><th class="n">L kN/m²</th>${esIng() ? '<th></th>' : ''}</tr>
      ${v.zonas.map((z, i) => { const r = R.zs[i];
        return `<tr><td><input data-caz="${i}" data-k="n" value="${esc(z.n)}" ${ro}/></td>
          <td><select data-caz="${i}" data-k="uso" ${ro}>${VIVAS_CA.map(u => `<option ${u[0] === z.uso ? 'selected' : ''}>${esc(u[0])}</option>`).join('')}</select></td>
          <td><input class="n" data-caz="${i}" data-k="A" inputmode="decimal" value="${esc(z.A)}" ${ro}/></td>
          <td><input class="n" data-caz="${i}" data-k="dl" inputmode="decimal" value="${esc(z.dl ?? '')}" placeholder="${fCA(C.base)}" ${ro}/></td>
          <td style="text-align:center"><input type="checkbox" data-caz="${i}" data-k="cie" ${z.cie ? 'checked' : ''} ${ro}/></td>
          <td><button type="button" class="btn sm ca-mb" data-camu="${i}">${(z.muros || []).length ? `${fCA(r.mu)} kN/m² ▾` : 'Agregar ▾'}</button></td>
          <td><input class="n" data-caz="${i}" data-k="dx" inputmode="decimal" value="${esc(z.dx ?? '')}" placeholder="0" ${ro}/></td>
          <td class="n"><b>${fCA(r.D)}</b></td>
          <td><input class="n ca-l" data-caz="${i}" data-k="L" inputmode="decimal" value="${esc(z.L)}" ${ro}/></td>
          ${esIng() ? `<td><button type="button" class="btn sm" data-cazdel="${i}" aria-label="Quitar zona">✕</button></td>` : ''}</tr>
          ${S.caMu === v.id + ':' + z.id ? `<tr class="ca-mrow"><td colspan="${esIng() ? 10 : 9}">${murosHTML(z, i, r, ro)}</td></tr>` : ''}`; }).join('')}
    </table></div>
    ${esIng() ? '<button type="button" class="btn sm" id="caZAdd" style="margin-top:6px">＋ Agregar zona</button>' : ''}
    ${losaRevHTML(X, v)}
  </div>

  <div class="card"><div class="ct">Elementos aparte del ${esc(v.n)}</div>
    <p class="hint" style="margin:0 0 6px">Entran en el peso sísmico. Vigas y columnas de concreto: b × h × metros × 24 kN/m³; el modelo calcula su peso propio, así que no se marcan «al modelo». Tanques, equipos y similares: cantidad × peso.</p>
    <div class="ca-wrap"><table class="t ca-o"><colgroup><col class="o1"><col class="o2"><col class="o3"><col class="o4"><col class="o5">${esIng() ? '<col class="wx">' : ''}</colgroup>
      <tr><th>Elemento</th><th>Tipo</th><th>Medidas</th><th class="n">kN</th><th>¿Va al modelo?</th>${esIng() ? '<th></th>' : ''}</tr>
      ${v.otros.map((o, i) => `<tr><td><input data-cao="${i}" data-k="n" value="${esc(o.n)}" ${ro}/></td>
        <td><select data-cao="${i}" data-k="t" ${ro}><option value="conc" ${o.t === 'conc' ? 'selected' : ''}>Concreto (b × h × ml)</option><option value="und" ${o.t !== 'conc' ? 'selected' : ''}>Cantidad × peso</option></select></td>
        <td><div class="ca-med">${o.t === 'conc'
          ? `<input data-cao="${i}" data-k="b" inputmode="decimal" value="${esc(o.b ?? '')}" placeholder="b m" ${ro}/>×<input data-cao="${i}" data-k="h" inputmode="decimal" value="${esc(o.h ?? '')}" placeholder="h m" ${ro}/>×<input data-cao="${i}" data-k="ml" inputmode="decimal" value="${esc(o.ml ?? '')}" placeholder="ml" ${ro}/>`
          : `<input data-cao="${i}" data-k="cant" inputmode="decimal" value="${esc(o.cant ?? '')}" placeholder="cant." ${ro}/>×<input data-cao="${i}" data-k="pu" inputmode="decimal" value="${esc(o.pu ?? '')}" placeholder="kN c/u" ${ro}/>`}</div></td>
        <td class="n"><b>${fCA(otroKN(o), 1)}</b></td>
        <td style="text-align:center"><input type="checkbox" data-cao="${i}" data-k="mod" ${o.mod ? 'checked' : ''} ${ro} aria-label="Va al modelo"/></td>
        ${esIng() ? `<td><button type="button" class="btn sm" data-caodel="${i}" aria-label="Quitar">✕</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="6" class="hint">Sin elementos.</td></tr>'}
    </table></div>
    ${esIng() ? '<div class="nav-btns" style="justify-content:flex-start;margin-top:6px"><button type="button" class="btn sm" data-caoadd="conc">＋ Vigas o columnas</button><button type="button" class="btn sm" data-caoadd="und">＋ Tanque, equipo u otro</button></div>' : ''}
    <div class="pan-res">
      <div><span>Área del nivel</span><b>${fCA(R.A, 1)} m²</b></div>
      <div><span>Σ D·A de las zonas</span><b>${fCA(R.DA, 1)} kN</b></div>
      <div><span>Elementos aparte</span><b>${fCA(R.ot, 1)} kN</b></div>
      <div><span>Peso sísmico W del nivel</span><b>${nCA(v.z) > 0 ? fCA(R.W, 1) + ' kN' : 'no cuenta'}</b></div>
    </div>
  </div>

  <div class="card"><div class="ct">Cargas para el modelo</div>
    <label class="chk"><input type="checkbox" id="caLosaMod" ${X.losaMod ? 'checked' : ''} ${ro}/> El modelo calcula el peso propio de la losa (se descuenta de la muerta de las zonas)</label>
    <div class="ca-wrap"><table class="t">
      <tr><th>Nivel</th><th>Zona</th><th class="n">Área m²</th><th class="n">D kN/m²</th><th class="n">L kN/m²</th></tr>
      ${X.niv.map(n => n.zonas.map((z, i) => { const r = zonaCA(X, n.com, z); return `<tr><td>${i ? '' : esc(n.n)}</td><td>${esc(z.n)}</td><td class="n">${fCA(r.A, 1)}</td><td class="n">${fCA(r.Dmod)}</td><td class="n">${fCA(r.L)}</td></tr>`; }).join('')
        + n.otros.filter(o => o.mod).map(o => `<tr><td></td><td>${esc(o.n)} (carga puntual o repartida)</td><td></td><td class="n" colspan="2">${fCA(otroKN(o), 1)} kN</td></tr>`).join('')).join('')}
    </table></div>
  </div>

  <div class="card"><div class="ct">Resumen para el sismo (FHE)</div>
    <div class="ca-wrap"><table class="t">
      <tr><th>Nivel</th><th class="n">h (m)</th><th class="n">W (kN)</th><th class="n">W·h</th><th class="n">Cvx (k = 1)</th></tr>
      ${RS.filas.map(f => `<tr><td>${esc(f.v.n)}</td><td class="n">${fCA(nCA(f.v.z))}</td><td class="n">${fCA(f.r.W, 1)}</td><td class="n">${fCA(f.r.W * nCA(f.v.z), 0)}</td><td class="n">${fCA(f.cvx, 3)}</td></tr>`).join('')}
      ${RS.base.map(v2 => `<tr><td class="hint">${esc(v2.n)} (base)</td><td></td><td class="n hint">no cuenta</td><td></td><td></td></tr>`).join('')}
      <tr><td><b>Total</b></td><td></td><td class="n"><b>${fCA(RS.W, 1)}</b></td><td class="n">${fCA(RS.sWh, 0)}</td><td></td></tr>
    </table></div>
    <div class="hint">Muros completos al nivel que los sostiene. Cvx con k = 1 de referencia; el paso del sismo lo recalcula con el periodo de la estructura.</div>
  </div>`);
  activarCA(X);
}
function losaRevHTML(X, v){
  const c = v.com; if(!['colmena','placa','deck'].includes(c.losa)) return '';
  const rs = v.zonas.map(z => ({ z, k:losaChkCA(X, c, z) })), av = [...new Set(rs.flatMap(r => r.k?.av || []))];
  const pf = c.losa === 'placa', co = c.losa === 'colmena';
  return `<h4 class="sub" style="margin-top:14px">Revisión de la losa con la tabla del fabricante (${co ? 'PlacaFácil Colmena' : pf ? 'PlacaFácil Santafé' : 'Metaldeck 2" cal. 22'}) · luz ${nCA(c.luz) > 0 ? fCA(nCA(c.luz)) + ' m' : '—'}</h4>
    <div class="ca-wrap"><table class="t"><tr><th>Zona</th><th>${pf ? 'Columna de la tabla' : 'Qué se compara'}</th><th class="n">${co ? 'Wu (kgf/m²)' : pf ? 'Viva (kgf/m²)' : 'Sobreimpuesta (kgf/m²)'}</th><th class="n">Admisible (kgf/m²)</th><th>Resultado</th></tr>
    ${rs.map(({ z, k }) => k?.na ? `<tr><td>${esc(z.n)}</td><td colspan="4" class="hint">${esc(k.na)}</td></tr>`
      : `<tr><td>${esc(z.n)}</td><td>${esc(k.txt)}${k.col ? `<div class="hint">acabados ${Math.round(k.col.acab)} · muros ${Math.round(k.col.mur)} kgf/m²</div>` : ''}</td><td class="n">${Math.round(k.dem)}</td><td class="n">${k.cap != null ? Math.round(k.cap) : '—'}</td>
        <td>${k.cap == null ? pill('no', 'Fuera de tabla') : k.ok ? pill('ok', 'Cumple') : pill('no', 'No cumple')}</td></tr>`).join('')}
    </table></div>
    ${av.map(a => `<div class="aviso">${esc(a)}</div>`).join('')}
    <div class="hint">${co ? 'Carga última de la zona Wu = el mayor de 1.2D + 1.6L y 1.4D, con D = toda la muerta de la zona (incluido el peso de la losa), contra el Wu de la ficha (flexión, deflexiones, cortante y vibraciones), interpolado por luz y espesor de torta.' : pf ? 'Acabados = acabado + mortero + otras + cielo raso de la zona; muros = muros de la zona + otra D. Se usa la columna igual o mayor de la tabla (acabados 80 o 160; muros 0, 200 o 300 kgf/m²) e interpolación por luz.' : 'Carga de servicio sobreimpuesta = toda la muerta de la zona menos el peso de la losa, más la viva (el manual ya incluye el peso propio). Deflexión L/360. Interpolación por luz.'}</div>`;
}
function murosHTML(z, i, r, ro){
  return `<div class="ca-mu"><b>Muros de «${esc(z.n)}»</b> <span class="hint">peso total ${fCA(r.kNm, 1)} kN ÷ ${fCA(r.A, 1)} m² = ${fCA(r.mu)} kN/m²</span>
    <table class="t"><tr><th class="n">Metros lineales</th><th class="n">Alto (m)</th><th>Peso por m² de muro (kN/m²)</th><th class="n">kN</th>${esIng() ? '<th></th>' : ''}</tr>
    ${(z.muros || []).map((m, j) => `<tr><td><input class="n" data-cam="${i}:${j}" data-k="ml" inputmode="decimal" value="${esc(m.ml ?? '')}" ${ro}/></td>
      <td><input class="n" data-cam="${i}:${j}" data-k="h" inputmode="decimal" value="${esc(m.h ?? '')}" ${ro}/></td>
      <td><div class="ca-med"><input class="n" data-cam="${i}:${j}" data-k="w" inputmode="decimal" value="${esc(m.w ?? '')}" ${ro}/><select data-camw="${i}:${j}" ${ro}><option value="">Tipo…</option>${MUROS_CA.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></div></td>
      <td class="n">${fCA(nCA(m.ml) * nCA(m.h) * nCA(m.w), 1)}</td>
      ${esIng() ? `<td><button type="button" class="btn sm" data-camdel="${i}:${j}" aria-label="Quitar muro">✕</button></td>` : ''}</tr>`).join('')}
    </table>${esIng() ? `<button type="button" class="btn sm" data-camadd="${i}">＋ Muro</button>` : ''}</div>`;
}
function redibujarCA(){
  const ae = document.activeElement, sel = ae && ['cac','cav','cax','caz','cao','cam'].map(k => ae.dataset?.[k] != null ? `[data-${k}="${ae.dataset[k]}"]${ae.dataset.k ? `[data-k="${ae.dataset.k}"]` : ''}` : '').find(Boolean), pos = ae?.selectionStart;
  paneConcretoCA();
  if(sel){ const el = $(sel); if(el){ el.focus(); try{ el.setSelectionRange(pos, pos); }catch(e){} } }
}
function activarCA(X){
  if(!esIng()) return;
  const v = X.niv[X.act], g = () => { guardarMemoria(); };
  const ent = (el, fn) => { el.oninput = () => { fn(el.value); g(); clearTimeout(activarCA.t); activarCA.t = setTimeout(redibujarCA, 500); }; };
  $$('[data-canv]').forEach(b => b.onclick = () => { X.act = +b.dataset.canv; S.caMu = null; g(); paneConcretoCA(); });
  $('#caAdd').onclick = () => { const zmax = Math.max(0, ...X.niv.map(n => nCA(n.z))); X.niv.push(nivelNuevoCA(nomNivelCA(X), +(zmax + 3).toFixed(2))); X.act = X.niv.length - 1; g(); paneConcretoCA(); };
  $('#caCopy').onclick = () => { const c = JSON.parse(JSON.stringify(v)), zmax = Math.max(0, ...X.niv.map(n => nCA(n.z)));
    c.id = idCA(); c.zonas.forEach(z => z.id = idCA()); c.otros.forEach(o => o.id = idCA()); c.n = nomNivelCA(X); c.z = +(zmax + 3).toFixed(2);
    X.niv.push(c); X.act = X.niv.length - 1; g(); paneConcretoCA(); toast('Nivel copiado: revise su nombre y altura.'); };
  const del = $('#caDel'); if(del) del.onclick = () => { if(!confirm(`¿Eliminar el ${v.n}?`)) return; X.niv.splice(X.act, 1); X.act = 0; g(); paneConcretoCA(); };
  $$('[data-cav]').forEach(el => ent(el, val => v[el.dataset.cav] = el.dataset.cav === 'z' ? val.replace(',', '.') : val));
  $$('[data-cax]').forEach(el => ent(el, val => X[el.dataset.cax] = val));
  $$('[data-cac]').forEach(el => { const k = el.dataset.cac;
    if(el.tagName === 'SELECT') el.onchange = () => { v.com[k] = el.value;
      if(k === 'losa'){ const l = LOSAS_CA.find(x => x[0] === el.value); if(l && l[2] != null) v.com.wl = l[2]; if(el.value === 'maciza' && !v.com.e) v.com.e = 0.10; v.com.wlV = ''; }
      if(k === 'pfTA'){ v.com.pfT = el.value.slice(0, 3); v.com.pfAp = el.value.slice(3); delete v.com.pfTA; }
      if(k === 'acab'){ v.com.acabV = ''; if(el.value === 'propia'){ v.com.bT = v.com.bT || 'ceram'; if(v.com.bE == null) v.com.bE = 10; if(v.com.bP == null) v.com.bP = 12; } }
      if(k === 'bT') v.com.bG = ''; if(k === 'cielo') v.com.cieloV = ''; g(); paneConcretoCA(); };
    else ent(el, val => v.com[k] = val); });
  $$('[data-caz]').forEach(el => { const z = v.zonas[+el.dataset.caz], k = el.dataset.k;
    if(el.type === 'checkbox') el.onchange = () => { z[k] = el.checked; g(); paneConcretoCA(); };
    else if(el.tagName === 'SELECT') el.onchange = () => { z.uso = el.value; const u = VIVAS_CA.find(x => x[0] === el.value); if(u && u[1] != null) z.L = u[1]; g(); paneConcretoCA(); };
    else ent(el, val => z[k] = val); });
  $('#caZAdd').onclick = () => { v.zonas.push({ id:idCA(), n:'Zona ' + (v.zonas.length + 1), uso:VIVAS_CA[0][0], L:1.8, A:'', dl:'', cie:true, muros:[], dx:'' }); g(); paneConcretoCA(); };
  $$('[data-cazdel]').forEach(b => b.onclick = () => { if(v.zonas.length < 2) return toast('El nivel debe tener al menos una zona.'); v.zonas.splice(+b.dataset.cazdel, 1); g(); paneConcretoCA(); });
  $$('[data-camu]').forEach(b => b.onclick = () => { const z = v.zonas[+b.dataset.camu], k = v.id + ':' + z.id;
    S.caMu = S.caMu === k ? null : k; if(S.caMu && !(z.muros || []).length){ z.muros = [{ ml:'', h:'', w:'1.5' }]; g(); } paneConcretoCA(); });
  const mu = s => { const [i, j] = s.split(':').map(Number); return v.zonas[i].muros[j]; };
  $$('[data-cam]').forEach(el => ent(el, val => mu(el.dataset.cam)[el.dataset.k] = val));
  $$('[data-camw]').forEach(el => el.onchange = () => { if(!el.value) return; mu(el.dataset.camw).w = el.value; g(); paneConcretoCA(); });
  $$('[data-camadd]').forEach(b => b.onclick = () => { v.zonas[+b.dataset.camadd].muros.push({ ml:'', h:'', w:'1.5' }); g(); paneConcretoCA(); });
  $$('[data-camdel]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.camdel.split(':').map(Number); v.zonas[i].muros.splice(j, 1); g(); paneConcretoCA(); });
  $$('[data-cao]').forEach(el => { const o = v.otros[+el.dataset.cao], k = el.dataset.k;
    if(el.type === 'checkbox') el.onchange = () => { o.mod = el.checked; g(); paneConcretoCA(); };
    else if(el.tagName === 'SELECT') el.onchange = () => { o.t = el.value; g(); paneConcretoCA(); };
    else ent(el, val => o[k] = val); });
  $$('[data-caoadd]').forEach(b => b.onclick = () => { const t = b.dataset.caoadd;
    v.otros.push(t === 'conc' ? { id:idCA(), n:'Vigas de concreto', t, b:0.25, h:0.30, ml:'', mod:false } : { id:idCA(), n:'Tanque de agua', t, cant:1, pu:'', mod:true }); g(); paneConcretoCA(); });
  $$('[data-caodel]').forEach(b => b.onclick = () => { v.otros.splice(+b.dataset.caodel, 1); g(); paneConcretoCA(); });
  $('#caLosaMod').onchange = e => { X.losaMod = e.target.checked; g(); paneConcretoCA(); };
}
