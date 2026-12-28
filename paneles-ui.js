/* ═══ Estructura para paneles solares sobre cubierta (tipo de memoria 'paneles', pedido de Amo 28-dic) ═══
   Etapa 1: datos y planta por ejes. La planta se define con las separaciones entre ejes en X y en Y
   (notación «3x2.5, 2.0»); se pueden quitar recuadros sin paneles (formas en L, U, huecos) y en cada nudo
   se escoge qué hay debajo de la columna: viga de amarre, fondo de viga canal, muro sin viga o sin columna.
   Reglas acordadas con Amo: vigas en todos los ejes con paneles y perímetro siempre cerrado; columnas
   articuladas en la base, unión columna–viga soldada rígida (sin cruces); correas perpendiculares a los rieles
   a no más de la luz máxima del riel; no se permite quitar la columna de una esquina del perímetro.
   Datos: anexos.P = { V, h, He, th, panel, riel, dirRiel, sepX, sepY, off{'i,j':true}, nudos{'A-1':tipo} }. */
const APOYOS_P = {
  amarre:{ n:'Viga de amarre', c:'#1D9E75', det:'D1' },
  canal: { n:'Fondo de viga canal', c:'#378ADD', det:'D2' },
  muro:  { n:'Muro sin viga de amarre', c:'#E24B4A', det:'—' },
  sin:   { n:'Sin columna', c:'', det:'—' },
};
const ORDEN_AP = ['amarre', 'canal', 'muro', 'sin'];
function datosP(){
  const m = S.m; m.anexos = m.anexos || {};
  if(!m.anexos.P){ const bib = S.cfg.biblioteca || {};
    m.anexos.P = { V:28, h:0.6, He:6, th:10, panel:{ ...(bib.paneles?.[0] || AnexoA.defaults().panel) }, riel:{ ...(bib.rieles?.[0] || AnexoA.defaults().riel) },
      dirRiel:'X', sepX:'3x2.5', sepY:'5', off:{}, nudos:{} }; }
  return m.anexos.P;
}
// «3x2.5, 2.0» → [2.5, 2.5, 2.5, 2.0]
const sepsP = s => String(s || '').split(/[;,]/).flatMap(t => { t = t.trim(); if(!t) return [];
  const mm = t.match(/^(\d+)\s*[x×]\s*([\d.]+)$/i); if(mm) return Array(+mm[1]).fill(+mm[2]); const v = parseFloat(t); return v > 0 ? [v] : []; });
const letraEje = j => j < 26 ? String.fromCharCode(65 + j) : 'A' + String.fromCharCode(65 + j - 26);
// Geometría de la planta: ejes, recuadros activos, nudos (con cuántos recuadros activos tocan) y vigas
function plantaP(P){
  const sx = sepsP(P.sepX), sy = sepsP(P.sepY);
  if(!sx.length || !sy.length) return { ok:false };
  const cum = a => a.reduce((r, v) => (r.push(+(r[r.length - 1] + v).toFixed(3)), r), [0]);
  const X = cum(sx), Y = cum(sy), off = P.off || {};
  const on = (i, j) => i >= 0 && j >= 0 && i < sx.length && j < sy.length && !off[i + ',' + j];
  const nudos = [];
  for(let j = 0; j < Y.length; j++) for(let i = 0; i < X.length; i++){
    const n = on(i, j) + on(i - 1, j) + on(i, j - 1) + on(i - 1, j - 1); if(!n) continue;
    const id = `${letraEje(j)}-${i + 1}`, esq = n === 1 || n === 3;
    let t = P.nudos?.[id] || 'amarre'; if(esq && t === 'sin') t = 'amarre';
    nudos.push({ id, i, j, x:X[i], y:Y[j], n, esq, t });
  }
  const vigas = [];   // tramos entre nudos sobre los ejes; per = perímetro
  for(let j = 0; j < Y.length; j++) for(let i = 0; i < sx.length; i++){ const n = on(i, j) + on(i, j - 1); if(n) vigas.push({ dir:'X', i, j, L:sx[i], per:n === 1 }); }
  for(let i = 0; i < X.length; i++) for(let j = 0; j < sy.length; j++){ const n = on(i, j) + on(i - 1, j); if(n) vigas.push({ dir:'Y', i, j, L:sy[j], per:n === 1 }); }
  let area = 0, correas = 0; const sMax = +P.riel?.luzMax || 2.0;
  for(let i = 0; i < sx.length; i++) for(let j = 0; j < sy.length; j++) if(on(i, j)){ area += sx[i] * sy[j];
    if(P.dirRiel === 'X') correas += (Math.ceil(sx[i] / sMax) - 1) * sy[j]; else correas += (Math.ceil(sy[j] / sMax) - 1) * sx[i]; }
  return { ok:true, sx, sy, X, Y, on, nudos, vigas, area, correas, sMax };
}
// Acomodo de paneles (28-dic, pedidos de Amo «ver la configuración de paneles» y «los paneles pueden quedar volados»):
// el lado largo del panel va perpendicular a los rieles (la pendiente va a lo largo del riel). El panel puede salirse de la
// estructura; lo que manda son sus 2 rieles (a 1/4 y 3/4 del lado largo): cada riel debe quedar sobre las correas con al
// menos 10 cm de estructura por fuera (perpendicular al riel) y puede volar como máximo 50 cm más allá del último apoyo
// (a lo largo del riel), sin huecos en medio. Se trabaja en coordenadas u (a lo largo del riel) y v (perpendicular).
const VOL_RIEL = 0.50, BORDE_RIEL = 0.10;
function panelesP(P, G){
  const L = +P.panel?.L || 2.384, W = +P.panel?.W || 1.303, j = 0.02, paso = 0.05, enX = P.dirRiel !== 'Y';
  const du = W, dv = L;                                             // a lo largo del riel va el lado corto
  const Lu = enX ? G.X[G.X.length - 1] : G.Y[G.Y.length - 1], Lv = enX ? G.Y[G.Y.length - 1] : G.X[G.X.length - 1];
  const celda = (x, y) => { let i = -1, jj = -1;
    for(let k = 0; k < G.sx.length; k++) if(x >= G.X[k] - 1e-6 && x <= G.X[k + 1] + 1e-6){ i = k; break; }
    for(let k = 0; k < G.sy.length; k++) if(y >= G.Y[k] - 1e-6 && y <= G.Y[k + 1] + 1e-6){ jj = k; break; }
    return i >= 0 && jj >= 0 && G.on(i, jj); };
  const cUV = (u, v) => enX ? celda(u, v) : celda(v, u);
  const sobre = (u, v) => cUV(u, v) && cUV(u, v - BORDE_RIEL) && cUV(u, v + BORDE_RIEL);
  const rielOk = (u0, v) => { const n = Math.round(du / paso) + 1, f = [];
    for(let q = 0; q < n; q++) f.push(sobre(Math.min(u0 + q * paso, u0 + du), v));
    const a = f.indexOf(true), b = f.lastIndexOf(true); if(a < 0) return false;
    for(let q = a; q <= b; q++) if(!f[q]) return false;
    return a * paso <= VOL_RIEL + 1e-6 && (n - 1 - b) * paso <= VOL_RIEL + 1e-6; };
  const cabe = (u, v) => rielOk(u, v + dv / 4) && rielOk(u, v + 3 * dv / 4);
  // Acomodo (28-dic, pedido de Amo): en cada sentido (X, Y) se escoge «más paneles», «centrado» o «manual».
  // A lo largo del riel (u) manual = dónde empieza el primer panel medido desde el primer eje (negativo = vuela);
  // perpendicular (v) manual = a cuánto del primer eje queda el primer riel. Cada fila se llena en el primer sitio
  // donde el panel cabe (paso 5 cm); centrado corre cada fila (u) o el bloque de filas (v) a la mitad de lo que sobra.
  const ac = d => { const o = P['ac' + d] || {}; return { modo:o.modo || 'max', d:parseFloat(String(o.d ?? '').replace(',', '.')) }; };
  const aU = ac(enX ? 'X' : 'Y'), aV = ac(enX ? 'Y' : 'X');
  const fila = v => { const out = []; let u = aU.modo === 'manual' && isFinite(aU.d) ? aU.d : -VOL_RIEL;
    if(aU.modo === 'manual' && isFinite(aU.d) && !cabe(u, v)) return out;     // manual: el primer panel va donde se pidió o la fila queda vacía
    for(; u + du <= Lu + VOL_RIEL + 1e-6;){ if(cabe(u, v)){ out.push({ u, v }); u += du + j; } else u += paso; }
    if(aU.modo === 'centro' && out.length){ let h = 0; while(h < 4 && out.every(q => cabe(q.u + h + paso, v))) h += paso;
      const s = Math.floor(h / 2 / paso) * paso; out.forEach(q => q.u += s); }
    return out; };
  const filas = v0 => { const out = []; for(let v = v0; v <= Lv; v += dv + j) out.push(...fila(v)); return out; };
  let mejor = [];
  const v0Ini = -dv / 4 + BORDE_RIEL;                                         // primer riel a 10 cm del primer eje
  if(aV.modo === 'manual' && isFinite(aV.d)) mejor = filas(aV.d - dv / 4);
  else {
    for(let v0 = v0Ini; v0 > v0Ini - dv - j; v0 -= 0.1){ const r = filas(v0); if(r.length > mejor.length) mejor = r; }
    if(aV.modo === 'centro' && mejor.length){                                // corre el bloque de filas a la mitad de la holgura
      const nF = new Set(mejor.map(q => q.v.toFixed(3))).size, cnt = mejor.length;
      const rv = mejor.flatMap(q => [q.v + dv / 4, q.v + 3 * dv / 4]), ini = Math.min(...rv), fin = Lv - Math.max(...rv);
      const v0 = Math.min(...mejor.map(q => q.v)) + (fin - ini) / 2, r = filas(v0);
      if(r.length >= cnt && new Set(r.map(q => q.v.toFixed(3))).size >= nF) mejor = r;
      else { let mj = null;                                                   // si no cabe centrado exacto, el más centrado que no pierde paneles
        for(let d = 0.05; d < dv; d += 0.05) for(const sg of [1, -1]){ const rr = filas(v0 + sg * d); if(!mj && rr.length >= cnt) mj = rr; }
        if(mj) mejor = mj; } }
  }
  const res = mejor.map(({ u, v }) => enX ? { x:u, y:v, dx:du, dy:dv } : { x:v, y:u, dx:dv, dy:du });
  // Holgura entre el riel de borde y la viga de borde (perpendicular a los rieles): sirve para ver si la estructura se puede acortar
  if(mejor.length){ const rv = mejor.flatMap(q => [q.v + dv / 4, q.v + 3 * dv / 4]);
    res.holgura = { ini:Math.min(...rv), fin:Lv - Math.max(...rv), enX }; }
  return res;
}
function svgPlantaP(P, G, malas = new Set()){
  const mg = P.verPan ? 0.8 : 0;   // margen [m] para ver los paneles que vuelan fuera de la estructura
  const Lx = G.X[G.X.length - 1], Ly = G.Y[G.Y.length - 1], k = Math.min(600 / (Lx + 2 * mg), 330 / (Ly + 2 * mg)), ox = 60 + mg * k, oy = 40 + mg * k, px = x => ox + x * k, py = y => oy + (Ly - y) * k;
  const W = Math.round(ox + (Lx + mg) * k + 40), H = Math.round(oy + (Ly + mg) * k + 50);
  let h = '';
  for(let i = 0; i < G.sx.length; i++) for(let j = 0; j < G.sy.length; j++){ const a = G.on(i, j);
    h += `<rect data-pc="${i},${j}" x="${px(G.X[i])}" y="${py(G.Y[j + 1])}" width="${G.sx[i] * k}" height="${G.sy[j] * k}" fill="${a ? 'rgba(29,158,117,.10)' : 'rgba(128,128,128,.14)'}" style="cursor:pointer"><title>${a ? 'Toque para quitar los paneles de este recuadro' : 'Toque para volver a poner paneles'}</title></rect>`;
    if(a){ if(P.dirRiel === 'X'){ const n = Math.ceil(G.sx[i] / G.sMax); for(let q = 1; q < n; q++){ const x = px(G.X[i] + G.sx[i] * q / n); h += `<line x1="${x}" y1="${py(G.Y[j])}" x2="${x}" y2="${py(G.Y[j + 1])}" stroke="#BA7517" stroke-width="1.5" pointer-events="none"/>`; } }
      else { const n = Math.ceil(G.sy[j] / G.sMax); for(let q = 1; q < n; q++){ const y = py(G.Y[j] + G.sy[j] * q / n); h += `<line x1="${px(G.X[i])}" y1="${y}" x2="${px(G.X[i + 1])}" y2="${y}" stroke="#BA7517" stroke-width="1.5" pointer-events="none"/>`; } } }
    else h += `<text x="${px(G.X[i] + G.sx[i] / 2)}" y="${py(G.Y[j] + G.sy[j] / 2)}" text-anchor="middle" dominant-baseline="central" font-size="11" fill="#888" pointer-events="none">sin paneles</text>`;
  }
  for(const v of G.vigas){ const [x1, y1, x2, y2] = v.dir === 'X' ? [G.X[v.i], G.Y[v.j], G.X[v.i + 1], G.Y[v.j]] : [G.X[v.i], G.Y[v.j], G.X[v.i], G.Y[v.j + 1]];
    h += `<line x1="${px(x1)}" y1="${py(y1)}" x2="${px(x2)}" y2="${py(y2)}" stroke="#185FA5" stroke-width="${v.per ? 5 : 2.5}" pointer-events="none"/>`; }
  G.X.forEach((x, i) => h += `<text x="${px(x)}" y="${H - 14}" text-anchor="middle" font-size="12" font-weight="600">${i + 1}</text>`);
  G.Y.forEach((y, j) => h += `<text x="30" y="${py(y)}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">${letraEje(j)}</text>`);
  G.sx.forEach((s, i) => h += `<text x="${px(G.X[i] + s / 2)}" y="26" text-anchor="middle" font-size="11" fill="#666">${s}</text>`);
  G.sy.forEach((s, j) => h += `<text x="${px(Lx + mg) + 8}" y="${py(G.Y[j] + s / 2)}" dominant-baseline="central" font-size="11" fill="#666">${s}</text>`);
  if(P.verPan){ for(const q of panelesP(P, G)){
      h += `<rect x="${px(q.x)}" y="${py(q.y + q.dy)}" width="${q.dx * k}" height="${q.dy * k}" fill="#1e3a8a" fill-opacity=".55" stroke="#fff" stroke-width=".8" pointer-events="none"/>`;
      for(const f of [0.25, 0.75]) h += P.dirRiel === 'X'
        ? `<line x1="${px(q.x)}" y1="${py(q.y + q.dy * f)}" x2="${px(q.x + q.dx)}" y2="${py(q.y + q.dy * f)}" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="5 3" pointer-events="none"/>`
        : `<line x1="${px(q.x + q.dx * f)}" y1="${py(q.y)}" x2="${px(q.x + q.dx * f)}" y2="${py(q.y + q.dy)}" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="5 3" pointer-events="none"/>`; } }
  for(const n of G.nudos){ const a = APOYOS_P[n.t], c = a.c;
    h += `<g data-pn="${n.id}" tabindex="0" role="button" aria-label="Nudo ${n.id}: ${a.n}" style="cursor:pointer"><rect x="${px(n.x) - 9}" y="${py(n.y) - 9}" width="18" height="18" rx="3" fill="${c || 'var(--card, #fff)'}" stroke="${c ? 'none' : '#888'}" stroke-dasharray="${c ? '' : '3 2'}"/><title>${n.id}: ${a.n}${n.esq ? ' (esquina: lleva columna)' : ''}${malas.has(n.id) ? ' — no cumple' : ''}</title></g>`;
    if(malas.has(n.id)) h += `<circle cx="${px(n.x)}" cy="${py(n.y)}" r="15" fill="none" stroke="#dc2626" stroke-width="2.5" pointer-events="none"/>`; }
  return `<svg class="pan-pl" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block" role="img" aria-label="Planta por ejes de la estructura">${h}</svg>`;
}
/* Pendiente (28-dic, pedido de Amo): normalmente en el sentido de los rieles, pero se puede escoger X o Y.
   `sentP` '' (rieles) | 'X' | 'Y'; `subeA` 'fin' (sube hacia el último eje) | 'ini'; `thC` pendiente de la lámina existente
   (vacío = igual a la de los paneles → todas las columnas de la misma altura). h = altura de la columna más corta. */
