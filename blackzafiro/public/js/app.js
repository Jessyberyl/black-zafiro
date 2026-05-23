/* ===== THE BLACK ZAFIRO — STORE APP ===== */

const S = {
  user: null, token: null, cart: [], products: [],
  whatsapp: '', currentPage: 'home', prevPage: 'home',
  filters: { category: '', search: '', maxPrice: 100, sort: 'newest' }
};

// ─── API ─────────────────────────────────────────────────────────────────────

const api = async (method, endpoint, body = null, auth = true) => {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && S.token) headers['Authorization'] = `Bearer ${S.token}`;
  const res = await fetch('/api' + endpoint, {
    method, headers,
    body: body ? JSON.stringify(body) : null
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error del servidor');
  return data;
};

const get = (e, a = true) => api('GET', e, null, a);
const post = (e, b, a = true) => api('POST', e, b, a);
const put = (e, b, a = true) => api('PUT', e, b, a);

// ─── INIT ─────────────────────────────────────────────────────────────────────

async function init() {
  spawnParticles();
  loadAuth();
  loadCart();
  renderUserMenu();

  try {
    const cfg = await get('/config', false);
    S.whatsapp = cfg.whatsapp;
    const waLink = `https://wa.me/${S.whatsapp}`;
    document.querySelectorAll('#whatsappContact, #footerWhatsapp').forEach(el => el.href = waLink);
  } catch {}

  await loadProducts();
  handleHash();
  window.addEventListener('hashchange', handleHash);
}

function handleHash() {
  const hash = location.hash.replace('#', '') || 'home';
  if (hash.startsWith('product-')) {
    showProductDetail(hash.replace('product-', ''));
  } else {
    showPage(hash, false);
  }
}

// ─── PARTICLES ────────────────────────────────────────────────────────────────

function spawnParticles() {
  const container = document.getElementById('particles');
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.cssText = `
      left:${Math.random()*100}%;
      top:${Math.random()*100}%;
      animation-duration:${3 + Math.random()*6}s;
      animation-delay:${Math.random()*8}s;
      width:${1 + Math.random()*2}px;
      height:${1 + Math.random()*2}px;
    `;
    container.appendChild(p);
  }
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────

function loadAuth() {
  S.token = localStorage.getItem('bzToken');
  const u = localStorage.getItem('bzUser');
  if (u) S.user = JSON.parse(u);
}

function saveAuth(token, user) {
  S.token = token; S.user = user;
  localStorage.setItem('bzToken', token);
  localStorage.setItem('bzUser', JSON.stringify(user));
}

function renderUserMenu() {
  const dd = document.getElementById('userDropdown');
  if (!dd) return;
  if (S.user) {
    dd.innerHTML = `
      <div style="padding:12px 16px;border-bottom:1px solid var(--border)">
        <div style="font-family:'Cinzel',serif;font-size:.85rem;color:var(--text-primary)">${S.user.name}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${S.user.email}</div>
      </div>
      ${S.user.role === 'admin' ? `<div class="dropdown-item" onclick="window.location='/admin'">👑 Panel Admin</div>` : ''}
      <div class="dropdown-item" onclick="showPage('orders');closeUserMenu()">📦 Mis Pedidos</div>
      <div class="dropdown-item" onclick="showPage('support');closeUserMenu()">💬 Soporte</div>
      <div class="dropdown-divider"></div>
      <div class="dropdown-item" onclick="logout()" style="color:#f87171">🚪 Cerrar Sesión</div>
    `;
  } else {
    dd.innerHTML = `
      <div class="dropdown-item" onclick="showPage('account');closeUserMenu()">🔮 Iniciar Sesión</div>
      <div class="dropdown-item" onclick="switchTab('register');showPage('account');closeUserMenu()">✨ Registrarse</div>
    `;
  }
}

function toggleUserMenu() {
  const dd = document.getElementById('userDropdown');
  dd.classList.toggle('hidden');
}

function closeUserMenu() {
  document.getElementById('userDropdown').classList.add('hidden');
}

document.addEventListener('click', e => {
  const menu = document.getElementById('userMenu');
  if (menu && !menu.contains(e.target)) closeUserMenu();
});

function handleUserMobile() {
  if (S.user) showPage('orders'); else showPage('account');
}

async function login() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!email || !password) { showToast('Completa todos los campos', 'error'); return; }
  setLoading(true);
  try {
    const res = await post('/auth/login', { email, password }, false);
    saveAuth(res.token, res.user);
    renderUserMenu();
    showToast(`Bienvenida, ${res.user.name} ✦`, 'success');
    if (res.user.role === 'admin') { window.location = '/admin'; return; }
    showPage('home');
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

async function register() {
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const phone = document.getElementById('regPhone').value.trim();
  const password = document.getElementById('regPassword').value;
  if (!name || !email || !password) { showToast('Completa los campos requeridos', 'error'); return; }
  setLoading(true);
  try {
    const res = await post('/auth/register', { name, email, phone, password }, false);
    saveAuth(res.token, res.user);
    renderUserMenu();
    showToast(`¡Bienvenida al aquelarre, ${res.user.name}! ✦`, 'success');
    showPage('home');
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

function logout() {
  S.token = null; S.user = null;
  localStorage.removeItem('bzToken');
  localStorage.removeItem('bzUser');
  renderUserMenu();
  showToast('Sesión cerrada', 'info');
  showPage('home');
}

function switchTab(tab) {
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
}

// ─── PRODUCTS ─────────────────────────────────────────────────────────────────

async function loadProducts() {
  try {
    S.products = await get('/products', false);
    renderFeatured();
    renderShop();
  } catch (e) { console.error('Error cargando productos:', e); }
}

function renderFeatured() {
  const featured = S.products.filter(p => p.featured);
  const container = document.getElementById('featuredProducts');
  if (container) container.innerHTML = featured.map(productCard).join('');
}

function renderShop() {
  let products = [...S.products];

  const cat = document.querySelector('input[name="cat"]:checked')?.value || '';
  if (cat) products = products.filter(p => p.category === cat);

  const search = S.filters.search.toLowerCase();
  if (search) products = products.filter(p =>
    p.name.toLowerCase().includes(search) || p.description?.toLowerCase().includes(search)
  );

  const maxP = parseFloat(document.getElementById('priceRange')?.value || 100);
  products = products.filter(p => p.price <= maxP);
  document.getElementById('priceLabel').textContent = `Hasta $${maxP}`;

  const sort = document.getElementById('sortBy')?.value || 'newest';
  if (sort === 'price-asc') products.sort((a, b) => a.price - b.price);
  else if (sort === 'price-desc') products.sort((a, b) => b.price - a.price);
  else if (sort === 'name') products.sort((a, b) => a.name.localeCompare(b.name));

  const container = document.getElementById('allProducts');
  const noRes = document.getElementById('noProducts');
  const count = document.getElementById('productCount');

  if (container) container.innerHTML = products.map(productCard).join('');
  if (count) count.textContent = `${products.length} producto${products.length !== 1 ? 's' : ''}`;
  if (noRes) noRes.classList.toggle('hidden', products.length > 0);
}

function applyFilters() { renderShop(); }

function filterCategory(cat) {
  showPage('shop');
  setTimeout(() => {
    const radio = document.querySelector(`input[name="cat"][value="${cat}"]`);
    if (radio) { radio.checked = true; applyFilters(); }
  }, 50);
}

function handleSearch(val) {
  S.filters.search = val;
  if (S.currentPage !== 'shop') showPage('shop');
  setTimeout(renderShop, 10);
}

const categoryIcon = { collares: '🔮', aretes: '⭐', pulseras: '🌙', anillos: '💎' };

function productCard(p) {
  const icon = categoryIcon[p.category] || '✦';
  const imgHtml = p.image_url
    ? `<img src="${p.image_url}" alt="${p.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`
    : '';
  const placeholderStyle = p.image_url ? 'display:none' : '';
  const lowStock = p.stock > 0 && p.stock < 5 ? `<span class="product-stock-low">¡Últimas ${p.stock}!</span>` : '';
  const outOfStock = p.stock === 0 ? `<span class="product-stock-low">Sin stock</span>` : '';

  return `<div class="product-card ${p.featured ? 'featured' : ''}" onclick="location.hash='product-${p.id}'">
    <div class="product-img-wrap">
      ${imgHtml}
      <div class="product-img-placeholder" style="${placeholderStyle}">${icon}</div>
    </div>
    <div class="product-info">
      <div class="product-category">${p.category}</div>
      <div class="product-name">${p.name}</div>
      <div class="product-desc-short">${p.description || ''}</div>
      <div class="product-footer">
        <span class="product-price">$${p.price.toFixed(2)}</span>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
          ${lowStock}${outOfStock}
          ${p.stock > 0
            ? `<button class="btn-add-cart" onclick="event.stopPropagation();addToCart(${JSON.stringify(p).replace(/"/g,'&quot;')})">+ Carrito</button>`
            : `<span style="font-size:.75rem;color:var(--text-muted)">Agotado</span>`
          }
        </div>
      </div>
    </div>
  </div>`;
}

async function showProductDetail(id) {
  setLoading(true);
  try {
    const p = await get(`/products/${id}`, false);
    S.currentPage = 'product';
    document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
    document.getElementById('page-product').classList.remove('hidden');
    location.hash = `product-${id}`;

    const icon = categoryIcon[p.category] || '✦';
    const imgHtml = p.image_url
      ? `<img src="${p.image_url}" alt="${p.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`
      : '';
    const placeholderStyle = p.image_url ? 'display:none' : '';

    document.getElementById('productDetail').innerHTML = `
      <div class="product-detail">
        <div>
          <div class="back-btn" onclick="history.back()">← Volver</div>
          <div class="product-detail-img">
            ${imgHtml}
            <div class="placeholder-icon" style="${placeholderStyle}">${icon}</div>
          </div>
        </div>
        <div>
          <div class="product-detail-category">${p.category}</div>
          <h1 class="product-detail-name">${p.name}</h1>
          <div class="product-detail-price">$${p.price.toFixed(2)}</div>
          <p class="product-detail-desc">${p.description || ''}</p>
          <div class="product-detail-stock">
            ${p.stock > 0 ? `<span style="color:#4ade80">✓ En stock (${p.stock} disponibles)</span>` : `<span style="color:#f87171">✗ Sin stock</span>`}
          </div>
          ${p.stock > 0 ? `
          <div class="qty-selector">
            <button class="qty-btn" onclick="changeQty(-1)">−</button>
            <span class="qty-val" id="detailQty">1</span>
            <button class="qty-btn" onclick="changeQty(1, ${p.stock})">+</button>
          </div>
          <div class="product-detail-actions">
            <button class="btn btn-primary btn-lg" onclick="addToCartQty(${JSON.stringify(p).replace(/"/g,'&quot;')})">
              ✦ Agregar al Carrito
            </button>
            <button class="btn btn-ghost" onclick="addToCartQty(${JSON.stringify(p).replace(/"/g,'&quot;')}, true)">
              Comprar ahora
            </button>
          </div>` : ''}
          <div class="product-badges">
            <span class="badge badge-purple">Piedra natural</span>
            <span class="badge badge-gold">Plata 925</span>
            <span class="badge badge-purple">Envío asegurado</span>
          </div>
        </div>
      </div>
    `;
  } catch (e) { showToast('Producto no encontrado', 'error'); showPage('shop'); }
  setLoading(false);
}

