"""
Moneta Arcade - shop server.

Uses only the Python standard library (http.server + sqlite3), so it runs with:
    python server.py
Then open http://localhost:8000 in a web browser.
"""

import hashlib
import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "shop.db")
START_MONETA = 500                      # play money that every new player gets
PORT = int(os.environ.get("PORT", "8000"))

# Only these file types can be sent to the browser (this also hides shop.db and server.py).
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}


def hash_password(password):
    """Simple one-way hash. The database never stores the real password."""
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def to_int(value):
    """Turn a value from JSON into a whole number, or None if it is not a number."""
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def connect():
    """Open a connection to shop.db."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row          # rows work like small dictionaries
    conn.execute("PRAGMA foreign_keys = ON")  # turn on the links between tables
    return conn


def user_json(conn, user_id):
    """Return the public data of one user (never the password)."""
    row = conn.execute("SELECT id, username, moneta, role FROM users WHERE id = ?", (user_id,)).fetchone()
    if row is None:
        return None
    if row["role"] == "dev":
        # The shop owner can play every game without buying it.
        owned = [r["id"] for r in conn.execute("SELECT id FROM products ORDER BY id")]
    else:
        owned = [r["product_id"] for r in conn.execute(
            "SELECT DISTINCT product_id FROM orders WHERE user_id = ?", (user_id,))]
    return {
        "id": row["id"],
        "username": row["username"],
        "moneta": row["moneta"],
        "role": row["role"],
        "owned": owned,
    }


class ShopHandler(BaseHTTPRequestHandler):
    """Handles every request: API calls and normal web pages."""

    # ---------- small helpers ----------

    def send_json(self, status, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = to_int(self.headers.get("Content-Length")) or 0
        try:
            return json.loads(self.rfile.read(length) or b"{}")
        except ValueError:
            return {}

    def get_user(self, conn):
        """Find the logged-in user. The page sends the user id in the X-User-Id header."""
        raw = self.headers.get("X-User-Id", "")
        if not raw.isdigit():
            return None
        return conn.execute("SELECT * FROM users WHERE id = ?", (int(raw),)).fetchone()

    def log_message(self, fmt, *args):
        print("  " + (fmt % args))

    # ---------- GET: products, my account, web pages ----------

    def do_GET(self):
        path = urlparse(self.path).path

        if path == "/api/products":
            with closing(connect()) as conn:
                rows = conn.execute("SELECT id, name, price, genre, description FROM products ORDER BY id").fetchall()
            return self.send_json(200, [dict(r) for r in rows])

        if path == "/api/me":
            with closing(connect()) as conn:
                user = self.get_user(conn)
                if user is None:
                    return self.send_json(401, {"error": "Please log in again."})
                return self.send_json(200, user_json(conn, user["id"]))

        if path == "/api/owner":
            with closing(connect()) as conn:
                user = self.get_user(conn)
                if user is None or user["role"] != "dev":
                    return self.send_json(403, {"error": "Only the shop owner can see players."})
                users = [dict(r) for r in conn.execute(
                    "SELECT u.id, u.username, u.moneta, u.role, COUNT(o.id) AS games_bought "
                    "FROM users u LEFT JOIN orders o ON o.user_id = u.id "
                    "GROUP BY u.id ORDER BY u.id")]
                orders = [dict(r) for r in conn.execute(
                    "SELECT o.id, o.user_id, u.username, o.product_id, p.name AS product_name, "
                    "o.quantity, o.created_at FROM orders o "
                    "JOIN users u ON u.id = o.user_id "
                    "JOIN products p ON p.id = o.product_id "
                    "ORDER BY o.id DESC")]
            return self.send_json(200, {"users": users, "orders": orders})

        if path.startswith("/api/"):
            return self.send_json(404, {"error": "Unknown API address."})

        return self.serve_file(path)

    # ---------- POST: register, login, buy, change price ----------

    def do_POST(self):
        path = urlparse(self.path).path
        data = self.read_json()

        if path == "/api/register":
            return self.register(data)
        if path == "/api/login":
            return self.login(data)
        if path == "/api/buy":
            return self.buy(data)
        if path == "/api/price":
            return self.set_price(data)
        return self.send_json(404, {"error": "Unknown API address."})

    def register(self, data):
        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))

        if not (3 <= len(username) <= 20) or not all(ch.isalnum() or ch == "_" for ch in username):
            return self.send_json(400, {"error": "Username needs 3-20 letters, numbers or _ ."})
        if len(password) < 4:
            return self.send_json(400, {"error": "Password needs at least 4 characters."})

        with closing(connect()) as conn:
            taken = conn.execute("SELECT id FROM users WHERE lower(username) = lower(?)", (username,)).fetchone()
            if taken:
                return self.send_json(409, {"error": "This username is already taken."})
            cur = conn.execute(
                "INSERT INTO users (username, password, moneta, role) VALUES (?, ?, ?, 'user')",
                (username, hash_password(password), START_MONETA),
            )
            conn.commit()
            return self.send_json(201, user_json(conn, cur.lastrowid))

    def login(self, data):
        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))

        with closing(connect()) as conn:
            row = conn.execute("SELECT * FROM users WHERE lower(username) = lower(?)", (username,)).fetchone()
            if row is None or row["password"] != hash_password(password):
                return self.send_json(401, {"error": "Wrong username or password."})
            return self.send_json(200, user_json(conn, row["id"]))

    def buy(self, data):
        with closing(connect()) as conn:
            user = self.get_user(conn)
            if user is None:
                return self.send_json(401, {"error": "Please log in first."})

            product_id = to_int(data.get("product_id"))
            product = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
            if product is None:
                return self.send_json(404, {"error": "This game does not exist."})
            if user["role"] == "dev":
                return self.send_json(400, {"error": "The shop owner already owns every game."})

            already = conn.execute(
                "SELECT id FROM orders WHERE user_id = ? AND product_id = ?",
                (user["id"], product["id"]),
            ).fetchone()
            if already:
                return self.send_json(400, {"error": "You already own this game."})
            if user["moneta"] < product["price"]:
                return self.send_json(400, {"error": "You do not have enough moneta for this game."})

            # Pay for the game and save the order.
            conn.execute("UPDATE users SET moneta = moneta - ? WHERE id = ?", (product["price"], user["id"]))
            conn.execute(
                "INSERT INTO orders (user_id, product_id, quantity, created_at) VALUES (?, ?, 1, ?)",
                (user["id"], product["id"], datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
            )
            conn.commit()
            return self.send_json(200, user_json(conn, user["id"]))

    def set_price(self, data):
        with closing(connect()) as conn:
            user = self.get_user(conn)
            if user is None or user["role"] != "dev":
                return self.send_json(403, {"error": "Only the shop owner can change prices."})

            product_id = to_int(data.get("product_id"))
            price = to_int(data.get("price"))
            if price is None or price < 0 or price > 100000:
                return self.send_json(400, {"error": "Price must be a whole number from 0 to 100000."})

            cur = conn.execute("UPDATE products SET price = ? WHERE id = ?", (price, product_id))
            if cur.rowcount == 0:
                return self.send_json(404, {"error": "This game does not exist."})
            conn.commit()

            row = conn.execute("SELECT id, name, price, genre, description FROM products WHERE id = ?",
                               (product_id,)).fetchone()
            return self.send_json(200, dict(row))

    # ---------- normal web files (index.html, css, js, images) ----------

    def serve_file(self, path):
        if path == "/":
            path = "/index.html"
        file_path = os.path.normpath(os.path.join(BASE_DIR, path.lstrip("/")))
        inside = file_path.startswith(BASE_DIR + os.sep)
        ext = os.path.splitext(file_path)[1].lower()
        if not inside or ext not in CONTENT_TYPES or not os.path.isfile(file_path):
            return self.send_json(404, {"error": "File not found."})

        with open(file_path, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", CONTENT_TYPES[ext])
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


def main():
    if not os.path.exists(DB_PATH):
        print("shop.db is missing. Build it first from database.sql (see README.md).")
        return
    server = ThreadingHTTPServer(("0.0.0.0", PORT), ShopHandler)
    print("Moneta Arcade is open at http://localhost:%d" % PORT)
    print("Press Ctrl+C to stop the server.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped. Bye!")


if __name__ == "__main__":
    main()
