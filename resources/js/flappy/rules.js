// Flappy Bird, Stage 1: the bird's motion. Stage 2: pipes that scroll left. Stage 3: collision, score and the three states. Stage 4: pause and the distance travelled. Pure rules: each function takes a state and gives back a NEW state.
// Units: pixels and seconds. On a canvas, y grows DOWNWARD, so a falling bird has a positive vy.

export const WIDTH = 360;                 // the canvas is 360 wide and 600 tall
export const HEIGHT = 600;
export const GROUND_H = 60;               // the ground strip at the bottom
export const FLOOR = HEIGHT - GROUND_H;   // y of the top of the ground: the bird cannot go below this
export const BIRD_X = 90;                 // the bird stays in one column (the world will move, not the bird)
export const BIRD_R = 14;                 // the bird is a circle with this radius
export const START_Y = 250;

// ---- Stage 2: the pipes ----
export const PIPE_W = 50;                 // how wide a pipe is
export const GAP = 150;                   // the opening between the top pipe and the bottom pipe
export const PIPE_SPEED = 120;            // how fast the pipes slide left (px/s)
export const PIPE_SPACING = 200;          // distance from one pipe's left edge to the next one's
export const PIPE_MARGIN = 60;            // a pipe is never shorter than this, so the gap is never at the very top or bottom
export const MIN_GAP_Y = PIPE_MARGIN + GAP / 2;            // highest the centre of the gap can be (135)
export const MAX_GAP_Y = FLOOR - PIPE_MARGIN - GAP / 2;    // lowest the centre of the gap can be (405)
export const SPAWN_X = WIDTH + PIPE_W;    // new pipes start just outside the right edge, so they never pop in

// ---- Stage 3: states, score, collision ----
export const BOB = 6;                     // in the 'ready' state the bird floats up and down by this much
export const RESTART_DELAY = 0.5;         // after dying, taps are ignored for this long (so a panic tap does not restart at once)

export const GRAVITY = 1500;              // speed gained every second while falling (px/s per second)
export const JUMP = 420;                  // the flap sets the speed to this much UPWARD (px/s)

// status is one of 'ready' (waiting for the first tap), 'playing', 'paused', 'over'.
// distance is how far the world has slid while playing (the ground stripes use it).
// score counts the pipes passed. t is the time spent in 'ready' (only used for the floating). deadFor is the time since dying.
export function newGame() {
    return { bird: { y: START_Y, vy: 0 }, pipes: [], status: 'ready', score: 0, t: 0, deadFor: 0, distance: 0 };
}

// The flap REPLACES the speed. It does not add to it, so every tap gives the same jump.
export function flap(state) {
    return { ...state, bird: { ...state.bird, vy: -JUMP } };
}

// ONE action for every tap, key or click. What it does depends on the state.
export function tap(state) {
    if (state.status === 'ready') return flap({ ...state, status: 'playing' });      // start, with the first flap
    if (state.status === 'playing') return flap(state);                              // flap
    if (state.status === 'paused') return togglePause(state);                        // a tap on the pause screen resumes
    return state.deadFor >= RESTART_DELAY ? newGame() : state;                       // over: a new game, but not instantly
}

// Is the bird standing on the ground? (derived from y, never stored)
export function onFloor(state) {
    return state.bird.y + BIRD_R >= FLOOR;
}

// A random height for the centre of a gap: MIN + random × (MAX − MIN)
export function randomGapY(rand = Math.random) {
    return MIN_GAP_Y + rand() * (MAX_GAP_Y - MIN_GAP_Y);
}

// A pipe is only two numbers: where it is (x, its left edge) and where its gap is (gapY, the centre of the gap).
export function newPipe(x, rand = Math.random) {
    return { x, gapY: randomGapY(rand), passed: false };    // passed: has the bird already scored this pipe?
}

// The two rectangles of a pipe. The drawing uses these, and (in Stage 3) the collision will use the SAME ones,
// so what you see is exactly what the game tests.
export function pipeRects(pipe) {
    const left = pipe.x;
    const right = pipe.x + PIPE_W;
    return {
        top: { left, right, top: 0, bottom: pipe.gapY - GAP / 2 },
        bottom: { left, right, top: pipe.gapY + GAP / 2, bottom: FLOOR },
    };
}

