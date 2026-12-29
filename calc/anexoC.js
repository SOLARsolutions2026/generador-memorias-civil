/* ═══ Anexo C — Modelo SAP2000: lectura del archivo de texto .$2k (cálculo puro, sin pantalla) ═══
   El archivo .$2k (Archivo → Exportar → SAP2000 .s2k Text File) trae todas las tablas del modelo:
     TABLE:  "JOINT COORDINATES"
        Joint=1   CoordSys=GLOBAL   ...   GlobalX=8   GlobalY=0   GlobalZ=7.53
   Las líneas que terminan en " _" continúan en la siguiente. */
(function(root){
'use strict';
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const r3 = v => Math.round(v * 1000) / 1000;

// ─── 1. Lectura del texto: { "NOMBRE DE TABLA": [ {campo:valor} ] } ───
function leer(texto){
  const lineas = String(texto).replace(/\r/g, '').split('\n');
  const tablas = {}; let actual = null, buf = '';
  const fila = s => {
    const o = {}; let i = 0;
    while(i < s.length){
      while(s[i] === ' ' || s[i] === '\t') i++;
      const eq = s.indexOf('=', i); if(eq < 0) break;
      const k = s.slice(i, eq).trim(); i = eq + 1; let v = '';
      if(s[i] === '"'){                      // valor entre comillas (puede tener espacios y hasta comillas internas)
        let j = i + 1;
        // "" = comilla interna (se salta en pareja; antes 'SEC 4""X2"" CAL14' se cortaba en 'SEC 4"X2"')
        while(j < s.length){
          if(s[j] === '"'){ if(s[j+1] === '"'){ j += 2; continue; } if(j + 1 >= s.length || s[j+1] === ' ' || s[j+1] === '\t') break; }
          j++;
        }
        v = s.slice(i + 1, j).replace(/""/g, '"'); i = j + 1;   // SAP escribe la comilla interna doble: 3/8"" → 3/8"
      } else { let j = i; while(j < s.length && s[j] !== ' ' && s[j] !== '\t') j++; v = s.slice(i, j); i = j; }
      if(k) o[k] = v;
    }
    return o;
  };
  for(const l0 of lineas){
    let l = l0;
    if(/\s_\s*$/.test(l)){ buf += l.replace(/\s_\s*$/, ' '); continue; }
    l = buf + l; buf = '';
    const t = l.trim();
    if(!t) continue;
    const m = t.match(/^TABLE:\s+"?([^"]+)"?/i);
    if(m){ actual = m[1].trim().toUpperCase(); tablas[actual] = tablas[actual] || []; continue; }
    if(/^END TABLE DATA/i.test(t)){ actual = null; continue; }
    if(actual && t.includes('=')) tablas[actual].push(fila(t));
  }
  return tablas;
}

// Lista compacta de identificadores: 1,2,3,7,8 → "1–3, 7–8"
function rangos(ids){
  const nums = ids.filter(x => /^\d+$/.test(x)).map(Number).sort((a,b) => a - b), otros = ids.filter(x => !/^\d+$/.test(x));
  const out = []; let a = null, b = null;
  for(const n of [...new Set(nums)]){ if(a === null){ a = b = n; } else if(n === b + 1) b = n; else { out.push(a === b ? `${a}` : `${a}–${b}`); a = b = n; } }
  if(a !== null) out.push(a === b ? `${a}` : `${a}–${b}`);
  return [...out, ...otros].join(', ');
}

// Categoría de un patrón de carga: D muerta, L viva, W viento, E sismo
function categoria(n, tipo){
  const s = String(n).toUpperCase();
  if(/^IMP|IMPACT|CHOQUE|NOCIONAL|NOTIONAL/.test(s)) return 'N';     // impacto de vehículos u otras especiales: sin tipo esperado
  if(/WIND|VIENTO/.test(s) || /^W\d*$/.test(s)) return 'W';
  if(/LIVE|VIVA/.test(s) || /^L[RV]?\d*$/.test(s)) return 'L';
  if(/^(QUAKE|SEISMIC)$/i.test(tipo) || /SISMO|QUAKE|^[FTSE][XY]\b/.test(s)) return 'E';
  if(/^(LIVE|ROOF LIVE)$/i.test(tipo)) return 'L';
  if(/^WIND$/i.test(tipo)) return 'W';
  return 'D';
}
const TIPO_ESPERADO = { L:/^(live|roof live|reducible live)$/i, W:/^wind$/i, E:/^quake$/i, D:/^(dead|super dead)$/i };
const NOM_CAT = { D:'muerta', L:'viva', W:'viento', E:'sismo', N:'impacto u otra especial' };

// ─── 2. Resumen del modelo (lo que se guarda en la memoria) ───
function analizar(texto){
  const T = leer(texto), tb = n => T[n] || [];
  const pc = tb('PROGRAM CONTROL')[0] || {};
  const unidades = pc.CurrUnits || '', okUnid = /^\s*kn\s*,\s*m\b/i.test(unidades);
  if(!Object.keys(T).length || !tb('JOINT COORDINATES').length) return { ok:false, error:'El archivo no parece ser un modelo en texto (.s2k / .$2k): no tiene la tabla de coordenadas de nudos.' };

  // Materiales: se unen las tablas 01, 02 y 03
  const mb = Object.fromEntries(tb('MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES').map(r => [r.Material, r]));
  const ms = Object.fromEntries(tb('MATERIAL PROPERTIES 03A - STEEL DATA').map(r => [r.Material, r]));
  const mc = Object.fromEntries(tb('MATERIAL PROPERTIES 03B - CONCRETE DATA').map(r => [r.Material, r]));
  const mr = Object.fromEntries(tb('MATERIAL PROPERTIES 03E - REBAR DATA').map(r => [r.Material, r]));
  const nombresMat = [...new Set([...tb('MATERIAL PROPERTIES 01 - GENERAL').map(r => r.Material), ...Object.keys(mb)])];
  const tipoMat = Object.fromEntries(tb('MATERIAL PROPERTIES 01 - GENERAL').map(r => [r.Material, r.Type]));
  const materiales = nombresMat.map(n => { const b = mb[n] || {}, s = ms[n] || mr[n] || {}, c = mc[n] || {};
    return { n, tipo: tipoMat[n] || '', gamma: num(b.UnitWeight), E: num(b.E1) / 1000, nu: b.U12 != null && b.U12 !== '' ? num(b.U12) : null,
      Fy: s.Fy ? num(s.Fy) / 1000 : null, Fu: s.Fu ? num(s.Fu) / 1000 : null, fc: c.Fc ? num(c.Fc) / 1000 : null }; });  // kN/m² → MPa

  const patrones = tb('LOAD PATTERN DEFINITIONS').map(r => ({ n:r.LoadPat, tipo:r.DesignType || '', swm:num(r.SelfWtMult), auto:r.AutoLoad || '', cat:categoria(r.LoadPat, r.DesignType) }));
  const catDe = Object.fromEntries(patrones.map(p => [p.n, p.cat]));

  // Nudos y apoyos
  const J = {}; for(const r of tb('JOINT COORDINATES')) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const xs = Object.values(J);
  const ext = k => [Math.min(...xs.map(p => p[k])), Math.max(...xs.map(p => p[k]))];
  const tipoApoyo = r => { const u = ['U1','U2','U3'].every(k => r[k] === 'Yes'), g = ['R1','R2','R3'].every(k => r[k] === 'Yes'), g0 = ['R1','R2','R3'].every(k => r[k] !== 'Yes');
    return u && g ? 'Empotrado' : u && g0 ? 'Articulado' : ['U1','U2','U3','R1','R2','R3'].filter(k => r[k] === 'Yes').join(', ') || 'Libre'; };
  const apoyos = tb('JOINT RESTRAINT ASSIGNMENTS').map(r => ({ j:r.Joint, x:J[r.Joint]?.[0], y:J[r.Joint]?.[1], z:J[r.Joint]?.[2], tipo:tipoApoyo(r) }))
    .filter(a => a.tipo !== 'Libre');

  // Elementos: longitud, sección y peso
  const con = {}; for(const r of tb('CONNECTIVITY - FRAME')){
    const a = J[r.JointI], b = J[r.JointJ];
    con[r.Frame] = r.Length ? num(r.Length) : a && b ? Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) : 0; }
  const props = Object.fromEntries(tb('FRAME SECTION PROPERTIES 01 - GENERAL').map(r => [r.SectionName, r]));
  const gam = Object.fromEntries(materiales.map(m => [m.n, m.gamma]));
  const sec = {};
  for(const r of tb('FRAME SECTION ASSIGNMENTS')){
    const s = r.AnalSect || r.DesignSect || '?', p = props[s] || {}, mat = r.MatProp && r.MatProp !== 'Default' ? r.MatProp : p.Material || '';
    const o = sec[s] = sec[s] || { s, tipo:r.SectionType || p.Shape || '', mat, n:0, L:0, area:num(p.Area), gamma:gam[mat] || 0, ids:[] };
    o.n++; o.L += con[r.Frame] || 0; o.ids.push(r.Frame);
  }
  const secciones = Object.values(sec).map(o => ({ s:o.s, tipo:o.tipo, mat:o.mat, n:o.n, L:r3(o.L), area:o.area, gamma:o.gamma,
    kN: r3(o.area * o.L * o.gamma), riel: /rail|riel|rial/i.test(o.s), sinLong: !Object.keys(con).length }))
    .sort((a,b) => b.kN - a.kN || a.s.localeCompare(b.s));

  // Cargas agrupadas por patrón, sistema, dirección y valor
  const agrupar = (filas, clave, val) => { const g = {};
    for(const r of filas){ const k = clave(r); const o = g[k] = g[k] || { ...val(r), ids:[] }; o.ids.push(r.Frame ?? r.Joint); }
    return Object.values(g).map(o => ({ ...o, n:o.ids.length, ids:rangos(o.ids.map(String)) })); };
  const dist = agrupar(tb('FRAME LOADS - DISTRIBUTED'), r => [r.LoadPat, r.CoordSys, r.Type, r.Dir, r.FOverLA, r.FOverLB].join('|'),
    r => ({ pat:r.LoadPat, cat:catDe[r.LoadPat] || categoria(r.LoadPat, ''), sis:r.CoordSys, tipo:r.Type || 'Force', dir:r.Dir, a:num(r.FOverLA), b:num(r.FOverLB) }))
    .sort((x,y) => x.pat.localeCompare(y.pat) || Math.abs(y.a) - Math.abs(x.a));
  const punt = agrupar(tb('FRAME LOADS - POINT'), r => [r.LoadPat, r.CoordSys, r.Type, r.Dir, r.Force ?? r.Moment, r.RelDist].join('|'),
    r => ({ pat:r.LoadPat, cat:catDe[r.LoadPat] || categoria(r.LoadPat, ''), sis:r.CoordSys, tipo:r.Type || 'Force', dir:r.Dir, P:num(r.Force ?? r.Moment), rel:num(r.RelDist) }));
  const jl = {}; for(const r of tb('JOINT LOADS - FORCE')){
    const o = jl[r.LoadPat] = jl[r.LoadPat] || { pat:r.LoadPat, cat:catDe[r.LoadPat] || categoria(r.LoadPat, ''), F1:0, F2:0, F3:0, M1:0, M2:0, M3:0, ids:[] };
    for(const k of ['F1','F2','F3','M1','M2','M3']) o[k] += num(r[k]); o.ids.push(r.Joint); }
  const nudosF = Object.values(jl).map(o => ({ ...o, F1:r3(o.F1), F2:r3(o.F2), F3:r3(o.F3), M1:r3(o.M1), M2:r3(o.M2), M3:r3(o.M3), n:o.ids.length, ids:rangos(o.ids.map(String)) }));

  // Combinaciones definidas en el modelo (para compararlas con el paso de Combinaciones)
  const cb = {}; let ult = '';
  for(const r of tb('COMBINATION DEFINITIONS')){ const n = r.ComboName || ult; ult = n; if(!n) continue;
    const o = cb[n] = cb[n] || { n, tipo:r.ComboType || '', casos:{} };
    if(r.CaseName) o.casos[r.CaseName] = r3((o.casos[r.CaseName] || 0) + num(r.ScaleSF ?? r.ScaleFactor)); }
  const combos = Object.values(cb);
  const dsp = desplazamientos(texto), fz = fuerzasDe(T, null), rc = reaccionesDe(T);

  return { ok:true, lector:2, ver:pc.Version || '', prog:pc.ProgramName || 'SAP2000', unidades, okUnid, materiales, patrones,
    nudos:{ n:xs.length, x:ext(0), y:ext(1), z:ext(2), apoyos }, frames:tb('FRAME SECTION ASSIGNMENTS').length, secciones, dist, punt, nudosF, combos, desp:{ casos:dsp.casos, n:dsp.n }, fuerzas:fz, reac:{ n:rc.n, nudos:rc.nudos, casos:rc.casos, res:rc.res, serv:rc.serv }, diseno:disenoDe(T),
    tablas:Object.keys(T) };
}

