/* Memoria general del pórtico de concreto (31-dic, capítulos aprobados por Amo). Usa el mismo armador de la memoria metálica
   (kitMemoria: títulos numerados, textos editables, tablas y figuras con marcas para el PDF final) y los capítulos 7 y 8
   compartidos (memCap78) y la evaluación sísmica (memSismo) con la distribución por nivel. */
async function ctxMemoriaCon(){
  const m = S.m, an = m.anexos || {}, f = m.ficha || {};
  const B = an.B || null, sismo = !!B && B.aplica !== false;
  let RB = null; if(sismo){ try{ RB = calcB(); }catch(e){ console.warn(e); } }
  if(sismo && B.munCode && !window.NSR_SISMO) try{ await cargarSismo(); }catch(e){}
  const K = an.K || null; let RK = null; if(K){ try{ RK = Combos.calcular(K, sismo); }catch(e){ console.warn(e); } }
  const CA = datosCA(), RC = resumenCA(CA), X = datosDC(), D = datosD(), M = datosM();
  let Rc = null; try{ Rc = await reacModelo(); }catch(e){ console.warn(e); }
  const cim = (el, t) => { try{ return calcCim(el, t, D, Rc); }catch(e){ return { ok:false }; } };
  if((X.ama || []).length) try{ refrescarZapAma(X, D, Rc); }catch(e){}
  const zap = D.zap.map(z => ({ z, X:cim(z, 'zap') })), ped = D.ped.map(p => ({ p, X:cim(p, 'ped') }));
  const vig = (X.vigas || []).map(v => { try{ return { v, R:calcVC(X, v) }; }catch(e){ return { v, R:null }; } });
  const col = (X.cols || []).map(c => { try{ return { c, R:calcCol(X, c) }; }catch(e){ return { c, R:null }; } });
  const ama = (X.ama || []).map(a => { try{ const q = datosAma(X, a, D, Rc, an.C?.modelo); return { a, q, R:VigasC.amarre(q.o) }; }catch(e){ return { a, R:{ ok:false } }; } });
  const ent = (X.ent || []).map(e => { try{ return { e, r:calcEP(e) }; }catch(e2){ return { e, r:{ ok:false } }; } });
  let nud = []; try{ const N = nudosDeDC(); nud = N.L.map((n, i) => ({ n, i, R:calcNudo(X, n) })); }catch(e){ console.warn(e); }
  let G = null; if(D.met.length) try{ G = await filasModelo(); }catch(e){ console.warn(e); }
  const met = D.met.map(e => ({ e, R:calcMet(e, G) }));
  let desp = null; try{ desp = await armarDespiece(); }catch(e){ console.warn(e); }
  const urls = {}; for(const [k, im] of Object.entries(M.img)) if(im?.path) urls[k] = await urlDe(im.path);
  return { m, f, B, sismo, RB, K, RK, C:an.C || null, CA, RC, X, D, zap, ped, vig, col, ama, ent, nud, met, desp, M, urls, F:an.F, Gs:an.G, con:true };
}

