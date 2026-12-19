{
const $ = id => document.getElementById(id);
const layerUrl = p => (window.VE_LAYERS && window.VE_LAYERS[p]) || p;
const S = { layer: 'hmax', rain: '180', culv: 'on', riv: 'norm', ter: 'dtm', t: 8 };
let D = null, map = null, base = null, over = null, arrowsL = null, roadL = null, culvL = null, playing = null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x, d = 0) => Number(x).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });

const INST = [
  { s: 'E', n: 'EPES N° 20 "Dr. Nicolás Avellaneda"', dir: 'Av. Domingo F. Sarmiento', ll: [-26.624111, -58.672449], sim: 'seca en el punto.' },
  { s: 'H', n: 'Hospital de Villa Escolar', dir: 'Villa Escolar', ll: [-26.622498, -58.67043], sim: 'seca en el punto (5–30 cm en algunas calles cercanas).' },
  { s: 'M', n: 'Municipalidad de Villa Escolar', dir: 'Av. Ricardo Arruabarrena', ll: [-26.624097, -58.669724], sim: 'seca en el punto (5–30 cm en algunas calles cercanas).' },
  { s: 'C', n: 'Comisaría de Villa Escolar', dir: 'Av. Sarmiento', ll: [-26.6216, -58.67071], sim: 'seca en el punto (5–30 cm en algunas calles cercanas).' }
];
const LAGUNA = { ll: [-26.6311, -58.6769] };
// Etiquetas corridas para que no tapen los marcadores (las instituciones del centro están a ~100 m entre sí)
const LABELS = [
  { ll: [-26.624111, -58.672449], n: 'E · EPES N° 20', c: 'il', size: [92, 20], anchor: [46, -14] },
  { ll: [-26.6216, -58.67071], n: 'C · Comisaría', c: 'il', size: [88, 20], anchor: [100, 10] },
  { ll: [-26.624097, -58.669724], n: 'M · Municipalidad', c: 'il', size: [108, 20], anchor: [40, -16] },
  { ll: [-26.622498, -58.67043], n: 'H · Hospital', c: 'il', size: [82, 20], anchor: [-14, 10] },
  { ll: [-26.62935, -58.67375], n: 'Laguna al sur', c: 'lag', size: [84, 18], anchor: [42, 9] }
];
const RUTAS = [
  { ll: [-26.6196, -58.6676], n: 'Ruta 9 nueva (asfaltada)', c: 'rt9n', size: [150, 20], anchor: [-8, 10] },
  { ll: [-26.636133, -58.664027], n: 'Ruta 9 vieja · continuación de Luciano Leguizamón', c: 'rt9v', size: [230, 20], anchor: [20, 34] }
];
const VISTA_PUEBLO = [[-26.6345, -58.6825], [-26.6155, -58.6565]];
const VISTA_ZONA = [[-26.645, -58.690], [-26.605, -58.635]];
const LEG = {
  hmax: [['#bfe3f5', '5–10 cm: charco'], ['#4fa3d9', '10–30 cm: tapa la calle'], ['#1d5fa8', '30–60 cm: entra en casas bajas'], ['#0b2a63', 'más de 60 cm']],
  anim: null,
  tfirst: [['#b91c1c', 'antes de 3 h'], ['#ea580c', '3 a 6 h'], ['#f59e0b', '6 a 12 h'], ['#fcd34d', '12 a 24 h'], ['#fef3c7', 'después de 24 h']],
  rio: [['#7f1d1d', 'menos de 1 m'], ['#b91c1c', '1 a 2 m'], ['#ea580c', '2 a 3 m'], ['#f59e0b', '3 a 4 m'], ['#fde68a', '4 a 5 m'], ['#e0f2fe', '5 a 6 m']],
  none: []
};
LEG.anim = LEG.hmax;
const LEGT = { hmax: 'Agua máxima en 48 h', anim: 'Agua en la hora elegida', tfirst: 'Cuándo pasa los 10 cm', rio: 'Cuánto tiene que subir el río para llegar (sobre el nivel del satélite)', none: 'Terreno: verde bajo · marrón alto' };

