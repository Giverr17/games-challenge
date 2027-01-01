// Whack-a-Mole. Stage 1: the layout of the holes, and how a tap becomes a hole number. Stage 2: moles with their own timers.
// Pure rules: each function takes numbers or a state and gives something back. Nothing here touches the screen.

export const WIDTH = 360;                  // the canvas is 360 wide and 520 tall
export const HEIGHT = 520;
export const COLS = 3;                     // 3 holes across...
export const ROWS = 3;                     // ...and 3 down
export const HOLES = COLS * ROWS;          // 9 holes, numbered 0 to 8
export const CELL = 120;                   // every hole lives in a square cell, 120 by 120
export const GRID_LEFT = 0;                // where the grid starts. The strip above it (110 px) is for the score and the clock
export const GRID_TOP = 110;

// ---- hole number <-> row and column ----
// 7 divided by 3 is 2 with 1 left over: the 2 is the row, the 1 is the column.
export function rowOf(index) { return Math.floor(index / COLS); }
export function colOf(index) { return index % COLS; }
export function indexOf(row, col) { return row * COLS + col; }

// the middle of a hole's cell, in canvas pixels
export function holeCenter(index) {
    return {
        x: GRID_LEFT + colOf(index) * CELL + CELL / 2,
        y: GRID_TOP + rowOf(index) * CELL + CELL / 2,
    };
}

// ---- a tap on the screen -> a position on the canvas ----
// The canvas has a real size (width 360) but the page may SHOW it bigger or smaller (rect.width).
// So we first take away the canvas's own left/top edge, then scale by (real size / shown size).
export function toCanvas(clientX, clientY, rect, canvasW, canvasH) {
    return {
        x: (clientX - rect.left) * (canvasW / rect.width),
        y: (clientY - rect.top) * (canvasH / rect.height),
    };
}

// ---- a canvas position -> a hole number (or null if the tap is not on the grid) ----
export function holeAt(x, y) {
    const col = Math.floor((x - GRID_LEFT) / CELL);
    const row = Math.floor((y - GRID_TOP) / CELL);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    return indexOf(row, col);
}

export const EFFECT_TIME = 0.45;           // how long a +1 or a miss mark stays on the screen (seconds)

// ---- Stage 4: difficulty ----
// Every 5 whacked moles is one level up. Each level makes the moles stay a little shorter and come a little faster.
export const LEVEL_EVERY = 5;
export const MAX_LEVEL = 6;
export const LEVEL_SPEEDUP = 0.07;         // each level takes 7% off the times
export function levelOf(score) { return Math.min(MAX_LEVEL, Math.floor(score / LEVEL_EVERY)); }
// 1 at level 0, down to 0.58 at level 6. The stay time and the wait between moles are multiplied by it.
export function timeFactor(score) { return 1 - LEVEL_SPEEDUP * levelOf(score); }

// ---- Stage 2: the moles ----
export const STAY_MIN = 0.7;               // a mole stays up for a random time between these two (seconds)
export const STAY_MAX = 1.3;
export const SPAWN_MIN = 0.4;              // a new mole comes every random 0.4 to 0.9 seconds
export const SPAWN_MAX = 0.9;
export const RISE = 0.15;                  // how long a mole takes to come up, and to go down again (seconds)

// A hole is only three numbers:
//   up    is a mole out?
//   left  seconds until it hides again (counts DOWN)
//   age   seconds since it came up (counts UP, only for the drawing)
const hiddenHole = () => ({ up: false, left: 0, age: 0 });

// ---- Stage 3: the round ----
export const ROUND_TIME = 30;      // seconds in one round
export const RESTART_DELAY = 0.8;  // after the round ends, taps are ignored for this long (so a last fast tap does not restart it)

// phase: 'ready' (waiting for the first tap), 'playing', or 'over'
export function newGame() {
    return {
        phase: 'ready',
        holes: Array.from({ length: HOLES }, hiddenHole),    // 9 hidden holes
        spawnTimer: 0.5,                                      // the first mole comes after half a second
        timeLeft: ROUND_TIME,                                 // the round clock, counts down
        overFor: 0,                                           // stopwatch: how long the round has been over
        score: 0,                                             // moles whacked
        taps: 0,                                              // taps on a hole while playing
        hits: 0,                                              // taps that hit a mole (same as score for now)
        paused: false,                                        // Stage 4: the game is frozen
        effects: [],                                          // Stage 4: little pictures that fade, like the +1 after a hit: { hole, kind, age }
        lastTap: null,
    };
}

// A fresh round that is already running
export function startGame() {
    return { ...newGame(), phase: 'playing' };
}

// Accuracy from two stored facts, never stored itself: hits out of taps, as a whole percent
export function accuracy(state) {
    return state.taps === 0 ? 0 : Math.round((state.hits / state.taps) * 100);
}

