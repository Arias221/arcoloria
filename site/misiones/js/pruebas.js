/* =====================================================================
   PRUEBAS DE MISIONES
   Reporte de lo que encontraron los probadores en el juego:
   · Revisión automática: el addon revisa cada misión sin jugarla.
   · Prueba a mano: un probador hizo la misión y la marcó como buena,
     con falla (y por qué) o saltada.
   Lo usan el panel de administración (pestaña Pruebas) y Mi aventura
   (solo probadores vinculados, sin poder cambiar nada).
   ===================================================================== */
(function () {
  'use strict';
  var D = window.Datos, C = window.Comun, ic = C.ic, esc = C.esc;

  var NOMBRE = { ok: 'Buena', aviso: 'Con aviso', falla: 'Con falla', saltada: 'Saltada' };
  var MARCA = { ok: '✔', aviso: '⚠', falla: '✖', saltada: '»' };
  var filtro = { texto: '', estado: '', capitulo: '' };
  var cache = null, cacheEn = 0, cacheServidor = '';

  async function traer(forzar) {
    if (!forzar && cache && cacheServidor === D.servidorActual() && Date.now() - cacheEn < 60000) return cache;
    cache = await D.pruebasListar();
    cacheEn = Date.now(); cacheServidor = D.servidorActual();
    return cache;
  }

  function fecha(t) {
    if (!t) return '';
    try { return new Date(t).toLocaleString('es', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }

  /** El estado que resume la misión: lo que dijo el probador, o si no, la revisión automática. */
  function final(m) {
    if (m.manual) return m.manual.estado;
    if (m.auto && (m.auto.estado === 'falla' || m.auto.estado === 'aviso')) return m.auto.estado;
    return '';
  }
  function grupo(m) {
    if (m.manual && m.manual.estado === 'falla') return 'falla';
    if (m.auto && m.auto.estado === 'falla') return 'falla';
    if (m.auto && m.auto.estado === 'aviso' && !(m.manual && m.manual.estado === 'ok')) return 'aviso';
    if (m.manual) return m.manual.estado;
    return 'sin';
  }

  function chip(clase, texto) { return '<span class="pr-chip ' + clase + '">' + texto + '</span>'; }

  function listaProblemas(auto) {
    if (!auto) return '<p class="pr-nada">Todavía no se hizo la revisión automática. En el juego, un probador puede hacerla desde el modo prueba.</p>';
    var ps = (auto.detalle && auto.detalle.problemas) || [];
    if (!ps.length) return '<p class="pr-bien">' + MARCA.ok + ' No se encontraron problemas.</p>';
    return '<ul class="pr-lista">' + ps.map(function (p) {
      return '<li class="' + (p.nivel === 'falla' ? 'e-falla' : 'e-aviso') + '"><span>' + (p.nivel === 'falla' ? MARCA.falla : MARCA.aviso) + '</span>' + esc(p.texto) + '</li>';
    }).join('') + '</ul>';
  }

  function detalleManual(man) {
    if (!man) return '<p class="pr-nada">Nadie la ha probado a mano todavía.</p>';
    var d = man.detalle || {};
    var h = '<p><b class="pr-est e-' + man.estado + '">' + MARCA[man.estado] + ' ' + NOMBRE[man.estado] + '</b>' +
      (man.probador ? ' · ' + esc(man.probador) : '') + (man.creado ? ' · ' + fecha(man.creado) : '') + '</p>';
    if (man.motivo) h += '<p><b>Qué falló:</b> ' + esc(man.motivo) + '</p>';
    if (man.nota) h += '<blockquote class="pr-nota">' + esc(man.nota) + '</blockquote>';
    var datos = [];
    if (d.avance && Object.keys(d.avance).length) datos.push('Avance: ' + Object.keys(d.avance).map(function (k, i) { return 'objetivo ' + (i + 1) + ' ' + esc(d.avance[k]); }).join(', '));
    if (d.tiempo_seg) datos.push('Tardó ' + (d.tiempo_seg >= 120 ? Math.round(d.tiempo_seg / 60) + ' min' : d.tiempo_seg + ' s'));
    if (d.bioma) datos.push('Bioma donde estaba: ' + esc(String(d.bioma).replace(/^minecraft:/, '')));
    if (d.posicion) datos.push('Posición: ' + [d.posicion.x, d.posicion.y, d.posicion.z].join(', ') + (d.dimension ? ' (' + esc(d.dimension) + ')' : ''));
    if (datos.length) h += '<ul class="pr-datos">' + datos.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
    if (d.notas && d.notas.length) h += '<p><b>Lo que el juego dijo que no contó:</b></p><ul class="pr-lista">' + d.notas.map(function (n) { return '<li class="e-aviso"><span>' + MARCA.aviso + '</span>' + esc(n) + '</li>'; }).join('') + '</ul>';
    var malas = (d.recompensa || []).filter(function (x) { return x.linea !== '(ninguna)'; });
    if (malas.length) h += '<p><b>Recompensas que fallaron:</b></p><ul class="pr-lista">' + malas.map(function (x) { return '<li class="e-falla"><span>' + MARCA.falla + '</span><code>' + esc(x.linea) + '</code> ' + esc(x.error) + '</li>'; }).join('') + '</ul>';
    return h;
  }

  function fila(m, admin) {
    var g = grupo(m), f = final(m);
    var auto = m.auto ? chip('e-' + m.auto.estado, 'Revisión ' + MARCA[m.auto.estado]) : chip('e-sin', 'Sin revisión');
    var man = m.manual ? chip('e-' + m.manual.estado, 'A mano ' + MARCA[m.manual.estado]) : chip('e-sin', 'Sin probar');
    var sub = esc(m.id) + (m.activa ? '' : ' · inactiva') + (m.manual && m.manual.probador ? ' · ' + esc(m.manual.probador) + ' ' + fecha(m.manual.creado) : '');
    var hist = (m.historial || []).slice(1);
    return '<details class="pr-fila g-' + g + '" data-id="' + esc(m.id) + '"><summary>' +
      '<span class="pr-marca e-' + (f || 'sin') + '">' + (f ? MARCA[f] : '•') + '</span>' +
      '<span class="pr-txt"><b>' + esc(m.titulo) + '</b><small>' + sub + '</small></span>' +
      '<span class="pr-chips">' + auto + man + '</span></summary>' +
      '<div class="pr-cuerpo">' +
        '<h4>' + ic('buscar') + 'Revisión automática' + (m.auto ? ' <small>' + fecha(m.auto.creado) + '</small>' : '') + '</h4>' + listaProblemas(m.auto) +
        '<h4>' + ic('persona') + 'Prueba a mano</h4>' + detalleManual(m.manual) +
        (hist.length ? '<h4>' + ic('reloj') + 'Pruebas anteriores</h4><ul class="pr-hist">' + hist.map(function (x) {
          return '<li><b class="pr-est e-' + x.estado + '">' + MARCA[x.estado] + ' ' + NOMBRE[x.estado] + '</b> ' + esc(x.probador || '') + ' · ' + fecha(x.creado) + (x.motivo ? ' · ' + esc(x.motivo) : '') + (x.nota ? ' — «' + esc(x.nota) + '»' : '') + '</li>';
        }).join('') + '</ul>' : '') +
        (admin ? '<div class="acciones"><button class="boton sec peq" type="button" data-pr-editar="' + esc(m.id) + '">' + ic('editar') + 'Editar misión</button>' +
          ((m.auto || m.manual) ? '<button class="boton peligro peq" type="button" data-pr-borrar="' + esc(m.id) + '">' + ic('basura') + 'Borrar resultados</button>' : '') + '</div>' : '') +
      '</div></details>';
  }

  /**
   * Pinta el reporte en un contenedor.
   * op: { admin: true|false, editar: function(id), titulo: html del encabezado }
   */
  async function pintar(cont, op) {
    op = op || {};
    cont.innerHTML = (op.titulo || '') + C.cargando('Buscando las pruebas…');
    var r = await traer(op.forzar);
    if (!r.ok) {
      cont.innerHTML = (op.titulo || '') + '<section class="perg"><p class="vacio">' + esc(r.permitido === false || r.motivo ? (r.motivo || 'Solo los probadores vinculados y los administradores pueden ver las pruebas.') : 'No se pudieron cargar las pruebas. Revisa tu conexión.') + '</p></section>';
      return;
    }
    var ms = r.misiones || [];
    var cuenta = { falla: 0, aviso: 0, ok: 0, saltada: 0, sin: 0 };
    ms.forEach(function (m) { cuenta[grupo(m)]++; });
    var caps = [];
    ms.forEach(function (m) {
      var k = m.capitulo_id || '_otras';
      if (!caps.some(function (c) { return c.id === k; })) caps.push({ id: k, titulo: m.capitulo_id ? (m.capitulo_orden + '. ' + m.capitulo_titulo) : 'Otras misiones' });
    });

    cont.innerHTML = (op.titulo || '') +
      '<div class="pr-resumen">' +
        caja('falla', cuenta.falla, 'Con falla') + caja('aviso', cuenta.aviso, 'Con aviso') + caja('ok', cuenta.ok, 'Buenas') +
        caja('saltada', cuenta.saltada, 'Saltadas') + caja('sin', cuenta.sin, 'Sin probar') +
      '</div>' +
      '<details class="pr-ayuda"><summary>' + ic('info') + '¿Cómo se prueba una misión?</summary><p>En el juego, los jugadores con la etiqueta <b>probador</b> escriben <b>/misiones</b> y eligen <b>Modo prueba</b>. Ahí hacen cada misión sin cambiar su avance real, la marcan como buena o con falla, y pueden lanzar la <b>revisión automática</b>.' +
        (op.admin ? ' Para dar el permiso: <span class="nota-npc">/tag NombreDelJugador add probador</span>' : '') + ' Si algo no cuenta, el juego dice por qué (por ejemplo, el bioma o el bloque equivocado) y queda anotado aquí.</p></details>' +
      '<div class="barra-herr" style="margin-top:14px"><input class="entrada" type="search" id="pr-texto" placeholder="Buscar misión…" value="' + esc(filtro.texto) + '" aria-label="Buscar misión">' +
        '<button class="boton sec" type="button" id="pr-recargar">' + ic('repetir') + 'Actualizar</button>' +
        (op.admin && ms.some(function (m) { return m.auto || m.manual; }) ? '<button class="boton peligro" type="button" id="pr-borrar-todo">' + ic('basura') + 'Borrar todo</button>' : '') + '</div>' +
      '<div class="filtros"><select class="filtro" id="pr-estado" aria-label="Estado">' +
        opcion('', 'Todas') + opcion('falla', 'Con falla') + opcion('aviso', 'Con aviso') + opcion('ok', 'Buenas') + opcion('saltada', 'Saltadas') + opcion('sin', 'Sin probar') + '</select>' +
        '<select class="filtro" id="pr-cap" aria-label="Capítulo"><option value="">Todos los capítulos</option>' + caps.map(function (c) { return '<option value="' + esc(c.id) + '"' + (filtro.capitulo === c.id ? ' selected' : '') + '>' + esc(c.titulo) + '</option>'; }).join('') + '</select></div>' +
      '<div id="pr-lista"></div>';

    function caja(k, n, t) { return '<button type="button" class="pr-caja k-' + k + (filtro.estado === k ? ' activo' : '') + '" data-pr-filtro="' + k + '" aria-pressed="' + (filtro.estado === k) + '"><b>' + n + '</b><span>' + t + '</span></button>'; }
    function opcion(v, t) { return '<option value="' + v + '"' + (filtro.estado === v ? ' selected' : '') + '>' + t + '</option>'; }

    function listar() {
      var t = filtro.texto.toLowerCase();
      var vis = ms.filter(function (m) {
        if (t && (m.titulo + ' ' + m.id).toLowerCase().indexOf(t) < 0) return false;
        if (filtro.estado && grupo(m) !== filtro.estado) return false;
        if (filtro.capitulo && (m.capitulo_id || '_otras') !== filtro.capitulo) return false;
        return true;
      });
      var html = '';
      caps.forEach(function (c) {
        var de = vis.filter(function (m) { return (m.capitulo_id || '_otras') === c.id; });
        if (de.length) html += '<h3 class="pr-cap">' + esc(c.titulo) + '</h3><div class="pr-grupo">' + de.map(function (m) { return fila(m, op.admin); }).join('') + '</div>';
      });
      document.getElementById('pr-lista').innerHTML = html || '<section class="perg"><p class="vacio">No hay misiones con esos filtros.</p></section>';
    }
    listar();

    document.getElementById('pr-texto').addEventListener('input', function () { filtro.texto = this.value; listar(); });
    document.getElementById('pr-estado').addEventListener('change', function () { filtro.estado = this.value; pintar(cont, op); });
    document.getElementById('pr-cap').addEventListener('change', function () { filtro.capitulo = this.value; listar(); });
    document.getElementById('pr-recargar').addEventListener('click', function () { op.forzar = true; pintar(cont, op).then(function () { op.forzar = false; }); });
    cont.onclick = async function (e) {
      var b = e.target.closest('[data-pr-filtro]');
      if (b) { filtro.estado = filtro.estado === b.dataset.prFiltro ? '' : b.dataset.prFiltro; return pintar(cont, op); }
      b = e.target.closest('button'); if (!b) return;
      if (b.dataset.prEditar && op.editar) return op.editar(b.dataset.prEditar);
      if (b.dataset.prBorrar || b.id === 'pr-borrar-todo') {
        var todo = b.id === 'pr-borrar-todo';
        if (!window.confirm(todo ? '¿Borrar todos los resultados de pruebas de ' + D.nombreServidor() + '?' : '¿Borrar los resultados de esta misión?')) return;
        b.disabled = true;
        var res = await D.borrarPruebas(todo ? null : b.dataset.prBorrar);
        if (res && res.ok) { C.toast(todo ? 'Resultados borrados.' : 'Resultados de la misión borrados.'); op.forzar = true; await pintar(cont, op); op.forzar = false; }
        else { b.disabled = false; C.toast((res && res.motivo) || 'No se pudo borrar.', 'error'); }
      }
    };
  }

  /** Bloque pequeño para el editor de una misión: qué encontraron las pruebas. */
  async function bloqueMision(cont, misionId) {
    if (!cont || !misionId) return;
    var r = await traer();
    if (!r.ok) return;
    var m = (r.misiones || []).find(function (x) { return x.id === misionId; });
    if (!m || (!m.auto && !m.manual)) return;
    var g = grupo(m);
    cont.innerHTML = '<section class="perg pr-editor g-' + g + '"><div class="bloque" style="margin-top:0"><h3>' + ic('buscar') + 'Lo que encontraron las pruebas</h3>' +
      '<div class="pr-chips" style="margin-bottom:10px">' + (m.auto ? chip('e-' + m.auto.estado, 'Revisión ' + MARCA[m.auto.estado]) : '') + (m.manual ? chip('e-' + m.manual.estado, 'A mano ' + MARCA[m.manual.estado]) : '') + '</div>' +
      (m.auto && m.auto.estado !== 'ok' ? listaProblemas(m.auto) : '') +
      (m.manual && m.manual.estado !== 'ok' ? detalleManual(m.manual) : '') +
      '<p style="color:var(--apagado);font-size:.86rem;margin-top:8px">Después de corregirla, pide a un probador que la pruebe de nuevo.</p></div></section>';
  }

  function olvidar() { cache = null; }

  window.Pruebas = { pintar: pintar, bloqueMision: bloqueMision, olvidar: olvidar };
})();