// ─── 3. Tablas completas (solo para imprimir si se pide) ───
function completas(texto){
  const T = leer(texto), tb = n => T[n] || [];
  const J = {}; for(const r of tb('JOINT COORDINATES')) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const con = {}; for(const r of tb('CONNECTIVITY - FRAME')){ const a = J[r.JointI], b = J[r.JointJ]; con[r.Frame] = [r.JointI, r.JointJ, r.Length ? num(r.Length) : a && b ? Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) : null]; }
  return {
    nudos: Object.entries(J).map(([j, p]) => [j, ...p]),
    secciones: tb('FRAME SECTION ASSIGNMENTS').map(r => [r.Frame, ...(con[r.Frame] || ['', '', null]), r.SectionType || '', r.AnalSect || '']),
    dist: tb('FRAME LOADS - DISTRIBUTED').map(r => [r.Frame, r.LoadPat, r.CoordSys, r.Type || 'Force', r.Dir, num(r.FOverLA), num(r.FOverLB)]),
    punt: tb('FRAME LOADS - POINT').map(r => [r.Frame, r.LoadPat, r.CoordSys, r.Type || 'Force', r.Dir, num(r.RelDist), num(r.Force ?? r.Moment)]),
    jl: tb('JOINT LOADS - FORCE').map(r => [r.Joint, r.LoadPat, num(r.F1), num(r.F2), num(r.F3), num(r.M1), num(r.M2), num(r.M3)]),
  };
}