let detailQty = 1;
function changeQty(delta, max = 99) {
  detailQty = Math.max(1, Math.min(max, detailQty + delta));
  const el = document.getElementById('detailQty');
  if (el) el.textContent = detailQty;
}

function addToCartQty(product, buyNow = false) {
  for (let i = 0; i < detailQty; i++) addToCart(product, false);
  renderCartBadge();
  saveCart();
  showToast(`${product.name} agregado ✦`, 'success');
  detailQty = 1;
  if (buyNow) goToCheckout();
  else toggleCart();
}

// ─── CART ─────────────────────────────────────────────────────────────────────

function loadCart() {
  const saved = localStorage.getItem('bzCart');
  if (saved) S.cart = JSON.parse(saved);
  renderCartBadge();
}

function saveCart() { localStorage.setItem('bzCart', JSON.stringify(S.cart)); }

function addToCart(product, notify = true) {
  const existing = S.cart.find(i => i.id === product.id);
  if (existing) {
    existing.qty = Math.min(existing.qty + 1, product.stock);
  } else {
    S.cart.push({ id: product.id, name: product.name, price: product.price, image_url: product.image_url, category: product.category, stock: product.stock, qty: 1 });
  }
  renderCartBadge();
  saveCart();
  if (notify) {
    showToast(`${product.name} agregado al carrito ✦`, 'success');
  }
}

