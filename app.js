{
const $ = id => document.getElementById(id);
const layerUrl = p => (window.VE_LAYERS && window.VE_LAYERS[p]) || p;
const S = { mode: 'zonas', layer: 'hmax', rain: '180', culv: 'on', t: 6, rise: 4 };
let initView = null;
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
  { ll: [-26.624111, -58.672449], n: 'E · EPES N° 20', c: 'il izq', size: [120, 20], anchor: [134, 10] },
  { ll: [-26.6216, -58.67071], n: 'C · Comisaría', c: 'il izq', size: [120, 20], anchor: [134, 10] },
  { ll: [-26.624097, -58.669724], n: 'M · Municipalidad', c: 'il', size: [120, 20], anchor: [-14, 10] },
  { ll: [-26.622498, -58.67043], n: 'H · Hospital', c: 'il', size: [82, 20], anchor: [-14, 10] },
  { ll: [-26.62935, -58.67375], n: 'Laguna al sur', c: 'lag', size: [84, 18], anchor: [42, 9] }
];
const RUTAS = [
  { ll: [-26.6196, -58.6676], n: 'Ruta 9 asfaltada', c: 'rt9n', size: [150, 20], anchor: [-8, 10] },
  { ll: [-26.636133, -58.664027], n: 'Ruta 9 vieja', c: 'rt9v', size: [230, 20], anchor: [20, 34] }
];
const VISTA_PUEBLO = [[-26.6345, -58.6825], [-26.6155, -58.6565]];
const VISTA_ZONA = [[-26.645, -58.690], [-26.605, -58.635]];
const LEG = {
  hmax: [['#bfe3f5', '5–10 cm: charco'], ['#4fa3d9', '10–30 cm: tapa la calle'], ['#1d5fa8', '30–60 cm: entra en casas bajas'], ['#0b2a63', 'más de 60 cm']],
  anim: null,
  tfirst: [['#b91c1c', 'antes de 3 h'], ['#ea580c', '3 a 6 h'], ['#f59e0b', '6 a 12 h'], ['#fcd34d', '12 a 24 h'], ['#fef3c7', 'después de 24 h']],
  rio: [['#2563eb', 'Ya llegaba con 1 m menos de suba'], ['#93c5fd', 'Se suma en este último metro'], ['#0e7490', 'Cauce del río'], ['transparent', 'Sin pintar: el modelo no llega con esta suba']],
};
LEG.anim = LEG.hmax;
const LEGT = { hmax: 'Agua máxima en 48 h', anim: 'Agua en la hora elegida', tfirst: 'Cuándo pasa los 10 cm', rio: 'Hasta dónde llega el agua con la suba elegida' };

