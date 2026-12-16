// js/games.js
// The six playable mini-games of Moneta Arcade.
// Every game draws on the same 480 x 480 canvas inside the game cabinet.

const GAME_W = 480;
const GAME_H = 480;
const INK = '#1d2b4f';
const NAVY = '#14213d';
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

let running = null;   // state of the game that is open now (null when the cabinet is closed)
let currentKey = null; // which game is in the cabinet

// Draw a rectangle with rounded corners.
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ============================================================
// The games. Each game has a title, a how-to text and a start(api).
// The api gives the game: ctx (canvas), keys, setScore, setStatus,
// onKey, onClick, onMove, later (timer) and loop (animation).
// ============================================================

const GAMES = {

  // ---------- 1. SNAKE ----------
  snake: {
    title: '🐍 Snake Classic',
    howto: 'Use the arrow keys (or W A S D) to eat golden coins. Do not hit the wall or your own tail!',
    start(api) {
      const ctx = api.ctx;
      const CELL = 24, COLS = 20, ROWS = 20;
      let snake = [{ x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }];
      let dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 };
      let food = randomFood();
      let score = 0, wait = 0, speed = 140, over = false;

      api.setScore('Score: 0');
      api.setStatus('Eat the coins!');

      function randomFood() {
        while (true) {
          const f = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
          if (!snake.some((s) => s.x === f.x && s.y === f.y)) return f;
        }
      }

      api.onKey((e) => {
        if (over) return;
        const move = {
          arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
          arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
          arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
          arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
        }[e.key.toLowerCase()];
        if (!move) return;
        if (move.x === -dir.x && move.y === -dir.y) return; // no turning back into yourself
        nextDir = move;
      });

      api.loop((dt) => {
        if (over) return;
        wait += dt;
        if (wait < speed) return;
        wait = 0;
        dir = nextDir;

        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
        const hitWall = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS;
        const hitSelf = snake.some((s) => s.x === head.x && s.y === head.y);
        if (hitWall || hitSelf) {
          over = true;
          api.setStatus('Game over! Score: ' + score + '. Press Restart.');
          draw();
          return;
        }

        snake.unshift(head);
        if (head.x === food.x && head.y === food.y) {
          score += 10;
          api.setScore('Score: ' + score);
          food = randomFood();
          if (speed > 70) speed -= 5;
        } else {
          snake.pop();
        }
        draw();
      });

      function draw() {
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, GAME_W, GAME_H);

        // faint grid
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        for (let i = 1; i < COLS; i++) {
          ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, GAME_H); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(GAME_W, i * CELL); ctx.stroke();
        }

        // the coin (food)
        const fx = food.x * CELL + CELL / 2, fy = food.y * CELL + CELL / 2;
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(fx, fy, CELL / 2 - 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c95400';
        ctx.beginPath(); ctx.arc(fx, fy, CELL / 6, 0, Math.PI * 2); ctx.fill();

        // the snake
        snake.forEach((s, i) => {
          ctx.fillStyle = i === 0 ? '#ffd23f' : '#7ae582';
          roundRect(ctx, s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, 7);
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2;
          ctx.stroke();
          if (i === 0) {
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(s.x * CELL + 9, s.y * CELL + 10, 2.2, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(s.x * CELL + 16, s.y * CELL + 10, 2.2, 0, Math.PI * 2); ctx.fill();
          }
        });
      }
    },
  },

  // ---------- 2. 2048 ----------
  '2048': {
    title: '🔢 2048',
    howto: 'Use the arrow keys to slide the tiles. Two equal tiles join into one bigger tile. Try to reach 2048!',
    start(api) {
      const ctx = api.ctx;
      const SIZE = 4, PAD = 12;
      const CELL = (GAME_W - PAD * (SIZE + 1)) / SIZE;
      const COLORS = {
        2: '#fff3d6', 4: '#ffe0a3', 8: '#ffb347', 16: '#ff8c42', 32: '#ff6b35', 64: '#e63946',
        128: '#ffd23f', 256: '#ffd23f', 512: '#ffd23f', 1024: '#ffd23f', 2048: '#1fa79a',
      };
      let grid, score, over, reached, won;

      reset();

      api.onKey((e) => {
        const dir = {
          arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
          arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
        }[e.key.toLowerCase()];
        if (dir) move(dir);
      });

      function empty() {
        return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
      }

      function reset() {
        grid = empty();
        score = 0; over = false; won = false;
        addTile(); addTile();
        api.setScore('Score: 0');
        api.setStatus('Join the numbers. Reach 2048!');
        draw();
      }

      function addTile() {
        const free = [];
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] === 0) free.push([r, c]);
        if (!free.length) return;
        const [r, c] = free[Math.floor(Math.random() * free.length)];
        grid[r][c] = Math.random() < 0.9 ? 2 : 4;
      }

      // Slide one line to the left and join equal numbers.
      function slideLine(line) {
        const nums = line.filter((v) => v !== 0);
        const out = [];
        let gained = 0;
        for (let i = 0; i < nums.length; i++) {
          if (nums[i] === nums[i + 1]) {
            out.push(nums[i] * 2);
            gained += nums[i] * 2;
            i++; // skip the partner tile
          } else {
            out.push(nums[i]);
          }
        }
        while (out.length < SIZE) out.push(0);
        return { line: out, gained: gained };
      }

      function move(dir) {
        if (over) return;
        const before = JSON.stringify(grid);
        let gained = 0;

        for (let i = 0; i < SIZE; i++) {
          let line;
          if (dir === 'left') line = grid[i].slice();
          if (dir === 'right') line = grid[i].slice().reverse();
          if (dir === 'up') line = grid.map((row) => row[i]);
          if (dir === 'down') line = grid.map((row) => row[i]).reverse();

          const result = slideLine(line);
          gained += result.gained;
          const fixed = (dir === 'right' || dir === 'down') ? result.line.slice().reverse() : result.line;

          if (dir === 'left' || dir === 'right') grid[i] = fixed;
          else for (let r = 0; r < SIZE; r++) grid[r][i] = fixed[r];
        }

        if (JSON.stringify(grid) === before) return; // nothing moved, no new tile

        score += gained;
        api.setScore('Score: ' + score);
        addTile();

        if (!won && grid.flat().includes(2048)) {
          won = true;
          api.setStatus('You made 2048! Keep going for a bigger score.');
        }
        if (!canMove()) {
          over = true;
          api.setStatus('No moves left. Game over! Press Restart.');
        }
        draw();
      }

      function canMove() {
        if (grid.flat().includes(0)) return true;
        for (let r = 0; r < SIZE; r++) {
          for (let c = 0; c < SIZE; c++) {
            if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
            if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
          }
        }
        return false;
      }

      function draw() {
        ctx.fillStyle = '#a88b63';
        ctx.fillRect(0, 0, GAME_W, GAME_H);

        for (let r = 0; r < SIZE; r++) {
          for (let c = 0; c < SIZE; c++) {
            const x = PAD + c * (CELL + PAD);
            const y = PAD + r * (CELL + PAD);
            const value = grid[r][c];

            ctx.fillStyle = value ? (COLORS[value] || '#1fa79a') : '#d9c7a3';
            roundRect(ctx, x, y, CELL, CELL, 12);
            ctx.fill();

            if (value) {
              const dark = value <= 8 || (value >= 128 && value <= 1024);
              const digits = String(value).length;
              ctx.fillStyle = dark ? INK : '#ffffff';
              ctx.font = '900 ' + (digits <= 2 ? 44 : digits === 3 ? 36 : 30) + 'px "Trebuchet MS", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(value), x + CELL / 2, y + CELL / 2 + 3);
            }
          }
        }
      }
    },
  },

  // ---------- 3. MEMORY MATCH ----------
  memory: {
    title: '🃏 Memory Match',
    howto: 'Click two cards to turn them over. Find all 8 pairs. Every two cards you turn counts as one move, so fewer moves is better.',
    start(api) {
      const ctx = api.ctx;
      const SYMBOLS = ['🍒', '👾', '🚀', '⭐', '🎲', '🍄', '🔔', '💎'];
      const SIZE = 4, PAD = 14;
      const CELL = (GAME_W - PAD * (SIZE + 1)) / SIZE;
      let cards, first, lock, moves, pairs;

      reset();

      api.onClick((x, y) => {
        if (lock) return;
        const c = Math.floor((x - PAD) / (CELL + PAD));
        const r = Math.floor((y - PAD) / (CELL + PAD));
        if (c < 0 || r < 0 || c >= SIZE || r >= SIZE) return;

        const index = r * SIZE + c;
        const card = cards[index];
        if (card.open || card.done) return;

        card.open = true;

        if (first === null) {
          first = index;
        } else {
          moves++;
          api.setScore('Moves: ' + moves);
          if (cards[first].sym === card.sym) {
            // a pair!
            cards[first].done = true;
            card.done = true;
            first = null;
            pairs++;
            if (pairs === SYMBOLS.length) {
              if (window.GameScores) GameScores.finish('memory', moves);
              api.setStatus('All pairs found in ' + moves + ' moves! Press Restart to play again.');
            }
          } else {
            // not a pair: turn both cards back after a short wait
            lock = true;
            const a = first, b = index;
            api.later(() => {
              cards[a].open = false;
              cards[b].open = false;
              first = null;
              lock = false;
              draw();
            }, 750);
          }
        }
        draw();
      });

      function reset() {
        cards = SYMBOLS.concat(SYMBOLS).map((sym) => ({ sym: sym, open: false, done: false }));
        // shuffle the cards
        for (let i = cards.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const temp = cards[i]; cards[i] = cards[j]; cards[j] = temp;
        }
        first = null; lock = false; moves = 0; pairs = 0;
        api.setScore('Moves: 0');
        api.setStatus('Find all 8 pairs.');
        draw();
      }

      function draw() {
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, GAME_W, GAME_H);

        cards.forEach((card, i) => {
          const x = PAD + (i % SIZE) * (CELL + PAD);
          const y = PAD + Math.floor(i / SIZE) * (CELL + PAD);

          if (card.open || card.done) {
            ctx.fillStyle = card.done ? '#c9f2c7' : '#fffaf0';
            roundRect(ctx, x, y, CELL, CELL, 14);
            ctx.fill();
            ctx.strokeStyle = INK;
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.font = '50px ' + EMOJI_FONT;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(card.sym, x + CELL / 2, y + CELL / 2 + 4);
          } else {
            ctx.fillStyle = '#ff7a1a';
            roundRect(ctx, x, y, CELL, CELL, 14);
            ctx.fill();
            ctx.strokeStyle = INK;
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.fillStyle = '#ffd23f';
            ctx.font = '900 46px "Trebuchet MS", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('?', x + CELL / 2, y + CELL / 2 + 2);
          }
        });
      }
    },
  },

  // ---------- 4. BRICK BREAKER ----------
  bricks: {
    title: '🧱 Brick Breaker',
    howto: 'Move the paddle with the left and right arrow keys (or with the mouse). Break every brick. You have 3 lives.',
    start(api) {
      const ctx = api.ctx;
      const COLS = 8, ROWS = 5, BRICK_W = 52, BRICK_H = 20, GAP = 4;
      const LEFT = (GAME_W - (COLS * (BRICK_W + GAP) - GAP)) / 2;
      const TOP = 46;
      const ROW_COLORS = ['#ff6b6b', '#ff9f43', '#ffd23f', '#7ae582', '#3fc1c9'];
      let paddle, ball, bricks, score, lives, over, mouseX;

      reset();

      api.onMove((x) => { mouseX = x; });

      function reset() {
        paddle = { x: 190, y: 438, w: 100, h: 14, speed: 420 };
        ball = { x: 240, y: 410, r: 8, vx: 170, vy: -220 };
        bricks = [];
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            bricks.push({ x: LEFT + c * (BRICK_W + GAP), y: TOP + r * (BRICK_H + GAP), alive: true, row: r });
          }
        }
        score = 0; lives = 3; over = false; mouseX = null;
        api.setScore('Score: 0');
        api.setStatus('3 lives');
        draw();
      }

      api.loop((dt) => {
        if (over) return;
        const sec = dt / 1000;

        // paddle: keyboard or mouse
        if (api.keys.ArrowLeft || api.keys.a) paddle.x -= paddle.speed * sec;
        if (api.keys.ArrowRight || api.keys.d) paddle.x += paddle.speed * sec;
        if (mouseX !== null) paddle.x = mouseX - paddle.w / 2;
        paddle.x = Math.max(0, Math.min(GAME_W - paddle.w, paddle.x));

        // ball moves
        ball.x += ball.vx * sec;
        ball.y += ball.vy * sec;

        if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
        if (ball.x > GAME_W - ball.r) { ball.x = GAME_W - ball.r; ball.vx = -Math.abs(ball.vx); }
        if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }

        // ball hits the paddle
        if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y - ball.r <= paddle.y + paddle.h &&
            ball.x >= paddle.x - ball.r && ball.x <= paddle.x + paddle.w + ball.r) {
          ball.y = paddle.y - ball.r;
          const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2); // -1 (left) to 1 (right)
          const speed = Math.min(430, Math.hypot(ball.vx, ball.vy) + 8);
          ball.vx = Math.sin(hit) * speed;
          ball.vy = -Math.cos(hit) * speed;
          if (Math.abs(ball.vy) < 80) ball.vy = -80; // never too flat
        }

        // ball hits a brick
        for (const b of bricks) {
          if (!b.alive) continue;
          if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + BRICK_W &&
              ball.y + ball.r > b.y && ball.y - ball.r < b.y + BRICK_H) {
            b.alive = false;
            score += 10;
            api.setScore('Score: ' + score);
            const overlapX = Math.min(ball.x + ball.r - b.x, b.x + BRICK_W - (ball.x - ball.r));
            const overlapY = Math.min(ball.y + ball.r - b.y, b.y + BRICK_H - (ball.y - ball.r));
            if (overlapX < overlapY) ball.vx *= -1; else ball.vy *= -1;
            break;
          }
        }

        if (bricks.every((b) => !b.alive)) {
          over = true;
          api.setStatus('You broke every brick! You win. Press Restart.');
        }

        // ball falls under the paddle
        if (ball.y - ball.r > GAME_H) {
          lives--;
          if (lives <= 0) {
            over = true;
            api.setStatus('Game over! Score: ' + score + '. Press Restart.');
          } else {
            ball.x = paddle.x + paddle.w / 2;
            ball.y = paddle.y - 20;
            ball.vx = 170 * (Math.random() < 0.5 ? 1 : -1);
            ball.vy = -220;
            api.setStatus(lives + ' lives left');
          }
        }

        draw();
      });

      function draw() {
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, GAME_W, GAME_H);

        // bricks
        bricks.forEach((b) => {
          if (!b.alive) return;
          ctx.fillStyle = ROW_COLORS[b.row];
          roundRect(ctx, b.x, b.y, BRICK_W, BRICK_H, 5);
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2;
          ctx.stroke();
        });

        // paddle
        ctx.fillStyle = '#ffd23f';
        roundRect(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 7);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.stroke();

        // ball
        ctx.fillStyle = '#fffaf0';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();

        // a thin line where the ball is lost
        ctx.fillStyle = 'rgba(230, 57, 70, 0.5)';
        ctx.fillRect(0, GAME_H - 4, GAME_W, 4);
      }
    },
  },

  // ---------- 5. TIC-TAC-TOE vs COMPUTER ----------
  tictactoe: {
    title: '❌ Tic-Tac-Toe vs Computer',
    howto: 'Click an empty square to put your X. You are X and the computer is O. Get three in a row to win. Click again after a game to play a new round.',
    start(api) {
      const ctx = api.ctx;
      const PAD = 24, CELL = (GAME_W - PAD * 2) / 3;
      const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
      let board, over, turn, wins, losses, draws;

      reset(false);

      api.onClick((x, y) => {
        if (over) { reset(true); return; }   // start a new round, keep the score
        if (turn !== 'X') return;            // wait for the computer

        const col = Math.floor((x - PAD) / CELL);
        const row = Math.floor((y - PAD) / CELL);
        if (col < 0 || row < 0 || col > 2 || row > 2) return;

        const i = row * 3 + col;
        if (board[i]) return;

        board[i] = 'X';
        draw();
        let result = winner(board);
        if (result) { finish(result); draw(); return; }

        turn = 'O';
        api.setStatus('Computer is thinking...');
        api.later(() => {
          board[computerMove()] = 'O';
          draw();
          result = winner(board);
          if (result) { finish(result); draw(); return; }
          turn = 'X';
          api.setStatus('Your turn: click a square.');
        }, 450);
      });

      function reset(keepScore) {
        board = Array(9).fill('');
        over = false;
        turn = 'X';
        if (!keepScore) { wins = 0; losses = 0; draws = 0; }
        api.setScore('Wins ' + wins + ' · Losses ' + losses + ' · Draws ' + draws);
        api.setStatus('Your turn: click a square.');
        draw();
      }

      // Returns 'X', 'O', 'draw', or null when the game is not finished.
      function winner(b) {
        for (const line of LINES) {
          const [a, c, d] = line;
          if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
        }
        return b.includes('') ? null : 'draw';
      }

      // Simple computer: win if it can, block the player, take the middle or a corner.
      function computerMove() {
        const free = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
        for (const mark of ['O', 'X']) {
          for (const i of free) {
            const test = board.slice();
            test[i] = mark;
            if (winner(test) === mark) return i;
          }
        }
        if (board[4] === '') return 4;
        const corners = [0, 2, 6, 8].filter((i) => board[i] === '');
        if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
        return free[Math.floor(Math.random() * free.length)];
      }

      function finish(result) {
        over = true;
        if (result === 'X') { wins++; api.setStatus('You win! Click a square for a new round.'); }
        else if (result === 'O') { losses++; api.setStatus('The computer wins. Click a square for a new round.'); }
        else { draws++; api.setStatus('It is a draw. Click a square for a new round.'); }
        api.setScore('Wins ' + wins + ' · Losses ' + losses + ' · Draws ' + draws);
      }

      function draw() {
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, GAME_W, GAME_H);

        // grid lines
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        for (let i = 1; i < 3; i++) {
          ctx.beginPath(); ctx.moveTo(PAD + i * CELL, PAD); ctx.lineTo(PAD + i * CELL, GAME_H - PAD); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(PAD, PAD + i * CELL); ctx.lineTo(GAME_W - PAD, PAD + i * CELL); ctx.stroke();
        }

        board.forEach((mark, i) => {
          if (!mark) return;
          const cx = PAD + (i % 3) * CELL + CELL / 2;
          const cy = PAD + Math.floor(i / 3) * CELL + CELL / 2;
          const s = CELL * 0.24;
          if (mark === 'X') {
            ctx.strokeStyle = '#ff7a1a';
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s); ctx.stroke();
          } else {
            ctx.strokeStyle = '#3fc1c9';
            ctx.lineWidth = 14;
            ctx.beginPath(); ctx.arc(cx, cy, s, 0, Math.PI * 2); ctx.stroke();
          }
        });
      }
    },
  },

  // ---------- 6. SPACE DODGER ----------
  space: {
    title: '🚀 Space Dodger',
    howto: 'Move your rocket with the arrow keys (or W A S D). Dodge the falling rocks. The longer you fly, the higher your score!',
    start(api) {
      const ctx = api.ctx;
      const ship = { x: 240, y: 420, r: 14, speed: 340 };
      let rocks = [], score = 0, spawnIn = 0, time = 0, over = false;
      const stars = Array.from({ length: 60 }, () => ({
        x: Math.random() * GAME_W, y: Math.random() * GAME_H, r: Math.random() * 1.6 + 0.4, a: Math.random() * 0.6 + 0.3,
      }));

      api.setScore('Score: 0');
      api.setStatus('Dodge the rocks!');

      function spawnRock() {
        const r = 11 + Math.random() * 15;
        const vy = 150 + Math.random() * 70 + Math.min(220, time * 12);
        rocks.push({
          x: r + Math.random() * (GAME_W - 2 * r), y: -r, r: r, vy: vy,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 3,
        });
      }

      api.loop((dt) => {
        if (over) return;
        const sec = dt / 1000;
        time += sec;
        score += dt * 0.01; // 10 points every second you survive
        api.setScore('Score: ' + Math.floor(score));

        // move the rocket
        if (api.keys.ArrowLeft || api.keys.a) ship.x -= ship.speed * sec;
        if (api.keys.ArrowRight || api.keys.d) ship.x += ship.speed * sec;
        if (api.keys.ArrowUp || api.keys.w) ship.y -= ship.speed * sec;
        if (api.keys.ArrowDown || api.keys.s) ship.y += ship.speed * sec;
        ship.x = Math.max(ship.r + 6, Math.min(GAME_W - ship.r - 6, ship.x));
        ship.y = Math.max(GAME_H / 2, Math.min(GAME_H - ship.r - 8, ship.y));

        // new rocks come faster and faster
        spawnIn -= dt;
        if (spawnIn <= 0) {
          spawnRock();
          spawnIn = Math.max(230, 850 - time * 14);
        }

        // move the rocks and check for a crash
        for (const rock of rocks) {
          rock.y += rock.vy * sec;
          rock.rot += rock.vr * sec;
          if (Math.hypot(rock.x - ship.x, rock.y - ship.y) < rock.r + ship.r - 5) {
            over = true;
            api.setStatus('Boom! Score: ' + Math.floor(score) + '. Press Restart.');
          }
        }
        rocks = rocks.filter((rock) => rock.y - rock.r < GAME_H + 20);

        draw();
      });

      function draw() {
        ctx.fillStyle = '#0b1026';
        ctx.fillRect(0, 0, GAME_W, GAME_H);

        // stars
        for (const s of stars) {
          ctx.fillStyle = 'rgba(255, 250, 240, ' + s.a + ')';
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        }

        // rocks
        for (const rock of rocks) {
          ctx.save();
          ctx.translate(rock.x, rock.y);
          ctx.rotate(rock.rot);
          ctx.fillStyle = '#8d99ae';
          ctx.beginPath(); ctx.arc(0, 0, rock.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#6c7a95';
          ctx.beginPath(); ctx.arc(-rock.r * 0.3, -rock.r * 0.2, rock.r * 0.25, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(rock.r * 0.3, rock.r * 0.3, rock.r * 0.18, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        // flame
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(ship.x - 6, ship.y + ship.r - 2);
        ctx.lineTo(ship.x, ship.y + ship.r + 12 + Math.random() * 7);
        ctx.lineTo(ship.x + 6, ship.y + ship.r - 2);
        ctx.closePath();
        ctx.fill();

        // rocket body
        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ship.x, ship.y - ship.r - 4);
        ctx.lineTo(ship.x + ship.r, ship.y + ship.r);
        ctx.lineTo(ship.x, ship.y + ship.r - 6);
        ctx.lineTo(ship.x - ship.r, ship.y + ship.r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // window
        ctx.fillStyle = '#3fc1c9';
        ctx.beginPath(); ctx.arc(ship.x, ship.y + 2, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    },
  },
};

// ============================================================
// The game cabinet: one canvas, one running game at a time.
// ============================================================

function openGame(key) {
  if (!GAMES[key]) return;
  currentKey = key;
  window.pageGameUrl = null;
  document.getElementById('gameTitle').textContent = GAMES[key].title;
  document.getElementById('gameHowto').textContent = GAMES[key].howto;
  document.querySelector('.cabinet').classList.remove('wide');
  document.getElementById('canvasScreen').hidden = false;
  document.getElementById('gameFrameWrap').hidden = true;
  document.getElementById('gameFrame').src = 'about:blank';
  document.getElementById('gameScore').hidden = false;
  document.getElementById('gameBest').hidden = false;
  document.getElementById('gameStatus').hidden = false;
  document.getElementById('gameOpenTab').hidden = true;
  document.getElementById('gameModal').hidden = false;
  startGame();
}

// Stop the old game (its animation and its timers) before a new one starts.
function stopRunning() {
  if (!running) return;
  running.stopped = true;
  cancelAnimationFrame(running.raf);
  running.timers.forEach(clearTimeout);
  running = null;
}

function closeGame() {
  stopRunning();
  window.pageGameUrl = null;
  document.getElementById('gameFrame').src = 'about:blank';
  document.getElementById('gameModal').hidden = true;
}

function startGame() {
  stopRunning();
  const def = GAMES[currentKey];
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('gameScore');
  const statusEl = document.getElementById('gameStatus');

  const state = { stopped: false, raf: 0, timers: [], keys: {}, keyHandlers: [], clickHandlers: [], moveHandlers: [] };
  running = state;

  // The api is the small toolbox that every game gets.
  const api = {
    ctx: ctx,
    W: GAME_W,
    H: GAME_H,
    keys: state.keys,
    setScore(text) {
      scoreEl.textContent = text;
      if (window.GameScores) GameScores.seeScore(text);
    },
    setStatus(text) { statusEl.textContent = text; },
    onKey(fn) { state.keyHandlers.push(fn); },
    onClick(fn) { state.clickHandlers.push(fn); },
    onMove(fn) { state.moveHandlers.push(fn); },
    later(fn, ms) {
      // A timer that stops by itself when the game is closed.
      state.timers.push(setTimeout(() => { if (!state.stopped) fn(); }, ms));
    },
    loop(update) {
      state.last = performance.now();
      const frame = (now) => {
        if (state.stopped) return;
        const dt = Math.min(50, now - state.last); // time since the last frame (ms)
        state.last = now;
        update(dt);
        state.raf = requestAnimationFrame(frame);
      };
      state.raf = requestAnimationFrame(frame);
    },
  };

  scoreEl.textContent = 'Score: 0';
  statusEl.textContent = '';
  if (window.GameScores) GameScores.start();
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, GAME_W, GAME_H);
  def.start(api);
}

// ----- keyboard, mouse and buttons for the cabinet -----

window.addEventListener('keydown', (e) => {
  if (!running) return;
  if (e.key === 'Escape') { closeGame(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  running.keys[e.key] = true;
  running.keys[e.key.toLowerCase()] = true;
  running.keyHandlers.forEach((fn) => fn(e));
});

window.addEventListener('keyup', (e) => {
  if (!running) return;
  running.keys[e.key] = false;
  running.keys[e.key.toLowerCase()] = false;
});

// Turn a click on the page into a point on the 480 x 480 canvas.
function canvasPoint(e) {
  const canvas = document.getElementById('gameCanvas');
  const box = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - box.left) * (GAME_W / box.width),
    y: (e.clientY - box.top) * (GAME_H / box.height),
  };
}

document.getElementById('gameCanvas').addEventListener('click', (e) => {
  if (!running) return;
  const p = canvasPoint(e);
  running.clickHandlers.forEach((fn) => fn(p.x, p.y));
});

document.getElementById('gameCanvas').addEventListener('mousemove', (e) => {
  if (!running) return;
  const p = canvasPoint(e);
  running.moveHandlers.forEach((fn) => fn(p.x, p.y));
});

document.getElementById('gameClose').addEventListener('click', closeGame);
document.getElementById('gameRestart').addEventListener('click', () => {
  if (window.pageGameUrl) {
    // A big game page is open: reload the frame.
    const frame = document.getElementById('gameFrame');
    const url = window.pageGameUrl;
    frame.src = 'about:blank';
    setTimeout(() => { frame.src = url; }, 40);
    return;
  }
  if (currentKey) startGame();
});
