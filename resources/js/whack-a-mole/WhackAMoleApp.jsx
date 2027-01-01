import { useEffect, useRef } from 'react';
import { WIDTH, HEIGHT, COLS, ROWS, HOLES, CELL, GRID_LEFT, GRID_TOP, rowOf, colOf, holeCenter, toCanvas, newGame, tapAt, step, moleHeight, accuracy, levelOf, togglePause, autoPause, EFFECT_TIME, ROUND_TIME, RESTART_DELAY } from './rules';

const BEST_KEY = 'whack-best';             // the name of the saved best score in the browser
const PAUSE_KEYS = ['p', 'P', 'Escape'];

// The test helpers (hole numbers, the tap line) only show when the address ends with ?debug
const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

// The browser can refuse storage (private mode, blocked). So every read and write is wrapped: if it fails, the game goes on without a saved best.
function loadBest() {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}
function saveBest(value) {
    try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* no storage: ignore */ }
}

// One mole. (cx, cy) is the middle of its body. It is just a few shapes: a brown oval, two eyes, a pink nose, two teeth.
function drawMole(ctx, cx, cy) {
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = '#4a2c0f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 30, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';                       // eyes
    for (const dx of [-11, 11]) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy - 10, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(cx + dx + 1.5, cy - 9, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
    }

    ctx.fillStyle = '#f9a8d4';                       // nose
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';                       // teeth
    ctx.strokeStyle = '#4a2c0f';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx - 6, cy + 12, 5, 9);
    ctx.strokeRect(cx - 6, cy + 12, 5, 9);
    ctx.fillRect(cx + 1, cy + 12, 5, 9);
    ctx.strokeRect(cx + 1, cy + 12, 5, 9);
}