function run() {
  if (S.ter === 'dsm') return `dsm_${S.rain}_on_norm`;
  return `dtm_${S.rain}_${S.culv}_${S.riv}`;
}
function sync() {
  for (const [id, k] of [['c-layer', 'layer'], ['c-rain', 'rain'], ['c-culv', 'culv'], ['c-riv', 'riv'], ['c-ter', 'ter']])
    for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === S[k]));
  const dsm = S.ter === 'dsm';
  for (const b of $('c-culv').querySelectorAll('button')) b.disabled = dsm && b.dataset.v !== 'on';
  for (const b of $('c-riv').querySelectorAll('button')) b.disabled = dsm && b.dataset.v !== 'norm';
  if (dsm) { S.culv = 'on'; S.riv = 'norm'; }
}
function draw() {
  sync();
  const r = run(), lay = S.layer;
  base.setUrl(layerUrl(S.ter === 'dsm' ? 'layers/terreno_dsm.png' : 'layers/terreno_dtm.png'));
  let url = null;
  if (lay === 'hmax' || lay === 'tfirst') url = `layers/${r}_${lay}.png`;
  else if (lay === 'anim') url = `layers/${r}_t${String(S.t * 3).padStart(2, '0')}.png`;
  else if (lay === 'rio') url = S.culv === 'off' ? 'layers/rio_ruta_cerrada.png' : 'layers/rio_ruta_abierta.png';
  if (url) { over.setUrl(layerUrl(url)); over.setOpacity(1); } else over.setOpacity(0);
  $('timewrap').hidden = lay !== 'anim';
  $('tout').textContent = `${S.t * 3} h` + (S.t * 3 <= 24 ? ' (lloviendo)' : ' (ya paró)');
  $('legend').innerHTML = `<b style="font-size:13px;color:#9fbfb9">${LEGT[lay]}</b>` + LEG[lay].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
  drawArrows(); drawRoad(); drawCulv(); stats();
  const n = [];
  if (S.ter === 'dsm') n.push('Satélite crudo: techos y árboles cuentan como "terreno". Comparalo con el corregido para ver cuánto cambia.');
  if (lay === 'rio') n.push(S.culv === 'off' ? 'Ruta funcionando como dique (pasos tapados).' : 'Pasos abiertos: el río puede dar la vuelta por los campos.');
  if (S.riv === 'high' && lay !== 'rio') n.push('Río 2,5 m arriba del nivel del satélite durante todo el evento: escenario ilustrativo.');
  if (S.culv === 'off' && lay !== 'rio') n.push('Pasos tapados: la Ruta 9 trabaja como dique.');
  $('scn-note').textContent = n.join(' ');
}
function drawArrows() {
  arrowsL.clearLayers();
  if (!$('k-arrows').checked || S.layer === 'rio' || S.layer === 'none') return;
  const key = D.arrows[`dtm_180_on_${S.riv}`] ? `dtm_180_on_${S.riv}` : 'dtm_180_on_norm';
  const col = ['#e2f3ef', '#a7f3d0', '#fde047'];
  for (const a of D.arrows[key]) {
    if (a[4] < 1) continue;
    const [y0, x0, y1, x1, c] = a, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, h = L * 0.35;
    const p1 = [y1 - h * uy + h * 0.6 * ux, x1 - h * ux - h * 0.6 * uy], p2 = [y1 - h * uy - h * 0.6 * ux, x1 - h * ux + h * 0.6 * uy];
    window.L.polyline([[y0, x0], [y1, x1]], { color: col[c], weight: c ? 1.6 : 1, opacity: .9, interactive: false }).addTo(arrowsL);
    window.L.polyline([p1, [y1, x1], p2], { color: col[c], weight: c ? 1.6 : 1, opacity: .9, interactive: false }).addTo(arrowsL);
  }
}
function sidesKey() { const k = `dtm_${S.rain}_off_${S.riv}`; return D.sides[k] ? k : 'dtm_180_off_norm'; }
function drawRoad() {
  roadL.clearLayers();
  for (const p of D.road) window.L.polyline(p, { color: '#111', weight: 6, opacity: .55, interactive: false }).addTo(roadL);
  if (!$('k-road').checked) { for (const p of D.road) window.L.polyline(p, { color: '#f8fafc', weight: 2.5, interactive: false }).addTo(roadL); return; }
  const a = D.sides[sidesKey()][24];
  for (let i = 0; i < a.length - 1; i++) {
    const [s, ne, sw, la, lo] = a[i], nx = a[i + 1];
    let c = '#cbd5d3', t = 'sin agua a los dos lados';
    if (ne != null && sw != null) { const d = ne - sw; if (d > 0.05) { c = '#f97316'; t = `afuera más alto por ${fmt(d * 100)} cm`; } else if (d < -0.05) { c = '#22c55e'; t = `lado pueblo/río más alto por ${fmt(-d * 100)} cm`; } else { c = '#fde047'; t = 'casi parejo'; } }
    window.L.polyline([[la, lo], [nx[3], nx[4]]], { color: c, weight: 5 }).bindTooltip(`Ruta 9 km ${fmt(s, 1)} del recuadro: ${t} (24 h, pasos tapados)`).addTo(roadL);
  }
}
function spark(q) {
  const w = 220, h = 70, m = Math.max(0.05, ...q.map(Math.abs)), x = i => 6 + i * (w - 12) / (q.length - 1), y = v => h / 2 - v / m * (h / 2 - 6);
  return `<svg width="${w}" height="${h}" style="display:block"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="#94a3b8"/><line x1="${x(7)}" x2="${x(7)}" y1="0" y2="${h}" stroke="#cbd5d3" stroke-dasharray="3 3"/><polyline fill="none" stroke="#0e2f36" stroke-width="2" points="${q.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/><text x="4" y="11" font-size="10" fill="#c2410c">entra desde afuera</text><text x="4" y="${h - 3}" font-size="10" fill="#15803d">sale hacia afuera</text></svg>`;
}
function drawCulv() {
  culvL.clearLayers();
  if (!$('k-culv').checked) return;
  const key = `dtm_${S.rain}_on_${S.riv}`;
  for (const c of D.culverts) {
    const q = c.q[key] || c.q['dtm_180_on_norm'], net = q.reduce((a, b) => a + b, 0);
    const pos = q.filter(v => v > 0.02).length, neg = q.filter(v => v < -0.02).length;
    let col = '#94a3b8', txt = 'casi no pasa agua';
    if (pos && neg) { col = '#facc15'; txt = 'cambia de sentido durante el evento'; }
    else if (net > 0.1) { col = '#ef4444'; txt = 'mete agua desde el lado de afuera'; }
    else if (net < -0.1) { col = '#22c55e'; txt = 'saca agua hacia afuera'; }
    const peak = Math.max(...q.map(Math.abs));
    window.L.circleMarker(c.ll, { radius: 9, color: '#0b2227', weight: 2, fillColor: col, fillOpacity: 1 })
      .bindPopup(`<b>Paso probable ${c.id + 1}</b> · Ruta 9, km ${fmt(c.s, 1)} del recuadro<br>${S.culv === 'off' ? '<i>En este escenario está tapado; el gráfico muestra qué pasaría limpio.</i><br>' : ''}Según el modelo: <b>${txt}</b>. Pico: ${fmt(peak, 2)} m³/s (${fmt(peak * 3600)} m³/h).${spark(q)}<small>0–48 h; la raya marca el fin de la lluvia. Ubicación supuesta: verificar con la alcantarilla real y la prueba de las dos estacas.</small>`)
      .addTo(culvL);
  }
}
function stats() {
  const z = D.zones[run()]; if (!z) return;
  const p = z['pueblo'], c = z['corredor SE'];
  $('stats').innerHTML = [
    [`${fmt(p.frac10 * 100)} %`, 'del pueblo pasa los 10 cm en algún momento'],
    [`${fmt(p.end_frac10 * 100)} %`, 'del pueblo sigue con más de 10 cm a las 48 h: son bajos sin salida'],
    [`${fmt(c.frac30 * 100)} %`, 'de la franja Ruta 9–río hacia Mansilla pasa los 30 cm'],
    [`${fmt(c.vol / 1000)} mil m³`, 'de agua juntada en esa franja al pico']
  ].map(([b, t]) => `<div><b>${b}</b><small>${t}</small></div>`).join('');
}
function bindSeg(id, k) {
  $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; S[k] = b.dataset.v; if (k === 'layer' && S.layer !== 'anim') stop(); draw(); });
}
function stop() { if (playing) { clearInterval(playing); playing = null; $('play').textContent = '▶'; } }
function play() {
  if (playing) return stop();
  S.layer = 'anim'; $('play').textContent = '❚❚';
  playing = setInterval(() => { S.t = S.t % 16 + 1; $('tslider').value = S.t; draw(); }, 900);
}

