// Va en un archivo aparte y antes del mapa para que las alturas no esperen a que bajen las capas (varios MB).
{
const $ = id => document.getElementById(id);
const fmt = (x, d = 0) => Number(x).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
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
  const g = gravedad(r, l);
  if (g === 2) h += `<p class="niv evac">Pasó el nivel de evacuación de ese puerto (${fmt(r.evac, 2)} m)</p>`;
  else if (g === 1) h += `<p class="niv aler">Pasó el nivel de alerta de ese puerto (${fmt(r.alerta, 2)} m)</p>`;
  return h + pie;
}
// 2 = pasó evacuación, 1 = pasó alerta, 0 = el resto (o sin dato)
function gravedad(r, l) {
  const v = l && l.length ? l[l.length - 1].v : -Infinity;
  return r.evac && v >= r.evac ? 2 : r.alerta && v >= r.alerta ? 1 : 0;
}
let riosUlt = 0;
async function cargarRios() {
  riosUlt = Date.now();
  $('rios-act').disabled = true; $('rios-estado').textContent = 'Buscando las últimas alturas…';
  const res = await Promise.allSettled(RIOS.map(leerRio)), ok = res.filter(x => x.status === 'fulfilled').length;
  // Lo más grave va primero; a igual gravedad queda el orden de RIOS
  const tarjetas = RIOS.map((r, i) => { const l = res[i].status === 'fulfilled' ? res[i].value : null; return { r, l, g: gravedad(r, l) }; }).sort((x, y) => y.g - x.g);
  $('rios-lista').innerHTML = tarjetas.map(({ r, l, g }) => `<article class="${['', 'g-aler', 'g-evac'][g]}">${tarjetaRio(r, l)}</article>`).join('');
  $('rios-estado').textContent = !ok ? 'No se pudieron leer las alturas ahora. Probá de nuevo en un rato o mirá los avisos oficiales de Prefectura.'
    : `Consultado el ${dia(Date.now())} a las ${hora(Date.now())}${ok < RIOS.length ? '. Falta algún dato.' : ''}`;
  $('rios-act').disabled = false;
}
$('rios-act').addEventListener('click', cargarRios);
// Si la página queda abierta, vuelve a consultar al mirarla de nuevo después de 30 minutos
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - riosUlt > HORA / 2) cargarRios(); });
cargarRios();
}