function run() { return `dtm_${S.rain}_${S.culv}_norm`; }
// Vista de cada capa (para saber qué escenario resaltar cuando se elige una capa a mano)
const LAYER_MODE = { hmax: 'zonas', tfirst: 'zonas', anim: 'flujo', rio: 'rio' };
const setPressed = (id, val) => { for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === val)); };
function sync() {
  for (const [id, k] of [['c-rain', 'rain'], ['c-culv', 'culv']]) setPressed(id, S[k]);
  setPressed('c-view', S.layer);
  for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.p === S.mode));
  for (const g of document.querySelectorAll('.ctl .grp')) g.hidden = !g.dataset.modes.split(' ').includes(S.mode);
}
function explain() {
  const lay = S.layer, mm = `${S.rain} mm`;
  if (lay === 'anim') return ['Cómo corre el agua, hora por hora', `Llueven ${mm} durante las primeras 24 h y después para. Mirá cómo el agua se va juntando en los bajos y cuál queda estancada al final. Las flechas marcan hacia dónde corre.`];
  if (lay === 'tfirst') return ['Qué se moja primero', `Con ${mm}, cada color indica a qué hora ese lugar pasa los 10 cm de agua: rojo en las primeras horas, amarillo claro recién al final.`];
  if (lay === 'rio') return ['¿Hasta dónde llegaría el Bermejo?', 'Mové la barra para elegir cuánto sube el río: lo azul es hasta dónde llegaría el agua según el modelo, no qué tan hondo quedaría. No es una crecida medida ni un pronóstico. ' + (S.culv === 'off' ? 'Con los desaguaderos tapados, en buena parte del pueblo hacen falta más de 5 m.' : 'Las calles más bajas del pueblo recién se alcanzan con más de 4 m.') + ' Se mide desde un nivel base, el del río en el mapa satelital: no es la altura de hoy ni la escala de un puerto.'];
  return ['Dónde se junta el agua', `Altura máxima que alcanza el agua con ${mm} de lluvia: cuanto más oscuro el azul, más agua. Probá cambiar la lluvia o tapar los desaguaderos bajo la ruta.`];
}
function draw() {
  sync();
  const r = run(), lay = S.layer;
  let url = null;
  if (lay === 'hmax' || lay === 'tfirst') url = `layers/${r}_${lay}.png`;
  else if (lay === 'anim') url = `layers/${r}_t${String(S.t * 3).padStart(2, '0')}.png`;
    if (lay === 'rio') drawRise();
  else if (url) { over.setUrl(layerUrl(url)); over.setOpacity(1); } else over.setOpacity(0);
  $('risewrap').hidden = lay !== 'rio';
  $('rslider').value = S.rise;
  $('rout').textContent = `${S.rise} m`;
  $('rslider').setAttribute('aria-valuetext', `${S.rise} ${S.rise === 1 ? 'metro' : 'metros'}. ${riseText()}`);
  $('rtext').textContent = riseText();
  $('timewrap').hidden = lay !== 'anim';
  $('tslider').value = S.t;
  const hs = S.t * 3;
  $('tout').textContent = `${hs} h`;
  $('ttext').textContent = hs < 24 ? `Está lloviendo: los ${S.rain} mm caen en total durante las primeras 24 h.` : hs === 24 ? `Termina la lluvia: ya cayeron los ${S.rain} mm.` : `Dejó de llover hace ${hs - 24} h: el agua que ya cayó sigue corriendo y juntándose.`;
  const [et, ex] = explain(); $('ex-title').textContent = et; $('ex-text').textContent = ex;
  $('legend').innerHTML = `<b style="font-size:13px;color:#9fbfb9">${LEGT[lay]}</b>` + LEG[lay].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
  drawArrows(); drawCulv(); stats();
  const n = [];
  if (lay === 'rio') n.push(S.culv === 'off' ? 'Desaguaderos tapados: el modelo levanta la Ruta 9 y al agua le quedan menos caminos. Por eso hace falta más suba para cubrir buena parte del pueblo. Las calles más bajas se alcanzan igual, con algo más de 4 m.' : 'Desaguaderos limpios: el modelo supone que el agua puede pasar de un lado al otro de la Ruta 9. No está comprobado en el terreno.');
  if (S.culv === 'off' && lay !== 'rio') n.push('Desaguaderos tapados: la Ruta 9 funciona como un dique.');
  $('scn-note').textContent = n.join(' ');
}
// Vista del río: cada píxel de la capa original indica, por color, con cuántos metros de suba llega el agua.
const RISE_COL = [[127, 29, 29], [185, 28, 28], [234, 88, 12], [245, 158, 11], [253, 230, 138], [224, 242, 254]];
const riseCache = {};
function pixels(p) {
  return new Promise((ok, bad) => {
    const im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); ok(x.getImageData(0, 0, c.width, c.height)); };
    im.onerror = bad; im.src = layerUrl(p);
  });
}
// Devuelve la suba necesaria por celda: 1 a 6 m, 0 = cauce, 99 = no llega ni con 6 m
function riseGrid(culv) {
  return riseCache[culv] ||= Promise.all([pixels(culv === 'off' ? 'layers/rio_ruta_cerrada.png' : 'layers/rio_ruta_abierta.png'), pixels('layers/terreno_dtm.png')]).then(([a, g]) => {
    const n = a.width * a.height, v = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const k = i * 4, d = a.data, q = g.data;
      if (d[k + 3] < 50) { v[i] = q[k] / (q[k] + q[k + 1] + q[k + 2]) < 0.28 ? 0 : 99; continue; } // el cauce es lo más bajo del terreno
      let best = 1e9;
      RISE_COL.forEach((c, j) => { const e = Math.abs(d[k] - c[0]) + Math.abs(d[k + 1] - c[1]) + Math.abs(d[k + 2] - c[2]); if (e < best) { best = e; v[i] = j + 1; } });
    }
    return { v, w: a.width, h: a.height };
  });
}
async function drawRise() {
  const culv = S.culv, rise = S.rise;
  const { v, w, h } = await riseGrid(culv);
  if (S.layer !== 'rio' || S.culv !== culv || S.rise !== rise) return; // cambió mientras se preparaba
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), im = x.createImageData(w, h);
  for (let i = 0; i < v.length; i++) {
    const m = v[i]; if (m > rise) continue;
    im.data.set(m === 0 ? [14, 116, 144, 230] : m === rise ? [147, 197, 253, 215] : [37, 99, 235, 205], i * 4);
  }
  x.putImageData(im, 0, 0);
  over.setUrl(c.toDataURL()); over.setOpacity(1);
}
function riseText() {
  if (S.rise <= 4) return 'Con esta suba, según el modelo, el río no llega a las calles del pueblo.';
  if (S.rise === 5) return S.culv === 'off' ? 'Con esta suba, según el modelo, el río llegaría a las calles más bajas del pueblo: alrededor de una cuarta parte.' : 'Con esta suba, según el modelo, el río llegaría a más de la mitad de las calles del pueblo.';
  return S.culv === 'off' ? 'Con esta suba, según el modelo, el río llegaría a alrededor del 76 % de las calles del pueblo.' : 'Con esta suba, según el modelo, el río llegaría a casi todo el pueblo: alrededor del 92 % de las calles.';
}
function drawArrows() {
  arrowsL.clearLayers();
  if (!$('k-arrows').checked || S.layer === 'rio') return;
  const key = 'dtm_180_on_norm';
  const col = ['#e2f3ef', '#a7f3d0', '#fde047'];
  for (const a of D.arrows[key]) {
    if (a[4] < 1) continue;
    const [y0, x0, y1, x1, c] = a, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, h = L * 0.35;
    const p1 = [y1 - h * uy + h * 0.6 * ux, x1 - h * ux - h * 0.6 * uy], p2 = [y1 - h * uy - h * 0.6 * ux, x1 - h * ux + h * 0.6 * uy];
    window.L.polyline([[y0, x0], [y1, x1]], { color: col[c], weight: c ? 1.6 : 1, opacity: .9, interactive: false }).addTo(arrowsL);
    window.L.polyline([p1, [y1, x1], p2], { color: col[c], weight: c ? 1.6 : 1, opacity: .9, interactive: false }).addTo(arrowsL);
  }
}
function drawRoad() {
  for (const p of D.road) {
    window.L.polyline(p, { color: '#111', weight: 6, opacity: .55, interactive: false }).addTo(roadL);
    window.L.polyline(p, { color: '#f8fafc', weight: 2.5, interactive: false }).addTo(roadL);
  }
}
function spark(q) {
  const w = 220, h = 70, m = Math.max(0.05, ...q.map(Math.abs)), x = i => 6 + i * (w - 12) / (q.length - 1), y = v => h / 2 - v / m * (h / 2 - 6);
  return `<svg width="${w}" height="${h}" style="display:block"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="#94a3b8"/><line x1="${x(7)}" x2="${x(7)}" y1="0" y2="${h}" stroke="#cbd5d3" stroke-dasharray="3 3"/><polyline fill="none" stroke="#0e2f36" stroke-width="2" points="${q.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/><text x="4" y="11" font-size="10" fill="#c2410c">entra desde afuera</text><text x="4" y="${h - 3}" font-size="10" fill="#15803d">sale hacia afuera</text></svg>`;
}
function drawCulv() {
  culvL.clearLayers();
  if (!$('k-culv').checked || S.layer === 'rio') return; // sus datos son de la lluvia, no de la crecida
  const key = `dtm_${S.rain}_on_norm`;
  for (const c of D.culverts) {
    const q = c.q[key] || c.q['dtm_180_on_norm'], net = q.reduce((a, b) => a + b, 0);
    const pos = q.filter(v => v > 0.02).length, neg = q.filter(v => v < -0.02).length;
    let col = '#94a3b8', txt = 'casi no pasa agua';
    if (pos && neg) { col = '#facc15'; txt = 'cambia de sentido durante el evento'; }
    else if (net > 0.1) { col = '#ef4444'; txt = 'mete agua desde el lado de afuera'; }
    else if (net < -0.1) { col = '#22c55e'; txt = 'saca agua hacia afuera'; }
    const peak = Math.max(...q.map(Math.abs));
    window.L.circleMarker(c.ll, { radius: 9, color: '#0b2227', weight: 2, fillColor: col, fillOpacity: 1 })
      .bindPopup(`<b>Desaguadero probable ${c.id + 1}</b> · bajo la Ruta 9 asfaltada<br>${S.culv === 'off' ? '<i>En este escenario está tapado; el gráfico muestra qué pasaría limpio.</i><br>' : ''}Según el modelo: <b>${txt}</b>. Pico: ${fmt(peak, 2)} m³/s (${fmt(peak * 3600)} m³/h).${spark(q)}<small>0–48 h; la raya marca el fin de la lluvia. Ubicación supuesta: hay que confirmar en el lugar dónde está la alcantarilla real.</small>`)
      .addTo(culvL);
  }
}
function stats() {
  $('statbox').hidden = S.layer === 'rio'; // en la vista del río, el resultado lo cuenta la barra
  if (S.layer === 'rio') return;
  const z = D.zones[run()]; if (!z) { $('stats').innerHTML = ''; $('stathead').textContent = ''; return; }
  const p = z['pueblo'], c = z['corredor SE'];
  $('stathead').textContent = `En números, con este escenario (${S.rain} mm, desaguaderos ${S.culv === 'off' ? 'tapados' : 'limpios'}):`;
  $('stats').innerHTML = [
    [`${fmt(p.frac10 * 100)} %`, 'del pueblo pasa los 10 cm en algún momento'],
    [`${fmt(p.end_frac10 * 100)} %`, 'del pueblo sigue con más de 10 cm a las 48 h: son bajos sin salida'],
    [`${fmt(c.frac30 * 100)} %`, 'de la franja entre la Ruta 9 asfaltada y el río, camino a Mansilla, pasa los 30 cm'],
    [`${fmt(c.vol / 1000)} mil m³`, 'de agua juntada en esa franja en el peor momento']
  ].map(([b, t]) => `<div><b>${b}</b><small>${t}</small></div>`).join('');
}
function bindSeg(id, k) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    S[k] = b.dataset.v;
    if (k === 'layer' && LAYER_MODE[S.layer]) S.mode = LAYER_MODE[S.layer];
    if (S.layer !== 'anim') stop();
    draw();
  });
}
function stop() { if (playing) { clearInterval(playing); playing = null; $('play').textContent = '▶'; $('play').setAttribute('aria-label', 'Reproducir'); } }
function play() {
  if (playing) return stop();
  S.layer = 'anim'; S.mode = 'flujo'; $('play').textContent = '❚❚'; $('play').setAttribute('aria-label', 'Pausar');
  draw();
  playing = setInterval(() => { S.t = S.t % 16 + 1; draw(); }, 900);
}