function pendP(P, G){
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : NaN; };
  const dir = P.sentP === 'X' || P.sentP === 'Y' ? P.sentP : (P.dirRiel !== 'Y' ? 'X' : 'Y');
  const th = num(P.th) || 0, thC = isFinite(num(P.thC)) ? num(P.thC) : th, h = Math.max(num(P.h) || 0.6, 0.3);
  const ejes = dir === 'X' ? G.X : G.Y, L = ejes[ejes.length - 1], fin = P.subeA !== 'ini';
  const d = Math.tan(th * Math.PI / 180) - Math.tan(thC * Math.PI / 180), s = c => fin ? c : L - c;
  const m = Math.min(0, L * d);                                             // si la lámina sube más que los paneles, el lado corto es el alto
  const alt = c => h + s(c) * d - m, alts = ejes.map(alt);
  const nom = j => dir === 'X' ? String(j + 1) : letraEje(j);
  // Alturas escritas a mano por columna (28-dic, pedido de Amo): `hMan{'A-1': m}`; la parte de arriba sigue siendo el plano de los paneles
  const man = P.hMan || {}, auto = n => alt(dir === 'X' ? n.x : n.y);
  const altNudo = n => { const v = num(man[n.id]); return isFinite(v) && v > 0 ? v : auto(n); };
  const cols = G.nudos.filter(n => n.t !== 'sin'), hs = cols.length ? cols.map(altNudo) : alts;
  return { dir, th, thC, h, L, fin, d, ejes, alt, alts, hMin:Math.min(...hs), hMax:Math.max(...hs), nom, altNudo, auto, esMan:n => isFinite(num(man[n.id])) && num(man[n.id]) > 0,
    ejeAlto:fin ? nom(ejes.length - 1) : nom(0), ejeBajo:fin ? nom(0) : nom(ejes.length - 1) };
}
// Líneas de corte: los ejes perpendiculares al sentido de la pendiente (A, B… si la pendiente va en X)
function lineasCorteP(P, G){ const pd = pendP(P, G), otro = pd.dir === 'X' ? G.Y : G.X;
  return otro.map((c, j) => ({ j, c, nom:pd.dir === 'X' ? letraEje(j) : String(j + 1), nudos:G.nudos.filter(n => n.t !== 'sin' && (pd.dir === 'X' ? n.j === j : n.i === j)) })).filter(l => l.nudos.length); }