// Time passes for the bird: gravity changes the speed, then the speed changes the position (speed first, then position).
export function stepBird(bird, dt) {
    let vy = bird.vy + GRAVITY * dt;
    let y = bird.y + vy * dt;

    if (y + BIRD_R >= FLOOR) {            // landed: sit on the ground and stop
        y = FLOOR - BIRD_R;
        vy = 0;
    }
    if (y - BIRD_R <= 0) {                // hit the ceiling: stay under it, lose the upward speed
        y = BIRD_R;
        vy = Math.max(vy, 0);
    }
    return { y, vy };
}

// Time passes for the pipes: slide left, drop the ones that left the screen, add a new one when there is room.
export function stepPipes(pipes, dt, rand = Math.random) {
    // 1. slide every pipe left
    let next = pipes.map(p => ({ ...p, x: p.x - PIPE_SPEED * dt }));

    // 2. forget the pipes that are completely off the left edge
    next = next.filter(p => p.x + PIPE_W >= 0);

    // 3. a new pipe: the first one at SPAWN_X, the others exactly PIPE_SPACING after the last one (still outside the screen)
    const last = next[next.length - 1];
    if (!last) next.push(newPipe(SPAWN_X, rand));
    else if (last.x + PIPE_SPACING <= SPAWN_X) next.push(newPipe(last.x + PIPE_SPACING, rand));

    return next;
}

// Pause: playing <-> paused. In any other status it changes nothing.
export function togglePause(state) {
    if (state.status === 'playing') return { ...state, status: 'paused' };
    if (state.status === 'paused') return { ...state, status: 'playing' };
    return state;
}

// ---- collision: a circle (the bird) against a rectangle (a pipe part) ----

export function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
}

// 1. nearest x and nearest y: clamp the circle's centre into the rectangle  2. the gap between the centre and that nearest point
// 3. compare the squared gap with the squared radius (no square root needed)
export function circleHitsRect(cx, cy, r, rect) {
    const nearestX = clamp(cx, rect.left, rect.right);
    const nearestY = clamp(cy, rect.top, rect.bottom);
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    return dx * dx + dy * dy <= r * r;
}

// A pipe is two rectangles, so we ask twice.
export function hitsPipe(bird, pipe) {
    const rects = pipeRects(pipe);
    return circleHitsRect(BIRD_X, bird.y, BIRD_R, rects.top) || circleHitsRect(BIRD_X, bird.y, BIRD_R, rects.bottom);
}

// Dead if the bird is on the ground or touching any pipe. (The ceiling does not kill, it only stops the bird.)
export function isDead(state) {
    return onFloor(state) || state.pipes.some(p => hitsPipe(state.bird, p));
}

// ---- score: a pipe counts once, when its right edge has gone past the bird ----
export function scorePipes(state) {
    let gained = 0;
    const pipes = state.pipes.map(p => {
        if (!p.passed && p.x + PIPE_W < BIRD_X) {
            gained += 1;
            return { ...p, passed: true };
        }
        return p;
    });
    return gained === 0 ? state : { ...state, pipes, score: state.score + gained };
}

// One tick of the whole game. What happens depends on the status. rand can be replaced in tests.
export function step(state, dt, rand = Math.random) {
    if (state.status === 'ready') {
        // floating: no gravity, no pipes, just a gentle up and down
        const t = state.t + dt;
        return { ...state, t, bird: { y: START_Y + Math.sin(t * 5) * BOB, vy: 0 } };
    }

    if (state.status === 'playing') {
        let s = { ...state, bird: stepBird(state.bird, dt), pipes: stepPipes(state.pipes, dt, rand), distance: state.distance + PIPE_SPEED * dt };
        s = scorePipes(s);
        return isDead(s) ? { ...s, status: 'over', deadFor: 0 } : s;
    }

    // 'paused': nothing changes at all
    if (state.status === 'paused') return state;

    // 'over': the pipes stop, the bird falls to the ground, and we count the time since dying
    return { ...state, bird: stepBird(state.bird, dt), deadFor: state.deadFor + dt };
}