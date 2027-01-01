<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>{{ config('app.name', 'Games challenge') }}</title>

    @vite(['resources/css/app.css', 'resources/js/app.js'])


</head>

<body>

    <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 p-8">
        <a href="{{ route('minesweeper') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🧩 Minesweeper</h2>
            <p class="text-gray-500 mt-2">Flood-fill, graphs, and a little constraint logic.</p>
        </a>
        <a href="{{ route('memory-match') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🧠 Memory Match</h2>
            <p class="text-gray-500 mt-2">Flip cards to find matching pairs. Test your short-term memory.</p>
        </a>
        <a href="{{ route('mastermind') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🎲 Mastermind</h2>
            <p class="text-gray-500 mt-2">Guess the secret code with colored pegs. Deduction and logic.</p>
        </a>
        <a href="{{ route('wordle') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🔤 Wordle</h2>
            <p class="text-gray-500 mt-2">Guess the secret word in 6 tries. Logic and vocabulary.</p>
        </a>  
        <a href="{{ route('battleship') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🚢 Battleship</h2>
            <p class="text-gray-500 mt-2">Classic naval combat. Sink the enemy fleet before they sink yours.</p>
        </a>
         <a href="{{ route('sudoku') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🔢 Sudoku</h2>
            <p class="text-gray-500 mt-2">Fill the grid so that each row, column, and 3×3 box contains the digits 1–9 exactly once.</p>
        </a>
                <a href="{{ route('snake') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🐍 Snake</h2>
            <p class="text-gray-500 mt-2">Eat, grow, don't hit yourself. A real-time game loop built in React.</p>
        </a>
                <a href="{{ route('game2048') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🧩 2048</h2>
            <p class="text-gray-500 mt-2">Slide, merge and chase the 2048 tile. One rule, reused for four directions.</p>
        </a>
                <a href="{{ route('breakout') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🧱 Breakout</h2>
            <p class="text-gray-500 mt-2">Ball, paddle and bricks. Continuous motion, delta time and collisions.</p>
        </a>
        
        <a href="{{ route('tetris') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🟦 Tetris</h2>
            <p class="text-gray-500 mt-2">Rotate, drop and clear lines. Tetrominoes, gravity and lock delay.</p>
        </a>
        <a href="{{ route('flappy') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🐤 Flappy Bird</h2>
            <p class="text-gray-500 mt-2">Tap to flap through the pipes. Gravity, impulse and scrolling obstacles.</p>
        </a>
        <a href="{{ route('whack-a-mole') }}"
            class="block rounded-xl border border-gray-200 p-6 hover:shadow-lg transition">
            <h2 class="text-xl font-semibold">🔨 Whack-a-Mole</h2>
            <p class="text-gray-500 mt-2">Spot the moles and hit them fast. Timers, pop-ups and reaction speed.</p>
        </a>

    </div>
</body>

</html>