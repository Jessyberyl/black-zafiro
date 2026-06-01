"""
The Black Zafiro — Magic Jewelry Store
Backend Flask (Python)
"""
import os, sys, json, sqlite3, datetime
# Fix Windows console encoding
if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
from functools import wraps
from pathlib import Path
from flask import Flask, request, jsonify, send_from_directory, send_file
from flask_cors import CORS
import bcrypt, jwt
from werkzeug.utils import secure_filename

# ─── CONFIG ───────────────────────────────────────────────────────────────────
BASE_DIR   = Path(__file__).parent
DB_PATH    = BASE_DIR / "blackzafiro.db"
UPLOAD_DIR = BASE_DIR / "uploads"
PUBLIC_DIR = BASE_DIR / "public"
UPLOAD_DIR.mkdir(exist_ok=True)

JWT_SECRET  = os.environ.get("JWT_SECRET", "blackzafiro-magicsecret-2024")
WHATSAPP    = os.environ.get("WHATSAPP", "521XXXXXXXXXX")   # ← pon tu número aquí
PORT        = int(os.environ.get("PORT", 3000))
MAX_IMG     = 5 * 1024 * 1024   # 5 MB

app = Flask(__name__, static_folder=str(PUBLIC_DIR), static_url_path="")
CORS(app)
app.config["MAX_CONTENT_LENGTH"] = MAX_IMG

# ─── DATABASE ─────────────────────────────────────────────────────────────────

def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn

def init_db():
    with get_db() as db:
        db.executescript("""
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
        """)
        seed_db(db)

def seed_db(db):
    # Admin
    admin = db.execute("SELECT id FROM users WHERE email=?", ("admin@blackzafiro.com",)).fetchone()
    if not admin:
        pw = bcrypt.hashpw(b"Admin2024!", bcrypt.gensalt()).decode()
        db.execute("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)",
                   ("Admin Black Zafiro","admin@blackzafiro.com", pw,"admin"))
        print("✦ Admin creado: admin@blackzafiro.com / Admin2024!")

    # Products
    count = db.execute("SELECT COUNT(*) as c FROM products").fetchone()["c"]
    if count == 0:
        products = [
            ("Colgante Amatista Punto de Cristal","Elegante colgante de amatista natural en punta con engaste de plata 925. La amatista promueve la intuición y la protección espiritual. Cadena 45cm incluida.",24.99,"collares",15,1),
            ("Pulsera Luna & Estrellas Dorada","Pulsera articulada bañada en oro 18k con lunas crecientes y estrellas. Invoca la energía lunar. Extensible 17-21cm.",38.99,"pulseras",10,1),
            ("Moth of the Darkness — Colgante","Mariposa nocturna de la muerte en plata envejecida. Símbolo de transformación y renacimiento. Cadena box 50cm.",29.99,"collares",8,1),
            ("Aretes Pentagrama Opalina","Aretes con pentagrama de ramas plateadas y cristal de opalina. Amplifica la intuición mágica.",19.99,"aretes",20,1),
            ("Aretes Pentagrama Amatista","Aretes pentagrama con puntas de amatista natural. La piedra de la bruja para rituales de protección.",19.99,"aretes",18,0),
            ("Aretes Pentagrama Obsidiana","Aretes pentagrama con obsidiana negra. Absorción de energías negativas y protección del aura.",19.99,"aretes",15,0),
            ("Colgante Labradorita Oval","Labradorita ovalada en plata esterlina 925. Piedra de la transformación y los viajes astrales.",45.99,"collares",6,1),
            ("Colgante Piedra de Luna Gota","Piedra de luna en gota con marco de plata. Conecta con la diosa lunar y amplifica la intuición.",42.99,"collares",7,0),
            ("Colgante Onyx Negro Oval","Onyx negro en plata esterlina. Protección, fortaleza espiritual y anclaje energético.",35.99,"collares",12,0),
            ("Colgante Triple Luna — Piedra de Luna","Símbolo triple luna con piedra de luna. Doncella, madre y anciana. Plata 925 artesanal.",39.99,"collares",9,1),
            ("Anillo Amatista Luna Creciente","Luna creciente y amatista natural en plata 925. Tallas 5-10, especifica en notas del pedido.",32.99,"anillos",18,0),
            ("Colgante Amatista Bruto Wire","Fragmento de amatista en bruto envuelto en alambre de plata. Cada pieza es irrepetible.",22.99,"collares",14,0),
            ("Pulsera Sol Luna Estrellas Dorada","Sol, lunas y estrellas en metal dorado. Diseño articulado de alta calidad con extensión.",44.99,"pulseras",8,1),
            ("Anillo Obsidiana Cabochon","Cabochon de obsidiana negra en plata 925. El escudo espiritual más poderoso. Tallas 5-10.",28.99,"anillos",12,0),
        ]
        db.executemany(
            "INSERT INTO products (name,description,price,category,stock,featured) VALUES (?,?,?,?,?,?)",
            products
        )
        print(f"✦ {len(products)} productos sembrados")
    db.commit()

