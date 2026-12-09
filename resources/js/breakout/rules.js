// Game size, in game pixels
export const W = 480;
export const H = 640;
export const R = 8;                      // ball radius
export const SPEED = 300;                // ball speed, px per second

export const PADDLE_W = 80;
export const PADDLE_H = 12;
export const PADDLE_Y = H - 50;          // top edge of the paddle
export const MAX_ANGLE = Math.PI / 3;    // 60 degrees

export const COLS = 8;
export const ROWS = 5;
const BRICK_W = 50;
const BRICK_H = 18;
const BRICK_GAP = 4;
const BRICK_LEFT = (W - (COLS * BRICK_W + (COLS - 1) * BRICK_GAP)) / 2;
const BRICK_TOP = 60;

export const START_LIVES = 3;
export const FIXED_STEP = 1 / 120;       // the longest slice we simulate at once, in seconds
const POINTS = 10;
const LEVEL_SPEED_STEP = 40;   // each level the ball is this much faster, px per second
const MAX_SPEED = 480;         // never faster than this (the slices stay small enough)
export const levelSpeed = level => Math.min(SPEED + (level - 1) * LEVEL_SPEED_STEP, MAX_SPEED);
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);


export function makeBricks() {
    const bricks = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            bricks.push({
                x: BRICK_LEFT + c * (BRICK_W + BRICK_GAP),
                y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
                w: BRICK_W,
                h: BRICK_H,
                row: r,
                alive: true,
            });
        }
    }
    return bricks;
}


const clampPaddle = x => clamp(x, PADDLE_W / 2, W - PADDLE_W / 2);

const restBall = paddleX => ({ x: paddleX, y: PADDLE_Y - R, vx: 0, vy: 0 })


export function newGame() {
    const paddleX = W / 2;
    return {
        ball: restBall(paddleX),
        paddleX,
        bricks: makeBricks(),
        level:1,
        score: 0,
        lives: START_LIVES,
        status: 'ready',                 // ready | playing | over | won(won=level has been cleared)
    };
}

export function launch(state, rand = Math.random) {
    if (state.status !== 'ready') return state;
    const angle = (rand() * 2 - 1) * (Math.PI / 6);
    const speed = levelSpeed(state.level);
    return { ...state, status: 'playing',
        ball: { ...state.ball, vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle) } };
}
export function nextLevel(state) {
    if (state.status !== 'won') return state;
    return { ...state, level: state.level + 1, bricks: makeBricks(), ball: restBall(state.paddleX), status: 'ready' };
}
export function circleHitsRect(x, y, rect) {
    const cx = clamp(x, rect.x, rect.x + rect.w);
    const cy = clamp(y, rect.y, rect.y + rect.h);
    return (x - cx) ** 2 + (y - cy) ** 2 <= R * R;
}


export function step(state, dt, input = {}) {
    if (state.status === 'over' || state.status === 'won') return state;

    const paddleX = clampPaddle(input.paddleX ?? state.paddleX);
    if (state.status === 'ready') {
        return { ...state, paddleX, ball: restBall(paddleX) };
    }

    let { x, y, vx, vy } = state.ball;

    // 1) move: distance = speed x time
    x += vx * dt;
    y += vy * dt;

    // 2) walls: put the ball back inside and flip the direction the wall blocks
    if (x - R < 0) { x = R; vx = Math.abs(vx); }
    if (x + R > W) { x = W - R; vx = -Math.abs(vx); }
    if (y - R < 0) { y = R; vy = Math.abs(vy); }

    // 3) bottom wall: lose a life
    if (y + R > H) {
        const lives = state.lives - 1;
        return {
            ...state,
            paddleX,
            lives,
            ball: restBall(paddleX),
            status: lives === 0 ? 'over' : 'ready',
        };
    }

    // 4) the paddle: only when the ball is coming down onto the top face
    const paddle = { x: paddleX - PADDLE_W / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
    if (vy > 0 && y <= PADDLE_Y && circleHitsRect(x, y, paddle)) {
        const speed = Math.hypot(vx, vy);                         // keep the speed, change the direction
        const hit = clamp((x - paddleX) / (PADDLE_W / 2), -1, 1); // -1 left edge ... +1 right edge
        const angle = hit * MAX_ANGLE;
        vx = speed * Math.sin(angle);
        vy = -speed * Math.cos(angle);
        y = PADDLE_Y - R;   
    }

      // 5) bricks: break at most one per step and bounce along the shallower overlap axis
    let score = state.score;
    let bricks = state.bricks;
    const hitIndex = bricks.findIndex(b => b.alive && circleHitsRect(x, y, b));
    if (hitIndex !== -1) {
        const b = bricks[hitIndex];
        bricks = bricks.map((brick, i) => (i === hitIndex ? { ...brick, alive: false } : brick));
        score += POINTS;

        const fromLeft = (x + R) - b.x;
        const fromRight = (b.x + b.w) - (x - R);
        const fromTop = (y + R) - b.y;
        const fromBottom = (b.y + b.h) - (y - R);
        const minX = Math.min(fromLeft, fromRight);
        const minY = Math.min(fromTop, fromBottom);
        if (minX < minY) {
            if (fromLeft < fromRight) { x = b.x - R; vx = -Math.abs(vx); }
            else { x = b.x + b.w + R; vx = Math.abs(vx); }
        } else {
            if (fromTop < fromBottom) { y = b.y - R; vy = -Math.abs(vy); }
            else { y = b.y + b.h + R; vy = Math.abs(vy); }
        }
    }

    const status = bricks.length > 0 && bricks.every(b => !b.alive) ? 'won' : state.status;

    return {
        ...state,
        paddleX,
        ball: { x, y, vx, vy },
        bricks,
        score,
        status,
    };
}


// A whole frame: cut the elapsed time into small slices, so the ball can never skip over a thin brick
export function advance(state, elapsed, input = {}) {
    const n = Math.max(1, Math.ceil(elapsed / FIXED_STEP - 1e-9));
    const dt = elapsed / n;
    let s = state;
    for (let i = 0; i < n; i++) s = step(s, dt, input);
    return s;
}