function removeFromCart(id) {
  S.cart = S.cart.filter(i => i.id !== id);
  renderCartBadge(); saveCart(); renderCart();
}

function updateCartQty(id, delta) {
  const item = S.cart.find(i => i.id === id);
  if (!item) return;
  item.qty = Math.max(1, Math.min(item.stock, item.qty + delta));
  renderCartBadge(); saveCart(); renderCart();
}

function getCartTotal() { return S.cart.reduce((t, i) => t + i.price * i.qty, 0); }
function getCartCount() { return S.cart.reduce((t, i) => t + i.qty, 0); }

function renderCartBadge() {
  const badge = document.getElementById('cartBadge');
  const count = getCartCount();
  badge.textContent = count;
  badge.classList.toggle('hidden', count === 0);
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const footer = document.getElementById('cartFooter');
  const total = document.getElementById('cartTotal');

  if (!S.cart.length) {
    container.innerHTML = `<div class="cart-empty"><div class="empty-icon">🛒</div><p>Tu carrito místico está vacío</p><button class="btn btn-outline" onclick="toggleCart();showPage('shop')" style="margin-top:16px">Explorar tienda</button></div>`;
    footer.classList.add('hidden');
    return;
  }

  container.innerHTML = S.cart.map(item => {
    const icon = categoryIcon[item.category] || '✦';
    const imgHtml = item.image_url ? `<img src="${item.image_url}" alt="" onerror="this.style.display='none'">` : '';
    return `<div class="cart-item">
      <div class="cart-item-img">${imgHtml}${!item.image_url ? icon : ''}</div>
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">$${(item.price * item.qty).toFixed(2)}</div>
        <div class="cart-item-controls">
          <button class="cart-qty-btn" onclick="updateCartQty(${item.id}, -1)">−</button>
          <span class="cart-qty-val">${item.qty}</span>
          <button class="cart-qty-btn" onclick="updateCartQty(${item.id}, 1)">+</button>
          <button class="cart-item-remove" onclick="removeFromCart(${item.id})">✕ Quitar</button>
        </div>
      </div>
    </div>`;
  }).join('');

  total.textContent = `$${getCartTotal().toFixed(2)}`;
  footer.classList.remove('hidden');
}

