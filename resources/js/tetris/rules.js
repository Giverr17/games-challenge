// Tetris rules, Stage 4: shapes, board, collision, moving, rotating, gravity, locking, line clearing, game over,
// the 7-bag, the next piece, score and levels.
// Pure: no React, no canvas. Every function takes a state and returns a NEW state.

export const COLS = 10;
export const ROWS = 20;

// Each shape lives in a small square box of size n. A cell is [row, col] INSIDE that box.
// These are the spawn (rotation 0) cells.
export const SHAPES = {
    I: { n: 4, cells: [[1, 0], [1, 1], [1, 2], [1, 3]] },
    O: { n: 2, cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
    T: { n: 3, cells: [[0, 1], [1, 0], [1, 1], [1, 2]] },
    S: { n: 3, cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
    Z: { n: 3, cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
    J: { n: 3, cells: [[0, 0], [1, 0], [1, 1], [1, 2]] },
    L: { n: 3, cells: [[0, 2], [1, 0], [1, 1], [1, 2]] },
};

export const TYPES = Object.keys(SHAPES);   // ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

// The board: ROWS lists of COLS cells. 0 = empty, otherwise the letter of the piece that locked there.
export function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

// Turn the cells a quarter turn clockwise in an n x n box: (r, c) becomes (c, n - 1 - r)
export function rotateCW(cells, n) {
    return cells.map(([r, c]) => [c, n - 1 - r]);
}

// Counter-clockwise (anti-clockwise): (r, c) becomes (n - 1 - c, r)
export function rotateCCW(cells, n) {
    return cells.map(([r, c]) => [n - 1 - c, r]);
}

// The cells of a piece for a rotation number (0, 1, 2, 3 = number of clockwise turns).
// We store only the rotation number and DERIVE the cells from it.
export function pieceCells(type, rotation) {
    const { n, cells } = SHAPES[type];
    const turns = ((rotation % 4) + 4) % 4;
    let out = cells;
    for (let i = 0; i < turns; i++) out = rotateCW(out, n);
    return out;
}

// Where a new piece's box starts so that it sits in the middle of the top: I -> 3, O -> 4, the others -> 3
export function spawnX(type) {
    return Math.floor((COLS - SHAPES[type].n) / 2);
}

// ---------- Stage 2 ----------

// A piece is only three decisions plus a position: which shape, how many clockwise turns, and where its box is.
export function newPiece(type) {
    return { type, rotation: 0, x: spawnX(type), y: 0 };
}

// The board cells a piece covers: its cell (r, c) inside the box lands at row y + r, column x + c.
export function cellsOf(piece) {
    return pieceCells(piece.type, piece.rotation).map(([r, c]) => [piece.y + r, piece.x + c]);
}

// THE one question: does any of the four cells hit a wall, the floor or a locked cell?
// (Above the top, row < 0, there is no wall, so a cell up there is free.)
export function collides(board, piece) {
    return cellsOf(piece).some(([r, c]) =>
        c < 0 || c >= COLS || r >= ROWS || (r >= 0 && board[r][c] !== 0)
    );
}

// ---------- Stage 4: the 7-bag ----------

// Fisher-Yates shuffle (the same one as Memory Match). Returns a NEW shuffled list; the old list is not changed.
export function shuffle(list, rand = Math.random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));          // a random place from 0 to i
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// Take the next shape out of the bag. If the bag is empty, put all 7 shapes in, shuffled, first.
// Returns the shape and what is left in the bag.
export function drawType(bag, rand = Math.random) {
    const full = bag.length === 0 ? shuffle(TYPES, rand) : bag;
    return { type: full[0], bag: full.slice(1) };
}

// status: 'playing' | 'paused' | 'over'.  timer: seconds of gravity "water" collected so far.  lines: lines cleared.
// next: the shape that comes after this piece.  bag: the shapes not drawn yet from the current bag.
export function newGame(rand = Math.random, board = emptyBoard()) {
    const first = drawType([], rand);
    const second = drawType(first.bag, rand);
    return {
        board, piece: newPiece(first.type), next: second.type, bag: second.bag,
        status: 'playing', timer: 0, lines: 0, score: 0,
    };
}

// Try to move. If the moved piece would collide, we refuse: the SAME state comes back.
export function move(state, dx, dy) {
    if (state.status !== 'playing') return state;
    const moved = { ...state.piece, x: state.piece.x + dx, y: state.piece.y + dy };
    return collides(state.board, moved) ? state : { ...state, piece: moved };
}

// Wall kicks: when the turned piece does not fit, try small sideways nudges, first one that fits wins.
export const KICKS = [0, -1, 1, -2, 2];

// dir: +1 = clockwise, -1 = anti-clockwise
export function rotate(state, dir) {
    if (state.status !== 'playing') return state;
    const turned = { ...state.piece, rotation: (((state.piece.rotation + dir) % 4) + 4) % 4 };
    for (const dx of KICKS) {
        const tried = { ...turned, x: turned.x + dx };
        if (!collides(state.board, tried)) return { ...state, piece: tried };
    }
    return state;     // no nudge fits: the turn is refused
}

// Stage 2 only: a few locked cells so we can test collision against something. (Row 19 is the floor row.)
export function demoBoard() {
    const b = emptyBoard();
    const bottom = ['L', 'L', 'J', 'O', 0, 'O', 'S', 'S', 'Z', 'I'];     // one hole at column 4
    bottom.forEach((v, c) => { b[ROWS - 1][c] = v; });
    [['T', 0], ['T', 1], ['T', 2], ['J', 6], ['J', 7]].forEach(([v, c]) => { b[ROWS - 2][c] = v; });
    b[ROWS - 3][1] = 'T';
    return b;
}

// ---------- Stage 3 ----------

export const FALL_INTERVAL = 0.8;     // seconds of gravity "water" needed to drop the piece one row, at level 1
const INTERVAL_STEP = 0.07;           // each level makes the interval this much shorter
const MIN_INTERVAL = 0.1;             // but never shorter than this
const SOFT_DROP_POINTS = 1;                       // the down key: 1 point per row
const HARD_DROP_POINTS = 2;                       // Space: 2 points per row skipped
const LINE_POINTS = [0, 100, 300, 500, 800];     // points for clearing 0, 1, 2, 3, 4 lines at once, times the level

// Store only the lines. The level and the interval are DERIVED from it.
export const levelOf = lines => 1 + Math.floor(lines / 10);
export const fallInterval = level => Math.max(MIN_INTERVAL, FALL_INTERVAL - (level - 1) * INTERVAL_STEP);

// Copy the piece's 4 cells into a NEW board, as the piece's letter. The old board is not changed.
export function lock(board, piece) {
    const next = board.map(row => [...row]);
    for (const [r, c] of cellsOf(piece)) {
        if (r >= 0) next[r][c] = piece.type;
    }
    return next;
}

// Keep the rows that are NOT full, then put empty rows on top so the height stays ROWS.
export function clearLines(board) {
    const kept = board.filter(row => row.some(v => v === 0));
    const cleared = ROWS - kept.length;
    const fresh = Array.from({ length: cleared }, () => Array(COLS).fill(0));
    return { board: [...fresh, ...kept], cleared };
}

// Put the NEXT piece at the top and draw a new "next" from the bag.
// If the new piece collides right away, the stack has reached the top: game over.
export function spawn(state, rand = Math.random) {
    const piece = newPiece(state.next);
    const drawn = drawType(state.bag, rand);
    const s = { ...state, piece, next: drawn.type, bag: drawn.bag };
    return collides(s.board, piece) ? { ...s, status: 'over' } : s;
}

// The piece cannot fall any more: lock it, clear full rows, count them, start the next piece.
function settle(state, rand) {
    const locked = lock(state.board, state.piece);
    const { board, cleared } = clearLines(locked);
    const points = LINE_POINTS[cleared] * levelOf(state.lines);       // the level BEFORE this clear
    return spawn({ ...state, board, lines: state.lines + cleared, score: state.score + points, timer: 0 }, rand);
}

// One step of gravity (also what the down key does): fall one row, or lock if it cannot.
export function softDrop(state, rand = Math.random) {
    if (state.status !== 'playing') return state;
    const moved = move(state, 0, 1);
    return moved === state ? settle(state, rand) : moved;
}

// Where would this piece land if it just fell straight down? The same loop as before, but it only LOOKS: nothing in the state changes.
// The game draws this as the "ghost", and hardDrop uses it too.
export function ghostOf(state) {
    let p = state.piece;
    for (;;) {
        const lower = { ...p, y: p.y + 1 };
        if (collides(state.board, lower)) break;
        p = lower;
    }
    return p;
}

// Fall all the way down and lock at once. Every row it skipped is worth 2 points.
export function hardDrop(state, rand = Math.random) {
    if (state.status !== 'playing') return state;
    const landed = ghostOf(state);
    const rows = landed.y - state.piece.y;
    return settle({ ...state, piece: landed, score: state.score + rows * HARD_DROP_POINTS }, rand);
}

// The down KEY: one row down is worth 1 point. If the piece cannot fall, it locks (no point), like gravity.
// Gravity itself uses softDrop, so it never gives points.
export function pushDown(state, rand = Math.random) {
    if (state.status !== 'playing') return state;
    const moved = move(state, 0, 1);
    return moved === state ? settle(state, rand) : { ...moved, score: moved.score + SOFT_DROP_POINTS };
}

// Pause: playing <-> paused. A finished game cannot be paused. While paused every rule refuses (status is not 'playing').
export function togglePause(state) {
    if (state.status === 'playing') return { ...state, status: 'paused' };
    if (state.status === 'paused') return { ...state, status: 'playing' };
    return state;
}

// Time passes: pour dt seconds into the timer; every time it is full, gravity drops the piece one row.
// How full it must be depends on the level, and the level can change in the middle (a line was cleared).
export function tick(state, dt, rand = Math.random) {
    if (state.status !== 'playing') return state;
    let s = { ...state, timer: state.timer + dt };
    while (s.status === 'playing') {
        const interval = fallInterval(levelOf(s.lines));
        if (s.timer < interval) break;
        s = softDrop({ ...s, timer: s.timer - interval }, rand);
    }
    return s;
}