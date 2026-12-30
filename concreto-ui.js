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

/* Dibujo de referencia de lo común del piso (29-dic, pedido de Amo: «pon una imagen de referencia para entender estas opciones»):
   corte del piso con cada capa rotulada con el nombre de su casilla y su valor, y la luz de la losa entre apoyos.
   Al poner el cursor en una casilla se resalta su capa (data-cp). Escala exagerada: solo es de referencia. */
const CP_DE = { acab:'acab', acabV:'acab', bT:'acab', bG:'acab', bE:'acab', bP:'acab', mort:'mort', losa:'losa', wlV:'losa', wl:'losa', e:'losa', hd:'losa',
  pfTA:'perf', tp:'torta', luz:'luz', cielo:'cielo', cieloV:'cielo', otras:'otras' };
function svgCapasCA(X, c){
  const C = comunCA(X, c), L = c.losa || 'colmena', pf = L === 'colmena' || L === 'placa';
  const x0 = 14, x1 = 300, xl = 345, kn = v => `${fCA(v)} kN/m²`;
  const lab = [], o = [];
  const rot = (cp, ya, yb, t1, t2) => lab.push({ cp, ya, yb, t1, t2 });
  // acabado (baldosa + pega)
  const ac = ACABADOS_CA.find(a => a[0] === (c.acab || '')) || ACABADOS_CA[0], hayAc = !!c.acab;
  let y = 16;
  if(hayAc){
    let b = ''; for(let x = x0; x < x1; x += 26) b += `<rect x="${x}" y="${y}" width="${Math.min(25, x1 - x)}" height="7" fill="#8fb8cc" stroke="#5d8aa0" stroke-width=".6"/>`;
    o.push(`<g class="cp" data-cp="acab">${b}<rect x="${x0}" y="${y + 7}" width="${x1 - x0}" height="5" fill="#d9cfb4" stroke="#a99d7c" stroke-width=".6"/></g>`);
    rot('acab', y + 6, 0, 'Acabado de piso', c.acab === 'propia' ? `baldosa ${nCA(c.bE ?? 10)} mm + pega ${nCA(c.bP ?? 12)} mm · ${kn(C.acab)}` : `incluye su mortero de pega · ${kn(C.acab)}`);
  } else { o.push(`<g class="cp" data-cp="acab"><rect x="${x0}" y="${y}" width="${x1 - x0}" height="12" fill="none" stroke="#999" stroke-dasharray="3 3"/></g>`); rot('acab', y + 6, 0, 'Acabado de piso', 'ninguno'); }
  y += 12;
  // mortero de nivelación
  const hayM = nCA(c.mort) > 0;
  o.push(`<g class="cp" data-cp="mort"><rect x="${x0}" y="${y}" width="${x1 - x0}" height="7" ${hayM ? 'fill="#ecdca6" stroke="#b9a560"' : 'fill="#fff" stroke="#aaa" stroke-dasharray="3 3"'} stroke-width=".7"/></g>`);
  rot('mort', y + 4, 0, 'Mortero de nivelación', hayM ? `${nCA(c.mort)} mm · ${kn(C.mort)}` : 'no aplica (torta nivelada)');
  y += 7;
  const ys = y; let yb;
  const conc = (x, yy, w, h) => `<rect x="${x}" y="${yy}" width="${w}" height="${h}" fill="#cdd2d8" stroke="#8a929b" stroke-width=".7"/>`;
  if(pf){
    const pfx = [40, 165, 290];
    o.push(`<g class="cp" data-cp="torta">${conc(x0, y, x1 - x0, 14)}</g>`);
    rot('torta', y + 7, 0, 'Torta de concreto', `${nCA(c.tp || 4)} cm`);
    y += 14;
    let bl = ''; const blq = (a, b) => { bl += `<rect x="${a}" y="${y}" width="${b - a}" height="32" fill="#dc9a68" stroke="#a5643a" stroke-width=".7"/>`;
      for(let k = 0; k < 2; k++) for(let q = a + 6; q + 14 < b; q += 22) bl += `<rect x="${q}" y="${y + 5 + k * 13}" width="14" height="9" fill="#b9774a" opacity=".55"/>`; };
    blq(x0, pfx[0] - 7); blq(pfx[0] + 7, pfx[1] - 7); blq(pfx[1] + 7, pfx[2] - 7); blq(pfx[2] + 7, x1);
    o.push(`<g class="cp" data-cp="losa">${bl}</g>`);
    let pe = ''; for(const px of pfx) pe += `<path d="M${px - 13} ${y + 34} H${px - 6} V${y + 14} H${px + 6} V${y + 34} H${px + 13}" fill="none" stroke="#2f3d4c" stroke-width="2.4" stroke-linejoin="round"/>`;
    o.push(`<g class="cp" data-cp="perf">${pe}</g>`);
    rot('losa', y + 14, 0, 'Bloque (aligeramiento)', `losa completa ${kn(C.losa)}`);
    rot('perf', y + 28, 0, L === 'colmena' ? 'Perfil Colmena' : 'Perfil de placa fácil', L === 'colmena' ? `${c.pfT || '1.5'} mm · cada 0.89 m` : 'cada 0.89 m');
    yb = y + 35;
    o.push(`<g class="hint-cota"><path d="M${pfx[0]} ${yb + 9} H${pfx[1]}" stroke="#666" stroke-width=".7"/><path d="M${pfx[0]} ${yb + 5} v8 M${pfx[1]} ${yb + 5} v8" stroke="#666" stroke-width=".7"/><text x="${(pfx[0] + pfx[1]) / 2}" y="${yb + 20}" text-anchor="middle" class="cq">0.89 m</text></g>`);
  } else if(L === 'deck'){
    const h = 46, yl = y + h; let d = `M${x0} ${yl - 20}`;
    for(let x = x0; x < x1; x += 60) d += ` H${Math.min(x + 18, x1)} L${Math.min(x + 26, x1)} ${yl} H${Math.min(x + 44, x1)} L${Math.min(x + 52, x1)} ${yl - 20} H${Math.min(x + 60, x1)}`;
    o.push(`<g class="cp" data-cp="losa"><path d="M${x0} ${y} H${x1} V${yl} H${x0} Z" fill="#cdd2d8" stroke="#8a929b" stroke-width=".7"/><path d="${d} V${yl + 2} H${x0} Z" fill="#fff"/><path d="${d}" fill="none" stroke="#2f3d4c" stroke-width="2"/></g>`);
    rot('losa', y + 10, 0, 'Espesor total h', `${c.hd || 100} mm · ${kn(C.losa)}`);
    rot('losa', yl - 8, 0, 'Lámina metaldeck 2"', 'cal. 22, trabaja con el concreto');
    yb = yl + 2;
  } else if(L === 'maciza'){
    let r = ''; for(let x = x0 + 12; x < x1; x += 24) r += `<circle cx="${x}" cy="${y + 26}" r="2.4" fill="#2f3d4c"/>`;
    o.push(`<g class="cp" data-cp="losa">${conc(x0, y, x1 - x0, 32)}${r}</g>`); rot('losa', y + 16, 0, 'Espesor de la losa', `${fCA(nCA(c.e))} m × 24 kN/m³ = ${kn(C.losa)}`); yb = y + 32;
  } else if(L === 'aligerada'){
    let g = conc(x0, y, x1 - x0, 10); for(const vx of [30, 130, 230]) g += conc(vx, y + 10, 18, 30); for(const [a, b] of [[48, 130], [148, 230], [248, x1]]) g += `<rect x="${a}" y="${y + 10}" width="${b - a}" height="30" fill="#f3f1ea" stroke="#bbb" stroke-dasharray="3 2"/>`;
    o.push(`<g class="cp" data-cp="losa">${g}</g>`); rot('losa', y + 20, 0, 'Losa aligerada', `torta + viguetas + aligeramiento · ${kn(C.losa)}`); yb = y + 40;
  } else {
    o.push(`<g class="cp" data-cp="losa">${conc(x0, y, x1 - x0, 12)}</g>`); rot('losa', y + 6, 0, 'Losa', kn(C.losa)); yb = y + 12;
  }
  // otras muertas (ductos colgados) y cielo raso
  const ci = CIELOS_CA.find(a => a[0] === (c.cielo || '')) || CIELOS_CA[0], yc = yb + 46;
  const hayO = nCA(c.otras) > 0;
  o.push(`<g class="cp" data-cp="otras"><path d="M236 ${yb} V${yb + 14} M260 ${yb} V${yb + 14}" stroke="#777"/><rect x="226" y="${yb + 14}" width="44" height="14" rx="3" ${hayO ? 'fill="#b8c2cf" stroke="#6b7685"' : 'fill="#fff" stroke="#aaa" stroke-dasharray="3 2"'}/></g>`);
  rot('otras', yb + 21, 0, 'Otras muertas', hayO ? `ductos, instalaciones · ${kn(C.otras)}` : 'ductos, instalaciones (0)');
  const hayC = !!c.cielo;
  o.push(`<g class="cp" data-cp="cielo">${hayC ? [60, 140, 200, 290].map(x => `<path d="M${x} ${yb} V${yc}" stroke="#999" stroke-width=".7"/>`).join('') : ''}<rect x="${x0}" y="${yc}" width="${x1 - x0}" height="5" ${hayC ? 'fill="#f6f6f6" stroke="#777"' : 'fill="none" stroke="#aaa" stroke-dasharray="3 3"'}/></g>`);
  rot('cielo', yc + 3, 0, 'Cielo raso', hayC ? `${ci[1]} · ${kn(C.cielo)} (solo zonas con cielo)` : 'ninguno');
  // rótulos con líneas guía (casillas espaciadas para que no se monten)
  // rótulos en casillas fijas de 30 px (dos líneas) para que no se monten; la línea guía va de la capa a su casilla
  const paso = 30, H = Math.max(yc + 14, 8 + lab.length * paso);
  const txt = lab.map((r, i) => { const ty = 8 + i * paso, ly = ty + 11;
    return `<g class="cp" data-cp="${r.cp}"><path d="M${x1 - 4} ${r.ya} H${x1 + 8} L${xl - 8} ${ly - 4} H${xl - 3}" fill="none" stroke="#7a8794" stroke-width=".7"/><circle cx="${x1 - 4}" cy="${r.ya}" r="1.8" fill="#7a8794"/>
      <text x="${xl}" y="${ly}" class="ct1">${esc(r.t1)}</text><text x="${xl}" y="${ly + 12}" class="ct2">${esc(r.t2)}</text></g>`; });
  const Hf = H + 4;
  return `<svg viewBox="0 0 600 ${Hf}" class="ca-svg">${o.join('')}${txt.join('')}</svg>`;
}
function svgLuzCA(c){
  const L = c.losa, luz = nCA(c.luz), t = luz > 0 ? `${fCA(luz)} m` : '(escríbala)';
  const sl = L === 'deck' ? '<path d="M40 52 H260" stroke="#2f3d4c" stroke-width="2"/>' : '<path d="M40 54 H260" stroke="#2f3d4c" stroke-width="2.4"/>';
  return `<svg viewBox="0 0 300 150" class="ca-svg"><g class="cp" data-cp="luz">
    <rect x="20" y="56" width="40" height="34" fill="#cdd2d8" stroke="#8a929b"/><rect x="240" y="56" width="40" height="34" fill="#cdd2d8" stroke="#8a929b"/>
    <rect x="28" y="90" width="24" height="40" fill="#e3e6ea" stroke="#aab"/><rect x="248" y="90" width="24" height="40" fill="#e3e6ea" stroke="#aab"/>
    <rect x="20" y="36" width="260" height="16" fill="#e4e7eb" stroke="#8a929b"/>${sl}
    <text x="150" y="30" text-anchor="middle" class="ct2">${L === 'deck' ? 'lámina apoyada' : 'perfiles apoyados'} en las vigas</text>
    <text x="40" y="106" text-anchor="middle" class="cq">viga</text><text x="260" y="106" text-anchor="middle" class="cq">viga</text>
    <path d="M40 118 H260" stroke="#c0392b" stroke-width="1"/><path d="M40 112 v12 M260 112 v12" stroke="#c0392b"/>
    <path d="M40 118 l8 -3 v6 Z M260 118 l-8 -3 v6 Z" fill="#c0392b"/>
    <text x="150" y="114" text-anchor="middle" class="ct1" fill="#c0392b">Luz de la losa = ${t}</text>
    <text x="150" y="142" text-anchor="middle" class="ct2">entre ejes de los apoyos</text></g></svg>`;
}
const otroKN = o => o.t === 'conc' ? G_CONC * nCA(o.b) * nCA(o.h) * nCA(o.ml) : nCA(o.cant) * nCA(o.pu);
/* Peso propio del modelo (29-dic, pedido de Amo: «que pueda cargar el modelo y extraer los elementos para sacar ese peso, como en el
   otro diseño»): del archivo de texto del software se toma cada elemento tipo pórtico con su área, longitud y γ del material y se
   reparte por nivel según la cota de sus nudos (medida desde el nudo más bajo del modelo). Vigas → el nivel donde están; columnas y
   diagonales → según X.colRep: 'mitad' (la mitad a cada nivel, como hace el software con la masa; por defecto), 'abajo' o 'arriba'.
   Las losas modeladas como áreas (shell) no se leen. X.pp = { nombre, fecha, kb, g:[{s, fn, za, zb, n, L, kN}] } agrupado. */
