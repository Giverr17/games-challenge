import { useEffect, useRef } from 'react';
import { WIDTH, HEIGHT, FLOOR, BIRD_X, BIRD_R, RESTART_DELAY, newGame, tap, step, togglePause, pipeRects } from './rules';

const MAX_DT = 0.05;                       // one frame never counts as more than 0.05 s (a hidden tab must not make the bird fall through everything)
// One pipe rectangle: a body, a light stripe on the left, a dark stripe on the right,
// and a lighter band at the end that faces the gap. All of it stays INSIDE the rectangle, so what you see is what the game tests.
function drawPipePart(ctx, r, capAtBottom) {
    const w = r.right - r.left;
    const h = r.bottom - r.top;
    ctx.fillStyle = '#6d28d9';
    ctx.fillRect(r.left, r.top, w, h);
    ctx.fillStyle = '#8b5cf6';
    ctx.fillRect(r.left, r.top, 6, h);
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(r.right - 8, r.top, 8, h);
    ctx.fillStyle = '#a78bfa';
    ctx.fillRect(r.left, capAtBottom ? r.bottom - 16 : r.top, w, 16);
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(r.left, capAtBottom ? r.bottom - 3 : r.top + 13, w, 3);
}

const FLAP_KEYS = [' ', 'ArrowUp', 'w', 'W', 'x', 'X'];
const PAUSE_KEYS = ['p', 'P', 'Escape'];
const BEST_KEY = 'flappy-best';            // the name of the saved best score in the browser

// The browser can refuse storage (private mode, blocked). So every read and write is wrapped: if it fails, the game goes on without a saved best.
function loadBest() {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}
function saveBest(value) {
    try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* no storage: ignore */ }
}

// The bird leans with its speed: nose up when rising (vy negative), nose down when falling (vy positive). In radians.
function tiltOf(vy) {
    return Math.max(-0.45, Math.min(1.1, vy / 500));
}

// The test numbers on the ground strip only show when the address ends with ?debug
const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