function toggleCart() {
  const sidebar = document.getElementById('cartSidebar');
  const overlay = document.getElementById('cartOverlay');
  const isOpen = sidebar.classList.contains('open');
  if (!isOpen) renderCart();
  sidebar.classList.toggle('open');
  overlay.classList.toggle('hidden');
  document.body.style.overflow = isOpen ? '' : 'hidden';
}

// ─── CHECKOUT ─────────────────────────────────────────────────────────────────

function goToCheckout() {
  if (!S.cart.length) { showToast('Tu carrito está vacío', 'error'); return; }
  if (!S.user) {
    showToast('Inicia sesión para continuar', 'info');
    showPage('account');
    if (document.getElementById('cartSidebar').classList.contains('open')) toggleCart();
    return;
  }
  if (document.getElementById('cartSidebar').classList.contains('open')) toggleCart();
  renderCheckoutSummary();
  // Pre-fill with user data
  if (S.user) {
    document.getElementById('shipName').value = S.user.name || '';
    document.getElementById('shipEmail').value = S.user.email || '';
    document.getElementById('shipPhone').value = S.user.phone || '';
  }
  showPage('checkout');
}

function renderCheckoutSummary() {
  const container = document.getElementById('checkoutItems');
  const subtotal = document.getElementById('checkoutSubtotal');
  const total = document.getElementById('checkoutTotal');

  container.innerHTML = S.cart.map(i => `
    <div class="checkout-item">
      <div class="checkout-item-name">${i.name}</div>
      <span class="checkout-item-qty">x${i.qty}</span>
      <span class="checkout-item-price">$${(i.price * i.qty).toFixed(2)}</span>
    </div>
  `).join('');

  const t = getCartTotal().toFixed(2);
  subtotal.textContent = `$${t}`;
  total.textContent = `$${t}`;
}