// ─── Desplazamientos de nudos (resultados del análisis) ───
// Del archivo exportado con la tabla «JOINT DISPLACEMENTS», o de la tabla copiada desde SAP (columnas separadas por tabulador).
function desplazamientos(texto){
  const out = {}, put = (j, c, u1, u2, u3) => {
    if(j == null || !c) return; const k = `${String(j).trim()}|${String(c).trim()}`, o = out[k];
    const v = { U1:num(u1), U2:num(u2), U3:num(u3) };
    if(!o) out[k] = v; else for(const q of ['U1','U2','U3']) if(Math.abs(v[q]) > Math.abs(o[q])) o[q] = v[q];   // Max/Min: el mayor en valor absoluto
  };
  const T = leer(texto), nomT = Object.keys(T).filter(n => /JOINT DISPLACEMENTS/.test(n) && !/ABSOLUTE|GENERALIZED/.test(n));
  const filas = nomT.flatMap(n => T[n]);
  for(const r of filas) put(r.Joint, r.OutputCase, r.U1, r.U2, r.U3);
  if(!filas.length){   // tabla pegada
    const ls = String(texto).replace(/\r/g, '').split('\n').map(l => l.split('\t').map(x => x.trim()));
    const hi = ls.findIndex(l => l.includes('Joint') && l.includes('U1')); if(hi >= 0){
      const H = ls[hi], ix = n => H.indexOf(n);
      for(const l of ls.slice(hi + 1)) if(l[ix('Joint')] && !/^text$/i.test(l[ix('Joint')]) && l[ix('U1')] !== '' && isFinite(num(l[ix('U1')])) && !/^m$/i.test(l[ix('U1')]))
        put(l[ix('Joint')], l[ix('OutputCase')], l[ix('U1')], l[ix('U2')], l[ix('U3')]);
    }
  }
  const casos = [...new Set(Object.keys(out).map(k => k.split('|')[1]))];
  return { mapa:out, casos, n:Object.keys(out).length, tablas:Object.keys(T), conResultados:Object.keys(T).filter(n => /DISPLACEMENT|REACTION|FORCES|MODAL|RESULT/.test(n)) };
}

/* Derivas de varios pisos (29-dic, pórtico de concreto; NSR-10 A.6.3.1): para cada piso y cada nudo del nivel de arriba se busca
   el nudo de la misma planta (x, y a 2 cm) en el nivel de abajo; Δ = √((U1a − U1b)² + (U2a − U2b)²) y deriva = Δ / hpi.
   En la base, si no hay nudo debajo, se toma desplazamiento 0 (apoyo). niveles = [{ n, z }] con z sobre la base (del avalúo);
   sin niveles se toman las cotas con 3 o más nudos separadas 2 m o más. Las cotas del modelo se miden desde el nudo más bajo. */
function derivasPisos(texto, niveles, casos){
  const T = leer(texto), D = desplazamientos(texto), J = {};
  for(const r of T['JOINT COORDINATES'] || []) J[String(r.Joint).trim()] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const ids = Object.keys(J); if(!ids.length) return { error:'El archivo no trae la tabla «JOINT COORDINATES».' };
  if(!D.n) return { error:'El archivo no trae desplazamientos. Al exportar marca Analysis Results → Joint Output → Displacements con las envolventes de sismo.' };
  const z0 = Math.min(...ids.map(j => J[j][2])), tol = 0.10;
  let niv = (niveles || []).filter(v => num(v.z) > 0).map(v => ({ n:v.n, z:num(v.z) })).sort((a, b) => a.z - b.z);
  if(!niv.length){ const cnt = {}; ids.forEach(j => { const z = Math.round((J[j][2] - z0) * 100) / 100; if(z > tol) cnt[z] = (cnt[z] || 0) + 1; });
    // solo cotas con 3 o más nudos y a 2 m o más de la anterior (las cubiertas inclinadas dan muchas cotas muy juntas)
    let ult = 0; niv = Object.keys(cnt).filter(z => cnt[z] >= 3).map(Number).sort((a, b) => a - b).filter(z => { if(z - ult < 2) return false; ult = z; return true; })
      .map((z, i) => ({ n:`Nivel ${i + 2}`, z })); }
  if(!niv.length) return { error:'No se encontraron niveles con nudos.' };
  const cotas = [{ n:'Base', z:0 }, ...niv];
  const nivDe = j => { const z = J[j][2] - z0; return cotas.findIndex(c => Math.abs(c.z - z) <= tol); };
  const xy = j => `${Math.round(J[j][0] / 0.02)}|${Math.round(J[j][1] / 0.02)}`;
  const por = cotas.map(() => ({})); ids.forEach(j => { const i = nivDe(j); if(i >= 0) por[i][xy(j)] = j; });
  const nor = t => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
  const dir = c0 => { const caso = D.casos.find(c => nor(c) === nor(c0)); if(!caso) throw new Error(`No encuentro el caso «${c0}». Casos en el archivo: ${D.casos.join(' · ')}.`);
    const U = j => D.mapa[`${j}|${caso}`], pisos = [];
    for(let i = 1; i < cotas.length; i++){ const h = cotas[i].z - cotas[i - 1].z; let m = null, n = 0;
      for(const [k, j] of Object.entries(por[i])){ const a = U(j); if(!a) continue; const jb = por[i - 1][k], b = jb ? U(jb) : (i === 1 ? { U1:0, U2:0 } : null); if(!b) continue;
        const dU1 = a.U1 - b.U1, dU2 = a.U2 - b.U2, Dd = Math.hypot(dU1, dU2), der = h > 0 ? Dd / h : 0; n++;
        if(!m || der > m.der) m = { j, jb:jb || '', dU1, dU2, D:Dd, der }; }
      pisos.push({ n:cotas[i].n, z:cotas[i].z, h, nJ:n, ...(m || { der:0, D:0, dU1:0, dU2:0, j:'', jb:'' }), sinNudos:!m }); }
    return { caso, pisos:pisos.reverse(), max:Math.max(0, ...pisos.map(p => p.der)) }; };
  try{ const X = dir(casos.X), Y = dir(casos.Y); return { ok:true, X, Y, max:Math.max(X.max, Y.max), J }; }
  catch(e){ return { error:e.message }; }
}

