import { move, spawnTile, newGame, emptyGrid, statusOf, canMove, SIZE } from './rules.js';


// A tile is { id, value, r, c, status }.
// status: 'normal' | 'new' (just spawned) | 'merged' (just born from a merge) | 'gone' (fading out)


// Turn a plain grid into tiles, one per non-zero cell
export function tilesFromGrid(grid, firstId = 1) {
    const tiles = [];
    let nextId = firstId;
    for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < grid[r].length; c++) {
            if (grid[r][c] !== 0) {
                tiles.push({ id: nextId++, value: grid[r][c], r, c, status: 'new' });
            }
        }
    }
    return { tiles, nextId };
}


// The grid the tiles add up to (gone tiles don't count)
export function gridFromTiles(tiles, size = SIZE) {
    const g = emptyGrid(size);
    tiles.filter(t => t.status !== 'gone').forEach(t => { g[t.r][t.c] = t.value; });
    return g;
}

// The one cell that went from empty to filled
function findNewCell(before, after) {
    for (let r = 0; r < after.length; r++) {
        for (let c = 0; c < after[r].length; c++) {
            if (before[r][c] === 0 && after[r][c] !== 0) return { r, c };
        }
    }
    return null;
}

export function startGame(firstId = 1, rand = Math.random) {
    const { grid, score } = newGame(rand);
    const { tiles, nextId } = tilesFromGrid(grid, firstId);
    return { grid, score, tiles, nextId, keepGoing: false };
}


export function playTiles(state, dir, rand = Math.random) {
    const result = move(state.grid, dir);
    if (!result.moved) return state;

    const grid = spawnTile(result.grid, rand);
    const spawned = findNewCell(result.grid, grid);

    // tiles that faded out on the last move are finally removed
    const alive = state.tiles.filter(t => t.status !== 'gone');
    const tileAt = (r, c) => alive.find(t => t.r === r && t.c === c);
    let nextId = state.nextId;
    const tiles = [];

    result.moves.forEach(m => {
        const t = tileAt(m.from.r, m.from.c);
        tiles.push({ ...t, r: m.to.r, c: m.to.c, status: m.merged ? 'gone' : 'normal' });
    });

    // 2) each merge target gets ONE brand new tile with the doubled value
    const done = new Set();
    result.moves.forEach(m => {
        if (!m.merged) return;
        const key = `${m.to.r},${m.to.c}`;
        if (done.has(key)) return;
        done.add(key);
        tiles.push({
            id: nextId++,
            value: result.grid[m.to.r][m.to.c],
            r: m.to.r,
            c: m.to.c,
            status: 'merged',
        });
    });

    // 3) the newly spawned tile
    if (spawned) {
        tiles.push({
            id: nextId++,
            value: grid[spawned.r][spawned.c],
            r: spawned.r,
            c: spawned.c,
            status: 'new',
        });
    }

    // keep the list in id order, so React never has to move elements around
    tiles.sort((a, b) => a.id - b.id);

    return { ...state, grid, score: state.score + result.gained, tiles, nextId };
}

// Won only counts until the player chooses to keep going
export function gameStatus(state) {
    const s = statusOf(state.grid);
    if (s === 'won' && state.keepGoing) return canMove(state.grid) ? 'playing' : 'over';
    return s;
}

export function continuePlaying(state) {
    return { ...state, keepGoing: true };
}


 