async function placeOrder() {
  const shipping = {
    name: document.getElementById('shipName').value.trim(),
    phone: document.getElementById('shipPhone').value.trim(),
    email: document.getElementById('shipEmail').value.trim(),
    address: document.getElementById('shipAddress').value.trim(),
    city: document.getElementById('shipCity').value.trim(),
    state: document.getElementById('shipState').value.trim(),
    zip: document.getElementById('shipZip').value.trim(),
    country: document.getElementById('shipCountry').value.trim()
  };

  const required = ['name', 'phone', 'email', 'address', 'city', 'state', 'zip'];
  for (const f of required) {
    if (!shipping[f]) { showToast('Completa todos los campos de envío', 'error'); return; }
  }

  const paymentMethod = document.querySelector('input[name="payment"]:checked').value;
  const notes = document.getElementById('orderNotes').value;

  setLoading(true);
  try {
    const items = S.cart.map(i => ({ product_id: i.id, quantity: i.qty }));
    const res = await post('/orders', { items, shipping, payment_method: paymentMethod, notes });

    // Clear cart
    S.cart = []; saveCart(); renderCartBadge();

    showConfirmation(res.order, shipping, paymentMethod);
  } catch (e) { showToast(e.message, 'error'); }
  setLoading(false);
}

function showConfirmation(order, shipping, paymentMethod) {
  const payLabel = { transferencia: 'Transferencia Bancaria', efectivo: 'Efectivo / Depósito', whatsapp: 'Por WhatsApp' };

  document.getElementById('confirmationDetails').innerHTML = `
    <div class="confirmation-row"><span>Número de pedido</span><span>#${order.id}</span></div>
    <div class="confirmation-row"><span>Total</span><span>$${order.total.toFixed(2)}</span></div>
    <div class="confirmation-row"><span>Envío a</span><span>${shipping.address}, ${shipping.city}</span></div>
    <div class="confirmation-row"><span>Forma de pago</span><span>${payLabel[paymentMethod] || paymentMethod}</span></div>
    <div class="confirmation-row"><span>Estado</span><span>⏳ Pendiente de pago</span></div>
  `;

  const items = order.items.map(i => `• ${i.product_name} x${i.quantity} — $${(i.price * i.quantity).toFixed(2)}`).join('\n');
  const msg = encodeURIComponent(
`🔮 *NUEVO PEDIDO — The Black Zafiro*

📦 Pedido #${order.id}
👤 ${shipping.name}
📱 ${shipping.phone}
📧 ${shipping.email}

🛍️ *Productos:*
${items}

💰 *Total: $${order.total.toFixed(2)}*

📍 *Envío a:*
${shipping.address}
${shipping.city}, ${shipping.state} ${shipping.zip}
${shipping.country}

💳 *Pago:* ${payLabel[paymentMethod] || paymentMethod}

✨ ¡Gracias por tu compra mística!`
  );

  const waBtn = document.getElementById('whatsappOrderBtn');
  if (waBtn) waBtn.href = `https://wa.me/${S.whatsapp}?text=${msg}`;

  showPage('confirmation');
}

// ─── ORDERS ───────────────────────────────────────────────────────────────────

