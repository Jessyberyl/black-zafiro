/* ===== THE BLACK ZAFIRO — ADMIN PANEL ===== */

const A = {
  token: null, user: null, whatsapp: '',
  products: [], orders: [], users: [], tickets: [],
  editingProductId: null, respondingTicketId: null
};

// ─── API ─────────────────────────────────────────────────────────────────────

const api = async (method, endpoint, body = null) => {
  const headers = { 'Content-Type': 'application/json' };
  if (A.token) headers['Authorization'] = `Bearer ${A.token}`;
  const res = await fetch('/api' + endpoint, {
    method, headers, body: body ? JSON.stringify(body) : null
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error del servidor');
  return data;
};
const get = e => api('GET', e);
const post = (e, b) => api('POST', e, b);
const put = (e, b) => api('PUT', e, b);
const del = e => api('DELETE', e);

// ─── INIT ─────────────────────────────────────────────────────────────────────

async function init() {
  A.token = localStorage.getItem('bzToken');
  const u = localStorage.getItem('bzUser');
  if (u) A.user = JSON.parse(u);

  if (!A.token || !A.user || A.user.role !== 'admin') {
    showLoginScreen();
    return;
  }

  try {
    const cfg = await fetch('/api/config').then(r => r.json());
    A.whatsapp = cfg.whatsapp;
  } catch {}

  showAdminApp();
}

function showLoginScreen() {
  document.getElementById('adminLoginWrap').classList.remove('hidden');
  document.getElementById('adminLoginWrap').style.display = 'flex';
  document.getElementById('adminApp').classList.add('hidden');
}

function showAdminApp() {
  document.getElementById('adminLoginWrap').style.display = 'none';
  document.getElementById('adminApp').classList.remove('hidden');
  document.getElementById('adminUserName').textContent = A.user?.name || 'Admin';
  loadDashboard();
  adminNav('dashboard');
}

async function adminLogin() {
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  if (!email || !password) { showToast('Completa los campos', 'error'); return; }
  setLoading(true);
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    if (res.user.role !== 'admin') throw new Error('No tienes permisos de administrador');
    A.token = res.token; A.user = res.user;
    localStorage.setItem('bzToken', res.token);
    localStorage.setItem('bzUser', JSON.stringify(res.user));
    showToast('Bienvenida al sanctum ✦', 'success');
    showAdminApp();
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

function adminLogout() {
  localStorage.removeItem('bzToken');
  localStorage.removeItem('bzUser');
  A.token = null; A.user = null;
  showLoginScreen();
}

// ─── NAVIGATION ───────────────────────────────────────────────────────────────

function adminNav(section) {
  document.querySelectorAll('.admin-nav-item').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.admin-section').forEach(el => el.classList.remove('active'));
  event?.currentTarget?.classList.add('active');
  // manually activate nav item
  document.querySelectorAll('.admin-nav-item').forEach(el => {
    if (el.getAttribute('onclick')?.includes(`'${section}'`)) el.classList.add('active');
  });
  document.getElementById(`sec-${section}`)?.classList.add('active');

  const loaders = {
    dashboard: loadDashboard,
    products: loadAdminProducts,
    orders: loadAdminOrders,
    users: loadAdminUsers,
    support: loadAdminTickets
  };
  if (loaders[section]) loaders[section]();
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────

async function loadDashboard() {
  try {
    const stats = await get('/admin/stats');
    const orders = await get('/orders');

    document.getElementById('pendingBadge').textContent = stats.pending || '';
    document.getElementById('ticketsBadge').textContent = stats.openTickets || '';

    document.getElementById('statsGrid').innerHTML = [
      { icon: '💰', value: `$${Number(stats.revenue).toFixed(2)}`, label: 'Ingresos Totales' },
      { icon: '📦', value: stats.orders, label: 'Pedidos Totales' },
      { icon: '⏳', value: stats.pending, label: 'Pedidos Pendientes', urgent: stats.pending > 0 },
      { icon: '💎', value: stats.products, label: 'Productos Activos' },
      { icon: '👥', value: stats.users, label: 'Clientes Registrados' },
      { icon: '⚠️', value: stats.lowStock, label: 'Productos con Poco Stock', urgent: stats.lowStock > 0 },
      { icon: '💬', value: stats.openTickets, label: 'Tickets Abiertos', urgent: stats.openTickets > 0 },
    ].map(s => `<div class="stat-card ${s.urgent ? 'urgent' : ''}">
      <div class="stat-icon">${s.icon}</div>
      <div class="stat-value">${s.value}</div>
      <div class="stat-label">${s.label}</div>
    </div>`).join('');

    const recent = orders.slice(0, 8);
    document.getElementById('recentOrdersTable').innerHTML = `
      <thead><tr><th>#</th><th>Cliente</th><th>Total</th><th>Estado</th><th>Fecha</th><th>Acción</th></tr></thead>
      <tbody>${recent.map(o => `<tr>
        <td><strong>#${o.id}</strong></td>
        <td>${o.user_name || '—'}<br><small style="color:var(--text-muted)">${o.user_email || ''}</small></td>
        <td><span style="color:var(--gold-light);font-family:'Cinzel',serif">$${o.total.toFixed(2)}</span></td>
        <td><span class="order-status status-${o.status}">${statusLabel(o.status)}</span></td>
        <td>${fmtDate(o.created_at)}</td>
        <td><button class="btn btn-sm btn-outline" onclick="openOrderModal(${o.id})">Ver</button></td>
      </tr>`).join('')}</tbody>
    `;
  } catch (e) { showToast('Error cargando stats: ' + e.message, 'error'); }
}

// ─── PRODUCTS ─────────────────────────────────────────────────────────────────

async function loadAdminProducts() {
  setLoading(true);
  try {
    A.products = await get('/products');
    renderProductsTable(A.products);
  } catch (e) { showToast('Error: ' + e.message, 'error'); }
  setLoading(false);
}

function filterAdminProducts() {
  const search = document.getElementById('prodSearch').value.toLowerCase();
  const cat = document.getElementById('prodCatFilter').value;
  const filtered = A.products.filter(p =>
    (!cat || p.category === cat) &&
    (!search || p.name.toLowerCase().includes(search) || p.description?.toLowerCase().includes(search))
  );
  renderProductsTable(filtered);
}

const catIcon = { collares: '🔮', aretes: '⭐', pulseras: '🌙', anillos: '💎' };

function renderProductsTable(products) {
  document.getElementById('productsTableBody').innerHTML = products.map(p => `<tr>
    <td>
      <div class="img-preview">
        ${p.image_url ? `<img src="${p.image_url}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.outerHTML='${catIcon[p.category] || '✦'}'">` : (catIcon[p.category] || '✦')}
      </div>
    </td>
    <td><strong>${p.name}</strong></td>
    <td>${p.category}</td>
    <td style="color:var(--gold-light);font-family:'Cinzel',serif">$${p.price.toFixed(2)}</td>
    <td><span style="color:${p.stock < 5 ? '#f87171' : '#4ade80'}">${p.stock}</span></td>
    <td>${p.featured ? '<span style="color:var(--purple-300)">✦ Sí</span>' : '<span style="color:var(--text-muted)">No</span>'}</td>
    <td>
      <div style="display:flex;gap:8px">
        <button class="btn btn-sm btn-outline" onclick="openProductModal(${p.id})">✏ Editar</button>
        <button class="btn btn-sm btn-danger" onclick="deleteProduct(${p.id}, '${p.name.replace(/'/g, "\\'")}')">✕</button>
      </div>
    </td>
  </tr>`).join('');
}

function openProductModal(id = null) {
  A.editingProductId = id;
  const modal = document.getElementById('productModal');
  document.getElementById('productModalTitle').textContent = id ? 'Editar Producto' : 'Nuevo Producto';

  if (id) {
    const p = A.products.find(x => x.id === id);
    if (p) {
      document.getElementById('pm-name').value = p.name;
      document.getElementById('pm-desc').value = p.description || '';
      document.getElementById('pm-price').value = p.price;
      document.getElementById('pm-stock').value = p.stock;
      document.getElementById('pm-cat').value = p.category;
      document.getElementById('pm-img').value = p.image_url || '';
      document.getElementById('pm-featured').checked = !!p.featured;
    }
  } else {
    document.getElementById('pm-name').value = '';
    document.getElementById('pm-desc').value = '';
    document.getElementById('pm-price').value = '';
    document.getElementById('pm-stock').value = '0';
    document.getElementById('pm-cat').value = 'collares';
    document.getElementById('pm-img').value = '';
    document.getElementById('pm-featured').checked = false;
  }

  modal.style.display = 'flex';
}

function closeProductModal() {
  document.getElementById('productModal').style.display = 'none';
  A.editingProductId = null;
}

async function uploadProductImage() {
  const file = document.getElementById('pm-img-file').files[0];
  if (!file) return;
  const formData = new FormData();
  formData.append('image', file);
  setLoading(true);
  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${A.token}` },
      body: formData
    }).then(r => r.json());
    if (res.url) {
      document.getElementById('pm-img').value = res.url;
      showToast('Imagen subida ✦', 'success');
    }
  } catch (e) { showToast('Error subiendo imagen', 'error'); }
  setLoading(false);
}

async function saveProduct() {
  const data = {
    name: document.getElementById('pm-name').value.trim(),
    description: document.getElementById('pm-desc').value.trim(),
    price: parseFloat(document.getElementById('pm-price').value),
    stock: parseInt(document.getElementById('pm-stock').value),
    category: document.getElementById('pm-cat').value,
    image_url: document.getElementById('pm-img').value.trim() || null,
    featured: document.getElementById('pm-featured').checked
  };

  if (!data.name || !data.price || !data.category) { showToast('Nombre, precio y categoría son requeridos', 'error'); return; }

  setLoading(true);
  try {
    if (A.editingProductId) {
      await put(`/products/${A.editingProductId}`, data);
      showToast('Producto actualizado ✦', 'success');
    } else {
      await post('/products', data);
      showToast('Producto creado ✦', 'success');
    }
    closeProductModal();
    loadAdminProducts();
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

async function deleteProduct(id, name) {
  if (!confirm(`¿Eliminar "${name}"? Esta acción no se puede deshacer.`)) return;
  setLoading(true);
  try {
    await del(`/products/${id}`);
    showToast('Producto eliminado', 'info');
    loadAdminProducts();
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

// ─── ORDERS ───────────────────────────────────────────────────────────────────

async function loadAdminOrders() {
  setLoading(true);
  try {
    A.orders = await get('/orders');
    renderOrdersTable(A.orders);
  } catch (e) { showToast('Error: ' + e.message, 'error'); }
  setLoading(false);
}

function filterAdminOrders() {
  const search = document.getElementById('orderSearch').value.toLowerCase();
  const status = document.getElementById('orderStatusFilter').value;
  const filtered = A.orders.filter(o =>
    (!status || o.status === status) &&
    (!search || o.user_name?.toLowerCase().includes(search) || o.user_email?.toLowerCase().includes(search) || String(o.id).includes(search))
  );
  renderOrdersTable(filtered);
}

const payLabel = { transferencia: '🏦 Transferencia', efectivo: '💵 Efectivo', whatsapp: '📱 WhatsApp' };

function renderOrdersTable(orders) {
  document.getElementById('ordersTableBody').innerHTML = orders.map(o => {
    const itemsList = o.items.map(i => `${i.product_name} x${i.quantity}`).join(', ');
    const ship = o.shipping_info || {};
    const waText = encodeURIComponent(`Hola ${ship.name || o.user_name}, tu pedido #${o.id} por $${o.total.toFixed(2)} está ${statusLabel(o.status)}. ¿Tienes alguna consulta?`);

    return `<tr>
      <td><strong>#${o.id}</strong></td>
      <td>
        <strong>${o.user_name || '—'}</strong><br>
        <small style="color:var(--text-muted)">${o.user_email || ''}</small><br>
        <small style="color:var(--text-muted)">${o.user_phone || ship.phone || ''}</small>
      </td>
      <td style="max-width:200px;font-size:.82rem;color:var(--text-muted)">${itemsList}</td>
      <td style="color:var(--gold-light);font-family:'Cinzel',serif">$${o.total.toFixed(2)}</td>
      <td style="font-size:.8rem">${payLabel[o.payment_method] || o.payment_method || '—'}</td>
      <td>
        <select class="status-select order-status status-${o.status}" onchange="updateOrderStatus(${o.id}, this.value, this)">
          <option value="pending" ${o.status==='pending'?'selected':''}>⏳ Pendiente</option>
          <option value="confirmed" ${o.status==='confirmed'?'selected':''}>✓ Confirmado</option>
          <option value="processing" ${o.status==='processing'?'selected':''}>⚙ En proceso</option>
          <option value="shipped" ${o.status==='shipped'?'selected':''}>📦 Enviado</option>
          <option value="delivered" ${o.status==='delivered'?'selected':''}>✓ Entregado</option>
          <option value="cancelled" ${o.status==='cancelled'?'selected':''}>✕ Cancelado</option>
        </select>
      </td>
      <td style="font-size:.8rem">${fmtDate(o.created_at)}</td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-outline" onclick="openOrderModal(${o.id})">👁 Ver</button>
          ${A.whatsapp ? `<a href="https://wa.me/${A.whatsapp}?text=${waText}" target="_blank" class="btn btn-sm btn-whatsapp">📱</a>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

async function updateOrderStatus(id, status, selectEl) {
  try {
    await put(`/orders/${id}/status`, { status });
    // Update class
    selectEl.className = `status-select order-status status-${status}`;
    showToast(`Pedido #${id} → ${statusLabel(status)}`, 'success');
    // Update badge
    const stats = await get('/admin/stats');
    document.getElementById('pendingBadge').textContent = stats.pending || '';
  } catch (e) { showToast(e.message, 'error'); }
}

async function openOrderModal(id) {
  setLoading(true);
  try {
    const o = await get(`/orders/${id}`);
    const ship = o.shipping_info || {};
    const waText = encodeURIComponent(
`✦ *PEDIDO #${o.id} — The Black Zafiro*

👤 ${ship.name || o.user_name}
📱 ${ship.phone || o.user_phone || '—'}

🛍️ *Productos:*
${o.items.map(i => `• ${i.product_name} x${i.quantity} — $${(i.price*i.quantity).toFixed(2)}`).join('\n')}

💰 *Total: $${o.total.toFixed(2)}*

📍 *Dirección:*
${ship.address || '—'}
${ship.city || ''}, ${ship.state || ''} ${ship.zip || ''}
${ship.country || ''}

💳 *Pago:* ${payLabel[o.payment_method] || o.payment_method || '—'}
📌 *Estado:* ${statusLabel(o.status)}`
    );

    document.getElementById('orderModalTitle').textContent = `Pedido #${o.id}`;
    document.getElementById('orderModalContent').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px">
        <div class="card" style="margin:0">
          <div class="card-title">Cliente</div>
          <p style="margin:0;font-size:.9rem;color:var(--text-secondary)">
            <strong style="color:var(--text-primary)">${ship.name || o.user_name}</strong><br>
            ${ship.email || o.user_email}<br>
            ${ship.phone || o.user_phone || ''}<br><br>
            ${ship.address || '—'}<br>
            ${ship.city}, ${ship.state} ${ship.zip}<br>
            ${ship.country}
          </p>
        </div>
        <div class="card" style="margin:0">
          <div class="card-title">Pedido</div>
          <p style="font-size:.9rem;color:var(--text-secondary);margin:0">
            <strong style="color:var(--text-primary)">Estado:</strong> <span class="order-status status-${o.status}">${statusLabel(o.status)}</span><br><br>
            <strong style="color:var(--text-primary)">Pago:</strong> ${payLabel[o.payment_method] || o.payment_method}<br>
            <strong style="color:var(--text-primary)">Fecha:</strong> ${fmtDate(o.created_at)}<br>
            ${o.notes ? `<strong style="color:var(--text-primary)">Notas:</strong> ${o.notes}` : ''}
          </p>
        </div>
      </div>
      <div class="card" style="margin-bottom:16px">
        <div class="card-title">Productos</div>
        <table style="width:100%">
          <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
          <tbody>
            ${o.items.map(i => `<tr>
              <td>${i.product_name}</td>
              <td>${i.quantity}</td>
              <td>$${i.price.toFixed(2)}</td>
              <td style="color:var(--gold-light)">$${(i.price*i.quantity).toFixed(2)}</td>
            </tr>`).join('')}
            <tr><td colspan="3" style="text-align:right;font-family:'Cinzel',serif;color:var(--text-primary)">TOTAL</td><td style="color:var(--gold-light);font-family:'Cinzel',serif;font-size:1.1rem">$${o.total.toFixed(2)}</td></tr>
          </tbody>
        </table>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <select class="status-select order-status status-${o.status}" onchange="updateOrderStatus(${o.id}, this.value, this)" style="padding:10px 16px;border-radius:8px;background:var(--bg-elevated);border:1px solid var(--border);color:var(--text-primary)">
          <option value="pending" ${o.status==='pending'?'selected':''}>⏳ Pendiente</option>
          <option value="confirmed" ${o.status==='confirmed'?'selected':''}>✓ Confirmado</option>
          <option value="processing" ${o.status==='processing'?'selected':''}>⚙ En proceso</option>
          <option value="shipped" ${o.status==='shipped'?'selected':''}>📦 Enviado</option>
          <option value="delivered" ${o.status==='delivered'?'selected':''}>✓ Entregado</option>
          <option value="cancelled" ${o.status==='cancelled'?'selected':''}>✕ Cancelado</option>
        </select>
        ${A.whatsapp ? `<a href="https://wa.me/${A.whatsapp}?text=${waText}" target="_blank" class="btn btn-whatsapp">📱 WhatsApp al cliente</a>` : ''}
      </div>
    `;
    document.getElementById('orderModal').style.display = 'flex';
  } catch (e) { showToast('Error cargando pedido', 'error'); }
  setLoading(false);
}

function closeOrderModal() { document.getElementById('orderModal').style.display = 'none'; }

// ─── USERS ─────────────────────────────────────────────────────────────────────

async function loadAdminUsers() {
  setLoading(true);
  try {
    A.users = await get('/users');
    renderUsersTable(A.users);
  } catch (e) { showToast('Error: ' + e.message, 'error'); }
  setLoading(false);
}

function filterAdminUsers() {
  const search = document.getElementById('userSearch').value.toLowerCase();
  const filtered = A.users.filter(u =>
    !search || u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search)
  );
  renderUsersTable(filtered);
}

function renderUsersTable(users) {
  document.getElementById('usersTableBody').innerHTML = users.map(u => `<tr>
    <td>${u.id}</td>
    <td><strong>${u.name}</strong></td>
    <td>${u.email}</td>
    <td>${u.phone || '—'}</td>
    <td>
      <span style="padding:4px 12px;border-radius:20px;font-size:.75rem;${u.role==='admin' ? 'background:rgba(168,85,247,.2);color:var(--purple-300);border:1px solid var(--border-glow)' : 'background:rgba(255,255,255,.05);color:var(--text-muted)'}">
        ${u.role === 'admin' ? '👑 Admin' : '👤 Cliente'}
      </span>
    </td>
    <td>${fmtDate(u.created_at)}</td>
    <td>
      <div style="display:flex;gap:8px">
        ${u.id !== A.user?.id ? `<button class="btn btn-sm btn-ghost" onclick="toggleUserRole(${u.id}, '${u.role}')">${u.role==='admin'?'→ Cliente':'→ Admin'}</button>` : '<span style="color:var(--text-muted);font-size:.8rem">Tú</span>'}
        ${u.phone ? `<a href="https://wa.me/${u.phone.replace(/[^0-9]/g,'')}" target="_blank" class="btn btn-sm btn-whatsapp">📱</a>` : ''}
      </div>
    </td>
  </tr>`).join('');
}

async function toggleUserRole(id, currentRole) {
  const newRole = currentRole === 'admin' ? 'user' : 'admin';
  if (!confirm(`¿Cambiar rol a "${newRole}"?`)) return;
  try {
    await put(`/users/${id}/role`, { role: newRole });
    showToast('Rol actualizado ✦', 'success');
    loadAdminUsers();
  } catch (e) { showToast(e.message, 'error'); }
}

// ─── SUPPORT ──────────────────────────────────────────────────────────────────

async function loadAdminTickets() {
  setLoading(true);
  try {
    A.tickets = await get('/support');
    renderTickets(A.tickets);
    const stats = await get('/admin/stats');
    document.getElementById('ticketsBadge').textContent = stats.openTickets || '';
  } catch (e) { showToast('Error: ' + e.message, 'error'); }
  setLoading(false);
}

function filterAdminTickets() {
  const status = document.getElementById('ticketFilter').value;
  const filtered = status ? A.tickets.filter(t => t.status === status) : A.tickets;
  renderTickets(filtered);
}

function renderTickets(tickets) {
  const container = document.getElementById('ticketsList');
  if (!tickets.length) {
    container.innerHTML = '<div style="text-align:center;padding:60px;color:var(--text-muted);font-style:italic">No hay tickets ✦</div>';
    return;
  }
  container.innerHTML = tickets.map(t => `
    <div class="card" style="border-left:3px solid ${t.status==='answered' ? '#4ade80' : 'var(--purple-500)'}">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:12px">
        <div>
          <strong style="font-family:'Cinzel',serif;color:var(--text-primary)">${t.user_name || '—'}</strong>
          <span style="color:var(--text-muted);font-size:.82rem;margin-left:10px">${t.user_email}</span>
          <span style="margin-left:10px;padding:3px 10px;border-radius:20px;font-size:.72rem;${t.status==='open' ? 'background:rgba(168,85,247,.15);color:var(--purple-300)' : 'background:rgba(74,222,128,.1);color:#4ade80'}">
            ${t.status === 'open' ? '● Abierto' : '✓ Respondido'}
          </span>
        </div>
        <div style="display:flex;gap:8px">
          <span style="font-size:.8rem;color:var(--text-muted)">${fmtDate(t.created_at)}</span>
          ${t.user_phone ? `<a href="https://wa.me/${t.user_phone.replace(/[^0-9]/g,'')}" target="_blank" class="btn btn-sm btn-whatsapp">📱 WA</a>` : ''}
          ${t.status === 'open' ? `<button class="btn btn-sm btn-primary" onclick="openRespondModal(${t.id}, '${escStr(t.message)}', '${escStr(t.user_name || '')}')">Responder</button>` : ''}
        </div>
      </div>
      <div style="font-size:.85rem;color:var(--purple-200);font-family:'Cinzel',serif;margin-bottom:6px">${t.subject}</div>
      <div style="font-size:.9rem;color:var(--text-secondary);background:var(--bg-elevated);padding:12px;border-radius:8px">${t.message}</div>
      ${t.admin_response ? `<div style="margin-top:10px;padding:12px;background:rgba(74,222,128,.05);border-radius:8px;border-left:3px solid #4ade80;font-size:.88rem;color:#4ade80">
        <strong>Tu respuesta:</strong> ${t.admin_response}
      </div>` : ''}
    </div>
  `).join('');
}

function openRespondModal(id, message, userName) {
  A.respondingTicketId = id;
  document.getElementById('respondTicketInfo').innerHTML =
    `<strong>${userName}</strong> pregunta:<br><br>${message}`;
  document.getElementById('respondText').value = '';
  document.getElementById('respondModal').style.display = 'flex';
}

function closeRespondModal() {
  document.getElementById('respondModal').style.display = 'none';
  A.respondingTicketId = null;
}

async function sendResponse() {
  const response = document.getElementById('respondText').value.trim();
  if (!response) { showToast('Escribe una respuesta', 'error'); return; }
  setLoading(true);
  try {
    await put(`/support/${A.respondingTicketId}/respond`, { response });
    showToast('Respuesta enviada ✦', 'success');
    closeRespondModal();
    loadAdminTickets();
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

// ─── UTILS ─────────────────────────────────────────────────────────────────────

const statusLabel = s => ({ pending:'⏳ Pendiente', confirmed:'✓ Confirmado', processing:'⚙ En proceso', shipped:'📦 Enviado', delivered:'✓ Entregado', cancelled:'✕ Cancelado' }[s] || s);

function fmtDate(str) {
  if (!str) return '—';
  return new Date(str).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function escStr(s) { return (s || '').replace(/'/g, "\\'").replace(/"/g, '\\"'); }

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const icons = { success: '✦', error: '✕', info: '◆' };
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function setLoading(on) {
  document.getElementById('loadingOverlay').classList.toggle('hidden', !on);
}

// ─── START ────────────────────────────────────────────────────────────────────
init();