// ─── 4. Peso propio del modelo (sin los rieles, que ya están en el Anexo A) ───
function pesoPropio(M, sinPeso){
  if(!M?.ok) return 0;
  const ex = new Set(sinPeso || M.secciones.filter(s => s.riel).map(s => s.s));
  return r3(M.secciones.filter(s => !ex.has(s.s)).reduce((a, s) => a + s.kN, 0));
}

// ─── 5. Revisión cruzada con los Anexos A y B (solo en pantalla) ───
// Devuelve filas { grupo, que, esperado, sap, estado:'ok'|'no'|'info', txt }
function revisar(M, RA, RB, CB, sisR){
  const out = []; if(!M?.ok) return out;
  // la categoría se recalcula siempre (así las reglas nuevas aplican también a modelos ya cargados)
  M = { ...M, patrones:M.patrones.map(p => ({ ...p, cat:categoria(p.n, p.tipo) })) };
  const catDe = Object.fromEntries(M.patrones.map(p => [p.n, p.cat]));
  M.dist = M.dist.map(d => ({ ...d, cat:catDe[d.pat] || categoria(d.pat, '') }));
  M.nudosF = M.nudosF.map(o => ({ ...o, cat:catDe[o.pat] || categoria(o.pat, '') }));
  const cerca = (a, b) => Math.abs(Math.abs(a) - Math.abs(b)) <= Math.max(0.006, 0.03 * Math.abs(b));
  const f2 = v => (Math.round(v * 1000) / 1000).toString();
  if(!M.okUnid) out.push({ grupo:'Unidades', estado:'no', txt:`El archivo está en «${M.unidades || 'sin dato'}». Para comparar, exporta el modelo con las unidades KN, m, C.` });
  // Diseño en acero del programa (si el archivo lo trae)
  const Dz = M.diseno;
  if(Dz?.n){
    const malos = Object.entries(Dz.frames).filter(([, o]) => o.ratio > 1);
    out.push({ grupo:'Diseño en acero del software', estado:'ok', txt:`El archivo trae el diseño en acero del software: ${Dz.n} elementos revisados, relación máxima ${Dz.max.r} (elemento ${Dz.max.F}).${Dz.conL ? '' : ' No trae los factores de longitud y Cb (exporta también «Steel Design 2 – PMM Details»).'}` });
    if(malos.length) out.push({ grupo:'Diseño en acero del software', estado:'no', txt:`${malos.length} elemento${malos.length > 1 ? 's' : ''} con relación mayor que 1.0 en el software: ${malos.slice(0, 12).map(([id, o]) => `${id} (${o.ratio})`).join(', ')}${malos.length > 12 ? '…' : ''}.` });
    if(Dz.norma && !/360-10/.test(Dz.norma)) out.push({ grupo:'Diseño en acero del software', estado:'info', txt:`El diseño del software está con la norma «${Dz.norma}». La memoria usa NSR-10 Título F, basado en AISC 360-10: conviene escoger esa norma en las preferencias de diseño.` });
    // sisR = clave del sistema o lista [X, Y] cuando hay un sistema por sentido (27-nov)
    const SIG = { des:'SMF', dmo:'IMF', dmi:'OMF', c3a:'SCBF', c3b:'OCBF', c3c:'SCBF', c3d:'OCBF' };
    const NIV = { des:'DES', dmo:'DMO', dmi:'DMI', c3a:'DES', c3b:'DMI', c3c:'DES', c3d:'DMI' };
    const sis = [].concat(sisR || []).filter(k => SIG[k]), espL = [...new Set(sis.map(k => SIG[k]))], esp = espL.join(' / ');
    // El software escribe el nombre completo («Special Moment Frame») o la sigla (SMF): se pasa todo a sigla
    const sigla = p => { const t = String(p).trim(), m = /^(Special|Intermediate|Ordinary)\s+Moment\s+Frame$/i.exec(t), c = /^(Special|Ordinary)\s+Concentrically\s+Braced\s+Frame$/i.exec(t);
      return m ? m[1][0].toUpperCase() + 'MF' : c ? c[1][0].toUpperCase() + 'CBF' : t.toUpperCase(); };
    const momento = [...new Set(Dz.porticos.map(sigla).filter(p => /^((S|I|O)MF|(S|O)CBF)$/.test(p)))];
    const otros = momento.filter(p => !espL.includes(p));
    if(esp && otros.length) out.push({ grupo:'Diseño en acero del software', estado:'info', txt:`Tipo de pórtico en el software: ${otros.join(', ')}. Con ${sis.length > 1 ? 'los sistemas escogidos' : 'el sistema escogido'} en Combinaciones (${[...new Set(sis.map(k => NIV[k]))].join(' / ')}) debería ser ${esp}.` });
    else if(esp && momento.length) out.push({ grupo:'Diseño en acero del software', estado:'ok', txt:`El tipo de pórtico del software (${momento.join(', ')}) coincide con ${sis.length > 1 ? 'los sistemas escogidos' : 'el sistema escogido'} en Combinaciones.` });
  }

  // Patrones: tipo coherente con el nombre y peso propio una sola vez
  for(const p of M.patrones){ const esp = TIPO_ESPERADO[p.cat];
    if(esp && p.tipo && !esp.test(p.tipo)) out.push({ grupo:'Patrones', estado:'info', txt:`El patrón ${p.n} (carga ${NOM_CAT[p.cat]}) está definido como tipo «${p.tipo}». Si usas las combinaciones automáticas del software, debería ser ${({L:'Live',W:'Wind',E:'Quake',D:'Dead'})[p.cat]}.` }); }
  const sw = M.patrones.reduce((a, p) => a + p.swm, 0);
  out.push(sw === 1 ? { grupo:'Patrones', estado:'ok', txt:`El peso propio se incluye una sola vez (${M.patrones.filter(p => p.swm).map(p => p.n).join(', ')}, multiplicador 1).` }
    : { grupo:'Patrones', estado:'no', txt: sw === 0 ? 'Ningún patrón incluye el peso propio (SelfWtMult = 0 en todos).' : `El peso propio se suma ${sw} veces (revisa SelfWtMult en los patrones).` });
  if(!M.okUnid) return out;

  // Cargas distribuidas frente al Anexo A
  const refs = [];
  if(RA?.paneles){ const w = RA.viento?.ok ? RA.viento.porElem.find(e => e.id === 'riel') : null;
    refs.push({ el:'Riel de paneles', cat:'D', v:RA.paneles.Dr }, { el:'Riel de paneles', cat:'L', v:RA.paneles.Lr3 });
    if(w) refs.push({ el:'Riel de paneles', cat:'W', v:w.Wp, n:'presión' }, { el:'Riel de paneles', cat:'W', v:w.Ws, n:'succión' }); }
  if(RA?.lamina){ const w = RA.viento?.ok ? RA.viento.porElem.find(e => e.id === 'correa') : null;
    refs.push({ el:'Correa de cubierta', cat:'D', v:RA.lamina.Dr }, { el:'Correa de cubierta', cat:'L', v:RA.lamina.Lr3 });
    if(w) refs.push({ el:'Correa de cubierta', cat:'W', v:w.Wp, n:'presión' }, { el:'Correa de cubierta', cat:'W', v:w.Ws, n:'succión' }); }
  const usados = new Set();
  for(const r of refs.filter(r => r.v > 0)){
    const g = M.dist.filter(d => d.cat === r.cat && d.tipo === 'Force' && cerca(d.a, r.v) && cerca(d.b, r.v));
    g.forEach(x => usados.add(x));
    const que = `${r.el} — ${NOM_CAT[r.cat]}${r.n ? ' (' + r.n + ')' : ''}`;
    if(g.length) out.push({ grupo:'Cargas del Anexo A', estado:'ok', que, esperado:r.v, txt:`${que}: ${f2(r.v)} kN/m → en el modelo ${g.map(x => `${x.pat} ${f2(x.a)} kN/m en ${x.n} elemento${x.n>1?'s':''}`).join('; ')}.` });
    else { const hay = [...new Set(M.dist.filter(d => d.cat === r.cat).map(d => f2(d.a)))];
      out.push({ grupo:'Cargas del Anexo A', estado:'no', que, esperado:r.v, txt:`${que}: ${f2(r.v)} kN/m no aparece en el modelo.${hay.length ? ' Valores de carga ' + NOM_CAT[r.cat] + ' en el modelo: ' + hay.join(', ') + ' kN/m.' : ''}` }); }
  }
  for(const d of M.dist.filter(d => !usados.has(d) && !['E','N'].includes(d.cat) && (d.a || d.b)))
    out.push({ grupo:'Cargas sin referencia', estado:'info', txt:`${d.pat} ${f2(d.a)}${d.b !== d.a ? '→' + f2(d.b) : ''} kN/m (${d.dir === 'Gravity' ? 'gravedad' : (d.sis === 'Local' ? 'local ' : '') + d.dir}) en ${d.n} elemento${d.n>1?'s':''} (${d.ids}). No corresponde a un valor del Anexo A; verifica de dónde sale (p. ej. otras cargas del Anexo B).` });

  // Combinaciones del paso «Combinaciones» frente a las del modelo
  if(CB && CB.length){
    if(!M.combos) out.push({ grupo:'Combinaciones', estado:'info', txt:'Este modelo se cargó antes de que la app leyera las combinaciones. Usa «Reemplazar» con el mismo archivo para revisarlas.' });
    else {
      const firma = o => Object.entries(o).filter(([, f]) => f).map(([p, f]) => `${p.toUpperCase()}:${r3(f)}`).sort().join('|');
      const sapF = new Map(M.combos.map(c => [firma(c.casos), c.n]));
      const falt = CB.filter(c => !sapF.has(firma(c.sap)));
      const ok = CB.length - falt.length;
      if(ok) out.push({ grupo:'Combinaciones', estado:'ok', txt:`${ok} de ${CB.length} combinaciones de la app están en el modelo con los mismos factores.` });
      for(const c of falt.slice(0, 15)) out.push({ grupo:'Combinaciones', estado:'no', txt:`Falta ${c.id}: ${c.txt} (${Object.entries(c.sap).map(([p, f]) => p + ' ' + f).join(', ')}).` });
      if(falt.length > 15) out.push({ grupo:'Combinaciones', estado:'no', txt:`… y ${falt.length - 15} combinaciones más que no están en el modelo.` });
    }
  }
  // Fuerzas sísmicas frente a la FHE del Anexo B
  if(RB?.ok){
    const qs = M.nudosF.filter(o => o.cat === 'E');
    if(!qs.length) out.push({ grupo:'Sismo (Anexo B)', estado:'info', txt:'No se encontraron cargas en nudos en los patrones sísmicos; compara manualmente la FHE aplicada en el modelo.' });
    for(const o of qs){
      const F = Math.abs(o.F1) >= Math.abs(o.F2) ? ['X', o.F1, RB.tx.Vs] : ['Y', o.F2, RB.ty.Vs];
      if(Math.abs(F[1]) > 1e-6) out.push({ grupo:'Sismo (Anexo B)', estado: cerca(F[1], F[2]) ? 'ok' : 'no', txt:`${o.pat}: suma de fuerzas en ${F[0]} = ${f2(F[1])} kN; FHE del Anexo B = ${f2(F[2])} kN.` });
      else if(Math.abs(o.M3) > 1e-6){ const okT = cerca(o.M3, RB.MtX) || cerca(o.M3, RB.MtY);
        out.push({ grupo:'Sismo (Anexo B)', estado: okT ? 'ok' : 'no', txt:`${o.pat}: momento torsor aplicado = ${f2(o.M3)} kN·m; Anexo B: Mt en X = ${f2(RB.MtX)}, Mt en Y = ${f2(RB.MtY)} kN·m.` }); }
    }
  }
  return out;
}

