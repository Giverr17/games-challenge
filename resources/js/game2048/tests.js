import { slideRow, move, spawnTile, emptyGrid, canMove, statusOf, play, newGame } from './rules.js';
import { startGame, tilesFromGrid, playTiles, gridFromTiles, gameStatus, continuePlaying } from './tiles.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sum = g => g.flat().reduce((a, b) => a + b, 0);

const stuck = [[2, 4, 8, 16], [16, 8, 4, 2], [2, 4, 8, 16], [16, 8, 4, 2]];
const column = [[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0]];
const blank = () => emptyGrid();

// slideRow also reports moves now, so these tests look at the row and the score only
const slide = row => {
    const { row: r, gained } = slideRow(row);
    return { row: r, gained };
};

// a tiny fixed-seed random generator, so the long test gives the same result every time
function seeded(seed) {
    let s = seed;
    return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

const stateFrom = g => ({ grid: g, score: 0, ...tilesFromGrid(g, 1), keepGoing: false });

export const tests = [
    ['slideRow [2,0,2,4] gives [4,4,0,0], +4',
        () => eq(slide([2, 0, 2, 4]), { row: [4, 4, 0, 0], gained: 4 })],
    ['slideRow [2,2,2,2] gives [4,4,0,0], +8',
        () => eq(slide([2, 2, 2, 2]), { row: [4, 4, 0, 0], gained: 8 })],
    ['slideRow [4,2,2,0] gives [4,4,0,0] (the trap)',
        () => eq(slide([4, 2, 2, 0]), { row: [4, 4, 0, 0], gained: 4 })],
    ['slideRow [2,4,8,16] stays the same, +0',
        () => eq(slide([2, 4, 8, 16]), { row: [2, 4, 8, 16], gained: 0 })],
    ['move right: [0,2,2,4] gives [0,0,4,4]',
        () => eq(move([[0, 2, 2, 4], ...blank().slice(1)], 'right').grid[0], [0, 0, 4, 4])],
    ['move never edits the original grid',
        () => {
            const g = [[0, 2, 2, 4], ...blank().slice(1)];
            move(g, 'right');
            return eq(g[0], [0, 2, 2, 4]);
        }],
    ['up and down move whole columns',
        () => eq(move(column, 'up').grid.map(r => r[0]), [4, 4, 0, 0])
            && eq(move(column, 'down').grid.map(r => r[0]), [0, 0, 4, 4])],
    ['merging never changes the total',
        () => sum(column) === sum(move(column, 'up').grid)],
    ['spawn picks the first empty cell and a 2',
        () => spawnTile(blank(), () => 0)[0][0] === 2],
    ['spawn picks the last empty cell and a 4',
        () => spawnTile(blank(), () => 0.95)[3][3] === 4],
    ['stuck board: no move, game over',
        () => !move(stuck, 'left').moved && !canMove(stuck) && statusOf(stuck) === 'over'],
    ['stuck board: play returns the very same state',
        () => {
            const s = { grid: stuck, score: 5 };
            return play(s, 'left') === s;
        }],
    ['full turn: slide, score, spawn',
        () => {
            const t = play({ grid: [[0, 2, 2, 4], ...blank().slice(1)], score: 0 }, 'right', () => 0);
            return eq(t.grid[0], [2, 0, 4, 4]) && t.score === 4;
        }],
    ['a 2048 tile means won',
        () => statusOf([[2048, 0, 0, 0], ...blank().slice(1)]) === 'won'],
    ['newGame starts with exactly two tiles',
        () => newGame().grid.flat().filter(v => v !== 0).length === 2],

    // ---- new in Stage 4 ----
    ['slideRow [2,0,2,4] reports who went where',
        () => eq(slideRow([2, 0, 2, 4]).moves, [
            { from: 0, to: 0, merged: true },
            { from: 2, to: 0, merged: true },
            { from: 3, to: 1, merged: false },
        ])],
    ['move right reports real coordinates',
        () => {
            const g = blank();
            g[0][0] = 2; g[0][1] = 2;
            const m = move(g, 'right').moves;
            return m.length === 2
                && m.every(x => x.merged && eq(x.to, { r: 0, c: 3 }))
                && m.some(x => eq(x.from, { r: 0, c: 0 }))
                && m.some(x => eq(x.from, { r: 0, c: 1 }));
        }],
    ['move down reports real coordinates',
        () => {
            const g = blank();
            g[0][0] = 2; g[1][0] = 2;
            const m = move(g, 'down').moves;
            return m.length === 2
                && m.every(x => x.merged && eq(x.to, { r: 3, c: 0 }))
                && m.some(x => eq(x.from, { r: 0, c: 0 }))
                && m.some(x => eq(x.from, { r: 1, c: 0 }));
        }],
    ['move up reports real coordinates',
        () => {
            const g = blank();
            g[2][1] = 4;
            const m = move(g, 'up').moves;
            return m.length === 1 && eq(m[0].from, { r: 2, c: 1 }) && eq(m[0].to, { r: 0, c: 1 });
        }],
    ['merge story: two tiles fade out, one is born, one just slides',
        () => {
            const g = blank();
            g[0][0] = 2; g[0][1] = 2; g[0][2] = 4;
            const s1 = playTiles(stateFrom(g), 'left', () => 0);
            const gone = s1.tiles.filter(t => t.status === 'gone');
            const born = s1.tiles.find(t => t.status === 'merged');
            const slid = s1.tiles.find(t => t.id === 3);
            return gone.length === 2
                && gone.every(t => t.r === 0 && t.c === 0)
                && born.value === 4 && born.r === 0 && born.c === 0
                && slid.c === 1 && slid.status === 'normal'
                && s1.score === 4;
        }],
    ['300 random moves: tiles always add up to the grid',
        () => {
            const rand = seeded(12345);
            const dirs = ['up', 'down', 'left', 'right'];
            let st = startGame(1, rand);
            for (let i = 0; i < 300; i++) {
                st = playTiles(st, dirs[Math.floor(rand() * 4)], rand);
                const alive = st.tiles.filter(t => t.status !== 'gone');
                if (new Set(alive.map(t => `${t.r},${t.c}`)).size !== alive.length) return false;
                if (new Set(st.tiles.map(t => t.id)).size !== st.tiles.length) return false;
                if (!eq(gridFromTiles(st.tiles), st.grid)) return false;
            }
            return true;
        }],
    ['startGame: two tiles with the ids we asked for',
        () => {
            const s = startGame(10, () => 0.5);
            return s.tiles.length === 2
                && s.tiles[0].id === 10 && s.tiles[1].id === 11
                && eq(gridFromTiles(s.tiles), s.grid);
        }],
    ['keep going: won turns into playing',
        () => {
            const g = blank();
            g[0][0] = 2048;
            const base = { grid: g, score: 0, tiles: [], nextId: 1, keepGoing: false };
            return gameStatus(base) === 'won' && gameStatus(continuePlaying(base)) === 'playing';
        }],
];