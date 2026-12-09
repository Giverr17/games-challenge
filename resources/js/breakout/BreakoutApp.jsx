import { useState, useEffect, useRef } from 'react';
import { W, H, R, PADDLE_W, PADDLE_H, PADDLE_Y, newGame, launch, nextLevel, advance } from './rules';

const MAX_DT = 0.05;        // never let one frame count as more than 50 ms
const PADDLE_SPEED = 450;   // keyboard paddle speed, px per second (distance = speed x time again)
const BEST_KEY = 'breakout-best';   // where the best score is kept in the browser
const ROW_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6'];
const LEFT_KEYS = ['ArrowLeft', 'a', 'A'];
const RIGHT_KEYS = ['ArrowRight', 'd', 'D'];

// The best score is the one thing that must survive closing the page, so it goes in localStorage.
// (It can fail in private windows, so every read and write is wrapped.)
function loadBest() {
    try {
        const n = Number(localStorage.getItem(BEST_KEY));
        return Number.isFinite(n) && n > 0 ? n : 0;
    } catch {
        return 0;
    }
}

function saveBest(n) {
    try {
        localStorage.setItem(BEST_KEY, String(n));
    } catch {
        // nothing to do: the best score just won't be remembered
    }
}

// Draw one picture of the game. It only READS the state; it never changes it.
function draw(ctx, g, paused, best) {
    // background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);

    // bricks: only the alive ones, a colour per row
    for (const b of g.bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = ROW_COLORS[b.row % ROW_COLORS.length];
        ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // paddle: paddleX is the CENTRE, so the left edge is paddleX - half the width
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(g.paddleX - PADDLE_W / 2, PADDLE_Y, PADDLE_W, PADDLE_H);

    // ball: x and y are the CENTRE, which is exactly what arc() wants
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(g.ball.x, g.ball.y, R, 0, Math.PI * 2);
    ctx.fill();

    // score, level and lives (and the best score under the score)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Score ${g.score}`, 12, 28);
    ctx.font = '13px sans-serif';
    ctx.fillText(`Best ${best}`, 12, 46);
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Level ${g.level}`, W / 2, 28);
    ctx.textAlign = 'right';
    ctx.fillText(`Lives ${g.lives}`, W - 12, 28);

    // messages
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    if (g.status === 'ready') {
        ctx.font = '18px sans-serif';
        ctx.fillText('Tap, click or press Space to launch', W / 2, H / 2 + 60);
    } else if (g.status === 'won') {
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(`Level ${g.level} cleared!`, W / 2, H / 2);
        ctx.font = '18px sans-serif';
        ctx.fillText(`Tap, click or press Space for level ${g.level + 1}`, W / 2, H / 2 + 36);
    } else if (g.status === 'over') {
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText('Game over', W / 2, H / 2);
        ctx.font = '18px sans-serif';
        ctx.fillText('Tap, click or press Space to play again', W / 2, H / 2 + 36);
    }

    // pause: dim the picture and say so
    if (paused) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText('Paused', W / 2, H / 2);
        ctx.font = '18px sans-serif';
        ctx.fillText('Press P or tap to resume', W / 2, H / 2 + 36);
    }
}

export default function BreakoutApp() {
    const canvasRef = useRef(null);

    // The whole game lives in a ref: it survives redraws, and changing it never redraws React.
    const game = useRef(newGame());
    // Where the player wants the paddle's centre to be (a game pixel, 0 to 480)
    const input = useRef({ paddleX: W / 2 });
    // Which keys are held down right now
    const keys = useRef({ left: false, right: false });
    // The best score: a ref, because the loop reads it and nothing else needs to redraw for it
    const best = useRef(loadBest());

    // Pause: state for the button text, and a ref mirror so the loop (created once) sees the fresh value
    const [paused, setPaused] = useState(false);
    const pausedRef = useRef(false);

    function setPause(v) {
        pausedRef.current = v;
        setPaused(v);
    }

    function togglePause() {
        const s = game.current.status;
        if (s === 'over' || s === 'won') return;      // nothing to pause
        setPause(!pausedRef.current);
    }

    // The one action for Space, a click or a tap: launch, play again, or go to the next level
    function primaryAction() {
        const status = game.current.status;
        if (status === 'ready') game.current = launch(game.current);
        else if (status === 'over') game.current = newGame();
        else if (status === 'won') game.current = nextLevel(game.current);
    }

    // The loop. It starts once, and the cleanup stops it when we leave the page.
    useEffect(() => {
        const ctx = canvasRef.current.getContext('2d');
        let rafId;
        let last = performance.now();

        function frame(now) {
            // elapsed time since the last frame, in seconds, clamped
            const dt = Math.min(Math.max(now - last, 0) / 1000, MAX_DT);
            last = now;     // while paused we still update this, so resuming never gives a big dt

            if (pausedRef.current) {
                draw(ctx, game.current, true, best.current);
                rafId = requestAnimationFrame(frame);
                return;
            }

            // keyboard: hold to move. distance = speed x time, from where the paddle really is now
            const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
            if (dir !== 0) input.current.paddleX = game.current.paddleX + dir * PADDLE_SPEED * dt;

            // the rules do all the work: advance slices the frame and calls step for each slice
            game.current = advance(game.current, dt, { paddleX: input.current.paddleX });

            // a new best score is saved the moment it happens (only when the score goes up)
            if (game.current.score > best.current) {
                best.current = game.current.score;
                saveBest(best.current);
            }

            draw(ctx, game.current, false, best.current);
            rafId = requestAnimationFrame(frame);
        }

        rafId = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(rafId);
    }, []);

    // The keyboard. Also created once, so it only touches refs and stable setters.
    useEffect(() => {
        function onKeyDown(e) {
            if (LEFT_KEYS.includes(e.key)) { keys.current.left = true; e.preventDefault(); return; }
            if (RIGHT_KEYS.includes(e.key)) { keys.current.right = true; e.preventDefault(); return; }
            if (e.repeat) return;                       // holding a key down must not toggle again and again

            if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
                togglePause();
            } else if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();                     // Space would scroll the page
                if (pausedRef.current) return;
                primaryAction();
            }
        }

        function onKeyUp(e) {
            if (LEFT_KEYS.includes(e.key)) keys.current.left = false;
            if (RIGHT_KEYS.includes(e.key)) keys.current.right = false;
        }

        // leaving the tab or window: let go of the keys and pause
        function onLeave() {
            keys.current.left = false;
            keys.current.right = false;
            if (game.current.status === 'playing') setPause(true);
        }

        function onVisibility() {
            if (document.hidden) onLeave();
        }

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onLeave);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', onLeave);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    // The canvas is 480 game pixels wide, but the screen may show it smaller (a phone).
    // So we convert: game x = (screen x inside the canvas) x (480 / shown width).
    function gameX(e) {
        const rect = e.currentTarget.getBoundingClientRect();
        return (e.clientX - rect.left) * (W / rect.width);
    }

    function onMove(e) {
        input.current.paddleX = gameX(e);
    }

    function onDown(e) {
        if (pausedRef.current) { setPause(false); return; }     // a tap on a paused game just resumes it

        e.currentTarget.setPointerCapture(e.pointerId);         // keep following a finger that slides off the canvas
        input.current.paddleX = gameX(e);

        primaryAction();
    }

    return (
        <div className="min-h-dvh bg-stone-100 p-4 text-stone-800">
            <div className="mx-auto max-w-md">
                <h1 className="mb-3 text-3xl font-bold">Breakout</h1>

                <canvas
                    ref={canvasRef}
                    width={W}
                    height={H}
                    onPointerMove={onMove}
                    onPointerDown={onDown}
                    style={{ touchAction: 'none' }}
                    className="h-auto w-full rounded-lg bg-slate-900"
                />

                <div className="mt-3 flex items-center justify-between gap-3 text-sm text-stone-600">
                    <p>Move: mouse, finger, or ← → / A D. Launch: Space. Pause: P.</p>
                    <button
                        type="button"
                        onClick={e => { togglePause(); e.currentTarget.blur(); }}
                        className="rounded border border-stone-300 bg-white px-3 py-1 font-semibold text-stone-800"
                    >
                        {paused ? 'Resume' : 'Pause'}
                    </button>
                </div>
            </div>
        </div>
    );
}