def row_to_dict(row):
    if row is None: return None
    return dict(row)

def rows_to_list(rows):
    return [dict(r) for r in rows]

# ─── AUTH ─────────────────────────────────────────────────────────────────────

def make_token(user_id, email, role):
    payload = {
        "id": user_id, "email": email, "role": role,
        "exp": datetime.datetime.utcnow() + datetime.timedelta(days=7)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def decode_token(token):
    return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])

def auth_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get("Authorization", "").replace("Bearer ", "")
        if not token:
            return jsonify({"error": "Sin token"}), 401
        try:
            request.user = decode_token(token)
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Token expirado"}), 401
        except Exception:
            return jsonify({"error": "Token inválido"}), 401
        return f(*args, **kwargs)
    return decorated

def admin_required(f):
    @wraps(f)
    @auth_required
    def decorated(*args, **kwargs):
        if request.user.get("role") != "admin":
            return jsonify({"error": "Solo administradores"}), 403
        return f(*args, **kwargs)
    return decorated

# ─── ROUTES: Config ───────────────────────────────────────────────────────────

@app.route("/api/config")
def config():
    return jsonify({"whatsapp": WHATSAPP, "storeName": "The Black Zafiro"})

# ─── ROUTES: Auth ─────────────────────────────────────────────────────────────

@app.route("/api/auth/register", methods=["POST"])
def register():
    d = request.json or {}
    name, email, password, phone = d.get("name","").strip(), d.get("email","").strip(), d.get("password",""), d.get("phone","")
    if not name or not email or not password:
        return jsonify({"error": "Faltan campos requeridos"}), 400
    if len(password) < 6:
        return jsonify({"error": "Contraseña mínimo 6 caracteres"}), 400
    with get_db() as db:
        if db.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone():
            return jsonify({"error": "Email ya registrado"}), 400
        pw_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
        cur = db.execute("INSERT INTO users (name,email,password_hash,phone) VALUES (?,?,?,?)",
                         (name, email, pw_hash, phone or None))
        db.commit()
        uid = cur.lastrowid
    token = make_token(uid, email, "user")
    return jsonify({"token": token, "user": {"id": uid, "name": name, "email": email, "role": "user"}})

@app.route("/api/auth/login", methods=["POST"])
def login():
    d = request.json or {}
    email, password = d.get("email",""), d.get("password","")
    with get_db() as db:
        user = row_to_dict(db.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone())
    if not user or not bcrypt.checkpw(password.encode(), user["password_hash"].encode()):
        return jsonify({"error": "Email o contraseña incorrectos"}), 401
    token = make_token(user["id"], user["email"], user["role"])
    return jsonify({"token": token, "user": {"id": user["id"], "name": user["name"], "email": user["email"], "role": user["role"]}})