// One hole with its dirt, and a mole that is `up` out of it (0 = hidden, 1 = fully out).
// The trick: the mole is drawn BEFORE the front lip of dirt, and clipped, so it looks like it rises out of the ground.
function drawHole(ctx, cx, cy, up) {
    const hy = cy + 14;                              // the hole sits a little below the middle of its cell

    ctx.fillStyle = '#7c4a1e';                       // the dirt mound (the back half and the rim)
    ctx.beginPath();
    ctx.ellipse(cx, hy, 50, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c0f06';                       // the dark hole
    ctx.beginPath();
    ctx.ellipse(cx, hy, 40, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    if (up > 0) {
        ctx.save();                                  // save the canvas settings...
        ctx.beginPath();
        ctx.rect(cx - 60, cy - 60, 120, hy - (cy - 60));   // ...and only allow drawing ABOVE the middle of the hole
        ctx.clip();
        drawMole(ctx, cx, hy + 40 - up * 74);        // up 0: far below (hidden). up 1: fully out.
        ctx.restore();                               // ...then go back to normal drawing
    }

    ctx.fillStyle = '#a8672a';                       // the front lip: the lower half of the mound, drawn OVER the mole's base
    ctx.beginPath();
    ctx.ellipse(cx, hy, 50, 20, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5b3413';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, hy, 50, 20, 0, 0, Math.PI);
    ctx.stroke();
}

const MAX_DT = 0.1;   // never let one slow frame jump the clock by more than 0.1 s

// Draw one picture of the game. It only READS the state; it never changes it.
function draw(ctx, game, best, bestBefore) {
    // the grass
    const grass = ctx.createLinearGradient(0, GRID_TOP, 0, HEIGHT);
    grass.addColorStop(0, '#3aa860');
    grass.addColorStop(1, '#1f7a43');
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // the top strip (score and clock)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, WIDTH, GRID_TOP);

    const tap = game.lastTap;

    // the 9 cells and their holes
    for (let i = 0; i < HOLES; i++) {
        const { x, y } = holeCenter(i);
        const isTapped = DEBUG && tap !== null && tap.hole === i;

        ctx.fillStyle = isTapped ? 'rgba(251, 191, 36, 0.25)' : 'rgba(0, 0, 0, 0.12)';      // the cell
        ctx.fillRect(GRID_LEFT + colOf(i) * CELL + 3, GRID_TOP + rowOf(i) * CELL + 3, CELL - 6, CELL - 6);
        if (isTapped) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 4;
            ctx.strokeRect(GRID_LEFT + colOf(i) * CELL + 5, GRID_TOP + rowOf(i) * CELL + 5, CELL - 10, CELL - 10);
        }

        drawHole(ctx, x, y, moleHeight(game.holes[i]));   // 0 = hidden, 1 = fully out, from the hole's own timer

        if (DEBUG) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.font = 'bold 15px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(String(i), GRID_LEFT + colOf(i) * CELL + 12, GRID_TOP + rowOf(i) * CELL + 24);
        }
    }

    // the little pictures after a tap: a rising +1 for a hit, a red cross for a miss. Both fade as they get older.
    for (const fx of game.effects) {
        const { x, y } = holeCenter(fx.hole);
        const p = fx.age / EFFECT_TIME;                    // 0 when it starts, 1 when it is gone
        ctx.save();
        ctx.globalAlpha = 1 - p;
        if (fx.kind === 'hit') {
            ctx.strokeStyle = '#fde047';                   // a ring that grows
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(x, y - 10, 20 + p * 40, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';                     // the +1 floats up
            ctx.font = 'bold 30px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('+1', x, y - 20 - p * 35);
        } else {
            ctx.strokeStyle = '#ef4444';                   // two crossing lines
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x - 14, y - 14); ctx.lineTo(x + 14, y + 14);
            ctx.moveTo(x + 14, y - 14); ctx.lineTo(x - 14, y + 14);
            ctx.stroke();
        }
        ctx.restore();
    }

    // the top strip: score on the left, the clock on the right
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText('SCORE', 18, 26);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(String(game.score), 18, 66);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText('TIME', WIDTH - 18, 26);
    ctx.fillStyle = game.phase === 'playing' && game.timeLeft <= 5 ? '#f87171' : '#f8fafc';   // red for the last 5 seconds
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(Math.ceil(game.timeLeft) + 's', WIDTH - 18, 66);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Whack-a-Mole', WIDTH / 2, 30);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('Best ' + best, WIDTH / 2, 56);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Level ' + (levelOf(game.score) + 1), WIDTH / 2, 78);

    // what the last tap turned into (only with ?debug)
    if (DEBUG) {
        ctx.font = '13px monospace';
        if (tap === null) {
            ctx.fillStyle = '#64748b';
            ctx.fillText('tap a hole', WIDTH / 2, 100);
        } else {
            ctx.fillStyle = tap.hole === null ? '#f87171' : '#4ade80';
            ctx.fillText(tap.hole === null
                ? 'no hole there'
                : 'col ' + colOf(tap.hole) + ', row ' + rowOf(tap.hole) + '  =  hole ' + tap.hole, WIDTH / 2, 100);
        }
    }

    // paused: dim the board and say so
    if (game.paused) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(0, GRID_TOP, WIDTH, HEIGHT - GRID_TOP);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText('Paused', WIDTH / 2, 290);
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText('Tap to resume', WIDTH / 2, 330);
        return;
    }

    // the screens before and after the round
    if (game.phase !== 'playing') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(0, GRID_TOP, WIDTH, HEIGHT - GRID_TOP);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        if (game.phase === 'ready') {
            ctx.font = 'bold 34px sans-serif';
            ctx.fillText('Ready?', WIDTH / 2, 270);
            ctx.font = '17px sans-serif';
            ctx.fillText('Whack as many moles as you can', WIDTH / 2, 305);
            ctx.fillText('in ' + ROUND_TIME + ' seconds.', WIDTH / 2, 330);
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 20px sans-serif';
            ctx.fillText('Tap to start', WIDTH / 2, 385);
            if (best > 0) {
                ctx.fillStyle = '#e2e8f0';
                ctx.font = '16px sans-serif';
                ctx.fillText('Your best: ' + best, WIDTH / 2, 430);
            }
        } else {
            ctx.font = 'bold 34px sans-serif';
            ctx.fillText("Time's up!", WIDTH / 2, 212);
            ctx.font = 'bold 56px sans-serif';
            ctx.fillStyle = '#fbbf24';
            ctx.fillText(String(game.score), WIDTH / 2, 305);
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '17px sans-serif';
            ctx.fillText('moles whacked', WIDTH / 2, 333);
            const isNewBest = game.score > bestBefore;
            ctx.fillStyle = isNewBest ? '#4ade80' : '#fbbf24';
            ctx.font = 'bold 18px sans-serif';
            ctx.fillText(isNewBest ? 'New best!' : 'Best ' + best, WIDTH / 2, 245);
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '17px sans-serif';
            ctx.fillText(game.hits + ' hits out of ' + game.taps + ' taps  (' + accuracy(game) + '%)', WIDTH / 2, 366);
            ctx.fillStyle = game.overFor >= RESTART_DELAY ? '#fbbf24' : '#64748b';          // dim until a tap will work
            ctx.font = 'bold 19px sans-serif';
            ctx.fillText('Tap to play again', WIDTH / 2, 420);
        }
    }
}

