const express = require('express');
const path = require('path');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'blackzafiro-magicsecret-2024';

// *** CONFIGURA TU NÚMERO DE WHATSAPP AQUÍ ***
const WHATSAPP = process.env.WHATSAPP || '521XXXXXXXXXX'; // Ejemplo: 5215512345678

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Multer para imágenes
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s/g, '-'))
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Solo imágenes'));
  }
});

// ─── Middlewares de auth ───────────────────────────────────────────────────────

const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Sin token' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Token inválido' }); }
};

const adminAuth = (req, res, next) => {
  auth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Solo administradores' });
    next();
  });
};

// ─── Config pública ────────────────────────────────────────────────────────────

app.get('/api/config', (req, res) => {
  res.json({ whatsapp: WHATSAPP, storeName: 'The Black Zafiro' });
});

// ─── AUTH ─────────────────────────────────────────────────────────────────────

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, phone } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Faltan campos requeridos' });
  if (password.length < 6) return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(400).json({ error: 'Este email ya está registrado' });

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare('INSERT INTO users (name, email, password_hash, phone) VALUES (?, ?, ?, ?)').run(name, email, hash, phone || null);
  const token = jwt.sign({ id: result.lastInsertRowid, email, role: 'user' }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: result.lastInsertRowid, name, email, role: 'user' } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email o contraseña incorrectos' });
  }
  const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/api/auth/me', auth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

// ─── PRODUCTOS ─────────────────────────────────────────────────────────────────

app.get('/api/products', (req, res) => {
  const { category, search, featured } = req.query;
  let query = 'SELECT * FROM products WHERE 1=1';
  const params = [];
  if (category) { query += ' AND category = ?'; params.push(category); }
  if (search) { query += ' AND (name LIKE ? OR description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  if (featured === '1') { query += ' AND featured = 1'; }
  query += ' ORDER BY created_at DESC';
  res.json(db.prepare(query).all(...params));
});

app.get('/api/products/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
  res.json(p);
});

app.post('/api/products', adminAuth, (req, res) => {
  const { name, description, price, category, image_url, stock, featured } = req.body;
  if (!name || !price || !category) return res.status(400).json({ error: 'Faltan campos' });
  const result = db.prepare('INSERT INTO products (name, description, price, category, image_url, stock, featured) VALUES (?, ?, ?, ?, ?, ?, ?)').run(name, description, price, category, image_url || null, stock || 0, featured ? 1 : 0);
  res.json({ id: result.lastInsertRowid, message: 'Producto creado' });
});

app.put('/api/products/:id', adminAuth, (req, res) => {
  const { name, description, price, category, image_url, stock, featured } = req.body;
  db.prepare('UPDATE products SET name=?, description=?, price=?, category=?, image_url=?, stock=?, featured=? WHERE id=?').run(name, description, price, category, image_url || null, stock, featured ? 1 : 0, req.params.id);
  res.json({ message: 'Producto actualizado' });
});

app.delete('/api/products/:id', adminAuth, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ message: 'Producto eliminado' });
});

app.post('/api/upload', adminAuth, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Sin archivo' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// ─── PEDIDOS ───────────────────────────────────────────────────────────────────

app.post('/api/orders', auth, (req, res) => {
  const { items, shipping, payment_method, notes } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'Sin productos' });

  let total = 0;
  for (const item of items) {
    const p = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id);
    if (!p) return res.status(400).json({ error: `Producto ${item.product_id} no encontrado` });
    if (p.stock < item.quantity) return res.status(400).json({ error: `Sin stock: ${p.name}` });
    total += p.price * item.quantity;
  }

  const result = db.prepare('INSERT INTO orders (user_id, total, shipping_info, payment_method, notes) VALUES (?, ?, ?, ?, ?)').run(req.user.id, total, JSON.stringify(shipping), payment_method, notes || null);
  const orderId = result.lastInsertRowid;

  for (const item of items) {
    const p = db.prepare('SELECT price FROM products WHERE id = ?').get(item.product_id);
    db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)').run(orderId, item.product_id, item.quantity, p.price);
    db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(item.quantity, item.product_id);
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  order.items = db.prepare('SELECT oi.*, p.name as product_name FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?').all(orderId);
  order.shipping_info = JSON.parse(order.shipping_info || '{}');
  res.json({ order, whatsapp: WHATSAPP });
});

