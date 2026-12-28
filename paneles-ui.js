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
function svgPlantaP(P, G){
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
    h += `<g data-pn="${n.id}" tabindex="0" role="button" aria-label="Nudo ${n.id}: ${a.n}" style="cursor:pointer"><rect x="${px(n.x) - 9}" y="${py(n.y) - 9}" width="18" height="18" rx="3" fill="${c || 'var(--card, #fff)'}" stroke="${c ? 'none' : '#888'}" stroke-dasharray="${c ? '' : '3 2'}"/><title>${n.id}: ${a.n}${n.esq ? ' (esquina: lleva columna)' : ''}</title></g>`; }
  return `<svg class="pan-pl" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block" role="img" aria-label="Planta por ejes de la estructura">${h}</svg>`;
}
function panePaneles(){
  const P = datosP(), G = plantaP(P), ro = esIng() ? '' : 'disabled', bib = S.cfg.biblioteca || {};
  const inp = (k, l, o = {}) => `<div class="f"><label>${l}</label><input data-pk="${k}" ${o.n ? 'inputmode="decimal"' : ''} value="${esc(P[k] ?? '')}" placeholder="${esc(o.ph || '')}" ${ro}/>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`;
  const sel = (k, l, ops, o = {}) => `<div class="f"><label>${l}</label><select data-pk="${k}" ${ro}>${ops.map(([v, t]) => `<option value="${esc(v)}" ${String(P[k]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`;
  const cnt = {}; if(G.ok) G.nudos.forEach(n => cnt[n.t] = (cnt[n.t] || 0) + 1);
  const muros = G.ok ? G.nudos.filter(n => n.t === 'muro') : [];
  const vP = G.ok ? G.vigas.filter(v => v.per).reduce((a, v) => a + v.L, 0) : 0, vI = G.ok ? G.vigas.filter(v => !v.per).reduce((a, v) => a + v.L, 0) : 0;
  pane(`
  <div class="card"><div class="ct">① Sitio y alturas</div>
    <div class="fg g4">
      ${sel('V', 'Velocidad básica del viento', AnexoA.VELOCIDADES.map(v => [v, `${v} m/s (${Math.round(v * 3.6 / 10) * 10} km/h)`]), { h:'NSR-10 Figura B.6.4-1, según el municipio' })}
      ${inp('He', 'Altura de la cubierta existente (m)', { n:1, h:'Sobre el terreno, en el punto más alto' })}
      ${inp('h', 'Altura de las columnas (m)', { n:1, h:'Sobre la lámina: 0.3 a 1.2 m' })}
      ${inp('th', 'Pendiente de los paneles (°)', { n:1 })}
    </div></div>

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
    <div id="pPlanta">${G.ok ? svgPlantaP(P, G) : '<p class="hint">Escriba al menos una separación en cada dirección.</p>'}</div>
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
      <p class="hint">Los perfiles, la revisión de cada columna con su apoyo, el despiece y la memoria llegan en las siguientes etapas.</p>` : ''}
  </div>`);
  const pn = $('#pane');
  $$('[data-pk]', pn).forEach(el => el.onchange = el.oninput = e => {
    const k = el.dataset.pk, v = el.value; P[k] = ['V', 'h', 'He', 'th'].includes(k) ? (parseFloat(String(v).replace(',', '.')) || v) : v;
    guardarMemoria(); if(e.type === 'change' || ['sepX', 'sepY'].includes(k)) redibujarP(k);
  });
  if($('#pPanel')) $('#pPanel').onchange = e => { P.panel = { ...(bib.paneles[e.target.value]) }; guardarMemoria(); if(P.verPan) panePaneles(); };
  $$('[data-pac]', pn).forEach(el => el.onchange = () => { const k = 'ac' + el.dataset.pac; P[k] = { ...(P[k] || {}), modo:el.value }; guardarMemoria(); panePaneles(); });
  $$('[data-pacd]', pn).forEach(el => el.onchange = () => { const k = 'ac' + el.dataset.pacd; P[k] = { ...(P[k] || {}), d:el.value }; guardarMemoria(); panePaneles(); });
  if($('#pVerPan')) $('#pVerPan').onchange = e => { P.verPan = e.target.checked; guardarMemoria(); panePaneles(); };
  if($('#pRiel')) $('#pRiel').onchange = e => { P.riel = { ...(bib.rieles[e.target.value]) }; guardarMemoria(); panePaneles(); };
  if(!ro) activarPlantaP(P);
}
// Redibuja sin perder el foco del campo que se está escribiendo
function redibujarP(k){
  const foco = document.activeElement?.dataset?.pk, pos = document.activeElement?.selectionStart;
  panePaneles();
  if(foco){ const el = $(`[data-pk="${foco}"]`); if(el){ el.focus(); try{ el.setSelectionRange(pos, pos); }catch(e){} } }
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
function estadoPanelesP(){ const P = S.m.anexos?.P; if(!P) return ''; const G = plantaP(P); if(!G.ok) return 'wip'; return G.nudos.some(n => n.t === 'muro') ? 'wip' : 'ok'; }
