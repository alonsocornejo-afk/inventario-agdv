/**
 * Base de datos del inventario en Google Sheets.
 * Se pega en la planilla: Extensiones > Apps Script. La clave no está en este archivo:
 * se crea sola y queda guardada en las propiedades del script.
 */
const TABLAS = {
  Inventario: ['ID', 'Matrimonio', 'Fecha', 'Categoría', 'Producto', 'Envase', 'Conteo inicial', 'Salió a barras', 'Volvió a bodega', 'Debería haber', 'Conteo final', 'Diferencia', 'Se usó en barras', 'Stock actual'],
  Barras: ['ID', 'Matrimonio', 'Fecha', 'Barra', 'Producto', 'Recibió', 'Salió a otro lado', 'Quedó', 'Se usó'],
  Movimientos: ['ID', 'Matrimonio', 'Fecha', 'Hora', 'Desde', 'Hacia', 'Producto', 'Cantidad', 'Motivo'],
};
const LISTA = ['ID', 'Matrimonio', 'Fecha', 'Invitados', 'Última actualización', 'Versión'];
const RESPALDO = ['ID', 'Versión', 'Datos'];
const TROZO = 45000; // una celda admite 50.000 caracteres

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Inventario')
    .addItem('Conectar un celular', 'conectar')
    .addItem('Cambiar la clave', 'cambiarClave')
    .addToUi();
}

function clave_() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('CLAVE');
  if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); p.setProperty('CLAVE', k); }
  return k;
}

function conectar() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  let url = p.getProperty('URL');
  if (!url) {
    const r = ui.prompt('Pega la URL de la aplicación web', 'Es la que termina en /exec.', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;
    url = r.getResponseText().trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) { ui.alert('Esa URL no sirve. Tiene que terminar en /exec.'); return; }
    p.setProperty('URL', url);
  }
  const link = 'https://alonsocornejo-afk.github.io/inventario-agdv/#conectar=' + encodeURIComponent(url + '|' + clave_());
  ui.alert('Abre este link en el celular', link + '\n\nQuien tenga este link puede ver y cambiar el inventario. Mándalo solo a quien lo va a usar.', ui.ButtonSet.OK);
}

function cambiarClave() {
  PropertiesService.getScriptProperties().deleteProperty('CLAVE');
  SpreadsheetApp.getUi().alert('Clave cambiada. Hay que conectar de nuevo cada celular.');
}

function doGet() { return salida_({ ok: true, app: 'inventario' }); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return salida_({ error: 'datos' }); }
  if (!d || typeof d.clave !== 'string' || d.clave !== clave_()) return salida_({ error: 'clave' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return salida_({ error: 'ocupado' });
  try {
    if (d.accion === 'leer') return salida_(leer_());
    if (d.accion === 'guardar') return salida_(guardar_(d));
    return salida_({ error: 'accion' });
  } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

function salida_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function hoja_(nombre, cab, oculta) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    h.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#3c3d3d').setFontColor('#ffffff');
    h.setFrozenRows(1);
    // Texto fijo, para que Sheets no convierta fechas y horas
    cab.forEach((c, i) => { if (['ID', 'Matrimonio', 'Fecha', 'Hora', 'Datos', 'Última actualización'].includes(c)) h.getRange(2, i + 1, h.getMaxRows() - 1, 1).setNumberFormat('@'); });
    if (oculta) h.hideSheet(); else h.hideColumns(1);
  }
  return h;
}

function filas_(h) { return h.getDataRange().getValues().slice(1); }

// Un texto que parte con = + - @ podría leerse como fórmula
function limpio_(v) { return typeof v === 'string' ? v.replace(/^[=+\-@\s]+/, '').slice(0, 200) : typeof v === 'number' && isFinite(v) ? v : ''; }

// Cambia las filas de un matrimonio y deja las de los demás
function reemplazar_(h, id, nuevas, ancho) {
  const antes = filas_(h), todas = antes.filter(r => String(r[0]) !== id && r[0] !== '').concat(nuevas).map(r => { const x = r.slice(0, ancho); while (x.length < ancho) x.push(''); return x; });
  const total = todas.length + 1;
  if (total > h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(), total - h.getMaxRows() + 50);
  if (todas.length) h.getRange(2, 1, todas.length, ancho).setValues(todas);
  if (antes.length > todas.length) h.getRange(2 + todas.length, 1, antes.length - todas.length, ancho).clearContent();
}

function versionDe_(id) {
  const r = filas_(hoja_('Matrimonios', LISTA)).find(x => String(x[0]) === id);
  return r ? Number(r[5]) || 0 : 0;
}

function datosDe_(id) {
  const t = filas_(hoja_('_respaldo', RESPALDO, true)).filter(r => String(r[0]) === id).map(r => r[2]).join('');
  return t ? JSON.parse(t) : null;
}

function leer_() {
  const l = filas_(hoja_('Matrimonios', LISTA)).filter(r => r[0] !== '');
  if (!l.length) return { ok: true, vacio: true };
  const u = l[l.length - 1], id = String(u[0]);
  return { ok: true, id: id, version: Number(u[5]) || 0, datos: datosDe_(id) };
}

function guardar_(d) {
  const id = String(d.id || '');
  if (!/^[a-z0-9]{8,40}$/.test(id) || !d.datos || !d.tablas) return { error: 'datos' };
  const v = versionDe_(id);
  if (v !== Number(d.version || 0)) return { conflicto: true, id: id, version: v, datos: datosDe_(id) };
  const nombre = limpio_(String(d.nombre || '')) || 'Sin nombre', fecha = limpio_(String(d.fecha || '')), n = v + 1;
  Object.keys(TABLAS).forEach(k => {
    const cab = TABLAS[k], filas = (Array.isArray(d.tablas[k]) ? d.tablas[k] : []).slice(0, 5000);
    reemplazar_(hoja_(k, cab), id, filas.map(f => [id, nombre, fecha].concat(f.map(limpio_))), cab.length);
  });
  const t = JSON.stringify(d.datos), tr = [];
  for (let i = 0; i < t.length; i += TROZO) tr.push([id, n, t.slice(i, i + TROZO)]);
  reemplazar_(hoja_('_respaldo', RESPALDO, true), id, tr, 3);
  // Al final, porque la última fila es el matrimonio que abren los celulares
  reemplazar_(hoja_('Matrimonios', LISTA), id, [[id, nombre, fecha, Number(d.invitados) || '', Utilities.formatDate(new Date(), 'America/Santiago', 'dd-MM-yyyy HH:mm'), n]], LISTA.length);
  return { ok: true, version: n };
}
