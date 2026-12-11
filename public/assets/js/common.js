/* MyLuz · utilidades compartidas del frontend */
const MyLuz = (() => {
  const TZ = 'America/Lima';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => 'S/ ' + Number(n || 0).toFixed(2);
  const nro = n => '#' + String(n).padStart(6, '0');
  const fmtFecha = iso => {
    const d = new Date(iso);
    return d.toLocaleDateString('es-PE', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) + ' · ' +
           d.toLocaleTimeString('es-PE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  };
  const fmtDia = s => (s ? s.split('-').reverse().join('/') : '—');
  const diaLima = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
  const hoyLima = () => diaLima(Date.now());
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

  function toast(msg, type = 'ok') {
    const el = document.createElement('div');
    const color = type === 'ok' ? 'bg-emerald-600' : type === 'warn' ? 'bg-amber-600' : 'bg-red-600';
    el.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-2.5 rounded-lg text-xs font-semibold shadow-lg text-white ${color}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  async function api(url, { method = 'GET', body, noRedirect = false } = {}) {
    let res;
    try {
      res = await fetch(url, {
        method, credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (_) {
      const e = new Error('Sin conexión con el servidor'); e.network = true; throw e;
    }
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      if (res.status === 401 && !noRedirect && !location.pathname.endsWith('login.html')) location.href = '/login.html';
      const e = new Error((data && data.error) || `Error ${res.status}`);
      e.status = res.status;
      if ([502, 503, 504].includes(res.status)) e.network = true; // servidor caído/reiniciando
      throw e;
    }
    return data;
  }

  /* ---- Cola local de ventas (resiliencia offline-first, RNF03) ---- */
  const Q_KEY = 'myluz_cola_ventas';
  const cola = {
    all() { try { return JSON.parse(localStorage.getItem(Q_KEY) || '[]'); } catch { return []; } },
    _save(a) { try { localStorage.setItem(Q_KEY, JSON.stringify(a)); } catch (_) {} },
    add(v) { const a = this.all(); a.push(v); this._save(a); },
    remove(id) { this._save(this.all().filter(v => v.client_uuid !== id)); },
    marcarError(id, msg) { this._save(this.all().map(v => v.client_uuid === id ? { ...v, error: msg } : v)); }
  };

  let sincronizando = false;
  async function sincronizarCola() {
    if (sincronizando) return { ok: 0, rej: 0 };
    sincronizando = true;
    let ok = 0, rej = 0;
    try {
      for (const v of cola.all().filter(x => !x.error)) {
        try {
          await api('/api/ventas', {
            method: 'POST', noRedirect: true,
            body: {
              client_uuid: v.client_uuid, fecha_local: v.fecha_local, cliente: v.cliente, descuento: v.descuento,
              items: v.items.map(i => ({ cod_producto: i.cod_producto, cantidad: i.cantidad }))
            }
          });
          cola.remove(v.client_uuid); ok++;
        } catch (e) {
          if (e.network || e.status === 401) break;
          cola.marcarError(v.client_uuid, e.message); rej++;
        }
      }
    } finally { sincronizando = false; }
    if (ok) toast(`${ok} venta(s) de la cola local sincronizadas con la nube`);
    if (rej) toast(`${rej} venta(s) fueron rechazadas por el servidor. Revise el Resumen de Ventas.`, 'err');
    return { ok, rej };
  }

  /* ---- Barra lateral + sesión ---- */
  const ADMIN_PAGES = ['registrar-compra'];
  const link = (href, icon, label, active) =>
    `<a href="/${href}" class="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm ${active
      ? 'bg-blue-600 text-white font-medium shadow-sm'
      : 'text-slate-300 hover:bg-slate-800 hover:text-white transition'}">
       <i class="fa-solid ${icon} w-4 text-center"></i><span>${label}</span></a>`;

  async function initShell(active, { optional = false } = {}) {
    let user = null;
    try { user = (await api('/api/auth/me', { noRedirect: true })).user; }
    catch (e) {
      if (!optional && !e.network) { location.href = '/login.html'; return null; }
      if (e.network) toast('No se pudo contactar al servidor', 'err');
    }
    const side = document.getElementById('sidebar');
    if (!user) { if (side) side.remove(); return null; }
    if (!optional && ADMIN_PAGES.includes(active) && user.rol !== 'admin') { location.href = '/index.html'; return null; }

    const admin = user.rol === 'admin';
    const ini = user.nombre.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    side.innerHTML = `
      <div>
        <div class="h-20 px-6 flex items-center gap-3 border-b border-slate-800/80">
          <div class="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-sm"><i class="fa-solid fa-staff-snake"></i></div>
          <div>
            <h1 class="text-white font-bold text-base tracking-wide leading-tight">MYLUZ</h1>
            <p class="text-[10px] text-blue-400 font-semibold uppercase tracking-widest">Consultorio &amp; Botica</p>
          </div>
        </div>
        <nav class="p-3 space-y-1.5 mt-2">
          <p class="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Operaciones de Mostrador</p>
          ${link('index.html', 'fa-chart-pie', 'Resumen de Ventas', active === 'index')}
          ${link('registrar-venta.html', 'fa-cash-register', 'Punto de Venta (POS)', active === 'registrar-venta')}
          ${link('catalogo-inventario.html', 'fa-boxes-stacked', 'Catálogo e Inventario', active === 'catalogo-inventario')}
          ${admin ? `
          <p class="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Administración (Rol Dueño)</p>
          ${link('registrar-compra.html', 'fa-truck-ramp-box', 'Compras y Proveedores', active === 'registrar-compra')}
          ${link('chatbot.html', 'fa-robot', 'Asistente Chatbot 24/7', active === 'chatbot')}` : ''}
        </nav>
      </div>
      <div class="p-4 border-t border-slate-800 bg-slate-950/50">
        <div class="flex items-center gap-3 mb-3">
          <div class="w-8 h-8 rounded-full bg-blue-900/80 border border-blue-500/40 flex items-center justify-center text-blue-300 font-bold text-xs">${esc(ini)}</div>
          <div class="overflow-hidden">
            <p class="text-xs font-semibold text-white truncate">${esc(user.nombre)}</p>
            <p class="text-[11px] text-blue-400 truncate">Rol: ${admin ? 'Administrador (Nivel 1)' : 'Vendedor / Farmacéutico (Nivel 2)'}</p>
          </div>
        </div>
        <button id="btnLogout" class="flex items-center gap-2 text-xs text-slate-400 hover:text-white transition px-1 py-1">
          <i class="fa-solid fa-arrow-right-from-bracket"></i><span>Cerrar Sesión</span>
        </button>
      </div>`;
    document.getElementById('btnLogout').onclick = async () => {
      try { await api('/api/auth/logout', { method: 'POST', noRedirect: true }); } catch (_) {}
      location.href = '/login.html';
    };

    sincronizarCola().then(r => { if (r.ok) window.dispatchEvent(new CustomEvent('myluz:cola-sync')); });
    window.addEventListener('online', () =>
      sincronizarCola().then(r => { if (r.ok) window.dispatchEvent(new CustomEvent('myluz:cola-sync')); }));
    return user;
  }

  return { api, esc, money, nro, fmtFecha, fmtDia, diaLima, hoyLima, uuid, toast, cola, sincronizarCola, initShell };
})();