function memDocCon(ctx, ed){
  const k = kitMemoria(ctx, ed), { M, H, T, tabla, fig, ver, out } = k;
  const f = ctx.f, RB = ctx.RB, K = ctx.K, RK = ctx.RK, Rk = RK?.R, CA = ctx.CA, RC = ctx.RC, X = ctx.X, dat = M.dat;
  const proy = f.proyecto || ctx.m.titulo || 'el proyecto', mun = f.mun || '', dep = f.depto || '', zona = dat.zona || 'urbana';
  const niv = RC.filas.map(x => x.v).sort((a, b) => nCA(a.z) - nCA(b.z)), nivS = niv.filter(v => nCA(v.z) > 0), nP = dat.nPisos || nivS.length || 1;
  const area = RC.filas.length ? Math.max(...RC.filas.map(x => x.r.A)) : 0;
  const losaN = c => (LOSAS_CA.find(l => l[0] === c.losa) || [null, c.losa])[1];
  const sisN = Rk?.sis?.n || 'Pórticos de concreto reforzado resistentes a momento con capacidad moderada de disipación de energía (DMO)';
  const hayDeck = niv.some(v => v.com.losa === 'deck'), fcs = uniq([X.fc, ...ctx.col.map(x => x.c.fc), ...ctx.vig.map(x => x.v.fc), ...ctx.zap.map(x => x.z.fc)].filter(Boolean).map(String));
  const res = (ok, r, c) => !ok ? 'Sin datos' : c ? 'Cumple' : '<b>No cumple</b>', rel = (ok, r) => ok && r != null && isFinite(r) ? fx(r, 3) : '—';

  // ══ 1. Generalidades ══
  H(1, 'Generalidades del proyecto');
  H(2, `Proyecto: ${proy}`);
  T('gen.proy', [`• Uso proyectado: ${dat.uso || f.uso || 'Edificación'}.`, `• Ubicación: zona ${zona} de ${[mun, dep].filter(Boolean).join(', ') || '(municipio)'}, Colombia.`,
    `• Número de pisos: ${nP}.`, area ? `• Área en planta: ${fx(area, 2)} m².` : '', '• Sistema estructural: pórticos de concreto reforzado resistentes a momento.'].filter(Boolean).join('\n'));
  H(2, 'Normas de diseño');
  T('gen.normas', ['• Reglamento Colombiano de Construcción Sismo Resistente NSR-10 (Decreto 926 del 19 de marzo de 2010) y sus modificaciones.',
    '• Título C de la NSR-10 (concreto estructural, basado en ACI 318-08).', '• Títulos A y B de la NSR-10 (requisitos sísmicos y cargas).',
    hayDeck ? '• Título F de la NSR-10, F.4 (miembros de acero formados en frío) para las viguetas del metaldeck.' : '', ctx.met.length ? '• Título F de la NSR-10 (ANSI/AISC 360-10) para los elementos metálicos.' : ''].filter(Boolean).join('\n'));
  H(2, 'Sistema estructural');
  const sisTxt = (sx, R0, om) => `${sx.n}${R0 ? `, R0 = ${fx(R0, 1)}${om ? `, Ω0 = ${fx(om, 1)}` : ''}${sx.tab ? ` (Tabla ${sx.tab})` : ''}` : ''}`;
  T('gen.sis', Rk?.dos ? `• Sentido X: ${sisTxt(Rk.sis, Rk.R0, Rk.Om0x)}.\n• Sentido Y: ${sisTxt(Rk.sisY, Rk.R0y, Rk.Om0y)}.` : `• ${Rk?.sis ? sisTxt(Rk.sis, Rk.R0, Rk.Om0x) : sisN}.`);
  H(2, 'Materiales');
  T('gen.mat', ['• Materiales cementantes: NTC 121, NTC 321, ASTM C150.', '• Agregados de peso normal: NTC 174 (ASTM C33).', '• Agua: NTC 3459 (ASTM C1602).',
    `• Concreto: f'c = ${listaY(fcs.length ? fcs : ['21'])} MPa.`, `• Acero de refuerzo corrugado Ø3/8" y mayores: fy = ${fx(+X.fy || 420, 0)} MPa, NTC 2289.`,
    hayDeck ? '• Lámina colaborante (metaldeck) y perfiles C formados en frío para las viguetas.' : ''].filter(Boolean).join('\n'));

  // ══ 2. Introducción ══
  H(1, 'Introducción');
  T('intro', [`En el presente documento se desarrollan las memorias de diseño y cálculo estructural de la edificación ${dat.uso ? 'para ' + dat.uso.toLowerCase() + ' ' : ''}del proyecto ${proy}${f.dir ? `, ubicado en ${f.dir}` : ''}${mun ? ` (${mun}${dep ? ', ' + dep : ''})` : ''}.`,
    `La estructura es de ${nP} piso${nP == 1 ? '' : 's'} con un sistema de pórticos de concreto reforzado resistentes a momento: columnas y vigas de concreto reforzado${niv.length ? ` y entrepisos de ${listaY(uniq(niv.map(v => losaN(v.com).toLowerCase())))}` : ''}, sobre una cimentación superficial de zapatas aisladas unidas con vigas de amarre.`,
    'El objeto del presente estudio es analizar y diseñar los elementos que conforman el sistema resistente frente a las cargas y combinaciones de diseño, verificando las condiciones de resistencia, estabilidad, rigidez y servicio durante su vida útil.',
    'El análisis y el diseño se desarrollan de acuerdo con el Reglamento NSR-10. La memoria contiene los criterios para determinar las cargas, el modelo y el análisis estructural, las combinaciones de carga y el diseño de los elementos, cuyo detalle se presenta en los anexos.'].join('\n\n'));

  // ══ 3. Características ══
  H(1, 'Características de la edificación');
  H(2, 'Niveles y entrepisos');
  tabla(['Nivel', 'Cota [m]', 'Altura de entrepiso [m]', 'Sistema de entrepiso', 'Área [m²]'], nivS.map((v, i) => [esc(v.n), fx(nCA(v.z), 2), fx(nCA(v.z) - (i ? nCA(nivS[i - 1].z) : 0), 2), esc(losaN(v.com)), fx(RC.filas.find(x => x.v === v)?.r.A || 0, 2)]), 'Niveles de la edificación');
  H(2, 'Descripción en planta');
  T('plan', `Para el análisis y diseño de la estructura, el área en planta se organizó en ejes horizontales y verticales:\n\n• Ejes literales: ${dat.ejesL || 'A – C'}.\n• Ejes numerales: ${dat.ejesN || '1 – 5'}.`);
  fig('planta', 'Planta estructural típica', '');
  fig('modelo3d', 'Vista tridimensional del modelo', '');

  // ══ 4. Ubicación ══
  H(1, 'Ubicación del proyecto');
  T('ubic', `El proyecto se localiza en zona ${zona} del municipio de ${mun || '(municipio)'}${dep ? ', departamento del ' + dep : ''}, Colombia${f.dir ? `, en la dirección ${f.dir}` : ''}.${f.coord ? `\n\nCoordenadas del proyecto: ${f.coord}.` : ''}`);
  fig('ubic', 'Microlocalización del proyecto', '');

  // ══ 5. Materiales ══
  H(1, 'Características de los materiales');
  H(2, 'Concretos');
  T('mat.conc', [`• Columnas: f'c = ${listaY(uniq(ctx.col.map(x => String(x.c.fc || X.fc || 21))))} MPa.`, `• Vigas y entrepisos: f'c = ${listaY(uniq(ctx.vig.map(x => String(x.v.fc || X.fc || 21))))} MPa.`,
    ctx.zap.length ? `• Cimentación: f'c = ${listaY(uniq(ctx.zap.map(x => String(x.z.fc || 21))))} MPa.` : '', '• Módulo de elasticidad: Ec = 4700√f\'c (C.8.5.1).', '• Recubrimiento libre de vigas y columnas: ' + fx(+X.rec || 40, 0) + ' mm.'].filter(Boolean).join('\n'));
  H(2, 'Acero de refuerzo');
  T('mat.ref', `• Acero corrugado Ø3/8" y mayores: fy = ${fx(+X.fy || 420, 0)} MPa (${fx((+X.fy || 420) * 10, 0)} kg/cm²), NTC 2289.\n• Módulo de elasticidad: Es = 200 000 MPa.`);
  if(hayDeck || ctx.met.length){ H(2, 'Acero estructural');
    T('mat.acero', [hayDeck ? '• Lámina colaborante metaldeck 2" calibre 22 grado 40; viguetas de dos perfiles C formados en frío soldados en cajón (Fy según el fabricante).' : '',
      ...uniq(ctx.met.map(x => x.e.acero)).map(a => `• Perfiles: ${NOM_ACERO[a] || a}.`)].filter(Boolean).join('\n')); }

  // ══ 6. Avalúo de cargas ══
  H(1, 'Avalúo de cargas');
  H(2, 'Cargas muertas');
  T('cm', 'Las cargas muertas incluyen el peso propio de la estructura, el sistema de entrepiso, los acabados de piso, el mortero de nivelación, los cielos rasos, los muros divisorios y de fachada y los demás elementos permanentes (NSR-10 Capítulo B.3). Los muros se cargan completos sobre el nivel que los sostiene. El peso propio de vigas y columnas lo calcula el programa de análisis.');
  const filasD = []; for(const v of [...niv].reverse()){ const C = comunCA(CA, v.com); v.zonas.forEach(z => { const r = zonaCA(CA, v.com, z); filasD.push([esc(v.n), esc(z.n || ''), esc(losaN(v.com)), fx(C.losa, 2), fx(C.acab + C.mort, 2), fx(r.ci, 2), fx(r.mu, 2), `<b>${fx(r.D, 2)}</b>`]); }); }
  tabla(['Nivel', 'Zona', 'Entrepiso', 'Losa', 'Acabado y mortero', 'Cielo raso', 'Muros', 'D [kN/m²]'], filasD, 'Carga muerta por nivel y zona (kN/m²)');
  ver('A');
  H(2, 'Cargas vivas');
  T('cv', 'Las cargas vivas se toman de la Tabla B.4.2.1-1 de la NSR-10 según el uso de cada zona; en la cubierta se usa la carga viva de la Tabla B.4.2.1-2.');
  const filasL = []; for(const v of [...niv].reverse()) v.zonas.forEach(z => filasL.push([esc(v.n), esc(z.n || ''), esc(z.uso || '—'), fx(nCA(z.L), 2)]));
  tabla(['Nivel', 'Zona', 'Uso', 'L [kN/m²]'], filasL, 'Carga viva por nivel y zona');
  ver('A');
  H(2, 'Peso sísmico de la edificación');
  tabla(['Nivel', 'Cota [m]', 'Cargas por área [kN]', 'Elementos aparte [kN]', 'Peso propio del modelo [kN]', 'W [kN]'], RC.filas.map(x => [esc(x.v.n), fx(nCA(x.v.z), 2), fx(x.r.DA, 1), fx(x.r.ot, 1), fx(x.r.pp, 1), `<b>${fx(x.r.W, 1)}</b>`]).concat([['<b>Total</b>', '', '', '', '', `<b>${fx(RC.W, 1)} kN</b>`]]), 'Peso sísmico por nivel');
  H(2, 'Cargas horizontales');
  memSismo(k, ctx, { extra:() => {
    H(4, 'Distribución en altura y torsión accidental');
    T('sis.dist', 'La fuerza sísmica se distribuye en altura con Fx = Cvx·Vs y Cvx = Wx·hx^k / Σ(Wi·hi^k) (A.4.3); en cada nivel se incluye el momento de torsión accidental con una excentricidad del 5 % de la dimensión perpendicular a la fuerza (A.3.6.7.1).');
    for(const [d, t] of [['X', RB.tx], ['Y', RB.ty]]) if(t?.dist) tabla(['Nivel', 'hx [m]', 'Wx [kN]', 'Cvx', 'Fx [kN]', 'Vx [kN]', 'Mt [kN·m]'], t.dist.filas.map(q => [esc(q.n), fx(q.z, 2), fx(q.W, 1), fx(q.cvx, 3), fx(q.F, 1), fx(q.V, 1), fx(q.Mt, 2)]), `Fuerzas sísmicas por nivel, dirección ${d} (k = ${fx(t.k, 2)})`);
  } });

  memCap78(k, ctx, sisN);

  // ══ 9. Análisis y diseño ══
  H(1, 'Análisis y diseño estructural');
  T('an', `La estructura se modela y analiza tridimensionalmente con ${swNom()}: columnas y vigas como elementos de pórtico, entrepisos como diafragmas con sus cargas y apoyos empotrados en la base. Con los desplazamientos de las fuerzas sísmicas sin reducir se verifican las derivas de cada piso; luego se diseñan los elementos por el método de resistencia de la NSR-10, con las combinaciones del capítulo 8. La información del modelo se presenta en el ANEXO C.`);
  const der = ctx.C?.der?.res?.ok ? ctx.C.der.res : null, tor = K?.tor?.res?.ok ? K.tor.res : null;
  if(ctx.sismo){
    H(2, 'Chequeo de derivas');
    T('der', 'La deriva de cada piso es la diferencia de los desplazamientos horizontales entre el nivel y el de abajo, Δ = √(ΔU1² + ΔU2²), con la envolvente de las fuerzas sísmicas sin reducir (A.6); debe ser menor o igual al 1 % de la altura del piso (Tabla A.6.4-1).');
    if(der?.multi) tabla(['Sentido', 'Piso', 'h [m]', 'Δ [mm]', 'Deriva', '≤ 1 %'], ['X', 'Y'].flatMap(d => (der[d]?.pisos || []).map(q => [d, esc(q.n), fx(q.h, 2), fx(q.D * 1000, 2), q.der != null ? fx(q.der * 100, 3) + ' %' : '—', q.der <= 0.01 ? 'Cumple' : '<b>No cumple</b>'])), 'Chequeo de derivas por piso');
    if(der) out(`<p>La deriva máxima es ${fx(der.max * 100, 3)} % de la altura del piso: ${der.cumple ? 'cumple' : 'NO cumple'} con el límite de 1.0 %.</p>`);
    H(2, 'Revisión de irregularidad torsional');
    if(tor){ tabla(['Sentido', 'Δ1 [mm]', 'Δ2 [mm]', 'Promedio [mm]', '1.2·prom', '1.4·prom', 'Resultado'], ['X', 'Y'].map(d => { const t = tor[d].t; return [d, fx(t.D1 * 1000, 2), fx(t.D2 * 1000, 2), fx(t.prom * 1000, 2), fx(t.l12 * 1000, 2), fx(t.l14 * 1000, 2), t.tipo ? `Irregularidad ${t.tipo}` : 'Sin irregularidad']; }), 'Verificación de irregularidad torsional (Tabla A.3-6)'); }
    else T('tor.no', 'La irregularidad torsional se revisa comparando el desplazamiento máximo con el promedio de los extremos (Tabla A.3-6).');
  }
  H(2, 'Diseño de elementos estructurales');
  if(ctx.zap.some(x => x.X?.ok)){ H(3, 'Zapatas');
    T('d.zap', 'Las zapatas se diseñan con la presión de contacto de servicio frente a la capacidad admisible del suelo, y con las reacciones mayoradas el cortante en una dirección, el punzonamiento, la flexión en la cara del pedestal, el anclaje y el aplastamiento (C.15).');
    tabla(['Zapata', 'B × L × h [m]', 'Refuerzo x / y', 'Relación D/C', 'Resultado'], ctx.zap.filter(x => x.X?.ok).map(({ z, X: Z }) => [esc(z.nom), `${fx(Z.B / 1000, 2)} × ${fx(Z.L / 1000, 2)} × ${fx(Z.h / 1000, 2)}`, `${Z.fx.n} Ø${esc(z.barX)} / ${Z.fy.n} Ø${esc(z.barY)}`, rel(true, Z.ratio), res(true, Z.ratio, Z.cumple)]), 'Resumen del diseño de las zapatas'); ver('D'); }
  if(ctx.ama.length){ H(3, 'Vigas de amarre');
    T('d.ama', 'Las vigas de amarre toman una fuerza axial de 0.25·Aa·Pu de la columna más cargada a tensión y compresión (C.15.13) y, si una zapata es medianera o esquinera, el momento de la excentricidad como viga centradora.');
    tabla(['Viga', 'b × h [mm]', 'Arriba / abajo', 'Estribos', 'Relación D/C', 'Resultado'], ctx.ama.map(({ a, R }) => [esc(a.nom), `${esc(a.b)} × ${esc(a.h)}`, `${esc(a.sup || '—')} / ${esc(a.inf || '—')}`, `${esc(a.est || '#3')} c/ ${esc(R?.s ?? a.s ?? '—')}`, rel(R?.ok, R?.ratio), res(R?.ok, R?.ratio, R?.cumple)]), 'Resumen del diseño de las vigas de amarre'); ver('D'); }
  if(ctx.col.length){ H(3, 'Columnas');
    T('d.col', 'Las columnas se diseñan a flexocompresión biaxial con el diagrama de interacción de cada eje (método de Bresler o de la carga recíproca), cortante con capacidad en el rango de carga, confinamiento y los requisitos del sistema de disipación de energía (C.10 y C.21). Si la esbeltez lo exige, los momentos se amplifican (C.10.10).');
    tabla(['Columna', 'Ubicación', 'Piso', 'Sección [mm]', 'Refuerzo', 'Relación D/C', 'Resultado'], ctx.col.map(({ c, R }) => [esc(c.nom), esc(c.ubic), esc(c.piso), c.forma === 'circ' ? `Ø ${esc(c.D)}` : `${esc(c.b)} × ${esc(c.h)}`, typeof armCol === 'function' ? esc(armCol(c)) : '', rel(R?.ok, R?.ratio), res(R?.ok, R?.ratio, R?.cumple)]), 'Resumen del diseño de las columnas'); ver('D'); }
  if(ctx.vig.length){ H(3, 'Vigas de entrepiso');
    T('d.vig', 'Las vigas se diseñan a flexión en las caras de los apoyos y en el centro de cada vano, a cortante con la capacidad probable de las vigas cuando el sistema lo exige y, si la torsión supera el umbral de C.11.5.1, a torsión con estribos cerrados y acero longitudinal (C.9, C.11 y C.21).');
    tabla(['Viga', 'Ubicación', 'Nivel', 'b × h [mm]', 'Corridas arriba / abajo', 'Relación D/C', 'Resultado'], ctx.vig.map(({ v, R }) => [esc(v.nom), esc(v.ubic), esc(v.nivel || ''), `${esc(v.b)} × ${esc(v.h)}`, `${esc(v.sup || '—')} / ${esc(v.inf || '—')}`, rel(R?.ok !== false && !R?.err, R?.ratio), res(R && R.ok !== false && !R.err, R?.ratio, R?.cumple)]), 'Resumen del diseño de las vigas de entrepiso'); ver('D'); }
  if(ctx.nud.length){ H(3, 'Nudos viga–columna');
    const sis = sisCol();
    T('d.nud', `En cada nudo se revisan la columna fuerte – viga débil (ΣMnc ≥ 1.2ΣMnb), el cortante del nudo, el anclaje de las vigas que terminan en él, el lado de la columna frente al diámetro de las barras que pasan y los estribos dentro del nudo (C.21.6.2 y C.21.7). ${sis === 'DES' ? 'Por ser un sistema DES estos requisitos son obligatorios.' : `Para el sistema ${sis || 'sin requisitos sísmicos'} se presentan como referencia.`}`);
    tabla(['Nudo', 'Ubicación', 'Nivel', 'Columna', 'γ', 'Relación D/C', 'Resultado'], ctx.nud.map(({ n, i, R }) => [`NU-${i + 1}`, esc(n.ubic), esc(n.piso), esc(n.col.nom), R?.ok ? R.gamma : '—', rel(R?.ok, R?.ratio), res(R?.ok, R?.ratio, R?.cumple)]), 'Resumen de la revisión de los nudos'); ver('E'); }
  if(ctx.ent.length){ H(3, 'Entrepisos');
    T('d.ent', 'Cada entrepiso se revisa con la carga muerta y la viva de su zona: las placas de fabricante con sus tablas, las viguetas del metaldeck como secciones formadas en frío, las losas macizas con los coeficientes de C.8.3.3 o las Tablas C.13.9 y las aligeradas como nervios en T (C.8.13), con sus deflexiones (Tabla C.9.5(b)).');
    tabla(['Entrepiso', 'Nivel · zona', 'Tipo', 'Relación D/C', 'Resultado'], ctx.ent.map(({ e, r }) => [esc(e.nom), `${esc(r.v?.n || '')} · ${esc(r.z?.n || '')}`, esc(TIPO_EP[r.tipo] || r.tipo || ''), r.cubModo === 'anexo' ? 'ver anexo' : rel(r.ok && !r.pend, r.ratio), r.cubModo === 'anexo' ? 'Calculada aparte' : res(r.ok && !r.pend && !r.chk?.some(x => x.falta), r.ratio, r.cumple)]), 'Resumen de la revisión de los entrepisos');
    const anx = ctx.ent.filter(x => x.r.cubModo === 'anexo'); if(anx.length) T('d.cub', `La cubierta liviana ${anx.map(x => x.e.anx?.desc ? `(${x.e.anx.desc})` : '').join(' ')} se calculó aparte; su memoria se adjunta después del ANEXO D.`);
    if(typeof cubCorreasCon === 'function' && cubCorreasCon()) T('d.cor', 'Las correas de la cubierta liviana se verifican en el ANEXO R.');
    ver('D'); }
  if(ctx.met.some(x => x.R?.ok)){ H(3, 'Elementos metálicos');
    tabla(['Elemento', 'Sección', 'Relación D/C', 'Resultado'], ctx.met.filter(x => x.R?.ok).map(({ e, R }) => [esc(e.nom), esc(nomSec(e)), rel(true, R.ratio), res(true, R.ratio, R.cumple)]), 'Resumen del diseño de los elementos metálicos'); ver('D'); }
  if(ctx.ped.some(x => x.X?.ok)){ H(3, 'Pedestales');
    tabla(['Pedestal', 'Sección [mm]', 'Relación D/C', 'Resultado'], ctx.ped.filter(x => x.X?.ok).map(({ p, X: P }) => [esc(p.nom), `${esc(p.b)} × ${esc(p.h)}`, rel(true, P.ratio), res(true, P.ratio, P.cumple)]), 'Resumen del diseño de los pedestales'); ver('D'); }
  if(ctx.desp?.filas?.length){ H(2, 'Cantidades de acero de refuerzo');
    const Cc = ctx.desp.compra;
    T('d.desp', `El despiece completo (cartilla de hierros con marcas, formas y medidas) se presenta en el ANEXO D. Las cantidades se calculan con varillas de ${fx(ctx.desp.o.Lmax / 1000, 0)} m.`);
    tabla(['Diámetro', 'Kilos netos', `Varillas de ${fx(ctx.desp.o.Lmax / 1000, 0)} m`, 'Kilos comprados'], Cc.porBar.map(o => [esc(o.bar), fx(o.neto, 1), o.varillas, fx(o.comprado, 1)]).concat([['<b>Total</b>', `<b>${fx(Cc.neto, 1)}</b>`, `<b>${Cc.varillas}</b>`, `<b>${fx(Cc.comprado, 1)}</b>`]]), 'Resumen de acero de refuerzo'); }

  // ══ 10. Anexos ══
  out(`<div class="m-anx">`); H(1, 'Anexos'); out(`</div>`);
  return k.fin();
}
