import { useState, useEffect, useRef } from 'react';
import { startGame, playTiles, gameStatus, continuePlaying } from './tiles';
import TestPanel from './TestPanel';

const MIN_SWIPE = 30; // pixels. Shorter than this counts as a tap.
const BEST_KEY = '2048-best';

const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
};

// value -> Tailwind classes. Written out in full so Tailwind can find them.
const TILE = {
    2: 'bg-amber-100 text-stone-700',
    4: 'bg-amber-200 text-stone-700',
    8: 'bg-orange-300 text-white',
    16: 'bg-orange-400 text-white',
    32: 'bg-orange-500 text-white',
    64: 'bg-red-500 text-white',
    128: 'bg-yellow-400 text-white',
    256: 'bg-yellow-500 text-white',
    512: 'bg-lime-500 text-white',
    1024: 'bg-emerald-500 text-white',
    2048: 'bg-teal-500 text-white',
};

// The animations. Slides take 120ms, so the pop-ins wait 100ms and start as the slide ends.
const ANIMATION_CSS = `
@keyframes tile-appear {
    from { transform: scale(0); opacity: 0; }
    to   { transform: scale(1); opacity: 1; }
}
@keyframes tile-pop {
    0%   { transform: scale(0); opacity: 0; }
    60%  { transform: scale(1.15); opacity: 1; }
    100% { transform: scale(1); opacity: 1; }
}
.tile-slide  { transition: transform 120ms ease-in-out, opacity 120ms ease-in-out; }
.tile-appear { animation: tile-appear 180ms ease-out 100ms both; }
.tile-pop    { animation: tile-pop 220ms ease-out 100ms both; }
@media (prefers-reduced-motion: reduce) {
    .tile-slide { transition: none; }
    .tile-appear, .tile-pop { animation: none; }
}
`;

// localStorage can throw (private mode, blocked storage), so wrap it
function readBest() {
    try {
        return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
        return 0;
    }
}

function saveBest(n) {
    try {
        localStorage.setItem(BEST_KEY, String(n));
    } catch {
        // nothing to do, the best score just won't be remembered
    }
}

// One move request, from a key OR a swipe. Ignored unless the game is playing.
function tryMove(old, dir) {
    return gameStatus(old) === 'playing' ? playTiles(old, dir) : old;
}

// A finger movement (dx = columns, dy = rows) becomes a direction, or null for a tap
function swipeDir(dx, dy) {
    if (Math.abs(dx) < MIN_SWIPE && Math.abs(dy) < MIN_SWIPE) return null;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
}

// One tile: placed with translate, so changing r and c makes the browser glide it
function Tile({ tile, size }) {
    const pct = 100 / size;
    const gone = tile.status === 'gone';
    const anim = tile.status === 'new' ? 'tile-appear' : tile.status === 'merged' ? 'tile-pop' : '';
    const look = TILE[tile.value] ?? 'bg-stone-800 text-white';
    const font = tile.value >= 1000 ? 'text-xl' : 'text-2xl';

    return (
        <div
            className="tile-slide absolute left-0 top-0 p-1"
            style={{
                width: `${pct}%`,
                height: `${pct}%`,
                transform: `translate(${tile.c * 100}%, ${tile.r * 100}%)`,
                opacity: gone ? 0 : 1,
                zIndex: gone ? 1 : 2,
            }}
        >
            <div className={`flex h-full w-full items-center justify-center rounded font-bold ${font} ${look} ${anim}`}>
                {tile.value}
            </div>
        </div>
    );
}

export default function Game2048App() {
    const [game, setGame] = useState(() => startGame());
    const [best, setBest] = useState(readBest);
    const touchStart = useRef(null);

    // Keyboard: one listener for the page, removed when we leave
    useEffect(() => {
        function onKey(e) {
            if (!e.key) return;
            const dir = KEYS[e.key] || KEYS[e.key.toLowerCase()];
            if (!dir) return;
            e.preventDefault();          // arrows must not scroll the page
            if (e.repeat) return;        // holding a key counts as one press
            setGame(old => tryMove(old, dir));
        }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Best score: whenever the score beats it, keep the better number
    useEffect(() => {
        if (game.score > best) {
            setBest(game.score);
            saveBest(game.score);
        }
    }, [game.score, best]);

    // Swipe: remember where the finger landed, compare where it lifted
    function onTouchStart(e) {
        const t = e.touches[0];
        touchStart.current = { x: t.clientX, y: t.clientY };
    }

    function onTouchEnd(e) {
        if (!touchStart.current) return;
        const t = e.changedTouches[0];
        const dir = swipeDir(
            t.clientX - touchStart.current.x,
            t.clientY - touchStart.current.y
        );
        touchStart.current = null;
        if (dir) setGame(old => tryMove(old, dir));
    }

    // Ids keep counting up across games, so old tiles never glide into a new game
    const newGameClick = () => setGame(old => startGame(old.nextId));

    // Derived every draw, never stored
    const status = gameStatus(game);
    const size = game.grid.length;
    const showTests = new URLSearchParams(window.location.search).has('test');

    return (
        <div
            className="min-h-dvh select-none bg-stone-100 p-4 text-stone-800"
            style={{ touchAction: 'none' }}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
        >
            <style>{ANIMATION_CSS}</style>

            <div className="mx-auto max-w-md">
                <div className="mb-4 flex items-center justify-between">
                    <h1 className="text-4xl font-bold">2048</h1>
                    <div className="flex gap-2">
                        <div className="rounded bg-stone-300 px-4 py-2 text-center">
                            <p className="text-xs uppercase tracking-wide">Score</p>
                            <p className="text-xl font-bold">{game.score}</p>
                        </div>
                        <div className="rounded bg-stone-300 px-4 py-2 text-center">
                            <p className="text-xs uppercase tracking-wide">Best</p>
                            <p className="text-xl font-bold">{best}</p>
                        </div>
                    </div>
                </div>

                <div className="rounded-lg bg-stone-400 p-1">
                    <div className="relative aspect-square">
                        {/* the empty slots */}
                        <div
                            className="grid h-full w-full"
                            style={{
                                gridTemplateColumns: `repeat(${size}, 1fr)`,
                                gridTemplateRows: `repeat(${size}, 1fr)`,
                            }}
                        >
                            {Array.from({ length: size * size }, (_, i) => (
                                <div key={i} className="p-1">
                                    <div className="h-full w-full rounded bg-stone-300" />
                                </div>
                            ))}
                        </div>

                        {/* the tiles, one element per tile id */}
                        {game.tiles.map(t => (
                            <Tile key={t.id} tile={t} size={size} />
                        ))}

                        {status !== 'playing' && (
                            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-lg bg-white/80 text-center">
                                <p className="text-3xl font-bold">
                                    {status === 'won' ? 'You win!' : 'Game over'}
                                </p>
                                <div className="flex gap-3">
                                    {status === 'won' && (
                                        <button
                                            onClick={() => setGame(old => continuePlaying(old))}
                                            className="rounded bg-teal-600 px-4 py-2 text-white"
                                        >
                                            Keep going
                                        </button>
                                    )}
                                    <button
                                        onClick={newGameClick}
                                        className="rounded bg-stone-800 px-4 py-2 text-white"
                                    >
                                        {status === 'won' ? 'New game' : 'Try again'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                    <p className="text-sm text-stone-600">Swipe, or use arrow keys / W A S D.</p>
                    <button
                        onClick={newGameClick}
                        className="shrink-0 rounded bg-stone-800 px-4 py-2 text-white"
                    >
                        New game
                    </button>
                </div>

                {showTests && <TestPanel />}
            </div>
        </div>
    );
}