// ─── Fuerzas en los elementos (ELEMENT FORCES - FRAMES) condensadas por grupo (sección + función) ───
// Por grupo: envolvente (máx/mín de cada fuerza con su elemento y combinación) y filas críticas con las fuerzas
// concomitantes (la misma fila de SAP), que son las que se usan para la interacción P–M en el Anexo D.
const FZ = ['P','V2','V3','T','M2','M3'];
function funcionElem(a, b){
  if(!a || !b) return 'Elemento';
  const L = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]); if(!(L > 0)) return 'Elemento';
  const r = Math.abs(a[2]-b[2]) / L;
  return r > 0.9 ? 'Columna' : r < 0.15 ? 'Viga' : 'Diagonal';
}
// Combinaciones de resistencia por defecto: llevan carga muerta y (algún factor > 1, sismo o impacto). Las de servicio (1.0D + 1.0Lr) y las envolventes sin carga muerta (derivas) quedan fuera.
function combosResistencia(T){
  const pat = Object.fromEntries((T['LOAD PATTERN DEFINITIONS'] || []).map(r => [r.LoadPat, categoria(r.LoadPat, r.DesignType)]));
  const cb = {}; let ult = '';
  for(const r of T['COMBINATION DEFINITIONS'] || []){ const n = r.ComboName || ult; ult = n; if(!n || !r.CaseName) continue; (cb[n] = cb[n] || []).push([r.CaseName, num(r.ScaleSF ?? r.ScaleFactor)]); }   // según la versión la columna es ScaleSF o ScaleFactor (3-nov: con ScaleFactor se perdían las combinaciones sin sismo)
  const info = (n, prof = 0) => { const o = { D:false, E:false, N:false, max:0 };
    for(const [c, f] of cb[n] || []){
      if(cb[c] && prof < 5){ const i = info(c, prof + 1); o.D ||= i.D; o.E ||= i.E; o.N ||= i.N; o.max = Math.max(o.max, Math.abs(f) * (i.max || 1)); continue; }
      const k = pat[c] || categoria(c, ''); if(k === 'D') o.D = true; if(k === 'E') o.E = true; if(k === 'N') o.N = true; o.max = Math.max(o.max, Math.abs(f)); }
    return o; };
  return Object.keys(cb).filter(n => { const i = info(n); return i.D && (i.max > 1.0001 || i.E || i.N); });
}
function fuerzasDe(T, res){
  const filas = T['ELEMENT FORCES - FRAMES'] || [];
  if(!filas.length) return { n:0, casos:[], res:[], grupos:[] };
  const casos = [...new Set(filas.map(r => r.OutputCase))];
  const defRes = combosResistencia(T).filter(c => casos.includes(c));
  const usar = new Set(res || (defRes.length ? defRes : casos));
  const J = {}; for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const fun = {}; for(const r of T['CONNECTIVITY - FRAME'] || []) fun[r.Frame] = funcionElem(J[r.JointI], J[r.JointJ]);
  const sec = {}; for(const r of T['FRAME SECTION ASSIGNMENTS'] || []) sec[r.Frame] = r.AnalSect || r.DesignSect || '?';
  const G = {};
  for(const r of filas){
    if(!usar.has(r.OutputCase)) continue;
    const f = { F:r.Frame, c:r.OutputCase, st:num(r.Station), step:r.StepType || '' }; for(const k of FZ) f[k] = num(r[k]);
    const s = sec[r.Frame] || '?', fn = fun[r.Frame] || 'Elemento', key = s + '|' + fn;
    const g = G[key] = G[key] || { sec:s, fun:fn, ids:new Set(), env:{}, crit:{} };
    g.ids.add(r.Frame);
    for(const k of FZ){ const e = g.env[k] = g.env[k] || { max:null, min:null };
      if(!e.max || f[k] > e.max[k]) e.max = f; if(!e.min || f[k] < e.min[k]) e.min = f; }
    const cr = g.crit, upd = (n, better) => { if(!cr[n] || better(f, cr[n])) cr[n] = f; };
    upd('comp', (a, b) => a.P < b.P); upd('tens', (a, b) => a.P > b.P);
    upd('M3', (a, b) => Math.abs(a.M3) > Math.abs(b.M3)); upd('M2', (a, b) => Math.abs(a.M2) > Math.abs(b.M2));
    upd('V2', (a, b) => Math.abs(a.V2) > Math.abs(b.V2)); upd('V3', (a, b) => Math.abs(a.V3) > Math.abs(b.V3)); upd('T', (a, b) => Math.abs(a.T) > Math.abs(b.T));
  }
  const red = f => f && ({ ...f, ...Object.fromEntries(FZ.map(k => [k, Math.round(f[k] * 1e4) / 1e4])) });
  const grupos = Object.values(G).map(g => ({ sec:g.sec, fun:g.fun, n:g.ids.size, ids:rangos([...g.ids]),
    env:Object.fromEntries(FZ.map(k => [k, { max:red(g.env[k].max), min:red(g.env[k].min) }])),
    crit:Object.fromEntries(Object.entries(g.crit).map(([k, f]) => [k, red(f)])) }))
    .sort((a, b) => a.sec.localeCompare(b.sec) || a.fun.localeCompare(b.fun));
  return { n:filas.length, casos, res:[...usar], defRes, grupos, envMaxMin: filas.some(r => r.StepType === 'Max' || r.StepType === 'Min') };
}
const fuerzas = (texto, res) => fuerzasDe(leer(texto), res);
// Todas las filas por grupo (para el diseño del Anexo D) y la longitud de cada grupo (estación máxima de sus elementos)
function filasGrupos(texto, res){
  const T = leer(texto), filas = T['ELEMENT FORCES - FRAMES'] || [], usar = res ? new Set(res) : null;
  const J = {}; for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const fun = {}, lon = {}; for(const r of T['CONNECTIVITY - FRAME'] || []){ fun[r.Frame] = funcionElem(J[r.JointI], J[r.JointJ]); const a = J[r.JointI], b = J[r.JointJ]; if(a && b) lon[r.Frame] = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]); }
  const sec = {}; for(const r of T['FRAME SECTION ASSIGNMENTS'] || []) sec[r.Frame] = r.AnalSect || r.DesignSect || '?';
  const G = {};
  for(const r of filas){
    if(usar && !usar.has(r.OutputCase)) continue;
    const key = (sec[r.Frame] || '?') + '|' + (fun[r.Frame] || 'Elemento');
    const g = G[key] = G[key] || { filas:[], Lmax:0 };
    const f = { F:r.Frame, c:r.OutputCase, st:num(r.Station), step:r.StepType || '' }; for(const k of FZ) f[k] = num(r[k]);
    g.filas.push(f); g.Lmax = Math.max(g.Lmax, lon[r.Frame] || f.st);
  }
  return G;
}

