import { useEffect, useRef } from 'react';
import { COLS, ROWS, SHAPES, newGame, cellsOf, ghostOf, move, rotate, pushDown, hardDrop, tick, togglePause, levelOf } from './rules';

const CELL = 30;                     // one board cell is 30 x 30 game pixels
const SIDE = 130;                    // the side panel to the right of the board (score, level, lines, next piece)
const BOARD_W = COLS * CELL;         // the board is 300 wide, the whole canvas is BOARD_W + SIDE
const MAX_DT = 0.1;                  // never let one frame count as more than 0.1 s (a switched-away tab must not make the piece fall 50 rows)
const BEST_KEY = 'tetris-best';       // the name of the saved best score in the browser
const HOLD_DELAY = 0.17;             // a held key: wait this long, then...
const HOLD_REPEAT = 0.05;            // ...repeat every 0.05 s
const SWIPE_STEP = 28;               // a finger sliding sideways moves the piece one column per 28 screen pixels
const COLORS = {
    I: '#22d3ee', O: '#facc15', T: '#a855f7', S: '#22c55e',
    Z: '#ef4444', J: '#3b82f6', L: '#f97316',
};

const LEFT_KEYS = ['ArrowLeft', 'a', 'A'];
const RIGHT_KEYS = ['ArrowRight', 'd', 'D'];
const DOWN_KEYS = ['ArrowDown', 's', 'S'];
const CW_KEYS = ['ArrowUp', 'x', 'X'];
const CCW_KEYS = ['z', 'Z'];
const RESTART_KEYS = ['Enter', 'r', 'R'];
const PAUSE_KEYS = ['p', 'P', 'Escape'];

// The browser can refuse storage (private mode, blocked). So every read and write is wrapped: if it fails, the game just goes on without a saved best.
function loadBest() {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}
function saveBest(value) {
    try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* no storage: ignore */ }
}

function drawCell(ctx, col, row, color) {
    ctx.fillStyle = color;
    ctx.fillRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
}

// Draw one picture of the game. It only READS the state; it never changes it.
function draw(ctx, game, best) {
    const { board, piece } = game;

    // background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

    // grid lines
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) {
        ctx.beginPath(); ctx.moveTo(c * CELL + 0.5, 0); ctx.lineTo(c * CELL + 0.5, ROWS * CELL); ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
        ctx.beginPath(); ctx.moveTo(0, r * CELL + 0.5); ctx.lineTo(COLS * CELL, r * CELL + 0.5); ctx.stroke();
    }

    // locked cells: the board holds only these
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (board[r][c]) drawCell(ctx, c, r, COLORS[board[r][c]]);
        }
    }

    // the ghost: where the piece would land. Only an outline, drawn BEFORE the piece so the piece covers it.
    if (game.status !== 'over') {
        ctx.strokeStyle = COLORS[game.piece.type];
        ctx.lineWidth = 2;
        for (const [r, c] of cellsOf(ghostOf(game))) {
            if (r >= 0) ctx.strokeRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6);
        }
    }

    // the falling piece is NOT in the board: cellsOf gives its real board positions
    for (const [r, c] of cellsOf(piece)) {
        if (r >= 0) drawCell(ctx, c, r, COLORS[piece.type]);
    }

    // game over: dim the BOARD (not the side panel) and say so
    if (game.status === 'over') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(0, 0, BOARD_W, ROWS * CELL);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText('Game over', BOARD_W / 2, ROWS * CELL / 2);
        ctx.font = '16px sans-serif';
        ctx.fillText('Press Enter or tap New game', BOARD_W / 2, ROWS * CELL / 2 + 34);
    }

    // paused: dim the board and say so
    if (game.status === 'paused') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(0, 0, BOARD_W, ROWS * CELL);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText('Paused', BOARD_W / 2, ROWS * CELL / 2);
        ctx.font = '16px sans-serif';
        ctx.fillText('Press P or tap Resume', BOARD_W / 2, ROWS * CELL / 2 + 34);
    }

    drawSide(ctx, game, best);
}

