<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>Tetris</title>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/tetris/main.jsx'])
</head>

<body>
    <div id="tetris-root"></div>
</body>

</html>