@app.route("/api/auth/me")
@auth_required
def me():
    with get_db() as db:
        user = row_to_dict(db.execute("SELECT id,name,email,phone,role,created_at FROM users WHERE id=?", (request.user["id"],)).fetchone())
    return jsonify(user)

# ─── ROUTES: Products ─────────────────────────────────────────────────────────

@app.route("/api/products")
def get_products():
    category = request.args.get("category","")
    search   = request.args.get("search","")
    featured = request.args.get("featured","")
    query, params = "SELECT * FROM products WHERE 1=1", []
    if category: query += " AND category=?"; params.append(category)
    if search:   query += " AND (name LIKE ? OR description LIKE ?)"; params += [f"%{search}%", f"%{search}%"]
    if featured == "1": query += " AND featured=1"
    query += " ORDER BY created_at DESC"
    with get_db() as db:
        return jsonify(rows_to_list(db.execute(query, params).fetchall()))

@app.route("/api/products/<int:pid>")
def get_product(pid):
    with get_db() as db:
        p = row_to_dict(db.execute("SELECT * FROM products WHERE id=?", (pid,)).fetchone())
    if not p: return jsonify({"error": "Producto no encontrado"}), 404
    return jsonify(p)

@app.route("/api/products", methods=["POST"])
@admin_required
def create_product():
    d = request.json or {}
    name, price, category = d.get("name","").strip(), d.get("price"), d.get("category","").strip()
    if not name or not price or not category:
        return jsonify({"error": "Faltan campos"}), 400
    with get_db() as db:
        cur = db.execute(
            "INSERT INTO products (name,description,price,category,image_url,stock,featured) VALUES (?,?,?,?,?,?,?)",
            (name, d.get("description",""), float(price), category, d.get("image_url"), int(d.get("stock",0)), 1 if d.get("featured") else 0)
        )
        db.commit()
    return jsonify({"id": cur.lastrowid, "message": "Producto creado"})

@app.route("/api/products/<int:pid>", methods=["PUT"])
@admin_required
def update_product(pid):
    d = request.json or {}
    with get_db() as db:
        db.execute(
            "UPDATE products SET name=?,description=?,price=?,category=?,image_url=?,stock=?,featured=? WHERE id=?",
            (d.get("name"), d.get("description"), float(d.get("price",0)), d.get("category"),
             d.get("image_url"), int(d.get("stock",0)), 1 if d.get("featured") else 0, pid)
        )
        db.commit()
    return jsonify({"message": "Producto actualizado"})

@app.route("/api/products/<int:pid>", methods=["DELETE"])
@admin_required
def delete_product(pid):
    with get_db() as db:
        db.execute("DELETE FROM products WHERE id=?", (pid,))
        db.commit()
    return jsonify({"message": "Producto eliminado"})

@app.route("/api/upload", methods=["POST"])
@admin_required
def upload_image():
    if "image" not in request.files:
        return jsonify({"error": "Sin archivo"}), 400
    file = request.files["image"]
    if not file.mimetype.startswith("image/"):
        return jsonify({"error": "Solo imágenes"}), 400
    filename = f"{int(datetime.datetime.now().timestamp()*1000)}-{secure_filename(file.filename)}"
    file.save(UPLOAD_DIR / filename)
    return jsonify({"url": f"/uploads/{filename}"})

# ─── ROUTES: Orders ───────────────────────────────────────────────────────────

def enrich_order(order_dict, db):
    items = rows_to_list(db.execute(
        "SELECT oi.*, p.name as product_name, p.image_url FROM order_items oi JOIN products p ON oi.product_id=p.id WHERE oi.order_id=?",
        (order_dict["id"],)
    ).fetchall())
    order_dict["items"] = items
    try: order_dict["shipping_info"] = json.loads(order_dict.get("shipping_info") or "{}")
    except: order_dict["shipping_info"] = {}
    return order_dict