export default function WhackApp() {
    const canvasRef = useRef(null);

    // The whole game lives in a ref: it survives redraws, and changing it never redraws React.
    const gameRef = useRef(newGame());
    const bestRef = useRef(loadBest());             // the best score ever, read once from the browser
    const bestBeforeRef = useRef(bestRef.current);  // the best at the START of this round (to know if this round beat it)
    const wasPlayingRef = useRef(false);

    // Every action is: take the old game, let a pure rule make the new one.
    function act(rule) {
        gameRef.current = rule(gameRef.current);
    }

    // The loop. It starts once, and the cleanup stops it when we leave the page.
    useEffect(() => {
        const ctx = canvasRef.current.getContext('2d');
        let rafId;

        let last = performance.now();

        function frame(now) {
            const dt = Math.min((now - last) / 1000, MAX_DT);   // seconds since the last frame, capped
            last = now;
            act(g => step(g, dt));                              // every hole's timer and the spawn timer move on

            const g = gameRef.current;
            if (g.phase === 'playing' && !wasPlayingRef.current) bestBeforeRef.current = bestRef.current;   // a round just began: remember the best to beat
            wasPlayingRef.current = g.phase === 'playing';
            if (g.phase === 'over' && g.score > bestRef.current) {                                           // the round ended higher than the best: keep it
                bestRef.current = g.score;
                saveBest(bestRef.current);
            }

            draw(ctx, gameRef.current, bestRef.current, bestBeforeRef.current);
            rafId = requestAnimationFrame(frame);
        }

        rafId = requestAnimationFrame(frame);

        // Pause by itself when the player leaves (another tab, another window). Only while playing.
        function pauseNow() { act(autoPause); }
        function onHidden() { if (document.hidden) pauseNow(); }

        // P or Esc pauses and resumes
        function onKey(e) {
            if (PAUSE_KEYS.includes(e.key) && !e.repeat) act(togglePause);
        }

        window.addEventListener('keydown', onKey);
        window.addEventListener('blur', pauseNow);
        document.addEventListener('visibilitychange', onHidden);

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('blur', pauseNow);
            document.removeEventListener('visibilitychange', onHidden);
        };
    }, []);

    // A tap (finger or mouse): from the screen position to the canvas position, then the rule finds the hole.
    const onPointerDown = e => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();      // where the canvas is SHOWN and how big
        const { x, y } = toCanvas(e.clientX, e.clientY, rect, canvas.width, canvas.height);
        act(g => tapAt(g, x, y));
    };

    const btn = 'rounded border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-800 select-none';

    return (
        <div className="min-h-dvh bg-stone-100 p-4 text-stone-800">
            <div className="mx-auto max-w-sm">
                <canvas
                    ref={canvasRef}
                    width={WIDTH}
                    height={HEIGHT}
                    className="h-auto w-full rounded-lg bg-slate-900"
                    style={{ touchAction: 'none' }}
                    onPointerDown={onPointerDown}
                />

                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={btn} onClick={e => { act(togglePause); e.currentTarget.blur(); }}>Pause / Resume</button>
                    <button type="button" className={btn} onClick={e => { act(() => newGame()); e.currentTarget.blur(); }}>Reset</button>
                </div>

                <p className="mt-3 text-sm text-stone-600">
                    Tap to start, then tap the moles. You have 30 seconds, and every 5 moles the game gets faster. Pause: P or Esc (it also pauses if you leave the page). Your best score is saved on this device.
                </p>
            </div>
        </div>
    );
}