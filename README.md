# Moneta Arcade - My Online Shop

**Student code:** __________
**My shop sells:** browser mini-games.

Moneta Arcade is my online games shop. A player registers, gets **500 moneta** for free, and buys games with moneta. Every game is a real mini-game and you can play it right in the browser. Moneta is play money, not real money.

**Extra feature (bonus):** the 6 playable games (`js/games.js`) and the developer panel (`js/devpanel.js`). When the developer logs in, a red **★ DEVELOPER** badge and a price panel appear on the shop page. The developer can lower or raise any price, and can play every game without buying it.

## Developer login

| Username | Password |
|----------|----------|
| `dev` | `moneta123` |

This account is already in `shop.db` (created by `database.sql`). Its password is stored as a sha256 hash, like every other password.

## How to run the shop

1. Install Python 3 (any normal version). Nothing else is needed: the server uses only the standard library.
2. Open a terminal in the project folder (the folder with `server.py`).
3. Run:

   ```
   python server.py
   ```

   (On some computers the command is `python3 server.py`.)
4. Open **http://localhost:8000** in a web browser.
5. To stop the server, press **Ctrl + C** in the terminal.

`shop.db` is already in the project. If it is ever missing, you can make it again from `database.sql` with the free program **DB Browser for SQLite**: create a new database, save it as `shop.db` in the project folder, then choose **File -> Import -> Database from SQL file** and open `database.sql`.

---

## 1. My files

| File | Part | What it does |
|------|------|--------------|
| `index.html` | Frontend | The main shop page: login box, user bar with moneta balance, game cards with Buy / Play buttons, the game box (cabinet) for playing, and the small script that shows everything. |
| `css/style.css` | Frontend | My own arcade style: paper background with dots, thick ink borders, hard shadows, orange / yellow / teal colours. No template was used. |
| `js/shop-api.js` | Frontend | One small helper that talks to the backend with `fetch()`. It has functions for products, register, login, me, buy and setPrice, and it keeps the logged-in user in `localStorage`. |
| `register.html` | Frontend | The sign-up page. The new player types a username and a password twice. After a correct registration the page logs the player in and goes to `index.html`. |
| `server.py` | Backend | Python server (`http.server` + `sqlite3`). It sends the web files and answers the API: `GET /api/products`, `GET /api/me`, `POST /api/register`, `POST /api/login`, `POST /api/buy`, `POST /api/price`. It hashes passwords with `hashlib.sha256` and checks all the rules. |
| `database.sql` | Database | The SQL file that creates the 3 tables (`products`, `users`, `orders`) and inserts my 6 games, the developer account and one example order. |
| `shop.db` | Database | The real SQLite database, generated from `database.sql`. The server reads the products, users and orders from this file. |

Two more files belong to the bonus feature and are loaded by `index.html`:

| File | Part | What it does |
|------|------|--------------|
| `js/games.js` | Frontend (bonus) | The 6 playable mini-games: Snake Classic, 2048, Memory Match, Brick Breaker, Tic-Tac-Toe vs Computer, Space Dodger. They all draw on one 480 x 480 canvas. |
| `js/devpanel.js` | Frontend (bonus) | Builds the developer price panel. It only shows for a user with the role `dev`, and `server.py` checks the role again on the server. |

---

## 2. Diagram

![Moneta Arcade diagram](images/diagram.png)

**My diagram in words:** The frontend files (`index.html`, `register.html`, `js/shop-api.js`) send a request to the backend (`server.py`) with `fetch()`. The backend asks the database (`shop.db`, made from `database.sql`) with an SQL query, gets the rows back, and sends a JSON response to the frontend, which shows it to the user.

---

## 3. Database

![Moneta Arcade database](images/database.png)

**Question 1: What does each table store?**

- `products` stores the 6 games of my shop: `name`, `price` in moneta, `genre` (my own extra column) and `description`.
- `users` stores one row for each account: `username`, `password` (saved as a sha256 hash, never the real password), `moneta` (the balance) and `role` (`user` or `dev`).
- `orders` stores one row for each purchase: which user bought which game (`user_id`, `product_id`), how many (`quantity`), and the date and time (`created_at`).

**Question 2: What is a primary key? Give an example from our tables.**

A primary key is the column that gives every row its own number. No two rows can have the same primary key, and it can never be empty. In my `products` table, `id = 1` is Snake Classic, `id = 2` is 2048, and `id = 5` is Tic-Tac-Toe vs Computer. In my `users` table, `id = 1` is the developer account. Because of the primary key, the shop can find one exact row, for example `SELECT * FROM products WHERE id = 3` gives only Memory Match.

