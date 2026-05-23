const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new Database(path.join(__dirname, 'blackzafiro.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    phone TEXT,
    role TEXT DEFAULT 'user',
    created_at DATETIME DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    category TEXT NOT NULL,
    image_url TEXT,
    stock INTEGER DEFAULT 0,
    featured INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    total REAL NOT NULL,
    shipping_info TEXT,
    payment_method TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    price REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS support_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    subject TEXT,
    message TEXT NOT NULL,
    admin_response TEXT,
    status TEXT DEFAULT 'open',
    created_at DATETIME DEFAULT (datetime('now')),
    responded_at DATETIME,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// Seed admin
const admin = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@blackzafiro.com');
if (!admin) {
  db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
    'Admin Black Zafiro',
    'admin@blackzafiro.com',
    bcrypt.hashSync('Admin2024!', 10),
    'admin'
  );
  console.log('✦ Admin creado: admin@blackzafiro.com / Admin2024!');
}

// Seed products
const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get();
if (productCount.count === 0) {
  const products = [
    { name: 'Colgante Amatista Punto de Cristal', description: 'Elegante colgante de amatista natural en punta con engaste de plata 925. La amatista promueve la intuición, la protección espiritual y la conexión con lo místico. Cadena de 45cm incluida.', price: 24.99, category: 'collares', stock: 15, featured: 1 },
    { name: 'Pulsera Luna & Estrellas Dorada', description: 'Pulsera articulada bañada en oro 18k con lunas crecientes y estrellas. Perfecta para invocar la energía lunar y canalizar la magia celestial. Extensible 17-21cm.', price: 38.99, category: 'pulseras', stock: 10, featured: 1 },
    { name: 'Moth of the Darkness — Colgante', description: 'Mariposa nocturna de la muerte en plata envejecida. Símbolo poderoso de transformación, renacimiento y misterio. Pieza artesanal única. Cadena box de 50cm.', price: 29.99, category: 'collares', stock: 8, featured: 1 },
    { name: 'Aretes Pentagrama Opalina', description: 'Aretes con pentagrama de ramas plateadas y cristal de opalina. La opalina amplifica la intuición y la magia lunar. Gancho de plata quirúrgica.', price: 19.99, category: 'aretes', stock: 20, featured: 1 },
    { name: 'Aretes Pentagrama Amatista', description: 'Aretes pentagrama con puntas de amatista natural. La piedra de la bruja, ideal para rituales de protección y claridad mental. Plata 925.', price: 19.99, category: 'aretes', stock: 18, featured: 0 },
    { name: 'Aretes Pentagrama Obsidiana', description: 'Aretes pentagrama con puntas de obsidiana negra. La obsidiana absorbe energías negativas y protege el aura. Gancho antialérgico.', price: 19.99, category: 'aretes', stock: 15, featured: 0 },
    { name: 'Colgante Labradorita Oval', description: 'Colgante de labradorita ovalada en plata esterlina 925. La labradorita es la piedra de la transformación, la magia y los viajes astrales. Cada pieza es única.', price: 45.99, category: 'collares', stock: 6, featured: 1 },
    { name: 'Colgante Piedra de Luna Gota', description: 'Colgante de piedra de luna en forma de gota con marco de plata. Conecta con la diosa lunar, amplifica la intuición femenina y los ciclos lunares.', price: 42.99, category: 'collares', stock: 7, featured: 0 },
    { name: 'Colgante Onyx Negro Oval', description: 'Colgante de onyx negro en plata esterlina. El onyx negro ofrece protección, fortaleza espiritual y ancla la energía en momentos de caos.', price: 35.99, category: 'collares', stock: 12, featured: 0 },
    { name: 'Colgante Triple Luna — Piedra de Luna', description: 'Colgante símbolo triple luna con piedra de luna en el centro. Representa la doncella, la madre y la anciana. Plata 925 con diseño artesanal.', price: 39.99, category: 'collares', stock: 9, featured: 1 },
    { name: 'Anillo Amatista Luna Creciente', description: 'Anillo con luna creciente y amatista natural. Plata esterlina 925. Tallas disponibles: 5, 6, 7, 8, 9, 10. Especifica tu talla en notas del pedido.', price: 32.99, category: 'anillos', stock: 18, featured: 0 },
    { name: 'Colgante Amatista Bruto Wire', description: 'Colgante artesanal con fragmento de amatista en bruto envuelto en alambre de plata. Cada pieza es irrepetible, directamente de la naturaleza.', price: 22.99, category: 'collares', stock: 14, featured: 0 },
    { name: 'Pulsera Sol Luna Estrellas Dorada', description: 'Pulsera con el sol, lunas crecientes y estrellas en metal dorado. Diseño articulado de alta calidad. Extensible con cadena ajustable.', price: 44.99, category: 'pulseras', stock: 8, featured: 1 },
    { name: 'Anillo Obsidiana Óvalo', description: 'Anillo minimalista con cabochon de obsidiana negra en plata 925. La obsidiana es el escudo espiritual más poderoso. Tallas 5-10.', price: 28.99, category: 'anillos', stock: 12, featured: 0 },
  ];
  const stmt = db.prepare('INSERT INTO products (name, description, price, category, stock, featured) VALUES (?, ?, ?, ?, ?, ?)');
  products.forEach(p => stmt.run(p.name, p.description, p.price, p.category, p.stock, p.featured));
  console.log('✦ Productos sembrados:', products.length);
}

module.exports = db;