// ─── Topología de los elementos (para el Anexo E: dónde se encuentran dos grupos de perfiles) ───
// { F: { i, j, L, g:'sección|función' } } con los nudos inicial y final de cada elemento.
function topologia(texto){
  const T = leer(texto);
  const J = {}; for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const sec = {}; for(const r of T['FRAME SECTION ASSIGNMENTS'] || []) sec[r.Frame] = r.AnalSect || r.DesignSect || '?';
  // Liberaciones de momento (Assign → Frame → Releases/Partial Fixity): rel = 'lib' (M3 liberado), 'parc' (rigidez parcial) o 'emp' (sin liberar = empotrado)
  const tRel = Object.keys(T).find(n => /^FRAME RELEASE ASSIGNMENTS 1/i.test(n)), tPar = Object.keys(T).find(n => /^FRAME RELEASE ASSIGNMENTS 2/i.test(n));
  const si = v => /^(yes|y|si|sí|true)$/i.test(String(v ?? '').trim());
  const rel = {}; for(const r of T[tRel] || []) rel[r.Frame] = { i:si(r.M3I) ? 'lib' : 'emp', j:si(r.M3J) ? 'lib' : 'emp', pf:si(r.PartialFix) };
  for(const r of T[tPar] || []){ const o = rel[r.Frame] = rel[r.Frame] || { i:'emp', j:'emp' }; if(num(r.M3I) > 0){ o.i = 'parc'; o.ki = num(r.M3I); } if(num(r.M3J) > 0){ o.j = 'parc'; o.kj = num(r.M3J); } }
  // Sin la tabla de liberaciones (no se exportó o no hay ninguna) se deduce de las fuerzas: |M3| ≈ 0 en todas las combinaciones = articulado
  const Lf = {}; for(const r of T['CONNECTIVITY - FRAME'] || []){ const a = J[r.JointI], b = J[r.JointJ]; Lf[r.Frame] = a && b ? Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) : 0; }
  const mE = {}; for(const r of T['ELEMENT FORCES - FRAMES'] || []){ const st = num(r.Station), L = Lf[r.Frame], m = Math.abs(num(r.M3));
    const o = mE[r.Frame] = mE[r.Frame] || { i:0, j:0, max:0 }; o.max = Math.max(o.max, m);
    const e = Math.abs(st) < 1e-6 ? 'i' : L && Math.abs(st - L) < 1e-3 ? 'j' : null; if(e) o[e] = Math.max(o[e], m); }
  // articulado si el momento del extremo es despreciable: < 0.05 kN·m o < 2 % del mayor momento del elemento
  const ded = (F, e) => mE[F] ? (mE[F][e] < Math.max(0.05, 0.02 * mE[F].max) ? 'lib' : 'emp') : '?';
  const out = {};
  for(const r of T['CONNECTIVITY - FRAME'] || []){ const a = J[r.JointI], b = J[r.JointJ], q = rel[r.Frame];
    out[r.Frame] = { i:r.JointI, j:r.JointJ, L:Lf[r.Frame], g:(sec[r.Frame] || '?') + '|' + funcionElem(a, b),
      ri:q ? q.i : tRel ? 'emp' : ded(r.Frame, 'i'), rj:q ? q.j : tRel ? 'emp' : ded(r.Frame, 'j'), rDed:!tRel, ki:q?.ki, kj:q?.kj }; }
  // Apoyos (para la placa base): rotaciones restringidas en el nudo
  const si2 = v => /^(yes|y|si|sí|true)$/i.test(String(v ?? '').trim());
  Object.defineProperty(out, '_apoyos', { value:Object.fromEntries((T['JOINT RESTRAINT ASSIGNMENTS'] || []).map(r => [r.Joint, { R1:si2(r.R1), R2:si2(r.R2), R3:si2(r.R3) }])), enumerable:false });
  // Resortes de los nudos (Assign → Joint → Springs; tabla confirmada con un export de Amo 20-nov: «JOINT SPRING ASSIGNMENTS 1 - UNCOUPLED» Joint, CoordSys, U1…R3)
  const tSp = Object.keys(T).find(n => /^JOINT SPRING ASSIGNMENTS 1/i.test(n)), tLoc = Object.keys(T).find(n => /^JOINT LOCAL AXES/i.test(n));
  const giro = new Set((tLoc ? T[tLoc] : []).filter(r => ['AngleA', 'AngleB', 'AngleC'].some(k => Math.abs(num(r[k])) > 1e-6)).map(r => r.Joint));
  Object.defineProperty(out, '_resortes', { value:Object.fromEntries((tSp ? T[tSp] : []).map(r => [r.Joint, { R1:num(r.R1), R2:num(r.R2), R3:num(r.R3), sis:r.CoordSys || '', giro:/local/i.test(r.CoordSys || '') && giro.has(r.Joint) }])), enumerable:false });
  Object.defineProperty(out, '_hayResortes', { value:!!tSp, enumerable:false });
  // Coordenadas de los nudos y ángulo de los ejes locales de cada elemento (columna fuerte – viga débil, 21-nov)
  Object.defineProperty(out, '_J', { value:J, enumerable:false });
  Object.defineProperty(out, '_G', { value:ejesDe(T), enumerable:false });
  const tAx = Object.keys(T).find(n => /^FRAME LOCAL AXES ASSIGNMENTS 1/i.test(n));
  Object.defineProperty(out, '_ang', { value:Object.fromEntries((tAx ? T[tAx] : []).map(r => [r.Frame, num(r.Angle)])), enumerable:false });
  return out;
}