const PRESETS = {
  zonas: { layer: 'hmax', rain: '180', culv: 'on' },
  flujo: { layer: 'anim', rain: '180', culv: 'on', t: 1 },
  rio: { layer: 'rio', rain: '180', culv: 'on', rise: 4 }
};
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function applyPreset(p) {
  stop();
  Object.assign(S, PRESETS[p], { mode: p });
  if (p === 'flujo') { $('k-arrows').checked = true; if (reduceMotion) S.t = 8; }
  draw();
  if (p === 'flujo' && !reduceMotion) play();
}

async function init() {
  if (window.VE_DATA) D = window.VE_DATA; else { const r = await fetch('data.json'); D = await r.json(); }
  map = window.L.map('map', { zoomSnap: 0.5, preferCanvas: true, attributionControl: true, maxBounds: [[D.bounds[0][0] - .02, D.bounds[0][1] - .02], [D.bounds[1][0] + .02, D.bounds[1][1] + .02]], minZoom: 12, maxZoom: 18 });
  map.attributionControl.setPrefix(false).addAttribution('Terreno: Copernicus GLO-30 · Calles: © OpenStreetMap · Simulación propia');
  // Arranca centrado en el pueblo (con la laguna al sur) para que las 4 instituciones se distingan; con "−" se ve toda la zona.
  map.fitBounds(VISTA_PUEBLO);
  // En celular, medio nivel más de zoom para que no se pisen la C (Comisaría) y la H (Hospital)
  if (window.innerWidth < 600) {
    map.setView([-26.6255, -58.6715], map.getZoom() + 0.5, { animate: false });
    map.panBy([0, -32], { animate: false }); // baja el mapa para que los botones no tapen la etiqueta "Villa Escolar"
  }
  initView = { c: map.getCenter(), z: map.getZoom() };
  const VistaCtl = window.L.Control.extend({ options: { position: 'topleft' }, onAdd() {
    const box = window.L.DomUtil.create('div', 'leaflet-bar vista-ctl');
    for (const [txt, bnd, t] of [['Pueblo', VISTA_PUEBLO, 'Ver el pueblo de cerca'], ['Toda la zona', VISTA_ZONA, 'Ver toda la zona, hasta Mansilla']]) {
      const btn = window.L.DomUtil.create('button', '', box); btn.type = 'button'; btn.textContent = txt; btn.title = t;
      window.L.DomEvent.disableClickPropagation(box);
      btn.addEventListener('click', () => map.fitBounds(bnd));
    }
    const rb = window.L.DomUtil.create('button', 'reset-ctl', box); rb.type = 'button'; rb.id = 'reset-map'; rb.textContent = '↺ Resetear'; rb.title = 'Volver al inicio de esta vista del mapa'; rb.setAttribute('aria-label', 'Resetear mapa');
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
    .bindTooltip('Ruta 9 vieja', { sticky: true }).addTo(stL);
  for (const p of D.road) window.L.polyline(p, { color: '#000', weight: 0, opacity: 0, renderer: r0 }).bindTooltip('Ruta 9 asfaltada', { sticky: true }).addTo(stL);
  for (const b of D.buildings) window.L.polygon(b, { color: '#111', weight: .5, fillColor: '#fff', fillOpacity: .6, interactive: false, renderer: r0 }).addTo(map);
  window.L.polygon(D.town, { color: '#fff', weight: 1.5, dashArray: '4 4', fill: false, interactive: false }).addTo(map);
  arrowsL = window.L.layerGroup().addTo(map); roadL = window.L.layerGroup().addTo(map); culvL = window.L.layerGroup().addTo(map);
  // Etiquetas de localidades (referencias geográficas)
  const labL = window.L.layerGroup();
  for (const p of LABELS) window.L.marker(p.ll, { icon: window.L.divIcon({ className: 'lbl' + (p.c ? ' ' + p.c : ''), html: p.c === 'lag' ? p.n : '<span>' + p.n + '</span>', iconSize: p.size, iconAnchor: p.anchor }), interactive: false }).addTo(labL);
  // Con poco zoom los nombres se pisan entre sí: se muestran recién al acercar (las letras E/H/M/C quedan siempre).
  const labelZoom = window.innerWidth < 600 ? 15.5 : 14.5; // en celular los nombres largos se pisan: aparecen recién con más zoom
  const syncLabels = () => { if (map.getZoom() >= labelZoom) { if (!map.hasLayer(labL)) labL.addTo(map); } else if (map.hasLayer(labL)) map.removeLayer(labL); };
  map.on('zoomend', syncLabels); syncLabels();
  // "Villa Escolar" se ve en la vista inicial (y al Resetear) y con menos zoom; se oculta solo al acercar más.
  const syncVillage = () => { for (const el of document.querySelectorAll('#map .lbl.vl')) el.style.display = map.getZoom() >= 14.5 && map.getZoom() > initView.z ? 'none' : ''; };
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
    window.L.marker(p.ll, { icon: window.L.divIcon({ className: 'inst inst-' + p.s, html: `<span>${p.s}</span>`, iconSize: [22, 22], iconAnchor: [11, 11] }), title: p.n, keyboard: true })
      .bindTooltip(`<b>${esc(p.s)} · ${esc(p.n)}</b>`, { direction: 'top', offset: [0, -12] })
      .bindPopup(`<b>${esc(p.s)} · ${esc(p.n)}</b><br>${esc(p.dir)}<br><small>Simulación 180 mm: ${esc(p.sim)}</small>`)
      .addTo(map);
  }
  // C (Comisaría) y H (Hospital): con poco zoom (vista "Toda la zona") los círculos se pisan.
  // Se separan solo visualmente, corriendo el círculo dibujado; la posición real del marcador no cambia.
  const sepInst = {};
  for (const el of document.querySelectorAll('#map .inst')) sepInst[el.textContent.trim()] = el;
  const separateCH = () => {
    if (!sepInst.C || !sepInst.H) return;
    const mob = window.innerWidth < 600;
    const size = mob ? 16 : 22, need = size + 1.5;
    const base = mob ? { E: [2, 2], M: [2, 2], C: [1, 0], H: [5, 7] } : { E: [0, 0], M: [0, 0], C: [0, 0], H: [0, 0] };
    const keys = ['E', 'H', 'M', 'C'], P = {}, off = {};
    for (const p of INST) { const q = map.latLngToContainerPoint(p.ll); P[p.s] = [q.x, q.y]; }
    for (const k of keys) off[k] = base[k].slice();
    for (let it = 0; it < 200; it++) {
      let moved = false;
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
        const a = keys[i], b = keys[j];
        let dx = P[b][0] + off[b][0] - P[a][0] - off[a][0], dy = P[b][1] + off[b][1] - P[a][1] - off[a][1], dd = Math.hypot(dx, dy);
        if (dd >= need - 0.01) continue;
        if (dd < 1e-6) { dx = 0; dy = -1; dd = 1; }
        const ma = a === 'C' || a === 'H', mb = b === 'C' || b === 'H';
        if (!ma && !mb) continue;
        const push = need - dd, fa = ma && mb ? push / 2 : (ma ? push : 0), fb = ma && mb ? push / 2 : (mb ? push : 0);
        const ux = dx / dd, uy = dy / dd;
        off[a][0] -= ux * fa; off[a][1] -= uy * fa; off[b][0] += ux * fb; off[b][1] += uy * fb;
        moved = true;
      }
      if (!moved) break;
    }
    for (const k of ['C', 'H']) { const sp = sepInst[k].querySelector('span'); if (sp) sp.style.transform = 'translate(' + off[k][0].toFixed(1) + 'px, ' + off[k][1].toFixed(1) + 'px)'; }
  };
  map.on('zoomend resize', separateCH);
  separateCH();
  drawRoad();
  bindSeg('c-view', 'layer'); bindSeg('c-rain', 'rain'); bindSeg('c-culv', 'culv');
  for (const id of ['k-arrows', 'k-culv']) $(id).addEventListener('change', draw);
  $('tslider').addEventListener('input', e => { stop(); S.t = +e.target.value; S.layer = 'anim'; S.mode = 'flujo'; draw(); });
  $('rslider').addEventListener('input', e => { S.rise = +e.target.value; draw(); });
  $('play').addEventListener('click', play);
  $('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) applyPreset(b.dataset.p); });
  $('reset-map').addEventListener('click', () => {
    stop();
    for (const id of ['k-arrows', 'k-culv']) $(id).checked = true;
    map.closePopup();
    applyPreset(S.mode); // vuelve al inicio de la vista que se está mirando
    const back = () => map.setView(initView.c, initView.z, { reset: true });
    const same = () => map.getZoom() === initView.z && map.latLngToContainerPoint(initView.c).distanceTo(map.getSize().divideBy(2)) < 2;
    back();
    // Un acercamiento que ya había empezado puede pisar la vista al terminar:
    // se vuelve a poner hasta que la persona use otra vez el mapa.
    const box = map.getContainer(), uses = ['pointerdown', 'wheel', 'keydown', 'click'];
    const keep = () => { if (!same()) back(); };
    const off = () => { map.off('moveend', keep); for (const u of uses) box.removeEventListener(u, off, true); };
    map.on('moveend', keep);
    for (const u of uses) box.addEventListener(u, off, true);
  });
  draw();
}
const shareText = () => $('ptext').innerText.trim();
const SITE_URL = 'https://villa-escolar.netlify.app';
async function copyShare(msg) {
  try { await navigator.clipboard.writeText(shareText()); $('copied').textContent = msg || '¡Copiado!'; }
  catch { const ta = document.createElement('textarea'); ta.value = shareText(); document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); $('copied').textContent = ok ? (msg || '¡Copiado!') : 'No se pudo copiar: seleccioná el texto a mano.'; }
  clearTimeout(copyShare.t); copyShare.t = setTimeout(() => { $('copied').textContent = ''; }, 3500);
}
$('copy').addEventListener('click', () => copyShare('¡Copiado!'));
if ($('share-fb')) $('share-fb').addEventListener('click', () => copyShare('Texto copiado: pegalo en Facebook antes de publicar.'));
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
// ---- Alturas de los ríos en vivo (base pública del INA, se lee directo desde el navegador) ----
// diaria: Prefectura carga una lectura por día, sin hora. Las otras son estaciones automáticas, cada 4 horas.
const RIOS = [
  { serie: 6697, sitio: 2188, rio: 'Río Bermejo', n: 'El Colorado', rol: 'Está río arriba: si sube rápido, esa agua llega después a Mansilla.' },
  { serie: 6918, sitio: 2194, rio: 'Río Bermejo', n: 'General Mansilla', rol: 'Es la medición más cercana al pueblo. No tiene un nivel fijo de evacuación.' },
  { serie: 58, sitio: 58, rio: 'Río Paraguay', n: 'Puerto Bermejo', diaria: true, alerta: 6.5, evac: 7, rol: 'Cerca de donde desemboca el Bermejo. Si está alto, hace de tapón.' },
  { serie: 57, sitio: 57, rio: 'Río Paraguay', n: 'Puerto Formosa', diaria: true, alerta: 7.8, evac: 8.3, rol: 'Muestra cómo viene el Paraguay desde más arriba.' }
];
const HORA = 3600e3, DIAS_RIOS = 10;
const cuando = (t, o) => new Date(t).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hourCycle: 'h23', ...o });
const dia = t => cuando(t, { day: '2-digit', month: '2-digit' });
const hora = t => cuando(t, { hour: '2-digit', minute: '2-digit' });
async function pedir(url) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 12000);
  try {
    const res = await fetch(url, { signal: corte.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`INA ${res.status}`);
    return await res.json();
  } finally { clearTimeout(reloj); }
}
async function leerRio(r) {
  const f = ms => new Date(ms).toISOString().slice(0, 10), d = f(Date.now() - DIAS_RIOS * 24 * HORA), h = f(Date.now() + 24 * HORA), ina = 'https://alerta.ina.gob.ar';
  let obs;
  try { obs = await pedir(`${ina}/a5/obs/puntual/series/${r.serie}/observaciones?timestart=${d}&timeend=${h}&format=json`); }
  catch { // El INA publica lo mismo en otro servicio, con la hora argentina sin aclarar
    obs = (await pedir(`${ina}/pub/datos/datos&timeStart=${d}&timeEnd=${h}&seriesId=${r.serie}&siteCode=${r.sitio}&varId=2&format=json`)).data.map(o => ({ valor: o.valor, timestart: o.timestart + '-03:00' }));
  }
  const l = obs.filter(o => typeof o.valor === 'number').map(o => ({ t: Date.parse(o.timestart), v: o.valor })).filter(o => o.t <= Date.now()).sort((a, b) => a.t - b.t);
  // Descarta una lectura final disparatada del sensor: a más de 1,5 m de la mediana de las últimas 5
  const m = l.slice(-5).map(o => o.v).sort((a, b) => a - b)[Math.floor(Math.min(l.length, 5) / 2)];
  while (l.length && Math.abs(l[l.length - 1].v - m) > 1.5) l.pop();
  return l;
}
function tarjetaRio(r, l) {
  const cab = `<small>${r.rio}</small><h3>${r.n}</h3>`, pie = `<p class="rol">${r.rol}</p>`;
  if (!l) return `${cab}<p class="niv viejo">No se pudo leer el dato ahora</p>${pie}`;
  if (!l.length) return `${cab}<p class="niv viejo">Sin datos en los últimos ${DIAS_RIOS} días</p>${pie}`;
  const u = l[l.length - 1], edad = Date.now() - u.t, viejo = edad > (r.diaria ? 48 : 24) * HORA;
  // Tendencia: contra la lectura más cercana a 24 horas antes (entre 18 y 30)
  const a = l.filter(o => u.t - o.t >= 18 * HORA && u.t - o.t <= 30 * HORA).sort((x, y) => Math.abs(u.t - x.t - 24 * HORA) - Math.abs(u.t - y.t - 24 * HORA))[0];
  const cm = a && Math.round((u.v - a.v) * 100);
  let tend = 'Sin dato del día anterior para comparar';
  if (a) tend = Math.abs(cm) < 3 ? '→ Casi sin cambios en un día' : cm > 0 ? `↑ Subió ${cm} cm en un día` : `↓ Bajó ${-cm} cm en un día`;
  let h = `${cab}<p class="alt">${fmt(u.v, 2)} m</p>`;
  h += viejo ? `<p class="niv viejo">Sin datos nuevos desde el ${dia(u.t)}: puede haber cambiado</p>` : `<p class="tend">${tend}</p>`;
  h += `<p class="cuando">Lectura del ${dia(u.t)}${r.diaria ? '' : ', ' + hora(u.t)}</p>`;
  if (r.evac && u.v >= r.evac) h += `<p class="niv evac">Pasó el nivel de evacuación de ese puerto (${fmt(r.evac, 2)} m)</p>`;
  else if (r.alerta && u.v >= r.alerta) h += `<p class="niv aler">Pasó el nivel de alerta de ese puerto (${fmt(r.alerta, 2)} m)</p>`;
  return h + pie;
}
let riosUlt = 0;
async function cargarRios() {
  riosUlt = Date.now();
  $('rios-act').disabled = true; $('rios-estado').textContent = 'Buscando las últimas alturas…';
  const res = await Promise.allSettled(RIOS.map(leerRio)), ok = res.filter(x => x.status === 'fulfilled').length;
  $('rios-lista').innerHTML = RIOS.map((r, i) => `<article class="${r.rio === 'Río Paraguay' ? 'par' : ''}">${tarjetaRio(r, res[i].status === 'fulfilled' ? res[i].value : null)}</article>`).join('');
  $('rios-estado').textContent = !ok ? 'No se pudieron leer las alturas ahora. Probá de nuevo en un rato o mirá los avisos oficiales de Prefectura.'
    : `Consultado el ${dia(Date.now())} a las ${hora(Date.now())}${ok < RIOS.length ? '. Falta algún dato.' : ''}`;
  $('rios-act').disabled = false;
}
$('rios-act').addEventListener('click', cargarRios);
// Si la página queda abierta, vuelve a consultar al mirarla de nuevo después de 30 minutos
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - riosUlt > HORA / 2) cargarRios(); });
cargarRios();
init().catch(e => { $('map').textContent = 'No se pudieron cargar los datos del mapa.'; console.error(e); });
}