**Question 3: How does `orders` connect `users` and `products`?**

`orders` has two foreign keys. `orders.user_id` points to `users.id`, and `orders.product_id` points to `products.id`. One row in `orders` means: "this user bought this product". That is how the shop knows which games a player owns: it takes all `product_id` rows from `orders` where `user_id` is the player's id. When Romeo buys Memory Match, the shop adds one order with Romeo's `user_id` and the `product_id` of Memory Match.

---

## 4. SQL queries

These 4 queries work on my `shop.db`. To run them, open `shop.db` in **DB Browser for SQLite** (or use `sqlite3 shop.db` in a terminal), go to the **Execute SQL** tab, paste a query and press **Run**.

**Query 1: Products cheaper than a chosen number (here: cheaper than 100 moneta)**

```sql
SELECT name, price FROM products WHERE price < 100;
```

Result: Memory Match (80) and Tic-Tac-Toe vs Computer (60). Change `100` to any other number to get a different list.

**Query 2: Products from cheap to expensive**

```sql
SELECT name, price FROM products ORDER BY price ASC;
```

Result: Tic-Tac-Toe vs Computer (60), Memory Match (80), 2048 (100), Snake Classic (120), Space Dodger (140), Brick Breaker (150).

**Query 3: Add a new user**

```sql
INSERT INTO users (username, password, moneta, role)
VALUES ('maria', '626e3c805e77eeb472c42c6be607be2af7ac5c08fd7050f278e0330fe81abf57', 500, 'user');
```

This adds the user `maria` with 500 moneta. The password in the row is the sha256 hash of `maria123`. `server.py` makes the same hash with `hashlib.sha256`, so Maria can log in with her normal password.

**Query 4: All orders of user 1**

```sql
SELECT orders.id, users.username, products.name, orders.quantity, orders.created_at
FROM orders
JOIN users ON users.id = orders.user_id
JOIN products ON products.id = orders.product_id
WHERE orders.user_id = 1;
```

Result: order 1, `dev`, Snake Classic, quantity 1, 2026-12-16 09:00:00 (my example order). A new player who registers through the page gets `id = 2`, so change `1` to `2` to see that player's orders.

---

## 5. In my words

**1. What does the frontend do?**

The frontend is the part that the user sees and clicks: `index.html`, `register.html` and `css/style.css`. `js/shop-api.js` sends requests to the server with `fetch()`. The frontend shows the game cards, the login box, the moneta balance and the Buy / Play buttons. When the user clicks "Buy", the frontend sends a request to the backend and shows the answer in a small message. The frontend does not keep the shop data itself: the games, prices and balances always come from the server.

**2. What does the backend do?**

The backend is `server.py`. It listens for requests, checks the rules and talks to the database. For example, when a user registers, it checks the username and password and saves the hashed password in `users`. When a user buys a game, it checks that the game is not owned yet and that the user has enough moneta, then it takes the moneta and saves an order. It also checks that only the developer can change prices. After that it sends a JSON answer back to the frontend.

**3. Why does the shop need a database?**

The shop must remember things after the browser is closed: which games exist, their prices, which users exist, how much moneta they have and which games they bought. If the data were only inside the page, it would disappear after a refresh. The database keeps the data in tables on the server, so every player sees the same shop, and the developer's new prices are saved for everybody.

**4. What are the steps when a user clicks "Register"?**

1. The user fills in the form on `register.html` and clicks the button.
2. The page checks that the two passwords are the same.
3. `js/shop-api.js` sends a POST request to `/api/register` with the username and password.
4. `server.py` checks the username and the password. Then it hashes the password with `hashlib.sha256` and inserts a new row into `users` with 500 moneta and role `user`.
5. The server sends the new user back as JSON.
6. The page saves the user in `localStorage` and goes to `index.html`.
7. `index.html` shows the username, the 500 moneta and the "Buy" buttons for the games the user does not own yet.

**5. What was the most difficult part, and how did you solve it?**

The most difficult part was the game box, because all 6 games use the same canvas and some games use timers. For example, Memory Match turns two cards back after a short time, and the computer in Tic-Tac-Toe thinks for a moment before it plays. At first, when I closed a game, its timer or animation still ran in the background and changed the screen or the score of the next game. I solved it by keeping one `running` object for the open game. Closing a game sets `stopped = true`, stops the animation frame and clears all its timers. The timers are created only with `api.later()`, which checks the `stopped` flag before it runs. Restart and opening another game call the same stop function first, so every game starts clean.