// ─── Reacciones en los apoyos (JOINT REACTIONS) para zapatas y pedestales ───
// filas { j, c, step, F1, F2, F3, M1, M2, M3 } (kN, kN·m). F3 + = compresión sobre la cimentación.
function reaccionesDe(T){
  const filas = (T['JOINT REACTIONS'] || []).map(r => ({ j:r.Joint, c:r.OutputCase, step:r.StepType || '', F1:num(r.F1), F2:num(r.F2), F3:num(r.F3), M1:num(r.M1), M2:num(r.M2), M3:num(r.M3) }));
  const casos = [...new Set(filas.map(r => r.c))], nudos = [...new Set(filas.map(r => r.j))];
  const res = combosResistencia(T).filter(c => casos.includes(c));
  // servicio por defecto: combinaciones con carga muerta que no son de resistencia (p. ej. 1.0D + 1.0Lr, D + W)
  const cb = {}; let ult = ''; for(const r of T['COMBINATION DEFINITIONS'] || []){ const n = r.ComboName || ult; ult = n; if(n && r.CaseName) (cb[n] = cb[n] || []).push(r.CaseName); }
  const pat = Object.fromEntries((T['LOAD PATTERN DEFINITIONS'] || []).map(r => [r.LoadPat, categoria(r.LoadPat, r.DesignType)]));
  const conD = n => (cb[n] || []).some(c => pat[c] === 'D' || (cb[c] && conD(c)));
  const serv = casos.filter(c => !res.includes(c) && conD(c));
  return { n:filas.length, filas, casos, nudos, res, serv };
}
const reacciones = texto => reaccionesDe(leer(texto));

