/* Anexo E del pórtico de concreto: nudos (31-dic, maqueta y procedimiento aprobados por Amo). Paso `EN`.
   Los nudos se arman solos con las vigas (coordenadas de sus apoyos `aps`) y las columnas del Anexo D; cálculo en calc/nudosC.js. */
let selNu = '';
function nudosDeDC(){
  const X = datosDC(), vig = (X.vigas || []), cols = X.cols || [];
  return { X, L:NudosC.armar(vig, cols, VigasC.parseBarras), faltaAps:vig.some(v => !v.aps) };
}
function calcNudo(X, n){
  const o = { fc:X.fc, fy:X.fy, rec:X.rec, est:X.est, sis:sisCol(), VC:VigasC, CC:ColumnasC, sCol:c => datosCol(X, c) };
  let Rab = null; try{ Rab = ColumnasC.disenar(datosCol(X, n.col), n.col.filas || [], sisCol()); }catch(e){}
  const R = NudosC.revisar(n, { ...o, Rab }); R._o = { ...o, Rab }; return R;
}
const nomNu = (n, i) => `NU-${i + 1}`;
function estadoNudos(){
  const X = S.m.anexos?.DC; if(!X?.cols?.length || !X?.vigas?.length) return '';
  const N = S.m.anexos.NC; if(!N?.res) return 'wip';
  const r = Object.values(N.res); return r.length && r.every(q => q.cumple) ? 'ok' : 'wip';
}

function svgNudo(n, R){
  const c = n.col, b = +c.b || 300, h = +c.h || 300, k = 60 / Math.max(b, h), cx = 110, cy = 85, w = b * k, hh = h * k, az = '#185FA5';
  let s = `<svg viewBox="0 0 220 175" width="220" font-family="system-ui,sans-serif">`;
  const viga = (q, d) => { const bw = q.b * k, L = 62; if(d === 'X'){ const x0 = q.lado === 'i' ? cx - w / 2 - L : cx + w / 2;
      s += `<rect x="${x0}" y="${cy - bw / 2}" width="${L}" height="${bw}" fill="#E6F1FB" stroke="${az}"/><text x="${x0 + L / 2}" y="${cy - bw / 2 - 4}" font-size="9" text-anchor="middle" fill="#0C447C">${esc(q.v.nom)} ${q.b}×${q.h}</text>`; }
    else { const y0 = q.lado === 'i' ? cy - hh / 2 - L : cy + hh / 2;
      s += `<rect x="${cx - bw / 2}" y="${y0}" width="${bw}" height="${L}" fill="#E6F1FB" stroke="${az}"/><text x="${cx + bw / 2 + 4}" y="${y0 + L / 2}" font-size="9" fill="#0C447C">${esc(q.v.nom)}</text>`; } };
  // en Y el lado «i» (menor y) se dibuja abajo
  for(const q of n.lados.X) viga(q, 'X');
  for(const q of n.lados.Y) viga({ ...q, lado:q.lado === 'i' ? 'd' : 'i' }, 'Y');
  s += c.forma === 'circ' ? `<circle cx="${cx}" cy="${cy}" r="${w / 2}" fill="#D1D1D1" stroke="#444"/>` : `<rect x="${cx - w / 2}" y="${cy - hh / 2}" width="${w}" height="${hh}" fill="#D1D1D1" stroke="#444"/>`;
  s += `<text x="${cx}" y="${cy + 3}" font-size="9" text-anchor="middle">${esc(c.nom)}</text>
    <text x="6" y="170" font-size="9" fill="#475569">${R.caras} cara${R.caras === 1 ? "" : "s"} confinada${R.caras === 1 ? "" : "s"} → γ = ${R.gamma} · X →</text></svg>`;
  return s;
}
const fmtNu = (x, v) => v == null || !isFinite(v) ? '—' : x.fmt === 0 ? fx(v, 0) : fx(v, x.u === 'kN·m' || x.u === 'kN' ? 1 : 2);
function chkNuHTML(R, imp){
  return `<table class="${imp ? '' : 't'}"><thead><tr><th>Chequeo</th><th class="n">Demanda</th><th class="n">Capacidad</th><th class="n">D/C</th><th>${imp ? 'Resultado' : ''}</th></tr></thead><tbody>
    ${R.chk.map(x => `<tr${x.ref ? ' style="color:#64748b"' : ''}><td>${esc(x.t)}<br><small>${esc(x.cita || '')}${x.ref && !x.aviso ? ' · referencia (no se exige en ' + esc(R.sis || 'este sistema') + ')' : ''}${x.nota ? ' · ' + esc(x.nota) : ''}</small></td>
      <td class="n">${x.inv ? fmtNu(x, x.dem) : fmtNu(x, x.dem)} ${esc(x.u || '')}</td><td class="n">${fmtNu(x, x.cap)} ${esc(x.u || '')}</td><td class="n">${x.ratio != null && isFinite(x.ratio) ? fx(x.ratio, 2) : '—'}</td>
      <td>${x.aviso ? 'Exento' : x.ref ? (x.ok ? 'Cumple' : 'Referencia') : x.ok ? 'Cumple' : '<b>No cumple</b>'}</td></tr>`).join('')}</tbody></table>`;
}