// The numbers of the holes that have NO mole right now, for example [0, 2, 3, 5, 6, 7, 8]
export function hiddenHoles(state) {
    const list = [];
    state.holes.forEach((hole, index) => { if (!hole.up) list.push(index); });
    return list;
}

// Pick one of the empty holes at random: a random POSITION in the list, then look up the hole number there.
// Returns null when no hole is free.
export function pickHole(state, rand = Math.random) {
    const hidden = hiddenHoles(state);
    if (hidden.length === 0) return null;
    return hidden[Math.floor(rand() * hidden.length)];
}

// Make a mole come up in this hole, staying a random time.
export function popMole(state, index, rand = Math.random) {
    const stay = (STAY_MIN + rand() * (STAY_MAX - STAY_MIN)) * timeFactor(state.score);   // shorter at higher levels
    const holes = state.holes.map((hole, i) => (i === index ? { up: true, left: stay, age: 0 } : hole));
    return { ...state, holes };
}

// How far out a mole is, from 0 (hidden) to 1 (fully out). It is worked out from age and left, so nothing extra is stored.
// age / RISE grows while it comes up, left / RISE shrinks while it goes down, and min() takes the smaller one (and never more than 1).
export function moleHeight(hole) {
    if (!hole.up) return 0;
    return Math.max(0, Math.min(1, hole.age / RISE, hole.left / RISE));
}

// How many moles are up
export function molesUp(state) {
    return state.holes.filter(h => h.up).length;
}

// Time passes. Only a running round moves; 'ready' waits, and 'over' just runs its stopwatch.
export function step(state, dt, rand = Math.random) {
    if (state.phase === 'over') return { ...state, overFor: state.overFor + dt };
    if (state.phase !== 'playing' || state.paused) return state;          // ready waits, paused is frozen

    let s = advance(state, dt, rand);
    s = { ...s, effects: s.effects.map(e => ({ ...e, age: e.age + dt })).filter(e => e.age < EFFECT_TIME) };   // fade, then forget
    const timeLeft = s.timeLeft - dt;
    if (timeLeft <= 0) {
        // the clock ran out: round over, all moles go back down
        return { ...s, phase: 'over', timeLeft: 0, overFor: 0, effects: [], holes: Array.from({ length: HOLES }, hiddenHole) };
    }
    return { ...s, timeLeft };
}

// The moles' own time (Stage 2). rand is used in this order: 1. which hole, 2. how long it stays, 3. how long until the next mole.
function advance(state, dt, rand) {
    // 1. every mole that is up gets older, and its countdown shrinks. At 0 it hides.
    const holes = state.holes.map(hole => {
        if (!hole.up) return hole;
        const left = hole.left - dt;
        return left <= 0 ? hiddenHole() : { up: true, left, age: hole.age + dt };
    });
    let s = { ...state, holes, spawnTimer: state.spawnTimer - dt };

    // 2. the spawn timer reached 0: a new mole in a random empty hole, and the timer starts again.
    //    We ADD the new wait (not set it), so the little bit we went past 0 is kept, like gravity in Tetris.
    if (s.spawnTimer <= 0) {
        const index = pickHole(s, rand);
        if (index !== null) s = popMole(s, index, rand);
        s = { ...s, spawnTimer: s.spawnTimer + (SPAWN_MIN + rand() * (SPAWN_MAX - SPAWN_MIN)) * timeFactor(s.score) };
    }
    return s;
}

// ---- pause ----
// Only a running round can be paused. Calling it again resumes.
export function togglePause(state) {
    if (state.phase !== 'playing') return state;
    return { ...state, paused: !state.paused };
}
// Used when the player leaves the page: pause, but never RESUME by itself
export function autoPause(state) {
    return state.phase === 'playing' && !state.paused ? { ...state, paused: true } : state;
}

// ---- the tap ----
// Whack one hole: a mole there goes down and scores; an empty hole is a miss. Either way it was a tap.
export function whack(state, hole) {
    if (hole === null) return state;                      // a tap outside the grid is not a tap at a hole
    const taps = state.taps + 1;
    if (!state.holes[hole].up) {
        return { ...state, taps, effects: [...state.effects, { hole, kind: 'miss', age: 0 }] };
    }
    const holes = state.holes.map((h, i) => (i === hole ? hiddenHole() : h));
    return { ...state, holes, taps, hits: state.hits + 1, score: state.score + 1, effects: [...state.effects, { hole, kind: 'hit', age: 0 }] };
}

// What a tap does depends on the phase.
export function tapAt(state, x, y) {
    if (state.paused) return { ...state, paused: false };             // a tap on a paused game only resumes it
    const hole = holeAt(x, y);
    const s = { ...state, lastTap: { x, y, hole } };
    if (s.phase === 'ready') return { ...startGame(), lastTap: s.lastTap };     // the first tap starts the round
    if (s.phase === 'over') {
        return s.overFor >= RESTART_DELAY ? { ...startGame(), lastTap: s.lastTap } : s;   // only after the small delay
    }
    return whack(s, hole);
}