// The side panel: score, level, lines and the next piece. Everything here is read from the game, nothing is stored.
function drawSide(ctx, game, best) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(BOARD_W, 0, SIDE, ROWS * CELL);

    const x = BOARD_W + 16;
    ctx.textAlign = 'left';
    const stat = (label, value, y) => {
        ctx.fillStyle = '#64748b';
        ctx.font = '13px sans-serif';
        ctx.fillText(label, x, y);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(String(value), x, y + 26);
    };
    stat('SCORE', game.score, 30);
    stat('BEST', Math.max(best, game.score), 90);        // the saved best, or the score if it is already higher
    stat('LEVEL', levelOf(game.lines), 150);
    stat('LINES', game.lines, 210);

    // the next piece: its spawn cells, centred in a small box
    ctx.fillStyle = '#64748b';
    ctx.font = '13px sans-serif';
    ctx.fillText('NEXT', x, 285);
    const cells = SHAPES[game.next].cells;
    const rows = cells.map(([r]) => r);
    const cols = cells.map(([, c]) => c);
    const minR = Math.min(...rows), maxR = Math.max(...rows);
    const minC = Math.min(...cols), maxC = Math.max(...cols);
    const s = 22;                                              // the preview cells are a bit smaller
    const boxW = 4 * s, boxH = 3 * s;
    const left = x + (boxW - (maxC - minC + 1) * s) / 2;
    const top = 300 + (boxH - (maxR - minR + 1) * s) / 2;
    ctx.fillStyle = '#162033';
    ctx.fillRect(x - 4, 296, boxW + 8, boxH + 8);
    ctx.fillStyle = COLORS[game.next];
    for (const [r, c] of cells) {
        ctx.fillRect(left + (c - minC) * s + 1, top + (r - minR) * s + 1, s - 2, s - 2);
    }
}