function ppDeTexto(t){
  const T = AnexoC.leer(t), num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
  const J = {}; for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const zs = Object.values(J).map(p => p[2]); if(!zs.length) return { error:'El archivo no trae la tabla «JOINT COORDINATES».' };
  const z0 = Math.min(...zs);
  const gam = {}; for(const tn of ['MATERIAL PROPERTIES 01 - GENERAL', 'MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES']) for(const r of T[tn] || []) if(r.UnitWeight != null) gam[r.Material] = num(r.UnitWeight);
  const props = {}; for(const r of T['FRAME SECTION PROPERTIES 01 - GENERAL'] || []) props[r.SectionName] = r;
  const asig = {}; for(const r of T['FRAME SECTION ASSIGNMENTS'] || []) asig[r.Frame] = r;
  const g = {}; let n = 0;
  for(const r of T['CONNECTIVITY - FRAME'] || []){
    const a = J[r.JointI], b = J[r.JointJ], q = asig[r.Frame]; if(!a || !b || !q) continue;
    const s = q.AnalSect || q.DesignSect || '?', p = props[s] || {}, mat = q.MatProp && q.MatProp !== 'Default' ? q.MatProp : p.Material || '';
    const L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), kN = num(p.Area) * L * (gam[mat] || 0); if(!(L > 0)) continue;
    const r1 = Math.abs(a[2] - b[2]) / L, fn = r1 > 0.9 ? 'Columna' : r1 < 0.15 ? 'Viga' : 'Diagonal';
    const za = +(Math.min(a[2], b[2]) - z0).toFixed(2), zb = +(Math.max(a[2], b[2]) - z0).toFixed(2), k = [s, fn, za, zb].join('|');
    const o = g[k] = g[k] || { s, fn, za, zb, n:0, L:0, kN:0 }; o.n++; o.L += L; o.kN += kN; n++;
  }
  if(!n) return { error:'No se encontraron elementos con sección y material (tablas CONNECTIVITY - FRAME, FRAME SECTION ASSIGNMENTS y FRAME SECTION PROPERTIES).' };
  const sinG = Object.values(g).filter(o => !(o.kN > 0)).length;
  return { g:Object.values(g).map(o => ({ ...o, L:+o.L.toFixed(2), kN:+o.kN.toFixed(2) })), n, sinG };
}
// Reparte el peso del modelo entre los niveles: { niv:[kN por índice de X.niv], it:[[filas]], sin:kN, sinIt:[] }
function ppNiveles(X){
  const out = { niv:X.niv.map(() => 0), it:X.niv.map(() => []), sin:0, sinIt:[], base:0 };
  if(!X.pp?.g) return out;
  // nivel más cercano (± 0.30 m); -2 = la base (cota ≈ 0) aunque no se haya creado un nivel de base: no cuenta en W
  const cerca = z => { let b = -1, d = 0.30; X.niv.forEach((v, i) => { const dz = Math.abs(nCA(v.z) - z); if(dz <= d){ d = dz; b = i; } }); return b < 0 && Math.abs(z) <= 0.30 ? -2 : b; };
  const junta = (arr, o, kN, parte) => { const k = o.s + '|' + o.fn + '|' + parte, e = arr.find(x => x.k === k);
    if(e){ e.n += o.n; e.L += o.L; e.kNp += kN; } else arr.push({ k, s:o.s, fn:o.fn, za:o.za, zb:o.zb, n:o.n, L:o.L, kNp:kN, parte }); };
  const pone = (i, kN, o, parte) => { if(i === -2) out.base += kN; else if(i < 0){ out.sin += kN; out.sinIt.push({ ...o, kNp:kN, parte }); } else { out.niv[i] += kN; junta(out.it[i], o, kN, parte); } };
  for(const o of X.pp.g){
    if(o.fn === 'Viga') pone(cerca((o.za + o.zb) / 2), o.kN, o, '');
    else { const rep = X.colRep || 'mitad';
      if(rep === 'mitad'){ pone(cerca(o.za), o.kN / 2, o, '½ abajo'); pone(cerca(o.zb), o.kN / 2, o, '½ arriba'); }
      else pone(cerca(rep === 'abajo' ? o.za : o.zb), o.kN, o, rep === 'abajo' ? 'abajo' : 'arriba'); }
  }
  return out;
}
const usaModeloCA = X => !!X.pp?.g && X.ppOn !== false;
function nivelCA(X, v, PP){
  let A = 0, DA = 0, LA = 0; const zs = v.zonas.map(z => { const r = zonaCA(X, v.com, z); A += r.A; DA += r.D * r.A; LA += r.L * r.A; return r; });
  const mod = usaModeloCA(X), ot = v.otros.reduce((s, o) => s + (mod && o.t === 'conc' ? 0 : otroKN(o)), 0);
  const i = X.niv.indexOf(v), pp = mod ? (PP || ppNiveles(X)).niv[i] || 0 : 0;
  return { zs, A, DA, LA, ot, pp, W:DA + ot + pp };
}
function resumenCA(X){
  const PP = ppNiveles(X);
  const filas = X.niv.map(v => ({ v, r:nivelCA(X, v, PP) })).filter(f => nCA(f.v.z) > 0).sort((a, b) => nCA(b.v.z) - nCA(a.v.z));
  const sWh = filas.reduce((s, f) => s + f.r.W * nCA(f.v.z), 0), W = filas.reduce((s, f) => s + f.r.W, 0);
  filas.forEach(f => f.cvx = sWh ? f.r.W * nCA(f.v.z) / sWh : 0);
  return { filas, W, sWh, base:X.niv.filter(v => !(nCA(v.z) > 0)), PP };
}
function estadoConcretoCA(){
  const X = S.m.anexos?.CA; if(!X) return '';
  return X.niv.length && X.niv.every(v => nCA(v.z) > 0 || X.niv.length > 1) && X.niv.every(v => v.zonas.length && v.zonas.every(z => nCA(z.A) > 0)) ? 'ok' : 'wip';
}
const STEPS_CON = () => [...STEPS.filter(s => ['ficha','revisiones','portada'].includes(s.id)),
  { id:'CA', ph:'Cálculos', n:'A', t:'Anexo A — Avalúo de cargas', s:'Muerta, viva, peso propio y resumen' },
  { id:'B', ph:'Cálculos', n:'B', t:'Anexo B — FHE', s:'Sismo de varios pisos' },
  { id:'K', ph:'Cálculos', n:'∑', t:'Combinaciones', s:'Irregularidades y NSR-10 B.2' },
  { id:'C', ph:'Cálculos', n:'C', t:'Anexo C — Modelo', s:'Modelo, fuerzas y derivas por piso' },
  { id:'DV', ph:'Cálculos', n:'D', t:'Anexo D — Elementos', s:'Zapatas, amarres, columnas, vigas, entrepisos y metálicos' },
  { id:'EN', ph:'Cálculos', n:'E', t:'Anexo E — Nudos', s:'Columna fuerte – viga débil y cortante del nudo' },
  ...(cubCorreasCon() ? [{ id:'R', ph:'Cálculos', n:'R', t:'Cubierta — correas', s:'Verificación de correas de la cubierta liviana' }] : []),
  ...STEPS.filter(s => ['MG','FG','gen'].includes(s.id))];
