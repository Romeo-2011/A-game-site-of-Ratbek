-- ============================================================
-- Moneta Arcade - database
-- Three tables: products, users, orders
-- To build shop.db, open this file in DB Browser for SQLite and import it as a new database named shop.db.
-- ============================================================

DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS products;

-- ----- 1. products: the eight games that the shop sells -----
CREATE TABLE products (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    price       INTEGER NOT NULL,   -- price in moneta (play money)
    genre       TEXT NOT NULL,      -- our own extra column
    description TEXT NOT NULL
);

-- ----- 2. users: one row for each account -----
CREATE TABLE users (
    id       INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,         -- sha256 hash, never the real password
    moneta   INTEGER NOT NULL DEFAULT 500,
    role     TEXT NOT NULL DEFAULT 'user'   -- the kind of account
);

-- ----- 3. orders: one row for each game that a user buys -----
CREATE TABLE orders (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity   INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL        -- date and time of the purchase
);

-- ----- Our eight games -----
INSERT INTO products (id, name, price, genre, description) VALUES
(1, 'Snake Classic',          120, 'Arcade',   'Steer a hungry snake around the screen. Eat golden coins to grow longer, but do not bite your own tail!'),
(2, '2048',                   100, 'Puzzle',   'Slide the tiles and join equal numbers. Can you build the 2048 tile before the board fills up?'),
(3, 'Memory Match',            80, 'Brain',    'Turn over two cards at a time and find all eight pairs. Fewer moves means a better score!'),
(4, 'Brick Breaker',          150, 'Arcade',   'Bounce the ball with your paddle and smash every brick on the wall. You have three lives.'),
(5, 'Tic-Tac-Toe vs Computer', 60, 'Strategy', 'You are X and the computer is O. Put three X''s in a row before the computer blocks you.'),
(6, 'Space Dodger',           140, 'Action',   'Fly your rocket through a storm of falling rocks. Dodge as long as you can to get a high score.'),
(7, 'Elemental Alchemy Lab',  160, 'Sandbox',  'Paint sand, water, lava, fire and acid in a physics sandbox. Watch the elements freeze, burn, grow and explode!'),
(8, 'Pixel Boss Rush',        180, 'Action',   'Choose a hero class and fight ten pixel bosses. Play alone with AI allies or invite friends to a co-op room.');

-- ----- The shop owner account (for the price panel) -----
-- username: dev   password: moneta123   (stored as a sha256 hash)
INSERT INTO users (id, username, password, moneta, role) VALUES
(1, 'dev', 'b113a163f8d2a389f0cb73d660af484e08133ba28f0504733e96f1b69066e9ea', 9999, 'dev');

-- ----- One example order, so the orders table is not empty -----
INSERT INTO orders (id, user_id, product_id, quantity, created_at) VALUES
(1, 1, 1, 1, '2026-12-16 09:00:00');