@app.route("/api/orders", methods=["POST"])
@auth_required
def create_order():
    d = request.json or {}
    items = d.get("items", [])
    if not items: return jsonify({"error": "Sin productos"}), 400
    total = 0.0
    with get_db() as db:
        for item in items:
            p = row_to_dict(db.execute("SELECT * FROM products WHERE id=?", (item["product_id"],)).fetchone())
            if not p: return jsonify({"error": f"Producto {item['product_id']} no encontrado"}), 400
            if p["stock"] < item["quantity"]: return jsonify({"error": f"Sin stock: {p['name']}"}), 400
            total += p["price"] * item["quantity"]
        cur = db.execute(
            "INSERT INTO orders (user_id,total,shipping_info,payment_method,notes) VALUES (?,?,?,?,?)",
            (request.user["id"], total, json.dumps(d.get("shipping",{})), d.get("payment_method"), d.get("notes"))
        )
        order_id = cur.lastrowid
        for item in items:
            p = row_to_dict(db.execute("SELECT price FROM products WHERE id=?", (item["product_id"],)).fetchone())
            db.execute("INSERT INTO order_items (order_id,product_id,quantity,price) VALUES (?,?,?,?)",
                       (order_id, item["product_id"], item["quantity"], p["price"]))
            db.execute("UPDATE products SET stock=stock-? WHERE id=?", (item["quantity"], item["product_id"]))
        db.commit()
        order = enrich_order(row_to_dict(db.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()), db)
    return jsonify({"order": order, "whatsapp": WHATSAPP})

@app.route("/api/orders")
@auth_required
def get_orders():
    with get_db() as db:
        if request.user["role"] == "admin":
            orders = rows_to_list(db.execute(
                "SELECT o.*, u.name as user_name, u.email as user_email, u.phone as user_phone FROM orders o JOIN users u ON o.user_id=u.id ORDER BY o.created_at DESC"
            ).fetchall())
        else:
            orders = rows_to_list(db.execute(
                "SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC", (request.user["id"],)
            ).fetchall())
        return jsonify([enrich_order(o, db) for o in orders])

@app.route("/api/orders/<int:oid>")
@auth_required
def get_order(oid):
    with get_db() as db:
        if request.user["role"] == "admin":
            order = row_to_dict(db.execute(
                "SELECT o.*, u.name as user_name, u.email as user_email, u.phone as user_phone FROM orders o JOIN users u ON o.user_id=u.id WHERE o.id=?",
                (oid,)
            ).fetchone())
        else:
            order = row_to_dict(db.execute(
                "SELECT * FROM orders WHERE id=? AND user_id=?", (oid, request.user["id"])
            ).fetchone())
        if not order: return jsonify({"error": "Pedido no encontrado"}), 404
        return jsonify(enrich_order(order, db))

@app.route("/api/orders/<int:oid>/status", methods=["PUT"])
@admin_required
def update_order_status(oid):
    status = (request.json or {}).get("status","")
    valid = ["pending","confirmed","processing","shipped","delivered","cancelled"]
    if status not in valid: return jsonify({"error": "Estado inválido"}), 400
    with get_db() as db:
        db.execute("UPDATE orders SET status=? WHERE id=?", (status, oid))
        db.commit()
    return jsonify({"message": "Estado actualizado"})

# ─── ROUTES: Users ────────────────────────────────────────────────────────────

@app.route("/api/users")
@admin_required
def get_users():
    with get_db() as db:
        return jsonify(rows_to_list(db.execute(
            "SELECT id,name,email,phone,role,created_at FROM users ORDER BY created_at DESC"
        ).fetchall()))

@app.route("/api/users/<int:uid>/role", methods=["PUT"])
@admin_required
def update_user_role(uid):
    role = (request.json or {}).get("role","")
    if role not in ["user","admin"]: return jsonify({"error": "Rol inválido"}), 400
    with get_db() as db:
        db.execute("UPDATE users SET role=? WHERE id=?", (role, uid))
        db.commit()
    return jsonify({"message": "Rol actualizado"})