// Draw one picture of the game. It only READS the state; it never changes it.
function draw(ctx, game, best, bestBefore) {
    const { bird } = game;

    // night sky: a gradient from dark blue at the top to lighter blue at the ground
    const sky = ctx.createLinearGradient(0, 0, 0, FLOOR);
    sky.addColorStop(0, '#0f1b45');
    sky.addColorStop(1, '#2b4a86');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, FLOOR);

    // the pipes (before the ground and the bird, so both are drawn on top)
    for (const pipe of game.pipes) {
        const rects = pipeRects(pipe);
        drawPipePart(ctx, rects.top, true);        // the top pipe: its band is at the bottom end
        drawPipePart(ctx, rects.bottom, false);    // the bottom pipe: its band is at the top end
    }

    // the ground: a dark strip with a lighter top line
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, FLOOR, WIDTH, HEIGHT - FLOOR);
    ctx.fillStyle = '#6d28d9';
    ctx.fillRect(0, FLOOR, WIDTH, 4);

    // stripes on the ground slide left with the world. distance % 28 keeps repeating from 0 to 28, so the pattern loops forever
    ctx.fillStyle = '#312e81';
    const shift = game.distance % 28;
    for (let x = -shift; x < WIDTH; x += 28) ctx.fillRect(x, FLOOR + 10, 14, 6);

    // the bird. We move the origin (0, 0) to the bird's centre and turn the whole canvas by the tilt, so everything below
    // is drawn around (0, 0). save() and restore() put the canvas back to normal afterwards.
    ctx.save();
    ctx.translate(BIRD_X, bird.y);
    ctx.rotate(tiltOf(bird.vy));

    ctx.fillStyle = '#2dd4bf';                         // the body
    ctx.beginPath();
    ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    ctx.fillStyle = '#0f766e';                         // the wing
    ctx.beginPath();
    ctx.ellipse(-4, 3, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';                         // the eye
    ctx.beginPath();
    ctx.arc(5, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(6.5, -4, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fb923c';                         // the beak
    ctx.beginPath();
    ctx.moveTo(BIRD_R - 1, -2);
    ctx.lineTo(BIRD_R + 9, 2);
    ctx.lineTo(BIRD_R - 1, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // big text with a dark outline, so it can be read on top of anything
    const bigText = (text, x, y, size, color = '#ffffff') => {
        ctx.font = `bold ${size}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = Math.max(4, size / 8);
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
    };

    // what the player sees depends on the status
    if (game.status === 'ready') {
        bigText('Tap to start', WIDTH / 2, 170, 34);
        bigText('Space, \u2191 or tap', WIDTH / 2, 205, 16, '#cbd5e1');
        bigText('Best ' + best, WIDTH / 2, 130, 22, '#fbbf24');
    } else {
        bigText(String(game.score), WIDTH / 2, 90, 56);
    }

    if (game.status === 'over') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(40, 190, WIDTH - 80, 170);
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 3;
        ctx.strokeRect(40, 190, WIDTH - 80, 170);
        bigText('Game over', WIDTH / 2, 245, 38, '#fbbf24');
        bigText('Score ' + game.score, WIDTH / 2, 295, 28);
        const isNewBest = game.score > bestBefore;
        bigText(isNewBest ? 'New best!' : 'Best ' + best, WIDTH / 2, 328, 22, isNewBest ? '#4ade80' : '#fbbf24');
        bigText(game.deadFor >= RESTART_DELAY ? 'Tap to play again' : '...', WIDTH / 2, 352, 18, '#cbd5e1');
    }

    // paused: dim the board and say so
    if (game.status === 'paused') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.fillRect(0, 0, WIDTH, FLOOR);
        bigText('Paused', WIDTH / 2, 290, 40);
        bigText('Tap or press P to continue', WIDTH / 2, 325, 16, '#cbd5e1');
    }

    // a quick white flash for a moment after dying (derived from deadFor, nothing extra stored)
    if (game.status === 'over' && game.deadFor < 0.15) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.6 * (1 - game.deadFor / 0.15)})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    // debug numbers (only with ?debug in the address): written on the ground strip so they never cover the bird
    if (DEBUG) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('y ' + bird.y.toFixed(1).padStart(6) + '   vy ' + bird.vy.toFixed(1).padStart(7), 14, FLOOR + 26);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(game.status + '   score ' + game.score + '   pipes ' + game.pipes.length, 14, FLOOR + 46);
    }
}

export default function FlappyApp() {
    const canvasRef = useRef(null);

    // The whole game lives in a ref: it survives redraws, and changing it never redraws React.
    const gameRef = useRef(newGame());
    const bestRef = useRef(loadBest());          // the best score ever, read once from the browser
    const bestBeforeRef = useRef(bestRef.current); // the best at the START of this run (to know if this run beat it)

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
            const dt = Math.min(Math.max(now - last, 0) / 1000, MAX_DT);
            last = now;

            gameRef.current = step(gameRef.current, dt);     // gravity pulls, the speed moves the bird

            if (gameRef.current.status === 'ready') bestBeforeRef.current = bestRef.current;   // a fresh run starts: remember the best we must beat
            if (gameRef.current.score > bestRef.current) {                                       // a new best: keep it (only written when really higher)
                bestRef.current = gameRef.current.score;
                saveBest(bestRef.current);
            }

            draw(ctx, gameRef.current, bestRef.current, bestBeforeRef.current);
            rafId = requestAnimationFrame(frame);
        }

        rafId = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(rafId);
    }, []);

    // Pause by itself when the player leaves (another tab, another window). Only while playing.
    function autoPause() {
        act(g => (g.status === 'playing' ? togglePause(g) : g));
    }

    // The keyboard: Space, ↑, W or X flap. Holding a key does not flap again and again. P or Esc pauses.
    useEffect(() => {
        function onKeyDown(e) {
            if (FLAP_KEYS.includes(e.key)) {
                if (!e.repeat) act(tap);
                e.preventDefault();       // Space and arrows would scroll the page
            } else if (PAUSE_KEYS.includes(e.key)) {
                if (!e.repeat) act(togglePause);
            } else if (e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
                if (!e.repeat) act(() => newGame());
            }
        }
        function onHidden() { if (document.hidden) autoPause(); }
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('blur', autoPause);
        document.addEventListener('visibilitychange', onHidden);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('blur', autoPause);
            document.removeEventListener('visibilitychange', onHidden);
        };
    }, []);

    const btn = 'rounded border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-800 select-none';
    const press = rule => e => { act(rule); e.currentTarget.blur(); };

    return (
        <div className="min-h-dvh bg-stone-100 p-4 text-stone-800">
            <div className="mx-auto max-w-sm">
                <h1 className="mb-3 text-3xl font-bold">Flappy Bird</h1>

                <canvas
                    ref={canvasRef}
                    width={WIDTH}
                    height={HEIGHT}
                    className="mx-auto block h-auto max-h-[72dvh] w-auto max-w-full rounded-lg bg-slate-900"
                    style={{ touchAction: 'none' }}
                    onPointerDown={() => act(tap)}
                />

                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={btn} onClick={press(tap)}>Flap</button>
                    <button type="button" className={btn} onClick={press(togglePause)}>Pause / Resume</button>
                    <button type="button" className={btn} onClick={press(() => newGame())}>Reset</button>
                </div>

                <p className="mt-3 text-sm text-stone-600">
                    Reset: Enter or R. Flap: Space, ↑, W or X, or tap the game. Pause: P or Esc. Touch a pipe or the ground and it is game over. Each pipe you pass is 1 point. Your best score is saved on this device.
                </p>
            </div>
        </div>
    );
}