// ---------- charts
function svgSize(el) { const w = el.clientWidth || 600, h = el.clientHeight || 300; el.setAttribute('viewBox', `0 0 ${w} ${h}`); return [w, h]; }
let sideT = 24;
function drawSides() {
  const el = $('sides'); if (!el) return;
  const [w, h] = svgSize(el), a = D.sides['dtm_180_off_norm'][sideT];
  const m = { l: 44, r: 10, t: 14, b: 40 }, s0 = 15, s1 = 24.2, X = s => m.l + (s - s0) / (s1 - s0) * (w - m.l - m.r), Y = d => m.t + (1.5 - d) / 3.5 * (h - m.t - m.b);
  let g = '';
  for (const v of [-2, -1, 0, 1]) g += `<line x1="${m.l}" x2="${w - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? 'var(--line)' : 'var(--mute)'}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v > 0 ? '+' : ''}${v} m</text>`;
  const bw = Math.max(1.5, (w - m.l - m.r) / a.length * 0.8);
  for (const [s, ne, sw] of a) {
    if (s < s0 || s > s1) continue;
    if (ne == null || sw == null) { g += `<rect x="${X(s) - bw / 2}" y="${Y(0) - 1}" width="${bw}" height="2" fill="var(--line)"/>`; continue; }
    const d = Math.max(-2.2, Math.min(1.5, ne - sw));
    g += `<rect x="${X(s) - bw / 2}" y="${Math.min(Y(d), Y(0))}" width="${bw}" height="${Math.abs(Y(d) - Y(0))}" fill="${d > 0 ? 'var(--acc)' : 'var(--ok)'}"/>`;
  }
  for (const [s, t] of D.landmarks) { g += `<line x1="${X(s)}" x2="${X(s)}" y1="${m.t}" y2="${h - m.b + 4}" stroke="var(--mute)" stroke-dasharray="3 3"/>`; }
  const lab = [[18.22, 'pueblo ▸'], [20.23, '◂ pueblo'], [22.2, 'hacia Mansilla'], [16.2, 'campo NO']];
  for (const [s, t] of lab) g += `<text x="${X(s)}" y="${h - m.b + 18}" text-anchor="middle">${t}</text>`;
  g += `<text x="${X(s1)}" y="${h - 4}" text-anchor="end">km sobre la Ruta 9 (de noroeste a Mansilla)</text>`;
  el.innerHTML = g;
}
function drawCulvChart() {
  const el = $('culvchart'); if (!el) return;
  const [w, h] = svgSize(el), key = 'dtm_180_on_norm';
  const m = { l: 52, r: 12, t: 14, b: 34 }, X = i => m.l + i / 15 * (w - m.l - m.r), mx = 2, Y = v => m.t + (mx - v) / (2 * mx) * (h - m.t - m.b);
  let g = '';
  for (const v of [-2, -1, 0, 1, 2]) g += `<line x1="${m.l}" x2="${w - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? 'var(--line)' : 'var(--mute)'}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v} m³/s</text>`;
  g += `<line x1="${X(7)}" x2="${X(7)}" y1="${m.t}" y2="${h - m.b}" stroke="var(--mute)" stroke-dasharray="3 3"/><text x="${X(7) + 4}" y="${m.t + 10}">para de llover</text>`;
  for (const i of [0, 3, 7, 11, 15]) g += `<text x="${X(i)}" y="${h - 12}" text-anchor="middle">${(i + 1) * 3} h</text>`;
  const cols = ['#64748b', '#0ea5e9', '#c2410c', '#7c3aed', '#16a34a'];
  D.culverts.forEach((c, k) => {
    const q = c.q[key]; if (!q) return;
    g += `<polyline fill="none" stroke="${cols[k % 5]}" stroke-width="2.4" points="${q.map((v, i) => `${X(i)},${Y(Math.max(-mx, Math.min(mx, v)))}`).join(' ')}"/>`;
    const i = q.reduce((b, v, j) => Math.abs(v) > Math.abs(q[b]) ? j : b, 0);
    g += `<text x="${X(i)}" y="${Y(q[i]) + (q[i] > 0 ? -6 : 14)}" fill="${cols[k % 5]}" style="fill:${cols[k % 5]};font-weight:700">paso ${c.id + 1}</text>`;
  });
  g += `<text x="${m.l + 4}" y="${Y(1.85)}">▲ entra desde afuera</text><text x="${m.l + 4}" y="${Y(-1.8)}">▼ sale hacia afuera</text>`;
  el.innerHTML = g;
  const c8 = D.culverts.find(c => c.id === 8), c7 = D.culverts.find(c => c.id === 7);
  if (c8 && c7) {
    const q8 = c8.q[key], q7 = c7.q[key];
    $('culvtext').innerHTML = `180 mm, pasos limpios. El <b>paso ${c7.id + 1}</b> (sureste del pueblo) mete hasta ${fmt(Math.max(...q7) * 3600)} m³/h desde el campo hacia el lado del río, incluso después de que para de llover. El <b>paso ${c8.id + 1}</b>, más cerca de Mansilla, primero mete agua y, cuando se llena el bajo del lado del río, la devuelve: a las 48 h saca ${fmt(-Math.min(...q8) * 3600)} m³/h. Por eso no alcanza con decidir una sola vez si se abre o se cierra. Con los pasos limpios, la franja entre la ruta y el río junta un 10 % más de agua que con los pasos tapados (con 100 mm, un 30 % más), y dentro del pueblo no cambia casi nada.`;
  }
}
function drawProfile() {
  const el = $('profile'); if (!el) return;
  const [w, h] = svgSize(el), P = D.profile;
  const m = { l: 44, r: 10, t: 12, b: 36 }, d0 = P.d[0], d1 = P.d[P.d.length - 1], z0 = 54, z1 = 66;
  const X = d => m.l + (d - d0) / (d1 - d0) * (w - m.l - m.r), Y = z => m.t + (z1 - z) / (z1 - z0) * (h - m.t - m.b);
  let g = '';
  for (const z of [56, 58, 60, 62, 64]) g += `<line x1="${m.l}" x2="${w - m.r}" y1="${Y(z)}" y2="${Y(z)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(z) + 4}" text-anchor="end">${z} m</text>`;
  const lv = 56.0;
  const ln = (arr, st) => `<polyline fill="none" ${st} points="${P.d.map((d, i) => `${X(d)},${Y(Math.min(z1, arr[i]))}`).join(' ')}"/>`;
  const fillPts = P.d.map((d, i) => `${X(d)},${Y(P.dtm[i])}`).join(' ');
  g += `<polygon points="${X(d0)},${Y(z0)} ${fillPts} ${X(d1)},${Y(z0)}" fill="#c9a57a" opacity=".35"/>`;
  g += `<rect x="${X(d0)}" y="${Y(lv)}" width="${X(-1290) - X(d0)}" height="${Y(z0) - Y(lv)}" fill="#3b82c4" opacity=".7"/>`;
  for (const [dz, t] of [[2.5, '+2,5 m'], [4.2, '+4,2 m: toca las calles más bajas']]) g += `<line x1="${X(d0)}" x2="${X(-900)}" y1="${Y(lv + dz)}" y2="${Y(lv + dz)}" stroke="#3b82c4" stroke-dasharray="5 4"/><text x="${X(-1480)}" y="${Y(lv + dz) - 4}" style="fill:#3b82c4">río ${t}</text>`;
  g += ln(P.dsm, 'stroke="var(--mute)" stroke-dasharray="3 3" stroke-width="1.5"') + ln(P.dtm, 'stroke="#8a5a3b" stroke-width="2.5"');
  for (const r of P.road) g += `<rect x="${X(r) - 5}" y="${Y(62.5)}" width="10" height="${Y(61.3) - Y(62.5)}" fill="var(--acc)"/>`;
  const lab = [[-1420, 'Bermejo'], [-500, 'pueblo'], [P.road[0] || 260, 'Ruta 9'], [1700, 'campo al este']];
  for (const [d, t] of lab) g += `<text x="${X(d)}" y="${h - 12}" text-anchor="middle" style="font-weight:700">${t}</text>`;
  el.innerHTML = g;
}
function drawRank() {
  if (!$('rank')) return;
  const rows = (D.rank['dtm_180_on_norm'] || []).slice(0, 9);
  $('rank').querySelector('tbody').innerHTML = rows.map(r => `<tr><td><a href="#mapa" data-ll="${r.ll.join(',')}">${esc(r.n)}</a></td><td class="n">${fmt(r.frac * 100)} %</td><td class="n">${r.t == null ? '—' : fmt(r.t, 1) + ' h'}</td></tr>`).join('');
  $('rank').addEventListener('click', e => { const a = e.target.closest('a[data-ll]'); if (!a) return; const [la, lo] = a.dataset.ll.split(',').map(Number); map.setView([la, lo], 17); });
}
// Tabla de auditoría de la versión de Claude: quitada en esta versión (la reemplazan las secciones de obras y fuentes).