// ─── Diseño en acero hecho por el programa (tablas «STEEL DESIGN 1 - SUMMARY DATA - <norma>» y «STEEL DESIGN 2 - PMM DETAILS - <norma>») ───
// Por elemento: relación, combinación, tipo, pórtico y los factores de longitud (relativos a la longitud del elemento), K y Cb.
// Los nombres de columna cambian entre versiones: se buscan por patrón.
const campo = (r, ...res) => { for(const re of res) for(const k of Object.keys(r)) if(re.test(k)) return r[k]; return undefined; };
const numO = v => { if(v === undefined || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
function disenoDe(T){
  const n1 = Object.keys(T).find(n => /^STEEL DESIGN 1 - SUMMARY DATA/i.test(n)), n2 = Object.keys(T).find(n => /^STEEL DESIGN 2 - PMM DETAILS/i.test(n));
  if(!n1 && !n2) return null;
  const norma = ((n1 || n2).split(' - ').slice(2).join(' - ') || '').trim();
  const J = {}; for(const r of T['JOINT COORDINATES'] || []) J[r.Joint] = [num(r.GlobalX ?? r.XorR), num(r.GlobalY ?? r.Y), num(r.GlobalZ ?? r.Z)];
  const lon = {}; for(const r of T['CONNECTIVITY - FRAME'] || []){ const a = J[r.JointI], b = J[r.JointJ]; if(a && b) lon[r.Frame] = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]); }
  const F = {};
  const tomar = (r, prioridad) => {
    const id = r.Frame; if(!id) return;
    const o = F[id] = F[id] || { L:r3(lon[id] || 0) };
    const ratio = numO(campo(r, /^(Total)?Ratio$/i, /^PMMRatio$/i));
    if(ratio !== null && (o.ratio == null || prioridad || ratio > o.ratio)){ o.ratio = r3(ratio); o.combo = campo(r, /^(PMM)?Combo$/i, /Combo/i) || o.combo; o.loc = numO(campo(r, /^(PMM)?Loc(ation)?$/i)) ?? o.loc; o.rtipo = campo(r, /^RatioType$/i) || o.rtipo; }
    const set = (k, v) => { if(v !== null && v !== undefined && v !== '') o[k] = v; };
    set('sec', campo(r, /^DesignSect$/i, /^Section$/i)); set('tipo', campo(r, /^DesignType$/i)); set('portico', campo(r, /^FramingType$/i, /^FrameType$/i)); set('estado', campo(r, /^Status$/i));
    set('l33', numO(campo(r, /^X?L_?(33|Maj(or)?)$/i, /^LRatio_?(33|Maj(or)?)$/i, /^Unbraced_?(33|Maj(or)?)$/i, /^L(Major|33)Ratio$/i)));
    set('l22', numO(campo(r, /^X?L_?(22|Min(or)?)$/i, /^LRatio_?(22|Min(or)?)$/i, /^Unbraced_?(22|Min(or)?)$/i, /^L(Minor|22)Ratio$/i)));
    set('lltb', numO(campo(r, /^X?L_?LTB$/i, /^LRatio_?LTB$/i, /^LLTBRatio$/i)));
    set('k33', numO(campo(r, /^X?K1?_?(33|Maj(or)?)$/i))); set('k22', numO(campo(r, /^X?K1?_?(22|Min(or)?)$/i)));
    set('cb', numO(campo(r, /^X?Cb$/i)));
  };
  for(const r of T[n1] || []) tomar(r, true);
  for(const r of T[n2] || []) tomar(r, false);
  const frames = Object.fromEntries(Object.entries(F).filter(([, o]) => o.ratio != null));
  const lista = Object.entries(frames), max = lista.reduce((a, [id, o]) => !a || o.ratio > a.r ? { F:id, r:o.ratio } : a, null);
  const porticos = [...new Set(lista.map(([, o]) => o.portico).filter(Boolean))];
  const conL = lista.some(([, o]) => o.l33 != null || o.lltb != null);
  return { norma, n:lista.length, max, porticos, conL, frames };
}


// ─── Ejes del modelo (tabla «GRID LINES», pedido de Amo 22-nov): ubicar nudos y vigas por ejes ───
function ejesDe(T){
  const G = { X:[], Y:[] };
  for(const r of T['GRID LINES'] || []){ if(r.CoordSys && r.CoordSys !== 'GLOBAL') continue; const d = String(r.AxisDir || '').toUpperCase();
    if(G[d] && r.GridID) G[d].push({ id:r.GridID, c:num(r.XRYZCoord) }); }
  for(const d of ['X','Y']) G[d].sort((a, b) => a.c - b.c);
  return G.X.length || G.Y.length ? G : null;
}
const fm = v => (Math.round(v * 100) / 100).toFixed(2);
// posición de un valor respecto a los ejes de una dirección: { on:id } | { a:id, b:id, d, de:id } (d = distancia al más cercano)
function posEje(L, v, tol = 0.02){
  if(!L?.length) return null;
  const on = L.find(g => Math.abs(g.c - v) <= tol); if(on) return { on:on.id };
  const lo = [...L].reverse().find(g => g.c < v), hi = L.find(g => g.c > v);
  if(!lo) return { fuera:true, de:hi.id, d:hi.c - v }; if(!hi) return { fuera:true, de:lo.id, d:v - lo.c };
  const n = v - lo.c <= hi.c - v ? lo : hi; return { a:lo.id, b:hi.id, de:n.id, d:Math.abs(v - n.c) };
}
const txtPos = q => q.on ? q.on : q.fuera ? `a ${fm(q.d)} m del eje ${q.de}` : `entre ${q.a} y ${q.b} (a ${fm(q.d)} m de ${q.de})`;
// un punto [x, y, z]: «Ejes 1 y B», «Eje 1, entre B y C (a 0.30 m de B)», …
function ubicar(G, p){
  if(!G || !p) return '';
  const x = posEje(G.X, p[0]), y = posEje(G.Y, p[1]);
  if(x?.on && y?.on) return `Ejes ${y.on} y ${x.on}`;
  if(y?.on) return `Eje ${y.on}${x ? ', ' + txtPos(x) : ''}`;
  if(x?.on) return `Eje ${x.on}${y ? ', ' + txtPos(y) : ''}`;
  const rg = q => q.fuera ? `cerca de ${q.de}` : `${q.a}–${q.b}`;
  return x && y ? `Entre ejes ${rg(y)} y ${rg(x)}` : x ? `Entre ejes ${rg(x)}` : y ? `Entre ejes ${rg(y)}` : '';
}
// un tramo recto de a a b: «Eje 1, de C a A» (si va a lo largo de un eje)
function ubicarTramo(G, a, b){
  if(!G || !a || !b) return '';
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
  const [Lt, Ll, i, k] = dx >= dy ? [G.Y, G.X, 1, 0] : [G.X, G.Y, 0, 1];   // Lt = ejes transversales (la línea), Ll = a lo largo
  if(Math.min(dx, dy) > 0.02 * Math.max(dx, dy, 1e-9)) return `de ${ubicar(G, a)} a ${ubicar(G, b)}`;
  const ln = posEje(Lt, (a[i] + b[i]) / 2), p0 = posEje(Ll, a[k]), p1 = posEje(Ll, b[k]);
  // viga que no va sobre un eje (p. ej. el lindero de un lote en cuchilla): se dice de qué cruce a qué cruce va
  if(!ln?.on && Math.abs(a[i] - b[i]) > 0.02) return `De ${ubicar(G, a).replace(/^E/, 'e')} a ${ubicar(G, b).replace(/^E/, 'e')}`;
  const extr = q => !q ? '' : q.on ? q.on : q.fuera ? `${fm(q.d)} m después de ${q.de}` : `${fm(q.d)} m de ${q.de}`;
  return `${ln ? (ln.on ? `Eje ${ln.on}` : `Entre ejes ${ln.a ?? ln.de} y ${ln.b ?? ln.de}`) : ''}${p0 && p1 ? `, de ${extr(p0)} a ${extr(p1)}` : ''}`;
}

const api = { derivasPisos, ejesDe, ubicar, ubicarTramo, reacciones, filasGrupos, topologia, fuerzas, desplazamientos, leer, analizar, completas, pesoPropio, revisar, rangos, categoria, NOM_CAT };
if(typeof module !== 'undefined') module.exports = api; else root.AnexoC = api;
})(typeof window !== 'undefined' ? window : globalThis);