function paneNudosC(){
  const { X, L, faltaAps } = nudosDeDC(), C = S.m.anexos?.C, N = S.m.anexos.NC = S.m.anexos.NC || { res:{} };
  let h = `<div class="card"><div class="ct">Anexo E — Nudos viga–columna</div>
    <p class="hint">Los nudos se arman con las columnas y las vigas del Anexo D (en cada piso, cada columna con las vigas que le llegan en X y en Y), con el refuerzo que usted les puso. Sistema: ${esc(sisCol() || 'sin requisitos sísmicos')}${sisCol() === 'DES' ? '' : ' — los chequeos quedan de referencia (C.21.7 se exige en DES)'}.</p></div>`;
  if(!C?.archivo || !(X.cols || []).length || !(X.vigas || []).length){ pane(h + `<div class="note amber">Primero cree las columnas y las vigas de entrepiso en el Anexo D (pestañas «Columnas» y «Vigas de entrepiso»).</div>`); return; }
  if(faltaAps) h += `<div class="note amber">Algunas vigas se leyeron antes de que la app guardara la ubicación de sus apoyos. En el Anexo D → «Vigas de entrepiso», toque «🔄 Actualizar desde el modelo» (no se pierde el refuerzo escrito).</div>`;
  if(!L.length){ pane(h + `<div class="note">No encontré nudos: ninguna viga llega a la parte de arriba de una columna.</div>`); return; }
  N.res = {};
  const Rs = L.map(n => { let R; try{ R = calcNudo(X, n); }catch(e){ R = { ok:false, err:e.message, chk:[] }; } N.res[n.key] = { ratio:R.ratio, cumple:R.ok && R.cumple }; return R; });
  guardarMemoria();
  if(!L.some(n => n.key === selNu)) selNu = L[0].key;
  let lis = '', p = null;
  L.forEach((n, i) => { if(n.piso !== p){ p = n.piso; lis += `<div class="vc-niv">${esc(p)} · +${fx(n.z, 2)}</div>`; }
    const R = Rs[i]; lis += `<button type="button" class="d-el ${n.key === selNu ? 'on' : ''}" data-selnu="${esc(n.key)}"><span><b>${nomNu(n, i)}</b> ${esc(n.ubic)}<small>${esc(n.col.nom)} · ${n.lados.X.length} en X · ${n.lados.Y.length} en Y</small></span>${R.ok ? okPVC(R.cumple, R.ratio) : '<span class="pill no">error</span>'}</button>`; });
  const i = L.findIndex(n => n.key === selNu), n = L[i], R = Rs[i];
  let ed = '';
  if(!R.ok) ed = `<div class="note">${esc(R.err)}</div>`;
  else { const sg = !R.cumple && esIng() ? NudosC.sugerir(n, R._o, R) : [];
    ed = `<div class="card"><div class="ct">${nomNu(n, i)} · ${esc(n.ubic)} · ${esc(n.piso)} ${okPVC(R.cumple, R.ratio)}${sg.length ? bulbHTML({ tit:'el nudo', por:R.chk.filter(x => !x.ok && !x.ref).map(x => esc(x.t)).join('<br>'), ops:sg.map((o, k) => ({ t:esc(o.txt), r:o.ratio ?? null, todo:o.ratio != null ? true : undefined, mejor:k === 0 && o.ratio != null })) }) : ''}</div>
      <p class="hint">Columna ${esc(n.col.nom)} ${n.col.forma === 'circ' ? `Ø ${esc(n.col.D)}` : `${esc(n.col.b)} × ${esc(n.col.h)}`} mm${n.arriba ? `, sigue arriba ${esc(n.arriba.nom)}` : ', sin columna arriba'} · f'c ${fx(R.fc, 0)} MPa · ${n.lados.X.length ? `en X: ${n.lados.X.map(q => q.v.nom + (q.pasa ? ' (pasa)' : ' (termina)')).join(', ')}` : 'sin vigas en X'} · ${n.lados.Y.length ? `en Y: ${n.lados.Y.map(q => q.v.nom + (q.pasa ? ' (pasa)' : ' (termina)')).join(', ')}` : 'sin vigas en Y'}</p>
      <div style="display:grid;grid-template-columns:230px 1fr;gap:12px;align-items:start">${svgNudo(n, R)}<div style="overflow-x:auto">${chkNuHTML(R)}</div></div>
      <details style="margin-top:8px"><summary>Cálculo detallado</summary><div class="tw"><table class="t"><tbody>${R.pasos.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div></details>
      <p class="hint" style="margin-top:6px">Las barras de la losa dentro del ancho efectivo no entran en ΣMnb (la app no las conoce); si la losa lleva refuerzo arriba, súmelo a mano a las vigas o revise el resultado.</p></div>`; }
  pane(h + `<div class="d-grid"><div class="d-lista">${lis}</div><div>${ed}</div></div>`);
  $$('[data-selnu]').forEach(b => b.onclick = () => { selNu = b.dataset.selnu; paneNudosC(); });
}