// Tabla de alturas por columna (filas = ejes de letras, columnas = ejes de números); vacío = automática
function alturasPHTML(P, G, pd, ro){
  const man = P.hMan || {}, nMan = Object.keys(man).filter(k => parseFloat(man[k]) > 0).length;
  const fil = G.Y.map((_, j) => `<tr><th>${letraEje(j)}</th>${G.X.map((_, i) => { const n = G.nudos.find(x => x.i === i && x.j === j);
    if(!n || n.t === 'sin') return '<td class="pan-h0">—</td>';
    return `<td><input data-ph="${n.id}" inputmode="decimal" value="${esc(man[n.id] ?? '')}" placeholder="${pd.auto(n).toFixed(2)}" class="${pd.esMan(n) ? 'man' : ''}" ${ro}/></td>`; }).join('')}</tr>`).reverse().join('');
  return `<details class="pan-alt" ${P.altAbierta || nMan ? 'open' : ''}><summary>Alturas de cada columna${nMan ? ` · ${nMan} escrita${nMan > 1 ? 's' : ''} a mano` : ' (opcional)'}</summary>
    <p class="hint" style="margin:4px 0 6px">Escriba la altura real sobre la lámina (m) cuando la cubierta no es pareja. Vacío = la que sale de la pendiente (en gris). La parte de arriba de la estructura sigue siendo plana.</p>
    <div class="tw"><table class="t pan-ht"><thead><tr><th></th>${G.X.map((_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead><tbody>${fil}</tbody></table></div>
    ${nMan && !ro ? '<button class="btn sec sm" id="pHBorrar" type="button">Volver todas a automáticas</button>' : ''}</details>`;
}
function svgCorteP(P, G){
  const pd = pendP(P, G), tg = x => Math.tan(x * Math.PI / 180);
  const lineas = lineasCorteP(P, G), lin = lineas.find(l => l.nom === P.corteEje) || lineas[0];
  const cols = (lin ? lin.nudos : []).map(n => ({ n, c:pd.dir === 'X' ? n.x : n.y, h:pd.altNudo(n), man:pd.esMan(n) }));
  const W = 680, mx = 50, mxR = 90, k = Math.min((W - mx - mxR) / pd.L, 90);
  const s = c => pd.fin ? c : pd.L - c, X = c => mx + c * k, zR = c => s(c) * tg(pd.thC) - Math.min(0, pd.L * tg(pd.thC));
  const zT = c => zR(c) + pd.alt(c);                                                   // plano de la estructura (fijo)
  const zB = cols.map(o => zT(o.c) - o.h), zMin = Math.min(0, ...zB);                   // la lámina pasa por la base de cada columna
  const zTop = Math.max(zT(0), zT(pd.L)) - zMin + 0.12;
  const H = Math.round(zTop * k + 100), y0 = H - 50;
  const yT = c => y0 - (zT(c) - zMin) * k, yR = c => y0 - (zR(c) - zMin) * k;
  const c0 = 0, c1 = pd.L, ext = 0.35;
  let h = `<defs><marker id="pArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#b45309"/></marker></defs>`;
  // lámina existente
  const base = o => yT(o.c) + o.h * k, pts = cols.map(o => [X(o.c), base(o)]);
  if(pts.length){ const e = (pd.fin ? 1 : -1) * 20 * tg(pd.thC); pts.unshift([pts[0][0] - 20, pts[0][1] + e]); pts.push([pts[pts.length - 1][0] + 20, pts[pts.length - 1][1] - e]); }
  h += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#94a3b8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  // viga superior y paneles
  h += `<line x1="${X(c0)}" y1="${yT(c0)}" x2="${X(c1)}" y2="${yT(c1)}" stroke="#1f3a60" stroke-width="4"/>`;
  const dyP = 0.12 * k, sl = (yT(c1) - yT(c0)) / (X(c1) - X(c0)), xa = X(c0) - ext * k, xb = X(c1) + ext * k;
  h += `<line x1="${xa}" y1="${yT(c0) - dyP + sl * (xa - X(c0))}" x2="${xb}" y2="${yT(c0) - dyP + sl * (xb - X(c0))}" stroke="#1e3a8a" stroke-width="6" opacity=".55"/>`;
  // columnas con su altura
  cols.forEach(o => { const c = o.c, yb = base(o), col = o.man ? '#7c3aed' : '#1f3a60';
    h += `<line x1="${X(c)}" y1="${yb}" x2="${X(c)}" y2="${yT(c)}" stroke="${col}" stroke-width="3"/><rect x="${X(c) - 7}" y="${yb - 2}" width="14" height="4" fill="${col}"/>`;
    h += `<text x="${X(c) + 5}" y="${(yb + yT(c)) / 2 + 4}" font-size="11.5" font-weight="600" fill="${col}">${o.h.toFixed(2)}${o.man ? ' ✎' : ''}</text>`; });
  pd.ejes.forEach((c, j) => {
    h += `<text x="${X(c)}" y="${y0 + 32}" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">${pd.nom(j)}</text><line x1="${X(c)}" y1="${y0 + 8}" x2="${X(c)}" y2="${y0 + 18}" stroke="#64748b"/>`;
    if(j) { const a = pd.ejes[j - 1]; h += `<text x="${(X(a) + X(c)) / 2}" y="${y0 + 16}" text-anchor="middle" font-size="10.5" fill="#64748b">${(c - a).toFixed(2)}</text>`; }
  });
  h += `<line x1="${X(c0)}" y1="${y0 + 13}" x2="${X(c1)}" y2="${y0 + 13}" stroke="#94a3b8"/>`;
  // flecha «sube»
  const ya = Math.min(yT(c0), yT(c1)) - dyP - 26, xs = pd.fin ? [X(c0) + 20, X(c1) - 20] : [X(c1) - 20, X(c0) + 20];
  h += `<line x1="${xs[0]}" y1="${ya}" x2="${xs[1]}" y2="${ya}" stroke="#b45309" stroke-width="2" marker-end="url(#pArr)"/><text x="${(xs[0] + xs[1]) / 2}" y="${ya - 6}" text-anchor="middle" font-size="12" font-weight="600" fill="#b45309">Sube hacia el eje ${pd.ejeAlto} · paneles ${pd.th}°</text>`;
  if(pts.length) h += `<text x="${pd.fin ? pts[pts.length - 1][0] + 4 : pts[0][0] - 4}" y="${(pd.fin ? pts[pts.length - 1][1] : pts[0][1]) + 18}" text-anchor="${pd.fin ? 'start' : 'end'}" font-size="11" fill="#64748b">Lámina</text>`;
  if(lin) h += `<text x="${W - 6}" y="16" text-anchor="end" font-size="11.5" font-weight="600" fill="#334155">Corte por el eje ${lin.nom}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block" role="img" aria-label="Corte en el sentido de la pendiente">${h}</svg>`;
}
function panePaneles(){
  const P = datosP(), G = plantaP(P), ro = esIng() ? '' : 'disabled', bib = S.cfg.biblioteca || {};
  const inp = (k, l, o = {}) => `<div class="f"><label>${l}</label><input data-pk="${k}" ${o.n ? 'inputmode="decimal"' : ''} value="${esc(P[k] ?? '')}" placeholder="${esc(o.ph || '')}" ${ro}/>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`;
  const sel = (k, l, ops, o = {}) => `<div class="f"><label>${l}</label><select data-pk="${k}" ${ro}>${ops.map(([v, t]) => `<option value="${esc(v)}" ${String(P[k]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`;
  const cnt = {}; if(G.ok) G.nudos.forEach(n => cnt[n.t] = (cnt[n.t] || 0) + 1);
  let Rz = null; try{ Rz = calcP(P, G); }catch(e){ console.error(e); }
  P.res = Rz ? { kg:Rz.kg, malas:Rz.cols.filter(c => !c.ok).map(c => c.id), ok:!!(Rz.cr && Rz.vp && Rz.col) && Rz.cols.every(c => c.ok) } : null;
  const malasSet = new Set(Rz ? Rz.cols.filter(c => !c.ok).map(c => c.id) : []);
  const muros = G.ok ? G.nudos.filter(n => n.t === 'muro') : [];
  const vP = G.ok ? G.vigas.filter(v => v.per).reduce((a, v) => a + v.L, 0) : 0, vI = G.ok ? G.vigas.filter(v => !v.per).reduce((a, v) => a + v.L, 0) : 0;
  pane(`
  <div class="card"><div class="ct">① Sitio y alturas</div>
    <div class="fg g4">
      ${sel('V', 'Velocidad básica del viento', AnexoA.VELOCIDADES.map(v => [v, `${v} m/s (${Math.round(v * 3.6 / 10) * 10} km/h)`]), { h:'NSR-10 Figura B.6.4-1, según el municipio' })}
      ${inp('He', 'Altura de la cubierta existente (m)', { n:1, h:'Sobre el terreno, en el punto más alto' })}
      ${inp('h', 'Altura de la columna más corta (m)', { n:1, h:'Sobre la lámina, en el lado bajo: 0.3 a 1.2 m' })}
      ${inp('th', 'Pendiente de los paneles (°)', { n:1 })}
    </div>
    <h4 class="sub">Pendiente</h4>
    <div class="fg g3">
      ${sel('sentP', 'Sentido de la pendiente', [['', `En el sentido de los rieles (${P.dirRiel !== 'Y' ? 'X' : 'Y'})`], ['X', 'Dirección X (ejes 1, 2, 3…)'], ['Y', 'Dirección Y (ejes A, B, C…)']])}
      ${G.ok ? (() => { const pd = pendP(P, G), u = pd.nom(pd.ejes.length - 1), p0 = pd.nom(0); return sel('subeA', 'Los paneles suben hacia', [['fin', `El eje ${u}`], ['ini', `El eje ${p0}`]]); })() : '<div></div>'}
      ${inp('thC', 'Pendiente de la lámina existente (°)', { n:1, ph:String(P.th ?? ''), h:'Vacío = igual a la de los paneles: todas las columnas iguales' })}
    </div>
    ${G.ok ? (() => { const pd = pendP(P, G); return `<div class="pan-corte">${svgCorteP(P, G)}</div>
      ${(() => { const ls = lineasCorteP(P, G); return ls.length > 1 ? `<div class="fg g3" style="margin-top:4px"><div class="f"><label>Ver el corte por el eje</label><select id="pCorte">${ls.map(l => `<option ${l.nom === (P.corteEje || ls[0].nom) ? 'selected' : ''}>${l.nom}</option>`).join('')}</select></div></div>` : ''; })()}
      ${alturasPHTML(P, G, pd, ro)}
      <div class="hint">Corte en el sentido de la pendiente (dirección ${pd.dir}). Alturas de las columnas sobre la lámina, en metros: de ${pd.hMin.toFixed(2)} m a ${pd.hMax.toFixed(2)} m. En morado ✎ las escritas a mano.${Math.abs(pd.th - pd.thC) > 0.01 ? ` La estructura ${pd.th > pd.thC ? 'agrega' : 'quita'} ${Math.abs(pd.th - pd.thC).toFixed(1)}° a la pendiente de la lámina.` : ''}</div>${pd.hMax > 1.2 ? `<div class="aviso">La columna más alta mide ${pd.hMax.toFixed(2)} m sobre la lámina (más de 1.2 m): revise si conviene repartir la diferencia o cambiar el sentido.</div>` : ''}`; })() : ''}
  </div>

  <div class="card"><div class="ct">② Medidas de la estructura</div>
    <div class="fg g2">
      ${inp('sepX', 'Separaciones entre ejes en X (m)', { ph:'3x2.5, 2.0', h:'«3x2.5» = tres vanos de 2.5 m; separe con comas y use punto para decimales' })}
      ${inp('sepY', 'Separaciones entre ejes en Y (m)', { ph:'5, 4', h:'Los ejes son los muros o vigas de amarre donde se apoyan las columnas' })}
    </div></div>

  <div class="card"><div class="ct">③ Paneles</div>
    <div class="fg g3">
      <div class="f"><label>Panel solar</label><select id="pPanel" ${ro}>${(bib.paneles || []).map((p, i) => `<option value="${i}" ${p.nombre === P.panel?.nombre ? 'selected' : ''}>${esc(p.nombre)} — ${p.peso} kg</option>`).join('')}</select></div>
      <div class="f"><label>Riel de montaje</label><select id="pRiel" ${ro}>${(bib.rieles || []).map((r, i) => `<option value="${i}" ${r.nombre === P.riel?.nombre ? 'selected' : ''}>${esc(r.nombre)} — apoyo cada ${r.luzMax || '?'} m</option>`).join('')}</select></div>
      ${sel('dirRiel', 'Los rieles van en', [['X', 'Dirección X (correas en Y)'], ['Y', 'Dirección Y (correas en X)']])}
    </div>
    <h4 class="sub">Organización de los paneles</h4>
    <label class="chk" style="margin:2px 0 0"><input type="checkbox" id="pVerPan" ${P.verPan ? 'checked' : ''}/> Ver la configuración de paneles sobre la estructura</label>
    ${P.verPan ? (() => { const enX = P.dirRiel !== 'Y';
      const fila = d => { const o = P['ac' + d] || {}, u = (d === 'X') === enX, e0 = d === 'X' ? 'eje 1' : 'eje A';
        return `<div class="f"><label>Acomodo en ${d}</label><select data-pac="${d}"><option value="max" ${(o.modo || 'max') === 'max' ? 'selected' : ''}>Más paneles</option><option value="centro" ${o.modo === 'centro' ? 'selected' : ''}>Centrado</option><option value="manual" ${o.modo === 'manual' ? 'selected' : ''}>Manual</option></select></div>
          ${o.modo === 'manual' ? `<div class="f"><label>${u ? `Inicio del primer panel desde el ${e0} (m)` : `Primer riel desde el ${e0} (m)`}</label><input data-pacd="${d}" inputmode="decimal" value="${esc(o.d ?? '')}" placeholder="${u ? '-0.30' : '0.10'}"/><div class="hint">${u ? 'Negativo = el riel vuela antes del eje (máx. 0.50)' : 'Mínimo 0.10 m dentro de la estructura'}</div></div>` : '<div></div>'}`; };
      return `<div class="fg g4" style="margin-top:6px">${fila('X')}${fila('Y')}</div>`; })() : ''}
    ${P.verPan ? `<div class="hint">Los paneles pueden salirse de la estructura: cada riel queda con mínimo ${BORDE_RIEL * 100} cm de estructura por fuera y vuela como máximo ${VOL_RIEL * 100} cm después del último apoyo.</div>` : '<div class="hint">Márquela para ver los paneles en la planta y escoger cómo se acomodan en cada sentido.</div>'}
  </div>

  <div class="card"><div class="ct">④ Planta y apoyos de las columnas</div>
    <div class="pan-lg">${ORDEN_AP.map(k => `<span><i style="background:${APOYOS_P[k].c || 'transparent'};${APOYOS_P[k].c ? '' : 'border:1.5px dashed #888'}"></i>${APOYOS_P[k].n}</span>`).join('')}
      ${P.verPan ? '<span><i style="background:#1e3a8a;opacity:.6"></i>Panel</span><span class="pan-lg-v"><i class="ri"></i>Riel</span>' : ''}
      <span class="pan-lg-v"><i class="vp"></i>Viga de perímetro</span><span class="pan-lg-v"><i class="vi"></i>Viga interior</span><span class="pan-lg-v"><i class="co"></i>Correa</span></div>
    <p class="hint" style="margin:4px 0 8px">Toque un nudo para cambiar lo que hay debajo de la columna. Toque un recuadro para quitar o poner paneles.</p>
    <div id="pPlanta">${G.ok ? svgPlantaP(P, G, malasSet) : '<p class="hint">Escriba al menos una separación en cada dirección.</p>'}</div>
    ${G.ok ? `<div class="pan-res">
      <div><span>Área con paneles</span><b>${G.area.toFixed(1)} m²</b></div>
      <div><span>Columnas</span><b>${G.nudos.filter(n => n.t !== 'sin').length}</b></div>
      <div><span>Vigas</span><b>${(vP + vI).toFixed(1)} m</b><small>perímetro ${vP.toFixed(1)} · interiores ${vI.toFixed(1)}</small></div>
      ${P.verPan ? (() => { const np = panelesP(P, G).length; return `<div><span>Paneles que caben</span><b>${np}</b><small>${esc(P.panel?.nombre || '')}${np ? ` · ${(np * P.panel.L * P.panel.W).toFixed(1)} m² de paneles` : ''}</small></div>`; })() : ''}
      <div><span>Correas</span><b>${G.correas.toFixed(1)} m</b><small>a máx. ${G.sMax} m (riel)</small></div></div>
      <div class="pan-ap">${ORDEN_AP.filter(k => cnt[k]).map(k => `<span>${APOYOS_P[k].n}: <b>${cnt[k]}</b>${APOYOS_P[k].det !== '—' ? ` · detalle ${APOYOS_P[k].det}` : ''}</span>`).join('')}</div>
      ${P.verPan && !panelesP(P, G).length ? '<div class="aviso err">Con ese acomodo no cabe ningún panel: revise la medida manual (el primer riel debe quedar mínimo 0.10 m dentro de la estructura y el riel no puede volar más de 0.50 m).</div>' : ''}
      ${P.verPan ? (() => { const hp = panelesP(P, G).holgura; if(!hp) return ''; const ej = hp.enX ? ['A', letraEje(G.sy.length)] : ['1', String(G.sx.length + 1)];
        const lados = [[hp.ini, ej[0]], [hp.fin, ej[1]]].filter(([g]) => g > BORDE_RIEL + 0.3);
        return lados.length ? `<div class="aviso">${lados.map(([g, e]) => `El último riel queda a ${g.toFixed(2)} m de la viga del eje ${e}: si a ${(g - BORDE_RIEL).toFixed(2)} m hacia adentro hay muro o viga de amarre, puede correr ese eje hasta ahí y la estructura queda más pequeña (10 cm después del riel).`).join('<br>')}</div>` : ''; })() : ''}
      ${muros.length ? `<div class="aviso err">⚠ ${muros.map(n => n.id).join(', ')}: muro sin viga de amarre. No hay detalle tipo para anclar en ladrillo hueco: corra la columna hasta una viga o revise el caso aparte.</div>` : ''}
      <h4 class="sub">Apoyos existentes</h4>
      <div class="fg g3">
        ${inp('lConf', 'Separación de columnas de confinamiento (m)', { n:1, ph:'3.0', h:'Tramo de la viga de amarre donde caen las columnas' })}
        ${inp('MnAm', 'Viga de amarre: φMn hacia arriba (kN·m)', { n:1, ph:'7.5', h:'7.5 ≈ viga de 15 × 20 cm con 4 barras No. 3' })}
        ${inp('tCanal', 'Espesor del fondo de las vigas canal (cm)', { n:1, ph:'10', h:'Mínimo 10 cm para el detalle D2' })}
      </div>` : ''}
  </div>
  ${resultadosPHTML(P, Rz)}
  ${(() => { let Dz = null; try{ Dz = despieceP(P, G, Rz); }catch(e){ console.error(e); } return despiecePHTML(P, Dz) + costoPHTML(P, Dz, G, ro) + memoriaCardP(P, G, Rz, ro); })()}`);
  const pn = $('#pane');
  $$('[data-pk]', pn).forEach(el => el.onchange = el.oninput = e => {
    const k = el.dataset.pk, v = el.value; P[k] = ['V', 'h', 'He', 'th', 'thC', 'lConf', 'MnAm', 'tCanal'].includes(k) ? (parseFloat(String(v).replace(',', '.')) || v) : v;
    guardarMemoria(); if(e.type === 'change' || ['sepX', 'sepY'].includes(k)) redibujarP(k);
  });
  if($('#pPanel')) $('#pPanel').onchange = e => { P.panel = { ...(bib.paneles[e.target.value]) }; guardarMemoria(); if(P.verPan) panePaneles(); };
  $$('[data-pac]', pn).forEach(el => el.onchange = () => { const k = 'ac' + el.dataset.pac; P[k] = { ...(P[k] || {}), modo:el.value }; guardarMemoria(); panePaneles(); });
  $$('[data-pacd]', pn).forEach(el => el.onchange = () => { const k = 'ac' + el.dataset.pacd; P[k] = { ...(P[k] || {}), d:el.value }; guardarMemoria(); panePaneles(); });
  $$('[data-pc]', pn).forEach(el => el.onchange = () => { P.cantMan = P.cantMan || {}; const v = parseFloat(String(el.value).replace(',', '.'));
    if(v > 0) P.cantMan[el.dataset.pc] = v; else delete P.cantMan[el.dataset.pc]; guardarMemoria(); setTimeout(redibujarP, 0); });
  $$('[data-pp]', pn).forEach(el => el.onchange = () => { P.precios = P.precios || {}; const k = el.dataset.pp, v = /^p(A|I|U|Iva)$/.test(k) ? String(el.value).replace(',', '.').replace(/[^\d.]/g, '') : String(el.value).replace(/[^\d]/g, '');
    if(k === 'tubo'){ P.precios.tubo = P.precios.tubo || {}; P.precios.tubo[el.dataset.pps] = v; } else P.precios[k] = v; guardarMemoria(); setTimeout(redibujarP, 0); });
  if($('#pPrecDef')) $('#pPrecDef').onclick = async () => { const b = S.cfg.biblioteca = S.cfg.biblioteca || {}; b.preciosP = precioP(P);
    try{ if(typeof guardarBiblioteca === 'function') await guardarBiblioteca(); toast('Precios guardados como precios por defecto.'); }catch(e){ toast('No se pudieron guardar los precios.'); } };
  if($('#pImprimir')) $('#pImprimir').onclick = () => imprimirPaneles();
  if($('#pMemCosto')) $('#pMemCosto').onchange = e => { P.memCosto = e.target.checked; guardarMemoria(); };
  if($('#pCorte')) $('#pCorte').onchange = e => { P.corteEje = e.target.value; guardarMemoria(); panePaneles(); };
  $$('[data-ph]', pn).forEach(el => el.onchange = () => { P.hMan = P.hMan || {}; const v = parseFloat(String(el.value).replace(',', '.'));
    if(v > 0) P.hMan[el.dataset.ph] = v; else delete P.hMan[el.dataset.ph]; P.altAbierta = true; guardarMemoria(); setTimeout(redibujarP, 0); });
  if($('#pHBorrar')) $('#pHBorrar').onclick = () => { P.hMan = {}; guardarMemoria(); panePaneles(); };
  const dAlt = $('.pan-alt', pn); if(dAlt) dAlt.ontoggle = () => { P.altAbierta = dAlt.open; };
  if($('#pVerPan')) $('#pVerPan').onchange = e => { P.verPan = e.target.checked; guardarMemoria(); panePaneles(); };
  if($('#pRiel')) $('#pRiel').onchange = e => { P.riel = { ...(bib.rieles[e.target.value]) }; guardarMemoria(); panePaneles(); };
  if(!ro) activarPlantaP(P);
}
// Redibuja sin perder el foco del campo que se está escribiendo
function redibujarP(k){
  const ae = document.activeElement, foco = ae?.dataset?.pk ? `[data-pk="${ae.dataset.pk}"]` : ae?.dataset?.ph ? `[data-ph="${ae.dataset.ph}"]` : ae?.dataset?.pc ? `[data-pc="${ae.dataset.pc}"]` : ae?.dataset?.pp ? `[data-pp="${ae.dataset.pp}"]${ae.dataset.pps ? `[data-pps="${ae.dataset.pps}"]` : ''}` : null, pos = ae?.selectionStart;
  panePaneles();
  if(foco){ const el = $(foco); if(el){ el.focus(); try{ el.setSelectionRange(pos, pos); }catch(e){} } }
}
function activarPlantaP(P){
  const sv = $('#pPlanta'); if(!sv) return;
  const act = e => {
    const n = e.target.closest('[data-pn]'), c = e.target.closest('[data-pc]');
    if(n){ const G = plantaP(P), nd = G.nudos.find(x => x.id === n.dataset.pn); if(!nd) return;
      let t = ORDEN_AP[(ORDEN_AP.indexOf(nd.t) + 1) % ORDEN_AP.length];
      if(t === 'sin' && nd.esq){ t = 'amarre'; toast(`${nd.id} es una esquina del perímetro: siempre lleva columna.`); }
      P.nudos = P.nudos || {}; if(t === 'amarre') delete P.nudos[nd.id]; else P.nudos[nd.id] = t;
      guardarMemoria(); panePaneles(); return; }
    if(c){ P.off = P.off || {}; const key = c.dataset.pc;
      if(P.off[key]) delete P.off[key]; else { P.off[key] = true; if(!plantaP(P).nudos.length){ delete P.off[key]; return toast('Debe quedar al menos un recuadro con paneles.'); } }
      guardarMemoria(); panePaneles(); }
  };
  sv.onclick = act;
  sv.onkeydown = e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); act(e); } };
}
// Paso listo: planta definida sin columnas sobre muro sin viga (etapa 1)
function estadoPanelesP(){ const P = S.m.anexos?.P; if(!P) return ''; const G = plantaP(P); if(!G.ok) return 'wip'; return P.res?.ok ? 'ok' : 'wip'; }

/* ═══ Etapa 2 (28-dic): resultados ═══
   Piezas: correas (perpendiculares a los rieles, a la separación real de cada vano ≤ luz máxima del riel),
   vigas portantes (perpendiculares a las correas: reciben las correas), vigas de borde (paralelas a las correas,
   amarran los pórticos) y columnas (pórticos de base articulada y unión superior rígida: M = H·h).
   Cada familia lleva UN perfil (el más liviano que cumple la luz y el ancho aferente más desfavorables).
   Luces: los tramos de viga se cuentan entre nudos CON columna (un nudo «sin columna» alarga el tramo).
   Cargas: paneles + rieles (biblioteca) + peso de las correas por m², Lr = 0.50 kN/m² (mantenimiento),
   viento B.6.5 de cubierta libre, componentes y revestimiento, zona 3 (del lado seguro). Combinaciones B.2.4.
   Columna: Pu = máx(1.4D; 1.2D + 1.6Lr + 0.8W; 1.2D + 1.6W + 0.5Lr), Tu (levantamiento) = 1.6W_succ − 0.9D,
   H = máx(1.6·W·sen θ; Cs·D) con Cs = 0.375 supuesto (Aa 0.25, R 2), M = H·h, K = 2.1 (pórtico desplazable de base articulada).
   Apoyos: D1 viga de amarre (anclaje ⅝" ≈ 9.9 kN; la viga de amarre entre columnas de confinamiento separadas Lc
   con M = Tu·Lc/4 ≤ φMn), D2 fondo de canal (≈ 11.9 kN; fondo ≥ 10 cm), muro sin viga = sin solución tipo. */
const CS_P = 0.375, LR_P = 0.50, CAP_D1 = 9.9, CAP_D2 = 11.9;
const CAT_P = () => [...Correas.CAT_HSS, [200,100,5], [250,150,5]].map(([H, B, t]) => ({ H, B, t, kg:Correas.propsHSS(H, B, t).kgm })).sort((a, b) => a.kg - b.kg);
const COL_P = [[75,3],[90,3],[100,3],[100,4],[120,4],[150,5]];
function calcP(P, G){
  if(!G.ok) return null;
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : NaN; };
  const V = num(P.V) || 28, h = Math.max(num(P.h) || 0.6, 0.3), He = num(P.He) || 6, th = num(P.th) || 0, enX = P.dirRiel !== 'Y';
  const Lx = G.X[G.X.length - 1], Ly = G.Y[G.Y.length - 1], pd = pendP(P, G), Ls = pd.dir === 'X' ? Lx : Ly, Lo = pd.dir === 'X' ? Ly : Lx;
  const aCorr = pd.dir === (enX ? 'X' : 'Y') ? th : 0, aPort = th - aCorr;   // correas ⊥ pendiente → llevan la componente de la pendiente
  const sMax = G.sMax, rad = th * Math.PI / 180;
  // R para Correas.revisar: viento de cubierta libre (CyR, zona 3). AnexoA mide la pendiente sobre W → Hr con W.
  const Rbase = otrasKg => { const R = Correas.defaults(); R.cub = { perfil:'otra', calibre:26, wManual:'' }; R.paneles = true;
    R.panel = { ...P.panel }; R.riel = { ...P.riel }; R.nRieles = 2; R.Lr = LR_P; R.otras = otrasKg;
    R.viento = { ...R.viento, tipoEd:'libre', V, L:Ls, W:Lo, He:He + pd.hMin, Hr:He + pd.hMin + Ls * Math.tan(rad), rug:'B', zona:'3' }; return R; };
  const ctx = R => ({ area:Correas.cargasArea(R, AnexoA, S.cfg?.biblioteca), AnexoA, g:Correas.geomViento(R.viento) });
  const CAT = CAT_P();
  const mejor = (R, base) => { for(const x of CAT){ const r = Correas.revisar(R, { ...Correas.nuevaCorrea('met', 1), sec:'HSS', acero:'A500B', apoyo:'simple', ...base, H:x.H, B:x.B, tH:x.t }, ctx(R));
      if(r.ok && r.cumple) return { ...x, r }; } return null; };
  // ── correas: perpendiculares a los rieles; luz = vano en la dirección de la correa; separación real del vano
  const corr = []; for(let i = 0; i < G.sx.length; i++) for(let j = 0; j < G.sy.length; j++) if(G.on(i, j)){
    const a = enX ? G.sx[i] : G.sy[j], L = enX ? G.sy[j] : G.sx[i], n = Math.ceil(a / sMax);
    corr.push({ L, s:a / n, nInt:n - 1, a }); }
  if(!corr.length) return null;
  const Lc = Math.max(...corr.map(c => c.L)), sc = Math.max(...corr.map(c => c.s));
  const R0 = Rbase(0), cr = mejor(R0, { s:sc, L:Lc, alfa:aCorr });
  const kgCorr = cr ? cr.kg : 0, otras = kgCorr / sc;                    // peso de las correas repartido por m²
  // ── tramos de viga entre nudos con columna (por eje); portantes = perpendiculares a las correas
  const conCol = new Set(G.nudos.filter(n => n.t !== 'sin').map(n => n.id)), idN = (i, j) => `${letraEje(j)}-${i + 1}`;
  const tramos = [];
  // Un tramo que termina en un nudo «sin columna» al final de la línea (o antes de un hueco) se apoya en la viga que llega ahí (`sobreViga`)
  const recorrer = (dir) => { const nL = dir === 'X' ? G.Y.length : G.X.length, nS = dir === 'X' ? G.sx.length : G.sy.length;
    for(let k = 0; k < nL; k++){ let ini = null, L = 0, trib = 0, n0 = 0, per = false, ult = null;
      const cerrar = (b, sobre) => { if(ini !== null && L > 0) tramos.push({ dir, eje:dir === 'X' ? letraEje(k) : String(k + 1), a:dir === 'X' ? idN(ini, k) : idN(k, ini), b, L, trib, per, nSeg:n0, sobreViga:!!sobre }); ini = null; L = 0; trib = 0; n0 = 0; per = false; };
      for(let q = 0; q < nS; q++){
        const v = G.vigas.find(b => b.dir === dir && (dir === 'X' ? b.j === k && b.i === q : b.i === k && b.j === q));
        if(!v){ cerrar(ult, true); continue; }
        if(ini === null) ini = q;
        const tA = dir === 'X' ? ((G.on(q, k - 1) ? G.sy[k - 1] / 2 : 0) + (G.on(q, k) ? G.sy[k] / 2 : 0)) : ((G.on(k - 1, q) ? G.sx[k - 1] / 2 : 0) + (G.on(k, q) ? G.sx[k] / 2 : 0));
        L += v.L; trib = Math.max(trib, tA); n0++; per = per || v.per;
        const fin = dir === 'X' ? idN(q + 1, k) : idN(k, q + 1); ult = fin;
        if(conCol.has(fin)) cerrar(fin);
      }
      cerrar(ult, true); } };
  recorrer('X'); recorrer('Y');
  const dirPort = enX ? 'X' : 'Y';                                       // correas en Y cuando los rieles van en X → las portantes van en X
  const port = tramos.filter(t => t.dir === dirPort), bord = tramos.filter(t => t.dir !== dirPort);
  const Rv = Rbase(otras);
  const vp = port.length ? mejor(Rv, { s:Math.max(...port.map(t => t.trib)), L:Math.max(...port.map(t => t.L)), alfa:aPort }) : null;
  const vb = bord.length ? mejor(Rv, { s:sMax, L:Math.max(...bord.map(t => t.L)), alfa:aCorr }) : null;
  // ── reacciones en las columnas (tramos simplemente apoyados): D, Lr y viento por metro de viga
  const area = Correas.cargasArea(Rv, AnexoA, S.cfg?.biblioteca), qD = area.qD;          // kN/m² (paneles + rieles + correas)
  const wv = vp?.r?.q?.w, pP = wv?.ok ? wv.dPres : 0.4, pS = wv?.ok ? wv.dSucc : 0.4;
  const reac = {}; G.nudos.forEach(n => { if(n.t !== 'sin') reac[n.id] = { D:0, Lr:0, Wp:0, Ws:0 }; });
  const sumar = (t, kgm, trib) => { const w = { D:qD * trib + kgm * 9.81 / 1000, Lr:LR_P * trib * Math.cos(rad), Wp:pP * trib, Ws:pS * trib };
    for(const id of [t.a, t.b]) if(reac[id]) for(const k in w) reac[id][k] += w[k] * t.L / 2; };
  port.forEach(t => sumar(t, vp?.kg || 0, t.trib)); bord.forEach(t => sumar(t, vb?.kg || 0, 0));   // el área ya entra completa por las portantes; las de borde solo suman su peso
  // ── columnas
  const Fy = 317, E = 200000, bMin = Math.max(75, vp?.B || 0, vb?.B || 0);
  const hMax = pd.hMax, colDe = (Pu, Mu) => { for(const [b, t] of COL_P){ if(b < bMin) continue; const Pp = Correas.propsHSS(b, b, t), r = Math.sqrt(Pp.Ix / Pp.A), lam = 2.1 * hMax * 1000 / r, Fe = Math.PI ** 2 * E / lam ** 2,
      Fcr = Fy / Fe <= 2.25 ? 0.658 ** (Fy / Fe) * Fy : 0.877 * Fe, phiPn = 0.9 * Fcr * Pp.A / 1000, phiMn = 0.9 * Correas.MnHSS(Pp.B, Pp.H, Pp.t, Pp.Ix, Pp.Zx, Fy).Mn / 1e6, pr = Pu / phiPn,
      q = pr >= 0.2 ? pr + 8 / 9 * Mu / phiMn : pr / 2 + Mu / phiMn; if(q <= 1) return { b, t, kg:Pp.kgm, q, phiPn, phiMn, lam, Pu, Mu, r }; } return null; };
  const cols = G.nudos.filter(n => n.t !== 'sin').map(n => { const r = reac[n.id];
    const Pu = Math.max(1.4 * r.D, 1.2 * r.D + 1.6 * r.Lr + 0.8 * r.Wp, 1.2 * r.D + 1.6 * r.Wp + 0.5 * r.Lr), Tu = 1.6 * r.Ws - 0.9 * r.D;
    const hc = pd.altNudo(n), H = Math.max(1.6 * Math.max(r.Wp, r.Ws) * Math.sin(rad), CS_P * r.D), Mu = H * hc;
    let cap = null, Mam = null, ok = true, nota = '';
    if(n.t === 'amarre'){ cap = CAP_D1; const Lcf = num(P.lConf) || 3.0, Mn = num(P.MnAm) || 7.5; Mam = Math.max(Tu, 0) * Lcf / 4;
      ok = Tu <= cap && Mam <= Mn; nota = ok ? '' : (Tu > cap ? 'El anclaje no alcanza: acerque las columnas (menos área por columna)' : 'La viga de amarre no aguanta el jalón en la mitad del tramo: acerque la columna a una de confinamiento o ponga columnas más seguidas'); }
    else if(n.t === 'canal'){ cap = CAP_D2; const tc = num(P.tCanal) || 10; ok = Tu <= cap && tc >= 10; nota = ok ? '' : (tc < 10 ? 'Fondo de la canal menor de 10 cm: el anclaje no tiene profundidad suficiente' : 'El anclaje no alcanza: acerque las columnas'); }
    else { ok = false; nota = 'Muro sin viga de amarre: no hay detalle tipo'; }
    return { ...n, ...r, hc, Pu, Tu, H, Mu, cap, Mam, ok, nota }; });
  const Pmax = Math.max(...cols.map(c => c.Pu)), Mmax = Math.max(...cols.map(c => c.Mu));
  const col = colDe(Pmax, Mmax);
  // ── kilos de acero
  const mCorr = corr.reduce((a, c) => a + c.L * c.nInt, 0), mPort = port.reduce((a, t) => a + t.L, 0), mBord = bord.reduce((a, t) => a + t.L, 0);
  const kg = (cr ? cr.kg * mCorr : 0) + (vp ? vp.kg * mPort : 0) + (vb ? vb.kg * mBord : 0) + (col ? col.kg * cols.reduce((a, c) => a + c.hc + 0.1, 0) : 0);
  return { cr, Lc, sc, vp, vb, port, bord, col, cols, corr, area, pd, V, rad, qD, pP, pS, mCorr, mPort, mBord, kg, kgm2:kg / G.area, th, h, hMin:pd.hMin, hMax:pd.hMax,
    LvMax:{ p:port.length ? Math.max(...port.map(t => t.L)) : 0, b:bord.length ? Math.max(...bord.map(t => t.L)) : 0 } };
}
function resultadosPHTML(P, Rz){
  if(!Rz) return '';
  const f = (x, d = 2) => Correas.fmt(x, d), per = x => x ? `${x.H}×${x.B}×${x.t}` : '<span class="estado no">No hay tubo del catálogo que cumpla</span>';
  const fila = (n, x, luz, s, dc) => `<tr><td>${n}</td><td><b>${per(x)}</b></td><td class="n">${f(luz)} m</td><td class="n">${s}</td><td class="n">${x ? f(dc) : '—'}</td><td class="n">${x ? f(x.kg) : '—'}</td></tr>`;
  const malas = Rz.cols.filter(c => !c.ok);
  return `<div class="card"><div class="ct">⑤ Resultados${malas.length || !Rz.cr || !Rz.vp || !Rz.col ? pill('no', 'Revisar') : pill('ok', 'Cumple')}</div>
    <h4 class="sub">Perfiles (tubo estructural A500 Gr. B)</h4>
    <div class="tw"><table class="t"><thead><tr><th>Pieza</th><th>Perfil</th><th class="n">Luz que controla</th><th class="n">Ancho aferente</th><th class="n">Relación D/C</th><th class="n">kg/m</th></tr></thead><tbody>
      ${fila('Correas', Rz.cr, Rz.Lc, `${f(Rz.sc)} m`, Rz.cr?.r?.max)}
      ${fila('Vigas portantes (reciben las correas)', Rz.vp, Rz.LvMax.p, Rz.port.length ? `${f(Math.max(...Rz.port.map(t => t.trib)))} m` : '—', Rz.vp?.r?.max)}
      ${fila('Vigas de borde (paralelas a las correas)', Rz.vb, Rz.LvMax.b, '—', Rz.vb?.r?.max)}
      <tr><td>Columnas (${Rz.cols.length})</td><td><b>${Rz.col ? `${Rz.col.b}×${Rz.col.b}×${Rz.col.t}` : '<span class="estado no">No cumple ninguna</span>'}</b></td><td class="n">h = ${Math.abs(Rz.hMax - Rz.hMin) < 0.005 ? f(Rz.h) : `${f(Rz.hMin)} a ${f(Rz.hMax)}`} m</td><td class="n">—</td><td class="n">${Rz.col ? f(Rz.col.q) : '—'}</td><td class="n">${Rz.col ? f(Rz.col.kg) : '—'}</td></tr>
    </tbody></table></div>
    <div class="hint">Cargas: paneles, rieles y correas ${f(Rz.qD)} kN/m² · viva de mantenimiento ${f(LR_P)} kN/m² · viento de diseño ${f(Rz.pP)} kN/m² de presión y ${f(Rz.pS)} kN/m² de succión (NSR-10 B.6.5, zona de borde). Columnas: pórtico de base articulada con la unión superior soldada; momento = H·h. La columna es como mínimo tan ancha como la viga que recibe.</div>
    <div class="pan-res" style="margin-top:10px">
      <div><span>Acero de la estructura</span><b>${f(Rz.kg, 0)} kg</b><small>${f(Rz.kgm2, 1)} kg por m² de planta</small></div>
      <div><span>Correas</span><b>${f(Rz.mCorr, 1)} m</b></div><div><span>Vigas</span><b>${f(Rz.mPort + Rz.mBord, 1)} m</b></div><div><span>Columnas</span><b>${Rz.cols.length}</b></div></div>
    <h4 class="sub">Columnas y sus apoyos</h4>
    <div class="tw"><table class="t"><thead><tr><th>Columna</th><th>Apoyo</th><th class="n">Altura (m)</th><th class="n">Pu (kN)</th><th class="n">Jalón Tu (kN)</th><th class="n">Anclaje (kN)</th><th class="n">Viga de amarre M / φMn</th><th>Resultado</th></tr></thead><tbody>
      ${Rz.cols.map(c => `<tr><td>${c.id}</td><td>${APOYOS_P[c.t].n}${APOYOS_P[c.t].det !== '—' ? ` (${APOYOS_P[c.t].det})` : ''}</td><td class="n">${f(c.hc)}</td><td class="n">${f(c.Pu, 1)}</td><td class="n">${f(Math.max(c.Tu, 0), 1)}</td><td class="n">${c.cap ? f(c.cap, 1) : '—'}</td>
        <td class="n">${c.Mam != null ? `${f(c.Mam, 1)} / ${f(Correas.num(P.MnAm, 7.5), 1)}` : '—'}</td><td>${c.ok ? '<span class="estado ok">Cumple</span>' : `<span class="estado no">No cumple</span><div class="hint">${esc(c.nota)}</div>`}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="hint">Anclajes: D1 = 2 anclajes químicos de 5/8" a 125 mm en la viga de amarre · D2 = 2 de 1/2" a 65 mm en el fondo de la canal (concreto de 21 MPa fisurado). La viga de amarre se revisa con el jalón en la mitad del tramo entre columnas de confinamiento: M = Tu·Lc/4.</div>
  </div>`;
}

/* ═══ Etapa 3 (28-dic): despiece en barras de 6 m y costo ═══
   Piezas a ejes (centro a centro; en taller se descuenta lo que pida el detalle): correas interiores de cada recuadro,
   tramos de vigas entre columnas (si pasan de la barra se parten en partes iguales con empalme D6), columnas con su altura.
   Corte: primero las piezas más largas, cada una en la barra que menos sobrante deje (ajuste óptimo), con 3 mm de disco.
   Platinas: base D1 250×150×9.5 / D2 200×150×9.5 y tapa (b + 20)² × 6.4 por columna; 2 anclajes por columna (⅝" D1, ½" D2). */
const BARRA_P = 6.0, DISCO_P = 0.003;
const perNom = x => x ? `${x.H}×${x.B}×${x.t}` : '';
function manP(P, k){ const v = parseFloat(String(P.cantMan?.[k] ?? '').replace(',', '.')); return v > 0 ? v : null; }
function despieceP(P, G, Rz){
  if(!Rz) return null;
  const grupos = new Map(), add = (nom, kgm, L, uso, donde = '') => { if(!nom || !(L > 0)) return;
    if(!grupos.has(nom)) grupos.set(nom, { nom, kgm, piezas:[] });
    const n = L > BARRA_P ? Math.ceil(L / (BARRA_P - DISCO_P)) : 1;
    for(let i = 0; i < n; i++) grupos.get(nom).piezas.push({ L:Math.round(L / n * 1000) / 1000, uso:n > 1 ? `${uso} (parte de ${n}, empalme D6)` : uso, donde }); };
  const corr = Rz.corr || [];
  corr.forEach(c => { for(let k = 0; k < c.nInt; k++) add(perNom(Rz.cr), Rz.cr?.kg, c.L, 'Correa'); });
  Rz.port.forEach(t => add(perNom(Rz.vp), Rz.vp?.kg, t.L, 'Viga portante', `eje ${t.eje}`));
  Rz.bord.forEach(t => add(perNom(Rz.vb), Rz.vb?.kg, t.L, 'Viga de borde', `eje ${t.eje}`));
  if(Rz.col) Rz.cols.forEach(c => add(`${Rz.col.b}×${Rz.col.b}×${Rz.col.t}`, Rz.col.kg, Math.round(c.hc * 100) / 100, 'Columna', c.id));
  const perfiles = [...grupos.values()].map(g => {
    const orden = [...g.piezas].sort((a, b) => b.L - a.L), barras = [];
    for(const p of orden){ let mejor = null;
      for(const b of barras){ const libre = BARRA_P - b.usado - (b.cortes.length ? DISCO_P : 0); if(libre >= p.L - 1e-9 && (!mejor || libre < mejor.libre)) mejor = { b, libre }; }
      if(mejor){ mejor.b.usado += p.L + (mejor.b.cortes.length ? DISCO_P : 0); mejor.b.cortes.push(p); } else barras.push({ usado:p.L, cortes:[p] }); }
    const usado = g.piezas.reduce((a, p) => a + p.L, 0), lista = new Map();
    g.piezas.forEach(p => { const k = `${p.L.toFixed(2)}|${p.uso}`, o = lista.get(k) || { L:p.L, uso:p.uso, n:0, donde:[] };
      o.n++; if(p.donde && !o.donde.includes(p.donde)) o.donde.push(p.donde); lista.set(k, o); });
    return { ...g, barras, nBarras:barras.length, usado, aprov:usado / (barras.length * BARRA_P), kg:barras.length * BARRA_P * g.kgm, lista:[...lista.values()].sort((a, b) => b.L - a.L),
      sobras:barras.map(b => BARRA_P - b.usado - DISCO_P * (b.cortes.length - 1)).filter(x => x >= 0.30) };
  });
  const placas = { D1:0, D2:0, tapa:0, kg:0 }, anc = { '5/8':0, '1/2':0 };
  Rz.cols.forEach(c => { const D2 = c.t === 'canal';
    placas[D2 ? 'D2' : 'D1']++; placas.kg += (D2 ? 0.20 : 0.25) * 0.15 * 0.0095 * 7850;
    anc[D2 ? '1/2' : '5/8'] += 2;
    if(Rz.col){ placas.tapa++; placas.kg += ((Rz.col.b + 20) / 1000) ** 2 * 0.0064 * 7850; } });
  // Cantidades a mano (28-dic, pedido de Amo: «tiene mucho desperdicio»): `P.cantMan{'tubo<nom>': barras, a58, a12, sello, plat, mo}`; vacío = la calculada
  const man = k => manP(P, k), ancAuto = { ...anc };
  perfiles.forEach(p => { const v = man('tubo' + p.nom); p.nAuto = p.nBarras; if(v){ p.nBarras = Math.round(v); p.aprov = p.usado / (p.nBarras * BARRA_P); p.kg = p.nBarras * BARRA_P * p.kgm; p.man = true; p.corto = p.nBarras * BARRA_P < p.usado - 1e-6; } });
  if(anc['5/8'] && man('a58')) anc['5/8'] = Math.round(man('a58'));
  if(anc['1/2'] && man('a12')) anc['1/2'] = Math.round(man('a12'));
  const nSello = man('sello') ? Math.round(man('sello')) : Rz.cols.length;
  const kgPerf = perfiles.reduce((a, p) => a + p.kg, 0);
  const kgNeto = perfiles.reduce((a, p) => a + p.usado * p.kgm, 0) + placas.kg;
  return { perfiles, placas, anc, ancAuto, nSello, kgPerf, kg:kgPerf + placas.kg, kgNeto, nCol:Rz.cols.length };
}
function svgBarrasP(p){
  const W = 560, h = 14, gap = 5, n = Math.min(p.barras.length, 40), H = n * (h + gap) + 4, k = (W - 60) / BARRA_P;
  let s = ''; p.barras.slice(0, n).forEach((b, i) => { const y = 2 + i * (h + gap); let x = 50;
    s += `<text x="44" y="${y + 11}" text-anchor="end" font-size="10" fill="#64748b">${i + 1}</text><rect x="50" y="${y}" width="${BARRA_P * k}" height="${h}" fill="#f1f5f9" stroke="#cbd5e1"/>`;
    b.cortes.forEach((c, j) => { const w = c.L * k; s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${j % 2 ? '#93c5fd' : '#60a5fa'}" stroke="#fff"><title>${c.uso}${c.donde ? ' ' + c.donde : ''}: ${c.L.toFixed(2)} m</title></rect>${w > 34 ? `<text x="${x + w / 2}" y="${y + 11}" text-anchor="middle" font-size="9.5" fill="#0f172a">${c.L.toFixed(2)}</text>` : ''}`; x += w + DISCO_P * k; }); });
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block" role="img" aria-label="Cortes en barras de 6 m">${s}</svg>${p.barras.length > n ? `<div class="hint">… y ${p.barras.length - n} barras más.</div>` : ''}`;
}
function despiecePHTML(P, Dz){
  if(!Dz || !Dz.perfiles.length) return '';
  const f = (x, d = 2) => Correas.fmt(x, d);
  const tabla = Dz.perfiles.map(p => `<h4 class="sub">Tubo ${p.nom} · ${p.nBarras} barra${p.nBarras > 1 ? 's' : ''} de 6 m${p.man ? ` (a mano; la app calculó ${p.nAuto})` : ''} · aprovechamiento ${Math.round(p.aprov * 100)} %</h4>${p.corto ? `<div class="aviso err">Con ${p.nBarras} barras no alcanza: las piezas suman ${Correas.fmt(p.usado, 1)} m.</div>` : ''}
    <div class="tw"><table class="t"><thead><tr><th>Pieza</th><th class="n">Largo (m)</th><th class="n">Cantidad</th><th>Dónde</th></tr></thead><tbody>
      ${p.lista.map(o => `<tr><td>${esc(o.uso)}</td><td class="n">${f(o.L)}</td><td class="n">${o.n}</td><td>${o.donde.length ? esc(o.donde.join(', ')) : '—'}</td></tr>`).join('')}
    </tbody></table></div>
    <details class="pan-alt"><summary>Ver cómo se cortan las barras</summary>${svgBarrasP(p)}${p.sobras.length ? `<div class="hint">Sobrantes útiles (≥ 0.30 m): ${p.sobras.map(x => f(x)).join(', ')} m</div>` : ''}</details>`).join('');
  return `<div class="card"><div class="ct">⑥ Despiece</div>
    <p class="hint" style="margin:0 0 6px">Largos a ejes (centro a centro), en barras de 6 m y con 3 mm de corte. Las piezas más largas que la barra se parten en partes iguales con el empalme D6.</p>
    ${tabla}
    <h4 class="sub">Platinas y anclajes</h4>
    <div class="tw"><table class="t"><thead><tr><th>Elemento</th><th>Medida</th><th class="n">Cantidad</th></tr></thead><tbody>
      ${Dz.placas.D1 ? `<tr><td>Placa base sobre viga de amarre (D1)</td><td>250 × 150 × 9.5 mm</td><td class="n">${Dz.placas.D1}</td></tr>` : ''}
      ${Dz.placas.D2 ? `<tr><td>Placa base en fondo de canal (D2)</td><td>200 × 150 × 9.5 mm</td><td class="n">${Dz.placas.D2}</td></tr>` : ''}
      ${Dz.placas.tapa ? `<tr><td>Placa de tapa de columna (D4)</td><td>${(Dz.perfiles.find(p => /^(\d+)×\1×/.test(p.nom))?.nom || '').replace(/^(\d+).*/, (m, b) => `${+b + 20} × ${+b + 20}`)} × 6.4 mm</td><td class="n">${Dz.placas.tapa}</td></tr>` : ''}
      ${Dz.anc['5/8'] ? `<tr><td>Anclaje químico 5/8" (varilla roscada + epóxico)</td><td>hef 125 mm</td><td class="n">${Dz.anc['5/8']}</td></tr>` : ''}
      ${Dz.anc['1/2'] ? `<tr><td>Anclaje químico 1/2" (varilla roscada + epóxico)</td><td>hef 65 mm</td><td class="n">${Dz.anc['1/2']}</td></tr>` : ''}
      <tr><td>Sello pasa-cubierta (D3)</td><td>uno por columna</td><td class="n">${Dz.nSello}</td></tr>
    </tbody></table></div>
    <div class="pan-res" style="margin-top:10px"><div><span>Acero comprado</span><b>${f(Dz.kg, 0)} kg</b><small>tubos ${f(Dz.kgPerf, 0)} kg (barras completas) · platinas ${f(Dz.placas.kg, 0)} kg</small></div><div><span>Acero instalado</span><b>${f(Dz.kgNeto, 0)} kg</b><small>sin los sobrantes</small></div></div>
  </div>`;
}
// Precios: P.precios {tubo:{'150×50×3': $/barra}, plat:$/kg, a58, a12, sello, mo:$/kg}; vacíos = no se suman. «Guardar como precios por defecto» → biblioteca.preciosP
function precioP(P){ const d = S.cfg?.biblioteca?.preciosP || {}, p = P.precios || {}; return { ...d, ...p, tubo:{ ...(d.tubo || {}), ...(p.tubo || {}) } }; }
function costoPHTML(P, Dz, G, ro){
  if(!Dz || !Dz.perfiles.length) return '';
  const pr = precioP(P), n = v => { const x = parseFloat(String(v ?? '').replace(/[.\s]/g, '').replace(',', '.')); return isFinite(x) ? x : NaN; };
  const $$f = x => isFinite(x) ? '$ ' + Math.round(x).toLocaleString('es-CO') : '—';
  const inp = (k, v, sub) => `<input data-pp="${k}" ${sub ? `data-pps="${esc(sub)}"` : ''} inputmode="numeric" value="${esc(v ?? '')}" placeholder="$" ${ro} style="max-width:130px;text-align:right"/>`;
  const { filas, tot, falta, directo, aiu } = costoFilasP(P, Dz);
  const np = P.verPan ? panelesP(P, G).length : 0;
  return costoHTMLde(filas, tot, falta, np, G, inp, $$f, ro, pr, directo, aiu);
}
function costoFilasP(P, Dz){
  const pr = precioP(P), n = v => { const x = parseFloat(String(v ?? '').replace(/[.\s]/g, '').replace(',', '.')); return isFinite(x) ? x : NaN; };
  const filas = [];
  const mc = (k, auto) => manP(P, k) ?? auto;
  Dz.perfiles.forEach(p => filas.push({ t:`Tubo ${p.nom}`, c:p.nBarras, auto:p.nAuto, ck:'tubo' + p.nom, corto:p.corto, usado:p.usado, u:'barra de 6 m', pu:n(pr.tubo[p.nom]), k:'tubo', s:p.nom }));
  filas.push({ t:'Platinas (placas base y de tapa)', c:mc('plat', Math.ceil(Dz.placas.kg)), auto:Math.ceil(Dz.placas.kg), ck:'plat', u:'kg', pu:n(pr.plat), k:'plat' });
  if(Dz.anc['5/8']) filas.push({ t:'Anclaje químico 5/8"', c:Dz.anc['5/8'], auto:Dz.ancAuto['5/8'], ck:'a58', u:'und', pu:n(pr.a58), k:'a58' });
  if(Dz.anc['1/2']) filas.push({ t:'Anclaje químico 1/2"', c:Dz.anc['1/2'], auto:Dz.ancAuto['1/2'], ck:'a12', u:'und', pu:n(pr.a12), k:'a12' });
  filas.push({ t:'Sello pasa-cubierta', c:Dz.nSello, auto:Dz.nCol, ck:'sello', u:'und', pu:n(pr.sello), k:'sello' });
  filas.push({ t:'Registros en el cielo raso (acceso a los apoyos en los muros)', c:mc('reg', Dz.nCol), auto:Dz.nCol, ck:'reg', u:'und', pu:n(pr.reg), k:'reg' });
  filas.push({ t:'Fabricación, pintura y montaje (acero instalado)', c:mc('mo', Math.round(Dz.kgNeto)), auto:Math.round(Dz.kgNeto), ck:'mo', u:'kg', pu:n(pr.mo), k:'mo' });
  filas.forEach(r => r.man = manP(P, r.ck) != null);
  const directo = filas.reduce((a, r) => a + (isFinite(r.pu) ? r.c * r.pu : 0), 0), falta = filas.filter(r => !isFinite(r.pu)).length;
  // AIU (28-dic, pedido de Amo): porcentajes sobre el costo directo; IVA solo sobre la utilidad (vacío = no se cobra)
  const pc = k => { const x = parseFloat(String(pr[k] ?? '').replace(',', '.')); return isFinite(x) && x > 0 ? x : 0; };
  const aiu = { pA:pc('pA'), pI:pc('pI'), pU:pc('pU'), pIva:pc('pIva') };
  aiu.A = directo * aiu.pA / 100; aiu.I = directo * aiu.pI / 100; aiu.U = directo * aiu.pU / 100; aiu.iva = aiu.U * aiu.pIva / 100;
  const tot = directo + aiu.A + aiu.I + aiu.U + aiu.iva;
  return { filas, directo, aiu, tot, falta, pr };
}
function costoHTMLde(filas, tot, falta, np, G, inp, $$f, ro, pr, directo, aiu){
  const pIn = (k, l) => `<tr><td>${l}</td><td class="n"><input data-pp="${k}" inputmode="decimal" value="${esc(pr[k] ?? '')}" placeholder="%" ${ro} class="pan-cm"/> %</td><td class="n">${$$f({ pA:aiu.A, pI:aiu.I, pU:aiu.U, pIva:aiu.iva }[k])}</td></tr>`;
  return `<div class="card"><div class="ct">⑦ Costo</div>
    <p class="hint" style="margin:0 0 6px">Escriba los precios unitarios (los vacíos no se suman). Puede corregir cualquier cantidad: en gris la que calcula la app; la que usted escriba queda en morado.</p>
    <div class="tw"><table class="t"><thead><tr><th>Concepto</th><th class="n">Cantidad</th><th>Unidad</th><th class="n">Precio unitario</th><th class="n">Subtotal</th></tr></thead><tbody>
      ${filas.map(r => `<tr><td>${r.t}${r.corto ? `<div class="hint" style="color:#b91c1c">No alcanza: las piezas suman ${Correas.fmt(r.usado, 1)} m (${Math.ceil(r.usado / BARRA_P)} barras como mínimo)</div>` : ''}</td><td class="n"><input data-pc="${esc(r.ck)}" inputmode="decimal" value="${r.man ? r.c : ''}" placeholder="${r.auto}" class="pan-cm${r.man ? ' man' : ''}" ${ro}/></td><td style="white-space:nowrap">${r.u}</td><td class="n">${inp(r.k, r.k === 'tubo' ? pr.tubo[r.s] : pr[r.k], r.s)}</td><td class="n">${isFinite(r.pu) ? $$f(r.c * r.pu) : '—'}</td></tr>`).join('')}
      <tr class="pan-tot"><td colspan="4">Costo directo</td><td class="n"><b>${$$f(directo)}</b></td></tr>
    </tbody></table></div>
    <h4 class="sub">AIU</h4>
    <div class="tw"><table class="t pan-aiu"><thead><tr><th>Concepto</th><th class="n">Porcentaje</th><th class="n">Valor</th></tr></thead><tbody>
      ${pIn('pA', 'Administración (sobre el costo directo)')}${pIn('pI', 'Imprevistos (sobre el costo directo)')}${pIn('pU', 'Utilidad (sobre el costo directo)')}${pIn('pIva', 'IVA sobre la utilidad')}
    </tbody></table></div>
    <div class="pan-res" style="margin-top:10px">
      <div><span>Total con AIU</span><b>${$$f(tot)}</b>${falta ? `<small>faltan ${falta} precio${falta > 1 ? 's' : ''}</small>` : ''}</div>
      <div><span>Por m² de planta</span><b>${$$f(tot / G.area)}</b></div>
      ${np ? `<div><span>Por panel</span><b>${$$f(tot / np)}</b><small>${np} paneles</small></div>` : ''}</div>
    ${ro ? '' : '<button class="btn sec sm" id="pPrecDef" type="button" style="margin-top:8px">Guardar estos precios como precios por defecto</button><div class="hint">Así las próximas estructuras arrancan con ellos (cada memoria puede cambiarlos).</div>'}
  </div>`;
}

/* ═══ Etapa 4 (28-dic): memoria de cálculo imprimible ═══
   Portada de la app + 1 generalidades, 2 descripción (planta con paneles y corte), 3 materiales, 4 cargas, 5 diseño de elementos,
   6 columnas y apoyos, 7 detalles tipo (DET_PANELES), 8 cantidades (y costo si `P.memCosto`), 9 conclusión (`P.concl`, vacío = automática) y firma. */
function conclusionAutoP(P, G, Rz){
  if(!Rz) return '';
  const malas = Rz.cols.filter(c => !c.ok), faltan = [!Rz.cr && 'correas', !Rz.vp && 'vigas portantes', !Rz.col && 'columnas'].filter(Boolean);
  const per = [Rz.cr && `correas en tubo ${perNom(Rz.cr)}`, Rz.vp && `vigas portantes en tubo ${perNom(Rz.vp)}`, Rz.vb && `vigas de borde en tubo ${perNom(Rz.vb)}`, Rz.col && `columnas en tubo ${Rz.col.b}×${Rz.col.b}×${Rz.col.t}`].filter(Boolean).join(', ');
  let t = `La estructura metálica propuesta para soportar los paneles solares, con ${per}, cumple los requisitos de resistencia y servicio de la NSR-10 para las cargas indicadas en esta memoria`;
  if(faltan.length) t = `No se encontró un perfil del catálogo que cumpla para: ${faltan.join(', ')}. Se debe revisar la geometría antes de construir`;
  t += '.';
  if(malas.length) t += ` Las columnas ${malas.map(c => c.id).join(', ')} no cumplen en su apoyo (${[...new Set(malas.map(c => c.nota))].join('; ').toLowerCase()}) y deben corregirse antes de la construcción.`;
  else t += ' Todos los apoyos de las columnas cumplen con el detalle tipo indicado (D1 sobre viga de amarre, D2 en el fondo de la viga canal).';
  t += ' La instalación debe seguir los detalles tipo de esta memoria; cualquier cambio en la ubicación de las columnas, en las luces o en el tipo de panel requiere revisar de nuevo el cálculo.';
  return t;
}
async function memoriaPHTML(){
  const m = S.m, P = datosP(), G = plantaP(P), F = m.ficha || {}, c = S.cfg, fR = (x, d = 2) => Correas.fmt(x, d);
  if(!G.ok) return '<p>Faltan las medidas de la estructura.</p>';
  const Rz = calcP(P, G), Dz = despieceP(P, G, Rz), pd = pendP(P, G), w = Rz?.vp?.r?.q?.w || Rz?.cr?.r?.q?.w;
  const lugar = [F.dir, F.mun, F.depto].filter(Boolean).join(', ');
  const fecha = F.fecha ? new Date(F.fecha + 'T12:00').toLocaleDateString('es-CO', { day:'numeric', month:'long', year:'numeric' }) : '';
  const np = panelesP(P, G).length, Lx = G.X[G.X.length - 1], Ly = G.Y[G.Y.length - 1];
  let nF = 0, nT = 0; const fig = (h, cap) => `<figure class="ax-fig pn-fig">${h}<figcaption>Figura ${++nF}. ${cap}</figcaption></figure>`, tcap = t => `<div class="pn-tcap">Tabla ${++nT}. ${t}</div>`;
  const kv = filas => `<table class="ax-kv rv-kv-full">${filas.filter(Boolean).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
  const eleHTML = (n, tit, x, luz, ancho, txt) => !x ? `<h4>${n} ${tit}</h4><p class="ax-nota">No se encontró un tubo del catálogo que cumpla.</p>` : `<h4>${n} ${tit} — tubo ${perNom(x)}</h4>
    <div class="rv-pr-row">${kv([['Perfil', `Tubo estructural ${perNom(x)} mm, A500 Gr. B (${fR(x.kg)} kg/m)`], ['Luz que controla', `${fR(luz)} m (simplemente apoyada)`], ['Ancho aferente', `${fR(ancho)} m`], ['Función', txt]])}
      <figure class="ax-fig">${svgSecCorrea({ mat:'met', sec:'HSS', H:x.H, B:x.B, tH:x.t }, true)}</figure></div>
    ${tablaChk(x.r, true)}<p><span class="ax-box">${x.r.cumple ? 'CUMPLE' : 'NO CUMPLE'}</span> D/C máxima = ${fR(x.r.max)}</p>`;
  const Pv = { ...P, verPan:true };
  let h = `<div class="ax rv-print pn-print">
  <section><div class="ax-hd"><div class="ax-t">MEMORIA DE CÁLCULO — ESTRUCTURA METÁLICA PARA PANELES SOLARES</div><div class="ax-n">Estructura soldada sobre cubierta existente (NSR-10 Títulos B y F)</div>
    <table class="ax-id"><tr><td><b>Proyecto:</b></td><td>${esc(F.proyecto || m.titulo || '')}</td><td><b>Ingeniero:</b></td><td>${esc((c.nombre_firma || '').replace(/^ING\.\s*/, ''))}</td></tr>
    <tr><td><b>Documento:</b></td><td>${esc(m.consecutivo)}</td><td><b>Fecha:</b></td><td>${esc(fecha)}</td></tr></table></div>
  <h3>1. Generalidades</h3>
  ${kv([['Propietario / cliente', esc(F.prop || '—')], ['Ubicación', esc(lugar || '—')], ['Uso de la edificación', esc(F.uso || '—')], ['Paneles', `${esc(P.panel?.nombre || '')}${np ? ` · ${np} paneles` : ''}`], ['Riel de montaje', esc(P.riel?.nombre || '')]])}
  <p><b>Objetivo.</b> Diseñar la estructura metálica que soporta los paneles solares sobre la cubierta existente, de acuerdo con el Reglamento Colombiano de Construcción Sismo Resistente NSR-10.</p>
  <p><b>Alcance.</b> Comprende las correas, las vigas, las columnas, sus uniones y el anclaje de cada columna a la estructura existente (viga de amarre o fondo de viga canal), incluida la revisión de la viga de amarre ante el levantamiento por viento. No hace parte de esta memoria la revisión global de la edificación existente, de su cubierta, de sus muros ni de su cimentación.</p>
  <table class="ax-tb"><thead><tr><th>Norma</th><th>Título / numeral</th><th>Aplicación</th></tr></thead><tbody>
    <tr><td>NSR-10</td><td>Título B — B.2, B.3, B.4, B.6</td><td>Combinaciones, cargas muertas, carga viva de cubierta y viento</td></tr>
    <tr><td>NSR-10</td><td>Título F — F.2 (LRFD)</td><td>Diseño de miembros y uniones de acero</td></tr>
    <tr><td>NSR-10</td><td>Título C — C.17 / Apéndice C-D</td><td>Anclajes al concreto existente</td></tr></tbody></table>
  </section>
  <section><h3>2. Descripción de la estructura</h3>
  <p>La estructura es una retícula de tubos estructurales soldados ubicada entre ${fR(pd.hMin)} m y ${fR(pd.hMax)} m por encima de la lámina de la cubierta existente. Las columnas se apoyan sobre los muros (viga de amarre o fondo de viga canal) con una placa angosta de dos anclajes alineados con el muro, que se considera articulada; en la parte superior, la unión columna–viga es soldada en todo el contorno y rígida, de modo que cada línea de columnas trabaja como un pórtico que resiste las cargas horizontales sin necesidad de riostras. Las vigas van en todos los ejes con paneles y cierran el perímetro; sobre ellas se apoyan las correas, perpendiculares a los rieles de aluminio, y sobre las correas los rieles que sostienen los paneles.</p>
  ${kv([['Planta', `${fR(Lx)} m (X) × ${fR(Ly)} m (Y) · ${fR(G.area, 1)} m² con paneles`], ['Ejes', `X: ${G.X.map((_, i) => i + 1).join(', ')} con separaciones ${G.sx.map(x => fR(x)).join(', ')} m · Y: ${G.Y.map((_, j) => letraEje(j)).join(', ')} con separaciones ${G.sy.map(x => fR(x)).join(', ')} m`],
    ['Columnas', `${Rz.cols.length} · alturas sobre la lámina de ${fR(pd.hMin)} a ${fR(pd.hMax)} m`], ['Pendiente de los paneles', `${fR(pd.th, 1)}° en la dirección ${pd.dir}, subiendo hacia el eje ${pd.ejeAlto}${Math.abs(pd.th - pd.thC) > 0.01 ? ` (lámina existente ${fR(pd.thC, 1)}°)` : ''}`],
    ['Rieles', `en la dirección ${P.dirRiel !== 'Y' ? 'X' : 'Y'}, apoyados en las correas cada ${fR(Rz.sc)} m como máximo (luz máxima del riel ${fR(G.sMax)} m)`]])}
  ${fig(svgPlantaP(Pv, G, new Set(Rz.cols.filter(x => !x.ok).map(x => x.id))), `Planta de la estructura por ejes, con los paneles (azul) y el tipo de apoyo de cada columna (verde: viga de amarre, azul: fondo de viga canal).`)}
  ${fig(svgCorteP(P, G), 'Corte en el sentido de la pendiente con la altura de cada columna sobre la lámina (m).')}
  </section>
  <section><h3>3. Materiales</h3>
  <table class="ax-tb"><thead><tr><th>Elemento</th><th>Material</th><th>Propiedades</th></tr></thead><tbody>
    <tr><td>Tubos (correas, vigas, columnas)</td><td>ASTM A500 Gr. B</td><td>Fy = 317 MPa · Fu = 400 MPa · espesor de diseño 0.93 t</td></tr>
    <tr><td>Platinas</td><td>ASTM A36</td><td>Fy = 250 MPa · Fu = 400 MPa</td></tr>
    <tr><td>Soldadura</td><td>Electrodo E70XX</td><td>FEXX = 490 MPa</td></tr>
    <tr><td>Anclajes</td><td>Varilla roscada ASTM A193 B7 (o A307) con adhesivo epóxico para concreto fisurado</td><td>Concreto existente supuesto f'c = 21 MPa</td></tr></tbody></table>
  </section>
  <section><h3>4. Cargas</h3>
  <h4>4.1 Carga muerta</h4>
  <table class="ax-tb"><thead><tr><th>Carga por área</th><th>Fuente</th><th>kg/m²</th></tr></thead><tbody>${Rz.area.items.filter(i => i.kg > 0).map(i => `<tr><td>${esc(i.n === 'Otras cargas permanentes' ? 'Peso propio de las correas' : i.n)}</td><td>${esc(i.n === 'Otras cargas permanentes' ? `Tubo ${perNom(Rz.cr)} cada ${Correas.fmt(Rz.sc)} m` : i.fuente || '')}</td><td class="c">${fR(i.kg)}</td></tr>`).join('')}
    <tr class="tot"><td colspan="2">Total (el peso propio de vigas y columnas se suma en cada elemento)</td><td class="c">${fR(Rz.area.kg)} kg/m² = ${fR(Rz.area.qD, 3)} kN/m²</td></tr></tbody></table>${tcap('Carga muerta por área.')}
  <h4>4.2 Carga viva</h4><p>Carga viva de mantenimiento de cubierta Lr = ${fR(LR_P)} kN/m² sobre la proyección horizontal (Tabla B.4.2.1-2).</p>
  <h4>4.3 Viento (B.6.5)</h4>
  ${w?.ok ? kv([['Velocidad básica V', `${w.V} m/s (${Math.round(w.V * 3.6)} km/h) · Figura B.6.4-1`], ['Factor de importancia I', w.I], ['Exposición / Kz / Kd', `${esc(w.ex?.usada || '')} · ${fR(w.Kz, 3)} · ${w.Kd}`],
      ['qh = 0.613·Kz·Kzt·Kd·V²·I', `${fR(w.qh, 3)} kN/m²`], ['Tipo de análisis', 'Cubierta libre, componentes y revestimiento (Figura B.6.5-19A), zona 3 de borde para todos los elementos (del lado seguro)'],
      ['Presión / succión de diseño', `${fR(Rz.pP, 3)} / ${fR(Rz.pS, 3)} kN/m² (mínimo 0.40 kN/m²)`]]) : '<p class="ax-nota">Faltan datos de viento.</p>'}
  <h4>4.4 Combinaciones de carga (B.2.4)</h4>
  <p>1.4D · 1.2D + 1.6Lr + 0.8W · 1.2D + 1.6W + 0.5Lr · 0.9D + 1.6W (succión). Para las deflexiones se usan las cargas de servicio.</p>
  </section>
  <section><h3>5. Diseño de los elementos</h3>
  <p>Cada familia de elementos lleva un solo perfil: el tubo más liviano del catálogo que cumple con la luz y el ancho aferente más desfavorables. Las verificaciones siguen la NSR-10 F.2 (flexión biaxial, cortante y deflexión).</p>
  ${eleHTML('5.1', 'Correas', Rz.cr, Rz.Lc, Rz.sc, 'Reciben los rieles de los paneles y se apoyan en las vigas portantes')}
  ${eleHTML('5.2', 'Vigas portantes', Rz.vp, Rz.LvMax.p, Rz.port.length ? Math.max(...Rz.port.map(t => t.trib)) : 0, 'Reciben las correas y llevan la carga a las columnas')}
  ${Rz.bord.length ? eleHTML('5.3', 'Vigas de borde', Rz.vb, Rz.LvMax.b, G.sMax, 'Paralelas a las correas; cierran el perímetro y amarran los pórticos') : ''}
  <h4>${Rz.bord.length ? '5.4' : '5.3'} Columnas${Rz.col ? ` — tubo ${Rz.col.b}×${Rz.col.b}×${Rz.col.t}` : ''}</h4>
  ${Rz.col ? kv([['Modelo', 'Pórtico de base articulada y unión superior rígida: M = H·h, K = 2.1'], ['Fuerza horizontal H', 'máx(1.6·W·sen θ; 0.375·D) por columna (viento sobre los paneles inclinados o sismo con Cs = 0.375)'],
      ['Carga axial y momento que controlan', `Pu = ${fR(Rz.col.Pu, 1)} kN · Mu = ${fR(Rz.col.Mu, 2)} kN·m`], ['Esbeltez', `K·L/r = 2.1 × ${fR(Rz.hMax)} m / ${fR(Rz.col.r, 1)} mm = ${fR(Rz.col.lam, 0)}`],
      ['Resistencias', `φPn = ${fR(Rz.col.phiPn, 1)} kN · φMn = ${fR(Rz.col.phiMn, 2)} kN·m`], ['Interacción (H1-1)', `${fR(Rz.col.q)} ≤ 1.0 — CUMPLE`]]) : '<p class="ax-nota">Ninguna columna del catálogo cumple.</p>'}
  </section>
  <section><h3>6. Columnas y apoyos</h3>
  <p>Cada columna lleva el detalle tipo de lo que encuentra debajo de la lámina. El levantamiento Tu = 1.6·W(succión) − 0.9·D se compara con la capacidad del anclaje del detalle (D1 ≈ ${CAP_D1} kN, D2 ≈ ${CAP_D2} kN; adhesivo con τ = 5 MPa en concreto fisurado), y en la viga de amarre se revisa el momento por el jalón en la mitad del tramo entre columnas de confinamiento: M = Tu·Lc/4 ≤ φMn (Lc = ${fR(Correas.num(P.lConf, 3))} m, φMn = ${fR(Correas.num(P.MnAm, 7.5))} kN·m).</p>
  <table class="ax-tb"><thead><tr><th>Columna</th><th>Apoyo</th><th>Altura (m)</th><th>Pu (kN)</th><th>Tu (kN)</th><th>Anclaje (kN)</th><th>M viga / φMn</th><th>Resultado</th></tr></thead><tbody>
    ${Rz.cols.map(x => `<tr><td>${x.id}</td><td>${APOYOS_P[x.t].n}${APOYOS_P[x.t].det !== '—' ? ` (${APOYOS_P[x.t].det})` : ''}</td><td class="c">${fR(x.hc)}</td><td class="c">${fR(x.Pu, 1)}</td><td class="c">${fR(Math.max(x.Tu, 0), 1)}</td><td class="c">${x.cap ? fR(x.cap, 1) : '—'}</td><td class="c">${x.Mam != null ? `${fR(x.Mam, 1)} / ${fR(Correas.num(P.MnAm, 7.5), 1)}` : '—'}</td><td class="c">${x.ok ? 'Cumple' : `<b>No cumple</b>`}</td></tr>`).join('')}</tbody></table>${tcap('Columnas, cargas y verificación del apoyo.')}
  </section>
  <section class="pn-det"><h3>7. Detalles tipo</h3>${DET_PANELES.defs}
  ${DET_PANELES.det.map(d => `<div class="pn-d"><h4>${esc(d.t)}</h4><div class="pn-dfig">${d.figs.map(f => `<div>${f.svg.replace(/Columna 75×75×3/g, Rz.col ? `Columna ${Rz.col.b}×${Rz.col.b}×${Rz.col.t}` : 'Columna')}${f.cap ? `<div class="pn-cap">${esc(f.cap)}</div>` : ''}</div>`).join('')}</div>
    <ul>${d.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}
  </section>`;
  if(Dz){
    h += `<section><h3>8. Cantidades de obra</h3>
    <table class="ax-tb"><thead><tr><th>Perfil</th><th>Pieza</th><th>Largo (m)</th><th>Cantidad</th><th>Dónde</th></tr></thead><tbody>
      ${Dz.perfiles.map(p => p.lista.map((o, k) => `<tr><td>${k ? '' : `Tubo ${p.nom}`}</td><td>${esc(o.uso)}</td><td class="c">${fR(o.L)}</td><td class="c">${o.n}</td><td>${o.donde.length ? esc(o.donde.join(', ')) : '—'}</td></tr>`).join('')).join('')}</tbody></table>${tcap('Lista de corte (largos a ejes).')}
    <table class="ax-tb"><thead><tr><th>Material</th><th>Cantidad</th></tr></thead><tbody>
      ${Dz.perfiles.map(p => `<tr><td>Tubo ${p.nom} en barras de 6 m</td><td class="c">${p.nBarras} barra${p.nBarras > 1 ? 's' : ''} (aprovechamiento ${Math.round(p.aprov * 100)} %)</td></tr>`).join('')}
      ${Dz.placas.D1 ? `<tr><td>Placa base D1 250 × 150 × 9.5 mm</td><td class="c">${Dz.placas.D1}</td></tr>` : ''}${Dz.placas.D2 ? `<tr><td>Placa base D2 200 × 150 × 9.5 mm</td><td class="c">${Dz.placas.D2}</td></tr>` : ''}
      ${Dz.placas.tapa ? `<tr><td>Placa de tapa ${Rz.col.b + 20} × ${Rz.col.b + 20} × 6.4 mm</td><td class="c">${Dz.placas.tapa}</td></tr>` : ''}
      ${Dz.anc['5/8'] ? `<tr><td>Anclaje químico 5/8", hef 125 mm</td><td class="c">${Dz.anc['5/8']}</td></tr>` : ''}${Dz.anc['1/2'] ? `<tr><td>Anclaje químico 1/2", hef 65 mm</td><td class="c">${Dz.anc['1/2']}</td></tr>` : ''}
      <tr><td>Sello pasa-cubierta</td><td class="c">${Dz.nSello}</td></tr>
      <tr class="tot"><td>Acero instalado / comprado</td><td class="c">${fR(Dz.kgNeto, 0)} kg / ${fR(Dz.kg, 0)} kg (${fR(Dz.kgNeto / G.area, 1)} kg/m²)</td></tr></tbody></table>${tcap('Resumen de materiales.')}`;
    if(P.memCosto){ const { filas, tot, falta, directo, aiu } = costoFilasP(P, Dz), $$f = x => isFinite(x) ? '$ ' + Math.round(x).toLocaleString('es-CO') : '—';
      h += `<h4>Presupuesto de la estructura</h4><table class="ax-tb"><thead><tr><th>Concepto</th><th>Cantidad</th><th>Unidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead><tbody>
        ${filas.map(r => `<tr><td>${r.t}</td><td class="c">${r.c}</td><td>${r.u}</td><td class="c">${$$f(r.pu)}</td><td class="c">${isFinite(r.pu) ? $$f(r.c * r.pu) : '—'}</td></tr>`).join('')}
        <tr class="tot"><td colspan="4">Costo directo${falta ? ` (faltan ${falta} precio${falta > 1 ? 's' : ''})` : ''}</td><td class="c">${$$f(directo)}</td></tr>
        ${[['A', 'pA', 'Administración'], ['I', 'pI', 'Imprevistos'], ['U', 'pU', 'Utilidad']].filter(x => aiu[x[1]]).map(x => `<tr><td colspan="4">${x[2]} (${Correas.fmt(aiu[x[1]], 1)} %)</td><td class="c">${$$f(aiu[x[0]])}</td></tr>`).join('')}
        ${aiu.pIva ? `<tr><td colspan="4">IVA sobre la utilidad (${Correas.fmt(aiu.pIva, 0)} %)</td><td class="c">${$$f(aiu.iva)}</td></tr>` : ''}
        <tr class="tot"><td colspan="4">Total</td><td class="c">${$$f(tot)}</td></tr></tbody></table>${tcap('Presupuesto.')}
        <p>Valor por m² de planta: ${$$f(tot / G.area)}${np ? ` · por panel: ${$$f(tot / np)} (${np} paneles)` : ''}.</p>`; }
    h += '</section>';
  }
  h += `<section><h3>9. Conclusión</h3><p>${esc((P.concl || '').trim() || conclusionAutoP(P, G, Rz))}</p>
    <div class="rv-firma">${c.firma_path ? `<img src="${esc(await urlDe(c.firma_path) || '')}" alt="Firma"/>` : '<span class="rv-sinfirma"></span>'}<div class="rv-fnom">${esc(c.nombre_firma || '')}<br/>${esc(c.matricula || '')}</div></div></section></div>`;
  return h;
}
async function imprimirPaneles(){
  const m = S.m;
  try{
    toast('Preparando la memoria…', 30000); await guardarPendientes();
    const [uImg, uFirma] = await Promise.all([urlDe(m.imagen_path), urlDe(S.cfg.firma_path)]);
    const pa = $('#print-area'); pa.innerHTML = portadaHTML(true, uImg, uFirma) + `<div class="doc-cuerpo">${await memoriaPHTML()}</div>`;
    await Promise.all([...pa.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    try{ await Promise.all(['400', 'italic 400', '600', '700'].map(v => document.fonts.load(`${v} 12px EBG`))); }catch(e){}
    const per = perfilDe(m), pie = [per.l1, per.l2, per.correo && 'CORREO: ' + per.correo, per.dir && 'DIR: ' + per.dir, per.tel && 'TEL: ' + per.tel, per.ciudad].filter(x => (x || '').trim());
    const q = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ') + '"';   // salto de línea en CSS = \A
    const st = document.createElement('style');
    st.textContent = `@page{size:letter;margin:.85in 0 1.05in;
      @top-left{content:${q(m.consecutivo)};font:8pt 'EBG',serif;color:#777;padding-left:.75in;vertical-align:bottom;padding-bottom:6px;border-bottom:.6pt solid #999}
      @top-right{content:${q(tituloArchivo(m.ficha))};font:8pt 'EBG',serif;color:#777;padding-right:.75in;vertical-align:bottom;padding-bottom:6px;border-bottom:.6pt solid #999}
      @bottom-center{content:${q(pie.join('\n'))};white-space:pre;font:6.5pt 'EBG',serif;color:#777;vertical-align:top;padding-top:8px}
      @bottom-right{content:counter(page) " / " counter(pages);font:600 9pt 'EBG',serif;color:#fff;background:#bbb;padding:2px 8px;margin:12px .75in 0 0;vertical-align:top;height:16px}}
      @page portada{margin:0;@top-left{content:none;border:none}@top-right{content:none;border:none}@bottom-center{content:none}@bottom-right{content:none;background:none}}
      #print-area .pg{page:portada}#print-area .doc-cuerpo{padding:0 .75in}`;
    document.head.appendChild(st); const t = document.title; document.title = `${m.consecutivo}_${tituloArchivo(m.ficha)}`;
    toast('Listo.', 800); window.print(); document.title = t; setTimeout(() => st.remove(), 500);
  }catch(e){ err(e, 'No se pudo preparar la memoria'); }
}
function memoriaCardP(P, G, Rz, ro){
  if(!Rz) return '';
  return `<div class="card"><div class="ct">⑧ Memoria de cálculo</div>
    <p class="hint" style="margin:0 0 6px">La memoria sale con la portada, la planta con los paneles, el corte, las cargas, el diseño de cada elemento, los apoyos, los detalles tipo D1–D6, las cantidades de obra, la conclusión y la firma.</p>
    <div class="f"><label>Conclusión</label><textarea data-pk="concl" rows="4" placeholder="${esc(conclusionAutoP(P, G, Rz))}" ${ro}>${esc(P.concl || '')}</textarea><div class="hint">Vacía = la conclusión automática (en gris).</div></div>
    <label class="chk" style="margin:6px 0"><input type="checkbox" id="pMemCosto" ${P.memCosto ? 'checked' : ''} ${ro}/> Incluir el presupuesto en la memoria</label>
    <div><button class="btn" id="pImprimir" type="button">🖨 Imprimir memoria</button></div>
  </div>`;
}