// Cubierta liviana (31-dic, maqueta aprobada por Amo): el paso de correas aparece si algún entrepiso de cubierta se revisa con correas
function cubCorreasCon(){
  const an = S.m?.anexos || {}, niv = an.CA?.niv || [], cub = niv.filter(v => v.com?.losa === 'cubierta').map(v => v.id);
  if(!cub.length) return false;
  const ent = (an.DC?.ent || []).filter(e => cub.includes(e.niv));
  return !ent.length || ent.some(e => e.cubModo !== 'anexo');
}

// Pestañas como el Anexo A del diseño metálico (pedido de Amo 29-dic)
const TABS_CA = { muerta:'Carga muerta', viva:'Carga viva', pp:'Peso propio del modelo', res:'Resumen para el modelo' };
let tabCA = 'muerta';
function paneConcretoCA(){
  const X = datosCA(), ro = esIng() ? '' : 'disabled', v = X.niv[X.act];
  if(!TABS_CA[tabCA]) tabCA = 'muerta';
  const niveles = `<div class="card"><div class="ct">Niveles de la edificación</div>
    <div class="ca-pl">${X.niv.map((n, i) => `<button type="button" class="btn sm ${i === X.act ? 'pri' : ''}" data-canv="${i}">${esc(n.n || 'Nivel')} · ${nCA(n.z) > 0 ? '+' + fCA(nCA(n.z)) : 'base'}</button>`).join('')}
      ${esIng() ? `<button type="button" class="btn sm" id="caAdd">＋ Nivel</button><button type="button" class="btn sm" id="caCopy" title="Crea otro nivel igual a este">⧉ Copiar este nivel</button>` : ''}</div>
    ${['muerta','viva'].includes(tabCA) ? `<div class="fg g4">
      <div class="f"><label>Nombre del nivel</label><input data-cav="n" value="${esc(v.n)}" ${ro}/></div>
      <div class="f"><label>Altura sobre la base (m)</label><input data-cav="z" inputmode="decimal" value="${esc(v.z)}" ${ro}/><div class="hint">0 = base: no entra en el peso sísmico</div></div>
      <div class="f"><label>γ del mortero (kN/m³)</label><input data-cax="gm" inputmode="decimal" value="${esc(X.gm)}" ${ro}/><div class="hint">Tabla B.3.2-1 (por revisar)</div></div>
      <div class="f" style="align-self:end">${esIng() && X.niv.length > 1 ? `<button type="button" class="btn sm danger" id="caDel">Eliminar este nivel</button>` : ''}</div>
    </div>` : '<div class="hint">Toque un nivel en las pestañas de carga muerta o viva para editarlo.</div>'}</div>`;
  const cuerpo = { muerta:tabMuertaCA, viva:tabVivaCA, pp:tabPPCA, res:tabResCA }[tabCA](X, v, ro);
  pane(`<div class="tabs" role="tablist">${Object.entries(TABS_CA).map(([k, t]) => `<button type="button" role="tab" data-tabca="${k}" class="${k === tabCA ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${tabCA === 'pp' || tabCA === 'res' ? cuerpo + niveles : niveles + cuerpo}`);
  activarCA(X);
}
function tabMuertaCA(X, v, ro){
  const c = v.com, C = comunCA(X, c), R = nivelCA(X, v), mod = usaModeloCA(X);
  const opt = (lst, cur) => lst.map(o => `<option value="${esc(o[0])}" ${String(cur ?? '') === String(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('');
  const inC = (k, l, o = {}) => `<div class="f"><label>${l}</label><input data-cac="${k}" inputmode="decimal" value="${esc(c[k] ?? '')}" placeholder="${esc(o.ph ?? '')}" ${ro}/>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`;
  const ac = ACABADOS_CA.find(a => a[0] === (c.acab || '')) || ACABADOS_CA[0], ci = CIELOS_CA.find(a => a[0] === (c.cielo || '')) || CIELOS_CA[0];
  return `
  <div class="card"><div class="ct">${esc(v.n)} · lo común del piso</div>
    <div class="fg g4">
      <div class="f"><label>Losa</label><select data-cac="losa" ${ro}>${opt(LOSAS_CA, c.losa)}</select></div>
      ${c.losa === 'maciza' ? inC('e', 'Espesor de la losa (m)', { ph:'0.10', h:`= ${fCA(C.losa)} kN/m²` })
        : c.losa === 'colmena' ? `<div class="f"><label>Perfil y apoyos</label><select data-cac="pfTA" ${ro}>${[['1.5s','Perfil 1.5 mm · simplemente apoyada'],['1.5c','Perfil 1.5 mm · luces continuas'],['1.2s','Perfil 1.2 mm · simplemente apoyada'],['1.2c','Perfil 1.2 mm · luces continuas']].map(([k, t]) => `<option value="${k}" ${(c.pfT || '1.5') + (c.pfAp || 's') === k ? 'selected' : ''}>${t}</option>`).join('')}</select><div class="hint">Separación de perfiles 0.89 m</div></div>${inC('tp', 'Torta de concreto (cm)', { ph:'4', h:'Ficha Colmena: 4.0 a 6.0 cm' })}`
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
    <div class="ca-figs"><figure>${svgCapasCA(X, c)}<figcaption>Corte del piso (referencia, sin escala)</figcaption></figure>
      ${C.auto != null ? `<figure class="luz">${svgLuzCA(c)}<figcaption>Luz de la losa</figcaption></figure>` : ''}</div>
    <div class="wtot">Losa + acabado + mortero + otras = <b>${fCA(C.base)} kN/m²</b> para todas las zonas · cielo raso ${fCA(C.cielo)} kN/m² en las zonas que lo tienen</div>
  </div>

  <div class="card"><div class="ct">Zonas del ${esc(v.n)} · carga muerta</div>
    <p class="hint" style="margin:0 0 6px">Los muros se escriben en metros lineales × alto × peso por m² de muro y se reparten en el área de la zona. «Piso» vacío = lo común del piso. La viva de cada zona va en la pestaña «Carga viva».</p>
    <div class="ca-wrap"><table class="t ca-z ca-zd"><colgroup><col class="d1"><col class="d2"><col class="d3"><col class="d4"><col class="d5"><col class="d6"><col class="d7">${esIng() ? '<col class="wx">' : ''}</colgroup>
      <tr><th>Zona</th><th class="n">Área m²</th><th class="n">Piso kN/m²</th><th>Cielo</th><th>Muros</th><th class="n">Otra D</th><th class="n">D kN/m²</th>${esIng() ? '<th></th>' : ''}</tr>
      ${v.zonas.map((z, i) => { const r = R.zs[i];
        return `<tr><td><input data-caz="${i}" data-k="n" value="${esc(z.n)}" ${ro}/></td>
          <td><input class="n" data-caz="${i}" data-k="A" inputmode="decimal" value="${esc(z.A)}" ${ro}/></td>
          <td><input class="n" data-caz="${i}" data-k="dl" inputmode="decimal" value="${esc(z.dl ?? '')}" placeholder="${fCA(C.base)}" ${ro}/></td>
          <td style="text-align:center"><input type="checkbox" data-caz="${i}" data-k="cie" ${z.cie ? 'checked' : ''} ${ro}/></td>
          <td><button type="button" class="btn sm ca-mb" data-camu="${i}">${(z.muros || []).length ? `${fCA(r.mu)} kN/m² ▾` : 'Agregar ▾'}</button></td>
          <td><input class="n" data-caz="${i}" data-k="dx" inputmode="decimal" value="${esc(z.dx ?? '')}" placeholder="0" ${ro}/></td>
          <td class="n"><b>${fCA(r.D)}</b></td>
          ${esIng() ? `<td><button type="button" class="btn sm" data-cazdel="${i}" aria-label="Quitar zona">✕</button></td>` : ''}</tr>
          ${S.caMu === v.id + ':' + z.id ? `<tr class="ca-mrow"><td colspan="${esIng() ? 8 : 7}">${murosHTML(z, i, r, ro)}</td></tr>` : ''}`; }).join('')}
    </table></div>
    ${esIng() ? '<button type="button" class="btn sm" id="caZAdd" style="margin-top:6px">＋ Agregar zona</button>' : ''}
  </div>

  <div class="card"><div class="ct">Elementos aparte del ${esc(v.n)}</div>
    <p class="hint" style="margin:0 0 6px">Entran en el peso sísmico. Vigas y columnas de concreto: b × h × metros × 24 kN/m³ (no van «al modelo»: el software calcula su peso propio). Tanques, equipos y similares: cantidad × peso.</p>
    ${mod && v.otros.some(o => o.t === 'conc') ? '<div class="aviso">Se está usando el peso propio del modelo (pestaña «Peso propio del modelo»): las vigas y columnas de concreto escritas aquí NO se suman, para no contarlas dos veces.</div>' : ''}
    <div class="ca-wrap"><table class="t ca-o"><colgroup><col class="o1"><col class="o2"><col class="o3"><col class="o4"><col class="o5">${esIng() ? '<col class="wx">' : ''}</colgroup>
      <tr><th>Elemento</th><th>Tipo</th><th>Medidas</th><th class="n">kN</th><th>¿Va al modelo?</th>${esIng() ? '<th></th>' : ''}</tr>
      ${v.otros.map((o, i) => `<tr${mod && o.t === 'conc' ? ' class="ca-tachar"' : ''}><td><input data-cao="${i}" data-k="n" value="${esc(o.n)}" ${ro}/></td>
        <td><select data-cao="${i}" data-k="t" ${ro}><option value="conc" ${o.t === 'conc' ? 'selected' : ''}>Concreto (b × h × ml)</option><option value="und" ${o.t !== 'conc' ? 'selected' : ''}>Cantidad × peso</option></select></td>
        <td><div class="ca-med">${o.t === 'conc'
          ? `<input data-cao="${i}" data-k="b" inputmode="decimal" value="${esc(o.b ?? '')}" placeholder="b m" ${ro}/>×<input data-cao="${i}" data-k="h" inputmode="decimal" value="${esc(o.h ?? '')}" placeholder="h m" ${ro}/>×<input data-cao="${i}" data-k="ml" inputmode="decimal" value="${esc(o.ml ?? '')}" placeholder="ml" ${ro}/>`
          : `<input data-cao="${i}" data-k="cant" inputmode="decimal" value="${esc(o.cant ?? '')}" placeholder="cant." ${ro}/>×<input data-cao="${i}" data-k="pu" inputmode="decimal" value="${esc(o.pu ?? '')}" placeholder="kN c/u" ${ro}/>`}</div></td>
        <td class="n"><b>${fCA(otroKN(o), 1)}</b></td>
        <td style="text-align:center"><input type="checkbox" data-cao="${i}" data-k="mod" ${o.mod ? 'checked' : ''} ${ro} aria-label="Va al modelo"/></td>
        ${esIng() ? `<td><button type="button" class="btn sm" data-caodel="${i}" aria-label="Quitar">✕</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="6" class="hint">Sin elementos.</td></tr>'}
    </table></div>
    ${esIng() ? `<div class="nav-btns" style="justify-content:flex-start;margin-top:6px">${mod ? '' : '<button type="button" class="btn sm" data-caoadd="conc">＋ Vigas o columnas</button>'}<button type="button" class="btn sm" data-caoadd="und">＋ Tanque, equipo u otro</button></div>` : ''}
    <div class="pan-res">
      <div><span>Área del nivel</span><b>${fCA(R.A, 1)} m²</b></div>
      <div><span>Muerta de las zonas (Σ D·A)</span><b>${fCA(R.DA, 1)} kN</b></div>
      <div><span>Elementos aparte</span><b>${fCA(R.ot, 1)} kN</b></div>
      ${mod ? `<div><span>Peso propio del modelo</span><b>${fCA(R.pp, 1)} kN</b></div>` : ''}
      <div><span>Peso sísmico W del nivel</span><b>${nCA(v.z) > 0 ? fCA(R.W, 1) + ' kN' : 'no cuenta'}</b></div>
    </div>
  </div>`;
}
function tabVivaCA(X, v, ro){
  const R = nivelCA(X, v);
  return `<div class="card"><div class="ct">Zonas del ${esc(v.n)} · carga viva</div>
    <p class="hint" style="margin:0 0 6px">Al escoger el uso se pone la viva de la Tabla B.4.2.1-1 (por revisar); se puede cambiar. Las zonas y sus áreas se crean en la pestaña «Carga muerta».</p>
    <div class="ca-wrap"><table class="t ca-z ca-zv"><colgroup><col class="v1"><col class="v2"><col class="v3"><col class="v4"><col class="v5"></colgroup>
      <tr><th>Zona</th><th class="n">Área m²</th><th>Uso</th><th class="n">L kN/m²</th><th class="n">L·A kN</th></tr>
      ${v.zonas.map((z, i) => { const r = R.zs[i];
        return `<tr><td>${esc(z.n)}</td><td class="n">${fCA(r.A, 1)}</td>
          <td><select data-caz="${i}" data-k="uso" ${ro}>${VIVAS_CA.map(u => `<option ${u[0] === z.uso ? 'selected' : ''}>${esc(u[0])}</option>`).join('')}</select></td>
          <td><input class="n ca-l" data-caz="${i}" data-k="L" inputmode="decimal" value="${esc(z.L)}" ${ro}/></td>
          <td class="n">${fCA(r.L * r.A, 1)}</td></tr>`; }).join('')}
    </table></div>
    <div class="pan-res"><div><span>Viva total del nivel</span><b>${fCA(R.LA, 1)} kN</b></div><div><span>Viva promedio</span><b>${R.A > 0 ? fCA(R.LA / R.A) : '—'} kN/m²</b></div></div>
    <div class="hint">La viva no entra en el peso sísmico W (A.4.2.1), salvo en zonas de almacenamiento (25 %), que por ahora se agregan como «Elementos aparte».</div>
  </div>`;
}
function tabPPCA(X, v, ro){
  const PP = ppNiveles(X), on = usaModeloCA(X);
  const filasNiv = X.niv.map((n, i) => ({ n, i, kN:PP.niv[i], it:PP.it[i] })).sort((a, b) => nCA(b.n.z) - nCA(a.n.z));
  return `<div class="card"><div class="ct">Peso propio de la estructura desde el modelo</div>
    <p class="hint" style="margin:0 0 8px">El modelo se sube en el Anexo C. Allá, en «C-5 Secciones asignadas al modelo», el botón «➜ Usar este peso en el Anexo A» trae aquí cada viga, columna y diagonal con su sección, longitud y peso unitario del material, repartida por nivel según la cota de sus nudos.</p>
    ${(() => { const C = S.m.anexos?.C, fa = C?.archivo;
      if(!X.pp) return `<div class="nav-btns" style="justify-content:flex-start"><button class="btn sm pri" type="button" id="caIrC">${fa ? '→ Ir al Anexo C para usar el peso del modelo' : '→ Ir al Anexo C para subir el modelo'}</button></div>`;
      const viejo = fa && fa.fecha !== X.pp.fecha;
      return `<div class="nav-btns" style="justify-content:flex-start;flex-wrap:wrap"><span class="hint">Peso tomado de <b>${esc(X.pp.nombre)}</b> · ${new Date(X.pp.fecha).toLocaleDateString('es-CO')} · ${X.pp.n} elementos</span><button class="btn sm" type="button" id="caIrC">→ Anexo C</button></div>
        ${viejo ? `<div class="aviso">El modelo del Anexo C cambió después de tomar este peso (${esc(fa.nombre)}). Vaya al Anexo C y use de nuevo «➜ Usar este peso en el Anexo A».</div>` : ''}`; })()}
    ${X.pp ? `<div class="fg g3" style="margin-top:8px">
      <div class="f"><label>Columnas y diagonales</label><select id="caColRep" ${ro}>${[['mitad','Mitad al nivel de abajo y mitad al de arriba'],['abajo','Todo al nivel de abajo (el que la sostiene)'],['arriba','Todo al nivel de arriba']].map(([k, t]) => `<option value="${k}" ${(X.colRep || 'mitad') === k ? 'selected' : ''}>${t}</option>`).join('')}</select><div class="hint">El software reparte la masa mitad y mitad</div></div>
      <div class="f" style="align-self:end"><label class="chk" style="margin:0"><input type="checkbox" id="caPPon" ${on ? 'checked' : ''} ${ro}/> Usar este peso en el peso sísmico W</label><div class="hint">Reemplaza las vigas y columnas escritas a mano</div></div>
    </div>
    ${X.pp.sinG ? `<div class="aviso">${X.pp.sinG} grupo(s) de elementos con peso 0: revise que la sección tenga área y el material peso unitario.</div>` : ''}
    ${PP.sin > 0.01 ? `<div class="aviso">${fCA(PP.sin, 1)} kN quedaron en cotas que no coinciden con ningún nivel (± 0.30 m). Revise las alturas de los niveles: se miden desde el nudo más bajo del modelo.</div>` : ''}
    <div class="ca-wrap"><table class="t">
      <tr><th>Nivel</th><th>Sección</th><th>Función</th><th class="n">Cant.</th><th class="n">Longitud m</th><th class="n">Parte</th><th class="n">kN</th></tr>
      ${filasNiv.map(f => f.it.length ? f.it.map((o, j) => `<tr><td>${j ? '' : `<b>${esc(f.n.n)}</b> <span class="hint">+${fCA(nCA(f.n.z))}</span>`}</td><td>${esc(o.s)}</td><td>${o.fn}</td><td class="n">${o.n}</td><td class="n">${fCA(o.L)}</td><td class="n">${o.parte || '—'}</td><td class="n">${fCA(o.kNp, 1)}</td></tr>`).join('')
        + `<tr class="ca-sub"><td colspan="6">Total ${esc(f.n.n)}${nCA(f.n.z) > 0 ? '' : ' (base: no cuenta)'}</td><td class="n"><b>${fCA(f.kN, 1)}</b></td></tr>` : `<tr><td><b>${esc(f.n.n)}</b></td><td colspan="6" class="hint">Sin elementos en esta cota</td></tr>`).join('')}
      ${PP.base > 0.01 ? `<tr class="ca-tachar"><td colspan="6">Base (cota 0): mitad inferior de las columnas del primer piso — no cuenta en W</td><td class="n">${fCA(PP.base, 1)}</td></tr>` : ''}
      ${PP.sinIt.map(o => `<tr class="ca-tachar"><td class="hint">sin nivel (z ${fCA(o.za)}–${fCA(o.zb)})</td><td>${esc(o.s)}</td><td>${o.fn}</td><td class="n">${o.n}</td><td class="n">${fCA(o.L)}</td><td class="n">${o.parte || '—'}</td><td class="n">${fCA(o.kNp, 1)}</td></tr>`).join('')}
    </table></div>
    <div class="hint">Las losas modeladas como áreas no se leen: su peso va en «Carga muerta» (o marque en el resumen que el modelo calcula el peso de la losa).</div>` : ''}
  </div>`;
}
function tabResCA(X, v, ro){
  const RS = resumenCA(X), mod = usaModeloCA(X);
  return `<div class="card"><div class="ct">Cargas para montar en el modelo</div>
    <label class="chk"><input type="checkbox" id="caLosaMod" ${X.losaMod ? 'checked' : ''} ${ro}/> El modelo calcula el peso propio de la losa (se descuenta de la muerta de las zonas)</label>
    <div class="ca-wrap"><table class="t">
      <tr><th>Nivel</th><th>Zona</th><th class="n">Área m²</th><th class="n">D kN/m²</th><th class="n">L kN/m²</th><th>Uso</th></tr>
      ${[...X.niv].sort((a, b) => nCA(b.z) - nCA(a.z)).map(n => n.zonas.map((z, i) => { const r = zonaCA(X, n.com, z); return `<tr><td>${i ? '' : `<b>${esc(n.n)}</b> <span class="hint">+${fCA(nCA(n.z))}</span>`}</td><td>${esc(z.n)}</td><td class="n">${fCA(r.A, 1)}</td><td class="n"><b>${fCA(r.Dmod)}</b></td><td class="n"><b>${fCA(r.L)}</b></td><td class="hint">${esc(z.uso || '')}</td></tr>`; }).join('')
        + n.otros.filter(o => o.mod).map(o => `<tr><td></td><td>${esc(o.n)}</td><td></td><td class="n" colspan="2">${fCA(otroKN(o), 1)} kN (puntual o repartida)</td><td></td></tr>`).join('')).join('')}
    </table></div>
    <div class="hint">D sin el peso propio de vigas y columnas (lo calcula el software)${X.losaMod ? ' ni el de la losa' : ''}. Los muros ya están repartidos en el área de cada zona.</div>
  </div>
  ${X.niv.some(n => ['colmena','placa','deck'].includes(n.com.losa)) ? `<div class="card"><div class="ct">Revisión de las losas</div>${X.niv.map(n => losaRevHTML(X, n) ? `<div class="ca-rev"><b>${esc(n.n)}</b>${losaRevHTML(X, n)}</div>` : '').join('')}</div>` : ''}
  <div class="card"><div class="ct">Peso sísmico por nivel (para la FHE)</div>
    <div class="ca-wrap"><table class="t">
      <tr><th>Nivel</th><th class="n">h (m)</th><th class="n">Muerta zonas</th><th class="n">Aparte</th>${mod ? '<th class="n">Peso propio modelo</th>' : ''}<th class="n">W (kN)</th><th class="n">W·h</th><th class="n">Cvx (k = 1)</th></tr>
      ${RS.filas.map(f => `<tr><td>${esc(f.v.n)}</td><td class="n">${fCA(nCA(f.v.z))}</td><td class="n">${fCA(f.r.DA, 1)}</td><td class="n">${fCA(f.r.ot, 1)}</td>${mod ? `<td class="n">${fCA(f.r.pp, 1)}</td>` : ''}<td class="n"><b>${fCA(f.r.W, 1)}</b></td><td class="n">${fCA(f.r.W * nCA(f.v.z), 0)}</td><td class="n">${fCA(f.cvx, 3)}</td></tr>`).join('')}
      ${RS.base.map(v2 => `<tr><td class="hint">${esc(v2.n)} (base)</td><td></td><td colspan="${mod ? 6 : 5}" class="hint">no cuenta</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td></td><td></td><td></td>${mod ? '<td></td>' : ''}<td class="n"><b>${fCA(RS.W, 1)}</b></td><td class="n">${fCA(RS.sWh, 0)}</td><td></td></tr>
    </table></div>
    <div class="hint">Muros completos al nivel que los sostiene. ${mod ? `Peso propio del modelo con columnas «${{ mitad:'mitad y mitad', abajo:'al nivel de abajo', arriba:'al nivel de arriba' }[X.colRep || 'mitad']}». ` : 'Sin modelo: vigas y columnas de «Elementos aparte». '}Cvx con k = 1 de referencia; el paso del sismo lo recalcula con el periodo.</div>
  </div>`;
}
// Peso propio por nivel desde el modelo del Anexo C (29-dic, pedido de Amo: el modelo se sube SOLO en el Anexo C,
// y desde allá se manda el peso al Anexo A, como el peso propio del metálico va al Anexo B)
function pesoModeloACA(t, C){
  const X = datosCA(), P = ppDeTexto(t); if(P.error) return toast(P.error, 6000);
  X.pp = { nombre:C.archivo.nombre, fecha:C.archivo.fecha, kb:C.archivo.kb, n:P.n, sinG:P.sinG, g:P.g }; X.ppOn = true;
  guardarMemoria(); return X;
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
  const pinta = k => $$('.ca-figs .cp').forEach(e => e.classList.toggle('on', !!k && e.dataset.cp === k));
  $$('[data-cac]').forEach(el => { const k = CP_DE[el.dataset.cac]; el.addEventListener('focus', () => pinta(k)); el.addEventListener('mouseenter', () => pinta(k)); el.addEventListener('blur', () => pinta(null)); });
  $$('.ca-figs .cp').forEach(e => { e.onmouseenter = () => pinta(e.dataset.cp); e.onmouseleave = () => pinta(null); });
  if(!esIng()) return;
  const v = X.niv[X.act], g = () => { guardarMemoria(); };
  const ent = (el, fn) => { el.oninput = () => { fn(el.value); g(); clearTimeout(activarCA.t); activarCA.t = setTimeout(redibujarCA, 500); }; };
  const on = (q, f, ev = 'onclick') => { const el = $(q); if(el) el[ev] = f; };
  $$('[data-tabca]').forEach(b => b.onclick = () => { tabCA = b.dataset.tabca; paneConcretoCA(); });
  on('#caIrC', () => renderWS('C'));
  on('#caColRep', e => { X.colRep = e.target.value; g(); paneConcretoCA(); }, 'onchange');
  on('#caPPon', e => { X.ppOn = e.target.checked; g(); paneConcretoCA(); }, 'onchange');
  $$('[data-canv]').forEach(b => b.onclick = () => { X.act = +b.dataset.canv; S.caMu = null; g(); paneConcretoCA(); });
  on('#caAdd', () => { const zmax = Math.max(0, ...X.niv.map(n => nCA(n.z))); X.niv.push(nivelNuevoCA(nomNivelCA(X), +(zmax + 3).toFixed(2))); X.act = X.niv.length - 1; g(); paneConcretoCA(); });
  on('#caCopy', () => { const c = JSON.parse(JSON.stringify(v)), zmax = Math.max(0, ...X.niv.map(n => nCA(n.z)));
    c.id = idCA(); c.zonas.forEach(z => z.id = idCA()); c.otros.forEach(o => o.id = idCA()); c.n = nomNivelCA(X); c.z = +(zmax + 3).toFixed(2);
    X.niv.push(c); X.act = X.niv.length - 1; g(); paneConcretoCA(); toast('Nivel copiado: revise su nombre y altura.'); });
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
  on('#caZAdd', () => { v.zonas.push({ id:idCA(), n:'Zona ' + (v.zonas.length + 1), uso:VIVAS_CA[0][0], L:1.8, A:'', dl:'', cie:true, muros:[], dx:'' }); g(); paneConcretoCA(); });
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
  on('#caLosaMod', e => { X.losaMod = e.target.checked; g(); paneConcretoCA(); }, 'onchange');
}

// ═══ Impresión del Anexo A del pórtico de concreto (30-dic): mismo orden de las pestañas ═══
// A-1 método · A-2 carga muerta por nivel (lo común, corte, zonas, muros, elementos aparte) · A-3 carga viva · A-4 peso propio del modelo
// A-5 cargas para el modelo · A-6 revisión de las losas con las tablas del fabricante · A-7 peso sísmico por nivel
async function imprimirCA(){
  const X = datosCA(); if(!X.niv.length) return toast('No hay niveles para imprimir.');
  $('#print-area').innerHTML = anexoCAPrintHTML(X);
  await document.fonts.ready; imprimirConMargen(`${S.m.consecutivo}_ANEXO_A`);
}
function anexoCAPrintHTML(X){
  const m = S.m, f = m.ficha, c = S.cfg, L = 'A', mod = usaModeloCA(X), RS = resumenCA(X);
  const fecha = f.fecha ? new Date(f.fecha + 'T12:00').toLocaleDateString('es-CO', { month:'long', year:'numeric' }) : '';
  const tb = (cab, filas, tot) => `<table class="ax-tb"><thead><tr>${cab.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${filas.map(r => `<tr>${r.map((x, i) => `<td class="${i ? 'c' : ''}">${x}</td>`).join('')}</tr>`).join('')}${tot ? `<tr class="tot">${tot.map((x, i) => `<td class="${i ? 'c' : ''}">${x}</td>`).join('')}</tr>` : ''}</tbody></table>`;
  const niv = [...X.niv].sort((a, b) => nCA(b.z) - nCA(a.z));
  const nomL = (lst, k) => (lst.find(o => o[0] === (k || '')) || lst[0])[1];
  let n = 0, h = '';
  // A-1
  h += `<section><div class="ax-hd"><div class="ax-t">ANEXO ${L} - AVALÚO DE CARGAS</div><div class="ax-n">NSR-10 Título B (B.3 y B.4)</div><div class="ax-n2">Pórtico de concreto reforzado · cargas por nivel</div>
      <table class="ax-id"><tr><td><b>Proyecto:</b></td><td>${esc(f.proyecto || m.titulo || '')}</td><td><b>Ingeniero:</b></td><td>${esc((c.nombre_firma || '').replace(/^ING\.\s*/, ''))}</td></tr>
      <tr><td><b>Proyecto No.:</b></td><td>${esc(m.consecutivo)}</td><td><b>Fecha:</b></td><td>${esc(fecha)}</td></tr></table></div>
    <h3>${L}-${++n} Método</h3>
    <p>Las cargas se evalúan por nivel. Cada nivel tiene un piso común (losa, acabado, mortero de nivelación, otras cargas y cielo raso) y se divide en zonas con su propia carga viva según el uso (Tabla B.4.2.1-1). La carga muerta de cada zona es la del piso común, más el cielo raso si lo tiene, más los muros que soporta (metros lineales × alto × peso por metro cuadrado de muro, repartidos en el área de la zona) y otras cargas muertas propias. Para el peso sísmico los muros se toman completos en el nivel que los sostiene; el nivel de la base no entra en el peso sísmico.</p>
    ${tb(['Dato', 'Valor'], [['Peso unitario del concreto', `${fCA(G_CONC, 1)} kN/m³`], ['Peso unitario del mortero', `${fCA(nCA(X.gm || 22), 1)} kN/m³`], ['Niveles', `${X.niv.length} (${RS.filas.length} con peso sísmico)`]])}</section>`;
  // A-2 muerta
  h += `<section class="ax-cont"><h3>${L}-${++n} Carga muerta por nivel</h3>`;
  const nM = n;
  niv.forEach((v, k) => { const cc = v.com, C = comunCA(X, cc), R = nivelCA(X, v, RS.PP);
    const filasCom = [[`Losa: ${esc(C.losaN)}${cc.losa === 'maciza' ? ` de ${fCA(nCA(cc.e) * 1000, 0)} mm` : cc.losa === 'deck' ? ` h ${esc(cc.hd || 100)} mm` : ''}`, fCA(C.losa)],
      [`Acabado: ${esc(cc.acab === 'propia' ? 'baldosa propia' : nomL(ACABADOS_CA, cc.acab))}`, fCA(C.acab)]];
    if(C.mort) filasCom.push([`Mortero de nivelación ${esc(cc.mort)} mm`, fCA(C.mort)]);
    if(C.otras) filasCom.push(['Otras cargas muertas', fCA(C.otras)]);
    h += `<div class="ax-cont"><h4>${L}-${nM}.${k + 1} ${esc(v.n)} — cota +${fCA(nCA(v.z))} m${nCA(v.z) > 0 ? '' : ' (base)'}</h4>
      <div class="ax-mapas" style="grid-template-columns:1fr 1.2fr;align-items:start"><div>${tb(['Piso común', 'kN/m²'], filasCom, ['Total del piso común', `<b>${fCA(C.base)}</b>`])}
        <p>Cielo raso: ${esc(nomL(CIELOS_CA, cc.cielo))} = ${fCA(C.cielo)} kN/m² (solo en las zonas que lo tienen).</p></div>
        <figure>${svgCapasCA(X, cc)}<figcaption>Corte del piso (referencia, sin escala)</figcaption></figure></div>
      ${tb(['Zona', 'Área [m²]', 'Piso [kN/m²]', 'Cielo raso', 'Muros [kN/m²]', 'Otra D [kN/m²]', 'D [kN/m²]', 'D·A [kN]'], v.zonas.map((z, i) => { const r = R.zs[i];
        return [esc(z.n), fCA(r.A, 1), fCA(r.base) + (z.dl !== '' && z.dl != null ? ' *' : ''), r.ci ? fCA(r.ci) : '—', r.mu ? fCA(r.mu) : '—', r.dx ? fCA(r.dx) : '—', `<b>${fCA(r.D)}</b>`, fCA(r.D * r.A, 1)]; }),
        ['Total', fCA(R.A, 1), '', '', '', '', '', `<b>${fCA(R.DA, 1)}</b>`])}
      ${v.zonas.some(z => z.dl !== '' && z.dl != null) ? '<p class="ax-nota">* Zona con su propio piso (no usa el piso común).</p>' : ''}
      ${v.zonas.filter(z => (z.muros || []).length).map(z => { const r = zonaCA(X, cc, z);
        return `<p><b>Muros de ${esc(z.n)}</b>: ${fCA(r.kNm, 1)} kN ÷ ${fCA(r.A, 1)} m² = ${fCA(r.mu)} kN/m²</p>${tb(['Metros lineales', 'Alto [m]', 'Peso por m² de muro [kN/m²]', 'kN'], z.muros.map(mu => [fCA(nCA(mu.ml)), fCA(nCA(mu.h)), fCA(nCA(mu.w)), fCA(nCA(mu.ml) * nCA(mu.h) * nCA(mu.w), 1)]))}`; }).join('')}
      ${v.otros.length ? `<p><b>Elementos aparte</b>${mod && v.otros.some(o => o.t === 'conc') ? ' (las vigas y columnas de concreto no se suman: el peso propio sale del modelo)' : ''}</p>
        ${tb(['Elemento', 'Medidas', 'kN', '¿Va al modelo?'], v.otros.map(o => [esc(o.n) + (mod && o.t === 'conc' ? ' (no se suma)' : ''), o.t === 'conc' ? `${fCA(nCA(o.b))} × ${fCA(nCA(o.h))} × ${fCA(nCA(o.ml))} m × ${fCA(G_CONC, 0)} kN/m³` : `${fCA(nCA(o.cant), 0)} × ${fCA(nCA(o.pu))} kN`, fCA(otroKN(o), 1), o.mod ? 'Sí' : 'No']))}` : ''}</div>`; });
  h += '</section>';
  // A-3 viva
  h += `<section class="ax-cont"><h3>${L}-${++n} Carga viva</h3><p>Carga viva por zona según el uso (NSR-10 Tabla B.4.2.1-1); en cubiertas, la viva de cubierta Lr.</p>
    ${tb(['Nivel', 'Zona', 'Uso', 'Área [m²]', 'L [kN/m²]'], niv.flatMap(v => v.zonas.map((z, i) => [i ? '' : `<b>${esc(v.n)}</b>`, esc(z.n), esc(z.uso || ''), fCA(nCA(z.A), 1), `<b>${fCA(nCA(z.L))}</b>`])))}</section>`;
  // A-4 peso propio del modelo
  if(mod){ const PP = RS.PP;
    h += `<section class="ax-cont"><h3>${L}-${++n} Peso propio de vigas y columnas (modelo)</h3>
      <p>El peso propio de los elementos tipo pórtico se toma del modelo estructural (área de la sección × longitud × peso unitario del material). Las vigas se asignan a su nivel; las columnas ${{ mitad:'se reparten mitad al nivel de abajo y mitad al de arriba', abajo:'se asignan al nivel de abajo', arriba:'se asignan al nivel de arriba' }[X.colRep || 'mitad']}.</p>
      ${tb(['Nivel', 'Sección', 'Función', 'Elementos', 'Longitud [m]', 'kN'], niv.flatMap(v => { const i = X.niv.indexOf(v), it = PP.it[i] || []; return it.map((o, j) => [j ? '' : `<b>${esc(v.n)}</b>`, esc(o.s), esc(o.fn + (o.parte ? ` (${o.parte})` : '')), o.n, fCA(o.L, 2), fCA(o.kNp, 1)]); }),
        ['Total por niveles', '', '', '', '', `<b>${fCA(PP.niv.reduce((s, x) => s + x, 0), 1)}</b>`])}
      ${PP.base ? `<p>A la base (no cuenta en el peso sísmico): ${fCA(PP.base, 1)} kN.</p>` : ''}${PP.sin ? `<p class="ax-nota">Sin nivel cercano: ${fCA(PP.sin, 1)} kN (revise las cotas de los niveles).</p>` : ''}</section>`; }
  // A-5 cargas para el modelo
  h += `<section class="ax-cont"><h3>${L}-${++n} Cargas para el modelo</h3>
    <p>Carga muerta y viva por área que se asigna en el modelo a cada zona. La muerta no incluye el peso propio de vigas y columnas (lo calcula el ${esc(swNom())})${X.losaMod ? ' ni el de la losa' : ''}; los muros ya están repartidos en el área de cada zona.</p>
    ${tb(['Nivel', 'Zona', 'Área [m²]', 'D [kN/m²]', 'L [kN/m²]', 'Uso'], niv.flatMap(v => [...v.zonas.map((z, i) => { const r = zonaCA(X, v.com, z); return [i ? '' : `<b>${esc(v.n)}</b> +${fCA(nCA(v.z))}`, esc(z.n), fCA(r.A, 1), `<b>${fCA(r.Dmod)}</b>`, `<b>${fCA(r.L)}</b>`, esc(z.uso || '')]; }),
      ...v.otros.filter(o => o.mod).map(o => ['', esc(o.n), '', `${fCA(otroKN(o), 1)} kN`, '', 'puntual o repartida'])]))}</section>`;
  // A-6 revisión de losas
  const conRev = niv.filter(v => nCA(v.z) > 0 && ['colmena', 'placa', 'deck'].includes(v.com.losa));
  if(conRev.length) h += `<section class="ax-cont"><h3>${L}-${++n} Revisión de las losas con la tabla del fabricante</h3>
    ${conRev.map(v => `<h4>${esc(v.n)}</h4>${losaRevHTML(X, v).replace(/<h4 class="sub"[^>]*>/, '<p><b>').replace('</h4>', '</b></p>').replace(/<table class="t">/g, '<table class="ax-tb">')
      .replace(/<span class="pill ok">Cumple<\/span>/g, 'Cumple').replace(/<span class="pill no">([^<]*)<\/span>/g, '<b>$1</b>').replace(/<div class="aviso">([\s\S]*?)<\/div>/g, '<p class="ax-nota">$1</p>').replace(/<div class="hint">([\s\S]*?)<\/div>/g, '<p>$1</p>')}`).join('')}</section>`;
  // A-7 peso sísmico
  h += `<section class="ax-cont"><h3>${L}-${++n} Peso sísmico por nivel</h3>
    <p>W de cada nivel = Σ (D de la zona × área) + elementos aparte${mod ? ' + peso propio de vigas y columnas del modelo' : ''}. Cvx con k = 1 solo como referencia: el Anexo B lo recalcula con el periodo de la estructura.</p>
    ${tb(['Nivel', 'h [m]', 'Muerta zonas [kN]', 'Aparte [kN]', ...(mod ? ['Peso propio [kN]'] : []), 'W [kN]', 'W·h [kN·m]', 'Cvx (k = 1)'],
      RS.filas.map(fl => [esc(fl.v.n), fCA(nCA(fl.v.z)), fCA(fl.r.DA, 1), fCA(fl.r.ot, 1), ...(mod ? [fCA(fl.r.pp, 1)] : []), `<b>${fCA(fl.r.W, 1)}</b>`, fCA(fl.r.W * nCA(fl.v.z), 0), fCA(fl.cvx, 3)]),
      ['Total', '', '', '', ...(mod ? [''] : []), `<b>${fCA(RS.W, 1)}</b>`, fCA(RS.sWh, 0), ''])}
    <div class="ax-box">Peso sísmico total W = ${fCA(RS.W, 1)} kN</div></section>`;
  return `<div class="ax">${h}</div>`;
}