async function loadOrders() {
  if (!S.user) { showPage('account'); return; }
  setLoading(true);
  try {
    const orders = await get('/orders');
    const container = document.getElementById('ordersList');
    if (!orders.length) {
      container.innerHTML = `<div style="text-align:center;padding:60px 20px;color:var(--text-muted);font-style:italic">Aún no tienes pedidos ✦<br><br><button class="btn btn-primary" onclick="showPage('shop')">Explorar tienda</button></div>`;
    } else {
      container.innerHTML = orders.map(o => {
        const items = o.items.map(i => `${i.product_name} x${i.quantity}`).join(', ');
        return `<div class="order-card">
          <div class="order-header">
            <span class="order-id">Pedido #${o.id}</span>
            <span class="order-date">${new Date(o.created_at).toLocaleDateString('es-MX', { day:'numeric', month:'long', year:'numeric' })}</span>
            <span class="order-status status-${o.status}">${statusLabel(o.status)}</span>
          </div>
          <div class="order-items-list">${items}</div>
          <div class="order-footer">
            <span class="order-total">$${o.total.toFixed(2)}</span>
            ${o.status === 'pending' ? `<a href="https://wa.me/${S.whatsapp}?text=${encodeURIComponent(`Hola, mi pedido #${o.id} de $${o.total.toFixed(2)}, ¿cómo procedo con el pago?`)}" target="_blank" class="btn btn-whatsapp btn-sm">📱 Consultar por WhatsApp</a>` : ''}
          </div>
        </div>`;
      }).join('');
    }
  } catch (e) { showToast('Error cargando pedidos', 'error'); }
  setLoading(false);
}

const statusLabel = s => ({ pending:'⏳ Pendiente', confirmed:'✓ Confirmado', processing:'⚙ En proceso', shipped:'📦 Enviado', delivered:'✓ Entregado', cancelled:'✕ Cancelado' }[s] || s);

// ─── SUPPORT ──────────────────────────────────────────────────────────────────

async function sendSupportMessage() {
  if (!S.user) { showToast('Inicia sesión para enviar un mensaje', 'info'); showPage('account'); return; }
  const subject = document.getElementById('supportSubject').value;
  const message = document.getElementById('supportMessage').value.trim();
  if (!message) { showToast('Escribe tu mensaje', 'error'); return; }
  try {
    await post('/support', { subject, message });
    document.getElementById('supportMessage').value = '';
    showToast('Mensaje enviado ✦ Te responderemos pronto', 'success');
    loadSupportHistory();
  } catch (e) { showToast(e.message, 'error'); }
}

async function loadSupportHistory() {
  if (!S.user) return;
  try {
    const msgs = await get('/support');
    const container = document.getElementById('supportHistory');
    if (!msgs.length) { container.innerHTML = ''; return; }
    container.innerHTML = `<h3 style="font-family:'Cinzel',serif;font-size:.8rem;letter-spacing:.1em;color:var(--purple-300);margin:24px 0 12px">Tus Mensajes</h3>` +
      msgs.map(m => `<div class="support-ticket ${m.status}">
        <div class="ticket-subject">${m.subject}</div>
        <div class="ticket-msg">${m.message}</div>
        ${m.admin_response ? `<div class="ticket-response">✦ Respuesta: ${m.admin_response}</div>` : ''}
      </div>`).join('');
  } catch {}
}

// ─── NAVIGATION ───────────────────────────────────────────────────────────────

function showPage(page, updateHash = true) {
  S.prevPage = S.currentPage;
  S.currentPage = page;
  document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.remove('hidden');
  window.scrollTo(0, 0);
  if (updateHash) location.hash = page === 'home' ? '' : page;

  if (page === 'orders') loadOrders();
  if (page === 'support') loadSupportHistory();
  if (page === 'shop') renderShop();

  if (page === 'account' && S.user) { showPage('orders'); return; }

  // Update whatsapp contact link
  if (S.whatsapp) {
    const wc = document.getElementById('whatsappContact');
    if (wc) wc.href = `https://wa.me/${S.whatsapp}`;
  }
}

function toggleMobileMenu() {
  document.getElementById('mobileNav').classList.toggle('hidden');
}

// ─── TOAST ────────────────────────────────────────────────────────────────────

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

// ─── START ─────────────────────────────────────────────────────────────────────
init();