export default function TetrisApp() {
    const canvasRef = useRef(null);

    // The whole game lives in a ref: it survives redraws, and changing it never redraws React.
    const gameRef = useRef(newGame());
    const bestRef = useRef(loadBest());        // the best score ever, read once from the browser
    const heldRef = useRef(null);              // the key being held: { key, rule, wait } or null
    const touchRef = useRef(null);             // the finger on the canvas

    // Every action is: take the old game, let a pure rule make the new one.
    function act(rule) {
        gameRef.current = rule(gameRef.current);
    }

    // Pause by itself when the player leaves (another tab, another window). Playing only: a finished game stays finished.
    function autoPause() {
        heldRef.current = null;
        act(g => (g.status === 'playing' ? togglePause(g) : g));
    }

    // The loop. It starts once, and the cleanup stops it when we leave the page.
    useEffect(() => {
        const ctx = canvasRef.current.getContext('2d');
        let rafId;
        let last = performance.now();

        function frame(now) {
            const dt = Math.min(Math.max(now - last, 0) / 1000, MAX_DT);
            last = now;

            // a held key repeats: first it waits HOLD_DELAY, then it fires every HOLD_REPEAT (the same "bucket" idea as gravity)
            const held = heldRef.current;
            if (held && gameRef.current.status === 'playing') {
                held.wait -= dt;
                while (held.wait <= 0) {
                    act(held.rule);
                    held.wait += HOLD_REPEAT;
                }
            }

            gameRef.current = tick(gameRef.current, dt);     // gravity: the timer fills, the piece falls

            // a new best? remember it (only written when it is really higher)
            if (gameRef.current.score > bestRef.current) {
                bestRef.current = gameRef.current.score;
                saveBest(bestRef.current);
            }

            draw(ctx, gameRef.current, bestRef.current);
            rafId = requestAnimationFrame(frame);
        }

        rafId = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(rafId);
    }, []);

    // The keyboard (created once; it only uses act, which only uses the ref).
    useEffect(() => {
        // keys that can be held: key list -> the rule it repeats
        const holdable = e => {
            if (LEFT_KEYS.includes(e.key)) return g => move(g, -1, 0);
            if (RIGHT_KEYS.includes(e.key)) return g => move(g, 1, 0);
            if (DOWN_KEYS.includes(e.key)) return g => pushDown(g);
            return null;
        };

        function onKeyDown(e) {
            const rule = holdable(e);
            if (rule) {
                if (!e.repeat) {                              // the browser's own repeat is ignored: we repeat ourselves
                    act(rule);
                    heldRef.current = { key: e.key, rule, wait: HOLD_DELAY };
                }
            } else if (CW_KEYS.includes(e.key)) { if (!e.repeat) act(g => rotate(g, 1)); }
            else if (CCW_KEYS.includes(e.key)) { if (!e.repeat) act(g => rotate(g, -1)); }
            else if (e.key === ' ') {
                if (!e.repeat) act(g => (g.status === 'over' ? newGame() : hardDrop(g)));
            } else if (PAUSE_KEYS.includes(e.key)) {
                if (!e.repeat) act(togglePause);
            } else if (RESTART_KEYS.includes(e.key)) {
                if (!e.repeat) act(() => newGame());
            } else return;
            e.preventDefault();       // arrows and Space would scroll the page
        }
        function onKeyUp(e) {
            if (heldRef.current && heldRef.current.key === e.key) heldRef.current = null;
        }
        function onHidden() { if (document.hidden) autoPause(); }

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', autoPause);
        document.addEventListener('visibilitychange', onHidden);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', autoPause);
            document.removeEventListener('visibilitychange', onHidden);
        };
    }, []);

    // The finger: slide sideways = move, tap = turn, quick swipe down = drop.
    const onPointerDown = e => {
        if (e.pointerType === 'mouse') return;
        const status = gameRef.current.status;
        if (status === 'over') { act(() => newGame()); return; }
        if (status === 'paused') { act(togglePause); return; }
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not every pointer can be captured: the slide still works */ }
        touchRef.current = { startX: e.clientX, startY: e.clientY, lastX: e.clientX, slid: false };
    };
    const onPointerMove = e => {
        const t = touchRef.current;
        if (!t) return;
        while (e.clientX - t.lastX >= SWIPE_STEP) { act(g => move(g, 1, 0)); t.lastX += SWIPE_STEP; t.slid = true; }
        while (t.lastX - e.clientX >= SWIPE_STEP) { act(g => move(g, -1, 0)); t.lastX -= SWIPE_STEP; t.slid = true; }
    };
    const onPointerUp = e => {
        const t = touchRef.current;
        touchRef.current = null;
        if (!t || t.slid) return;                               // it was a slide: already done
        const dx = e.clientX - t.startX, dy = e.clientY - t.startY;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) act(g => rotate(g, 1));              // a tap
        else if (dy > 80 && dy > 2 * Math.abs(dx)) act(g => hardDrop(g));                // a swipe down
    };

    const btn = 'rounded border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-800 select-none';
    const press = rule => e => { act(rule); e.currentTarget.blur(); };

    return (
        <div className="min-h-dvh bg-stone-100 p-4 text-stone-800">
            <div className="mx-auto max-w-md">
                <h1 className="mb-3 text-3xl font-bold">Tetris</h1>

                <canvas
                    ref={canvasRef}
                    width={BOARD_W + SIDE}
                    height={ROWS * CELL}
                    className="mx-auto block h-auto max-h-[70dvh] w-auto max-w-full rounded-lg bg-slate-900"
                    style={{ touchAction: 'none' }}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={() => { touchRef.current = null; }}
                />

                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={btn} onClick={press(g => move(g, -1, 0))}>←</button>
                    <button type="button" className={btn} onClick={press(g => pushDown(g))}>↓</button>
                    <button type="button" className={btn} onClick={press(g => move(g, 1, 0))}>→</button>
                    <button type="button" className={btn} onClick={press(g => rotate(g, -1))}>⟲</button>
                    <button type="button" className={btn} onClick={press(g => rotate(g, 1))}>⟳</button>
                    <button type="button" className={btn} onClick={press(g => hardDrop(g))}>Drop</button>
                    <button type="button" className={btn} onClick={press(togglePause)}>Pause / Resume</button>
                    <button type="button" className={btn} onClick={press(() => newGame())}>New game</button>
                </div>

                <p className="mt-3 text-sm text-stone-600">
                    Move: ← → or A D (hold to keep moving). Down: ↓ or S. Turn: ↑ or X clockwise, Z anti-clockwise. Drop: Space. Pause: P. New game: Enter or R.
                    On a phone: slide to move, tap to turn, swipe down to drop. The outline shows where the piece will land. Your best score is saved on this device.
                </p>
            </div>
        </div>
    );
}