const enrichOrders = (orders) => orders.map(o => ({
  ...o,
  items: db.prepare('SELECT oi.*, p.name as product_name, p.image_url FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?').all(o.id),
  shipping_info: JSON.parse(o.shipping_info || '{}')
}));

app.get('/api/orders', auth, (req, res) => {
  let orders;
  if (req.user.role === 'admin') {
    orders = db.prepare('SELECT o.*, u.name as user_name, u.email as user_email, u.phone as user_phone FROM orders o JOIN users u ON o.user_id = u.id ORDER BY o.created_at DESC').all();
  } else {
    orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  }
  res.json(enrichOrders(orders));
});

app.get('/api/orders/:id', auth, (req, res) => {
  let order;
  if (req.user.role === 'admin') {
    order = db.prepare('SELECT o.*, u.name as user_name, u.email as user_email, u.phone as user_phone FROM orders o JOIN users u ON o.user_id = u.id WHERE o.id = ?').get(req.params.id);
  } else {
    order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  }
  if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });
  order.items = db.prepare('SELECT oi.*, p.name as product_name, p.image_url FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?').all(order.id);
  order.shipping_info = JSON.parse(order.shipping_info || '{}');
  res.json(order);
});

app.put('/api/orders/:id/status', adminAuth, (req, res) => {
  const valid = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (!valid.includes(req.body.status)) return res.status(400).json({ error: 'Estado inválido' });
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(req.body.status, req.params.id);
  res.json({ message: 'Estado actualizado' });
});

// ─── USUARIOS ──────────────────────────────────────────────────────────────────

app.get('/api/users', adminAuth, (req, res) => {
  res.json(db.prepare('SELECT id, name, email, phone, role, created_at FROM users ORDER BY created_at DESC').all());
});

app.put('/api/users/:id/role', adminAuth, (req, res) => {
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Rol inválido' });
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  res.json({ message: 'Rol actualizado' });
});

// ─── SOPORTE ───────────────────────────────────────────────────────────────────

app.post('/api/support', auth, (req, res) => {
  const { message, subject } = req.body;
  if (!message) return res.status(400).json({ error: 'Sin mensaje' });
  const result = db.prepare('INSERT INTO support_messages (user_id, subject, message) VALUES (?, ?, ?)').run(req.user.id, subject || 'Consulta', message);
  res.json({ id: result.lastInsertRowid });
});

app.get('/api/support', auth, (req, res) => {
  let msgs;
  if (req.user.role === 'admin') {
    msgs = db.prepare('SELECT sm.*, u.name as user_name, u.email as user_email FROM support_messages sm JOIN users u ON sm.user_id = u.id ORDER BY sm.created_at DESC').all();
  } else {
    msgs = db.prepare('SELECT * FROM support_messages WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  }
  res.json(msgs);
});

app.put('/api/support/:id/respond', adminAuth, (req, res) => {
  const { response } = req.body;
  db.prepare('UPDATE support_messages SET admin_response = ?, responded_at = datetime("now"), status = "answered" WHERE id = ?').run(response, req.params.id);
  res.json({ message: 'Respuesta enviada' });
});

// ─── ESTADÍSTICAS ADMIN ────────────────────────────────────────────────────────

app.get('/api/admin/stats', adminAuth, (req, res) => {
  res.json({
    users: db.prepare('SELECT COUNT(*) as c FROM users WHERE role = "user"').get().c,
    orders: db.prepare('SELECT COUNT(*) as c FROM orders').get().c,
    revenue: db.prepare('SELECT COALESCE(SUM(total), 0) as s FROM orders WHERE status != "cancelled"').get().s,
    pending: db.prepare('SELECT COUNT(*) as c FROM orders WHERE status = "pending"').get().c,
    products: db.prepare('SELECT COUNT(*) as c FROM products').get().c,
    lowStock: db.prepare('SELECT COUNT(*) as c FROM products WHERE stock < 5').get().c,
    openTickets: db.prepare('SELECT COUNT(*) as c FROM support_messages WHERE status = "open"').get().c,
  });
});

// ─── Rutas frontend ────────────────────────────────────────────────────────────

app.get('/admin*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`\n🔮 The Black Zafiro corriendo en http://localhost:${PORT}`);
  console.log(`👑 Admin: http://localhost:${PORT}/admin`);
  console.log(`📱 WhatsApp: ${WHATSAPP}\n`);
});