# ─── ROUTES: Support ──────────────────────────────────────────────────────────

@app.route("/api/support", methods=["POST"])
@auth_required
def create_ticket():
    d = request.json or {}
    msg = d.get("message","").strip()
    if not msg: return jsonify({"error": "Sin mensaje"}), 400
    with get_db() as db:
        cur = db.execute("INSERT INTO support_messages (user_id,subject,message) VALUES (?,?,?)",
                         (request.user["id"], d.get("subject","Consulta"), msg))
        db.commit()
    return jsonify({"id": cur.lastrowid})

@app.route("/api/support")
@auth_required
def get_tickets():
    with get_db() as db:
        if request.user["role"] == "admin":
            msgs = rows_to_list(db.execute(
                "SELECT sm.*, u.name as user_name, u.email as user_email, u.phone as user_phone FROM support_messages sm JOIN users u ON sm.user_id=u.id ORDER BY sm.created_at DESC"
            ).fetchall())
        else:
            msgs = rows_to_list(db.execute(
                "SELECT * FROM support_messages WHERE user_id=? ORDER BY created_at DESC", (request.user["id"],)
            ).fetchall())
    return jsonify(msgs)

@app.route("/api/support/<int:tid>/respond", methods=["PUT"])
@admin_required
def respond_ticket(tid):
    response = (request.json or {}).get("response","").strip()
    if not response: return jsonify({"error": "Sin respuesta"}), 400
    with get_db() as db:
        db.execute(
            "UPDATE support_messages SET admin_response=?, responded_at=datetime('now'), status='answered' WHERE id=?",
            (response, tid)
        )
        db.commit()
    return jsonify({"message": "Respuesta enviada"})

# ─── ROUTES: Admin stats ──────────────────────────────────────────────────────

@app.route("/api/admin/stats")
@admin_required
def admin_stats():
    with get_db() as db:
        q = lambda sql: db.execute(sql).fetchone()[0]
        return jsonify({
            "users":      q("SELECT COUNT(*) FROM users WHERE role='user'"),
            "orders":     q("SELECT COUNT(*) FROM orders"),
            "revenue":    q("SELECT COALESCE(SUM(total),0) FROM orders WHERE status!='cancelled'"),
            "pending":    q("SELECT COUNT(*) FROM orders WHERE status='pending'"),
            "products":   q("SELECT COUNT(*) FROM products"),
            "lowStock":   q("SELECT COUNT(*) FROM products WHERE stock<5"),
            "openTickets":q("SELECT COUNT(*) FROM support_messages WHERE status='open'"),
        })

# ─── STATIC FILES ─────────────────────────────────────────────────────────────

@app.route("/uploads/<path:filename>")
def uploaded_file(filename):
    return send_from_directory(str(UPLOAD_DIR), filename)

@app.route("/admin", defaults={"path": ""})
@app.route("/admin/<path:path>")
def admin_panel(path):
    return send_file(str(PUBLIC_DIR / "admin.html"))

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_frontend(path):
    file_path = PUBLIC_DIR / path
    if path and file_path.exists() and file_path.is_file():
        return send_from_directory(str(PUBLIC_DIR), path)
    return send_file(str(PUBLIC_DIR / "index.html"))

# ─── MAIN ─────────────────────────────────────────────────────────────────────
# init_db() runs at import time so gunicorn picks it up too
init_db()

if __name__ == "__main__":
    print(f"\n The Black Zafiro corriendo en http://localhost:{PORT}")
    print(f"   Admin:  http://localhost:{PORT}/admin")
    print(f"   WhatsApp: {WHATSAPP}")
    print(f"\n   admin@blackzafiro.com / Admin2024!\n")
    app.run(host="0.0.0.0", port=PORT, debug=False)
