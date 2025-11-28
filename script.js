// 基本設定與狀態
const boardEl = document.getElementById("board");
const presetEl = document.getElementById("preset");
const rowsEl = document.getElementById("rows");
const colsEl = document.getElementById("cols");
const minesEl = document.getElementById("mines");
const newGameBtn = document.getElementById("newGame");
const toggleModeBtn = document.getElementById("toggleMode");
const timerEl = document.getElementById("timer");
const flagsEl = document.getElementById("flags");
const messageEl = document.getElementById("message");

let rows = 9, cols = 9, mines = 10;
let grid = [];            // 每格: {mine, open, flag, num}
let firstClick = true;
let gameOver = false;
let flagsLeft = mines;
let timer = 0, timerHandle = null;
let flagMode = false;     // 空格或按鈕切換旗模式

// 預設難度切換
presetEl.addEventListener("change", () => {
  const v = presetEl.value;
  if (v === "beginner") { rows = 9; cols = 9; mines = 10; }
  else if (v === "intermediate") { rows = 16; cols = 16; mines = 40; }
  else if (v === "expert") { rows = 24; cols = 24; mines = 99; }
  else { // custom
    rows = Number(rowsEl.value);
    cols = Number(colsEl.value);
    mines = Number(minesEl.value);
  }
  rowsEl.value = rows;
  colsEl.value = cols;
  minesEl.value = mines;
  startGame();
});

// 新遊戲按鈕
newGameBtn.addEventListener("click", () => {
  // 取得自訂值（若選擇自訂）
  if (presetEl.value === "custom") {
    rows = clamp(Number(rowsEl.value), 5, 50);
    cols = clamp(Number(colsEl.value), 5, 50);
    const maxMines = Math.max(1, rows * cols - 1);
    mines = clamp(Number(minesEl.value), 1, Math.min(800, maxMines));
    rowsEl.value = rows; colsEl.value = cols; minesEl.value = mines;
  }
  startGame();
});

// 模式切換（旗/開格）
toggleModeBtn.addEventListener("click", () => {
  flagMode = !flagMode;
  toggleModeBtn.textContent = `模式：${flagMode ? "插旗" : "開格"}`;
});
document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    flagMode = !flagMode;
    toggleModeBtn.textContent = `模式：${flagMode ? "插旗" : "開格"}`;
  }
});

// 初始化遊戲
function startGame() {
  clearInterval(timerHandle);
  timer = 0;
  timerEl.textContent = "0";
  firstClick = true;
  gameOver = false;
  grid = [];
  flagsLeft = mines;
  flagsEl.textContent = flagsLeft;
  messageEl.textContent = "";

  // 建立 grid
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      row.push({ mine: false, open: false, flag: false, num: 0 });
    }
    grid.push(row);
  }

  // 渲染棋盤
  boardEl.style.gridTemplateColumns = `repeat(${cols}, var(--cell-size))`;
  boardEl.style.gridTemplateRows = `repeat(${rows}, var(--cell-size))`;
  boardEl.innerHTML = "";
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = r;
      cell.dataset.c = c;

      // 滑鼠事件
      cell.addEventListener("click", onLeftClick);
      cell.addEventListener("contextmenu", onRightClick);
      boardEl.appendChild(cell);
    }
  }
}

// 左鍵開格
function onLeftClick(e) {
  e.preventDefault();
  if (gameOver) return;
  const r = Number(this.dataset.r);
  const c = Number(this.dataset.c);
  const cell = grid[r][c];

  if (flagMode) { // 在旗模式下，左鍵也用於插旗
    toggleFlag(r, c);
    return;
  }
  if (cell.open || cell.flag) return;

  if (firstClick) {
    placeMinesSafe(r, c); // 首次點擊安全
    calcNumbers();
    startTimer();
    firstClick = false;
  }

  openCell(r, c);
  checkWin();
}

// 右鍵插旗
function onRightClick(e) {
  e.preventDefault();
  if (gameOver) return;
  const r = Number(this.dataset.r);
  const c = Number(this.dataset.c);
  toggleFlag(r, c);
}

function toggleFlag(r, c) {
  const cell = grid[r][c];
  if (cell.open) return;
  if (!cell.flag && flagsLeft <= 0) return;

  cell.flag = !cell.flag;
  flagsLeft += cell.flag ? -1 : 1;
  flagsEl.textContent = flagsLeft;

  const el = getCellEl(r, c);
  el.classList.toggle("flag", cell.flag);
}

function openCell(r, c) {
  const cell = grid[r][c];
  if (cell.open || cell.flag) return;

  cell.open = true;
  const el = getCellEl(r, c);
  el.classList.add("open");
  el.textContent = "";

  if (cell.mine) {
    el.classList.add("mine");
    revealMines();
    endGame(false);
    return;
  }

  if (cell.num > 0) {
    el.textContent = cell.num;
    el.classList.add(`num-${cell.num}`);
  } else {
    // 連鎖展開
    floodReveal(r, c);
  }
}

function floodReveal(r, c) {
  const queue = [[r, c]];
  while (queue.length) {
    const [rr, cc] = queue.shift();
    for (const [nr, nc] of neighbors(rr, cc)) {
      const cell = grid[nr][nc];
      if (cell.open || cell.flag) continue;
      cell.open = true;
      const el = getCellEl(nr, nc);
      el.classList.add("open");
      if (cell.mine) continue;
      if (cell.num > 0) {
        el.textContent = cell.num;
        el.classList.add(`num-${cell.num}`);
      } else {
        queue.push([nr, nc]);
      }
    }
  }
}

function revealMines() {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid[r][c];
      if (cell.mine) {
        const el = getCellEl(r, c);
        el.classList.add("open", "mine");
      }
    }
  }
}

function checkWin() {
  let unopened = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid[r][c];
      if (!cell.open && !cell.mine) unopened++;
    }
  }
  if (unopened === 0 && !gameOver) {
    endGame(true);
  }
}

function endGame(win) {
  gameOver = true;
  clearInterval(timerHandle);
  messageEl.textContent = win ? "🎉 你贏了！" : "💥 踩到地雷了！";
}

function startTimer() {
  clearInterval(timerHandle);
  timerHandle = setInterval(() => {
    timer++;
    timerEl.textContent = String(timer);
  }, 1000);
}

// 放置地雷（保證首次點擊安全）
function placeMinesSafe(sr, sc) {
  let placed = 0;
  const total = rows * cols;
  const safeIndex = sr * cols + sc;
  const exclude = new Set([safeIndex, ...neighbors(sr, sc).map(([r, c]) => r * cols + c)]);

  while (placed < mines) {
    const idx = Math.floor(Math.random() * total);
    if (exclude.has(idx)) continue;
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    if (!grid[r][c].mine) {
      grid[r][c].mine = true;
      placed++;
    }
  }
}

function calcNumbers() {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c].mine) continue;
      let count = 0;
      for (const [nr, nc] of neighbors(r, c)) {
        if (grid[nr][nc].mine) count++;
      }
      grid[r][c].num = count;
    }
  }
}

function neighbors(r, c) {
  const res = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        res.push([nr, nc]);
      }
    }
  }
  return res;
}

function getCellEl(r, c) {
  return boardEl.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

// 初始載入
startGame();