const PRESETS = {
  zonas: { layer: 'hmax', rain: '180', culv: 'on', riv: 'norm', ter: 'dtm' },
  flujo: { layer: 'anim', rain: '180', culv: 'on', riv: 'norm', ter: 'dtm', t: 6 },
  rio: { layer: 'rio', rain: '180', culv: 'on', riv: 'norm', ter: 'dtm' }
};
function applyPreset(p) {
  stop();
  Object.assign(S, PRESETS[p]);
  if (p === 'flujo') { S.t = 6; $('tslider').value = 6; }
  for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.p === p));
  draw();
  if (p === 'flujo') play();
}

async function init() {
  if (window.VE_DATA) D = window.VE_DATA; else { const r = await fetch('data.json'); D = await r.json(); }
  map = window.L.map('map', { zoomSnap: 0.5, preferCanvas: true, attributionControl: true, maxBounds: [[D.bounds[0][0] - .02, D.bounds[0][1] - .02], [D.bounds[1][0] + .02, D.bounds[1][1] + .02]], minZoom: 12, maxZoom: 18 });
  map.attributionControl.setPrefix(false).addAttribution('Terreno: Copernicus GLO-30 · Calles: © OpenStreetMap · Simulación propia');
  // Arranca centrado en el pueblo (con la laguna al sur) para que las 4 instituciones se distingan; con "−" se ve toda la zona.
  map.fitBounds(VISTA_PUEBLO);
  const VistaCtl = window.L.Control.extend({ options: { position: 'topleft' }, onAdd() {
    const box = window.L.DomUtil.create('div', 'leaflet-bar vista-ctl');
    for (const [txt, bnd, t] of [['Pueblo', VISTA_PUEBLO, 'Ver el pueblo de cerca'], ['Toda la zona', VISTA_ZONA, 'Ver toda la zona, hasta Mansilla']]) {
      const btn = window.L.DomUtil.create('button', '', box); btn.type = 'button'; btn.textContent = txt; btn.title = t;
      window.L.DomEvent.disableClickPropagation(box);
      btn.addEventListener('click', () => map.fitBounds(bnd));
    }
    return box;
  } });
  map.addControl(new VistaCtl());
  base = window.L.imageOverlay(layerUrl('layers/terreno_dtm.png'), D.bounds, { interactive: false }).addTo(map);
  over = window.L.imageOverlay(layerUrl('layers/dtm_180_on_norm_hmax.png'), D.bounds, { interactive: false }).addTo(map);
  const r0 = window.L.canvas({ padding: .3 });
  for (const w of D.water) window.L.polygon(w, { color: '#7dd3fc', weight: 1, fill: false, interactive: false, renderer: r0 }).addTo(map);
  for (const p of D.river) window.L.polyline(p, { color: '#38bdf8', weight: 2, opacity: .7, interactive: false, renderer: r0 }).addTo(map);
  const stL = window.L.layerGroup().addTo(map);
  for (const s of D.streets) { const l = window.L.polyline(s.p, { color: '#1f2933', weight: s.k === 'residential' ? 1.6 : 1.2, opacity: .75, renderer: r0 }); if (s.n) l.bindTooltip(esc(s.n), { sticky: true }); l.addTo(stL); }
  // Ruta 9 vieja: continuación de Luciano Leguizamón al salir del pueblo hacia Mansilla, cerca del río
  if (D.ruta9_vieja) window.L.polyline(D.streets[D.ruta9_vieja.street_idx].p, { color: '#a16207', weight: 5, opacity: .9, dashArray: '10 6', renderer: r0 })
    .bindTooltip('Ruta 9 vieja · continuación de Luciano Leguizamón hacia Mansilla', { sticky: true }).addTo(stL);
  for (const p of D.road) window.L.polyline(p, { color: '#000', weight: 0, opacity: 0, renderer: r0 }).bindTooltip('Ruta 9 nueva (asfaltada)', { sticky: true }).addTo(stL);
  for (const b of D.buildings) window.L.polygon(b, { color: '#111', weight: .5, fillColor: '#fff', fillOpacity: .6, interactive: false, renderer: r0 }).addTo(map);
  window.L.polygon(D.town, { color: '#fff', weight: 1.5, dashArray: '4 4', fill: false, interactive: false }).addTo(map);
  arrowsL = window.L.layerGroup().addTo(map); roadL = window.L.layerGroup().addTo(map); culvL = window.L.layerGroup().addTo(map);
  // Etiquetas de localidades (referencias geográficas)
  const labL = window.L.layerGroup();
  for (const p of LABELS) window.L.marker(p.ll, { icon: window.L.divIcon({ className: 'lbl' + (p.c ? ' ' + p.c : ''), html: p.c === 'lag' ? p.n : '<span>' + p.n + '</span>', iconSize: p.size, iconAnchor: p.anchor }), interactive: false }).addTo(labL);
  // Con poco zoom los nombres se pisan entre sí: se muestran recién al acercar (las letras E/H/M/C quedan siempre).
  const syncLabels = () => { if (map.getZoom() >= 14.5) { if (!map.hasLayer(labL)) labL.addTo(map); } else if (map.hasLayer(labL)) map.removeLayer(labL); };
  map.on('zoomend', syncLabels); syncLabels();
  const syncVillage = () => { for (const el of document.querySelectorAll('#map .lbl.vl')) el.style.display = map.getZoom() >= 14.5 ? 'none' : ''; };
  map.on('zoomend', syncVillage); syncVillage();
  window.L.polyline([[-26.6311, -58.6769], [-26.6296, -58.6742]], { color: '#d8f3ff', weight: 1.5, dashArray: '3 3', interactive: false }).addTo(map);
  for (const p of D.poi) {
    if (p.k === 'village') window.L.marker(p.ll, { icon: p.n === 'Villa Escolar' ? window.L.divIcon({ className: 'lbl vl', html: esc(p.n), iconSize: [78, 16], iconAnchor: [39, 60] }) : window.L.divIcon({ className: 'lbl', html: esc(p.n), iconSize: null }), interactive: false }).addTo(map);
  }
  for (const p of RUTAS) window.L.marker(p.ll, { icon: window.L.divIcon({ className: 'lbl ' + p.c, html: '<span>' + p.n + '</span>', iconSize: p.size, iconAnchor: p.anchor }), interactive: false }).addTo(map);
  // Laguna al sur: referencia geográfica natural
  window.L.circleMarker(LAGUNA.ll, { radius: 11, color: '#38bdf8', weight: 2, fillColor: '#7dd3fc', fillOpacity: .55 }).bindTooltip('Laguna al sur (referencia natural)').addTo(map);
  // Solo las 4 instituciones confirmadas en Google Maps
  for (const p of INST) {
    window.L.marker(p.ll, { icon: window.L.divIcon({ className: 'inst', html: `<span>${p.s}</span>`, iconSize: [22, 22], iconAnchor: [11, 11] }), title: p.n, keyboard: true })
      .bindTooltip(`<b>${esc(p.s)} · ${esc(p.n)}</b>`, { direction: 'top', offset: [0, -12] })
      .bindPopup(`<b>${esc(p.s)} · ${esc(p.n)}</b><br>${esc(p.dir)}<br><small>Simulación 180 mm: ${esc(p.sim)}</small>`)
      .addTo(map);
  }
  bindSeg('c-layer', 'layer'); bindSeg('c-rain', 'rain'); bindSeg('c-culv', 'culv'); bindSeg('c-riv', 'riv'); bindSeg('c-ter', 'ter');
  for (const id of ['k-arrows', 'k-road', 'k-culv']) $(id).addEventListener('change', draw);
  $('tslider').addEventListener('input', e => { stop(); S.t = +e.target.value; S.layer = 'anim'; draw(); });
  $('play').addEventListener('click', play);
  if ($('sides-t')) $('sides-t').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sideT = +b.dataset.v; for (const x of $('sides-t').children) x.setAttribute('aria-pressed', String(x === b)); drawSides(); });
  $('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) applyPreset(b.dataset.p); });
  for (const id of ['c-layer', 'c-rain', 'c-culv', 'c-riv', 'c-ter']) $(id).addEventListener('click', () => { for (const b of $('presets').children) b.setAttribute('aria-pressed', 'false'); });
  draw(); drawRank();
  const charts = () => { drawSides(); drawCulvChart(); drawProfile(); };
  const ro = new ResizeObserver(charts); for (const id of ['sides', 'culvchart', 'profile']) if ($(id)) ro.observe($(id));
  charts();
}
const shareText = () => $('ptext').innerText.trim();
const SITE_URL = 'https://villa-escolar.netlify.app';
async function copyShare(msg) {
  try { await navigator.clipboard.writeText(shareText()); $('copied').textContent = msg || '¡Copiado!'; }
  catch { const ta = document.createElement('textarea'); ta.value = shareText(); document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); $('copied').textContent = ok ? (msg || '¡Copiado!') : 'No se pudo copiar: seleccioná el texto a mano.'; }
  clearTimeout(copyShare.t); copyShare.t = setTimeout(() => { $('copied').textContent = ''; }, 3500);
}
$('copy').addEventListener('click', () => copyShare('¡Copiado!'));
if ($('share-wa')) $('share-wa').href = 'https://wa.me/?text=' + encodeURIComponent(shareText());
if ($('share-native')) {
  if (navigator.share) {
    $('share-native').hidden = false;
    $('share-native').addEventListener('click', async () => {
      try { await navigator.share({ title: 'Villa Escolar: dónde se junta el agua y cómo corre', text: shareText(), url: SITE_URL }); }
      catch (e) { if (e && e.name !== 'AbortError') copyShare('No se pudo abrir el menú: texto copiado.'); }
    });
  } else $('share-native').hidden = true;
}
init().catch(e => { $('map').textContent = 'No se pudieron cargar los datos del mapa.'; console.error(e); });
}