// Impresión: «ANEXO E - DISEÑO DE NUDOS»
function anexoNudosHTML(){
  const { X, L } = nudosDeDC(); if(!L.length) return null;
  const Rs = L.map(n => { try{ return calcNudo(X, n); }catch(e){ return { ok:false, chk:[] }; } });
  const ok = Rs.filter(r => r.ok), ctl = ok.reduce((a, r) => (r.ratio ?? -1) > (a?.ratio ?? -1) ? r : a, null);
  const m = S.m, f = m.ficha, c = S.cfg, fecha = f.fecha ? new Date(f.fecha + 'T12:00').toLocaleDateString('es-CO', { month:'long', year:'numeric' }) : '';
  const sis = sisCol();
  let h = `<div class="ax"><section><div class="ax-hd"><div class="ax-t">ANEXO E - DISEÑO DE NUDOS</div><div class="ax-n">NSR-10 Título C — C.21.6 y C.21.7</div><div class="ax-n2">Pórtico de concreto reforzado</div>
      <table class="ax-id"><tr><td><b>Proyecto:</b></td><td>${esc(f.proyecto || m.titulo || '')}</td><td><b>Ingeniero:</b></td><td>${esc((c.nombre_firma || '').replace(/^ING\.\s*/, ''))}</td></tr>
      <tr><td><b>Proyecto No.:</b></td><td>${esc(m.consecutivo)}</td><td><b>Fecha:</b></td><td>${esc(fecha)}</td></tr></table></div>
    <h3>E-1 Método</h3>
    <p>En cada nudo viga–columna se revisan: la columna fuerte – viga débil ΣMnc ≥ 1.2·ΣMnb (C.21.6.2.2), con Mnc de las columnas de arriba y de abajo en la carga axial mayorada que da el menor momento y Mnb de las vigas con su refuerzo (negativo de una más positivo de la otra); el cortante del nudo Vj = T1 + C2 − Vcol con T y C = 1.25·fy·As de las barras de las vigas y Vcol = ΣMpr/H, frente a φVn = 0.85·γ·√f'c·Aj (C.21.7.4; γ = 1.7 con 4 caras confinadas, 1.25 con 3 o 2 opuestas, 1.0 en los demás); el anclaje con gancho de las vigas que terminan en el nudo, ldh = fy·db/(5.4√f'c) ≥ 8db y 150 mm (C.21.7.5.1); el lado de la columna ≥ 20 db de las barras que pasan (C.21.7.2.3), y los estribos dentro del nudo (C.21.7.3). ${sis === 'DES' ? 'El sistema es DES: los chequeos son obligatorios.' : `El sistema es ${esc(sis || 'sin requisitos sísmicos')}: estos chequeos se presentan como referencia.`}</p>
    <h3>E-2 Resumen de los nudos</h3>
    <table><thead><tr><th>Nudo</th><th>Ubicación</th><th>Nivel</th><th>Columna</th><th class="n">γ</th><th class="n">Relación D/C</th><th>Resultado</th></tr></thead><tbody>
    ${L.map((n, i) => { const R = Rs[i]; return `<tr><td><b>${nomNu(n, i)}</b></td><td>${esc(n.ubic)}</td><td>${esc(n.piso)}</td><td>${esc(n.col.nom)}</td><td class="n">${R.ok ? R.gamma : '—'}</td><td class="n">${R.ok && R.ratio != null ? fx(R.ratio, 3) : '—'}</td><td>${!R.ok ? 'Sin datos' : R.cumple ? 'Cumple' : '<b>No cumple</b>'}</td></tr>`; }).join('')}</tbody></table>
    ${ctl ? `<p>El cálculo detallado se presenta en el nudo que controla (${nomNu(L[Rs.indexOf(ctl)], Rs.indexOf(ctl))}); en los demás, la tabla de chequeos.</p>` : ''}</section>`;
  L.forEach((n, i) => { const R = Rs[i]; if(!R.ok) return;
    h += `<section class="ax-cont"><h4>E-2.${i + 1} ${nomNu(n, i)} — ${esc(n.ubic)} · ${esc(n.piso)}</h4>
      <div class="ax-mapas" style="grid-template-columns:240px 1fr;align-items:start"><figure>${svgNudo(n, R)}</figure><div>${chkNuHTML(R, true)}</div></div>
      <div class="ax-box">Relación máxima = ${R.ratio != null ? fx(R.ratio, 3) : '—'} — ${R.cumple ? 'CUMPLE' : 'NO CUMPLE'}</div>
      ${R === ctl ? `<h4>Cálculo detallado</h4><table><tbody>${R.pasos.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>` : ''}</section>`; });
  return h + '</div>';
}
async function imprimirNudosC(){
  const h = anexoNudosHTML(); if(!h) return toast('No hay nudos para imprimir.');
  $('#print-area').innerHTML = h;
  await document.fonts.ready; imprimirConMargen(`${S.m.consecutivo}_ANEXO_E`);
}
