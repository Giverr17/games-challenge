<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>Flappy Bird</title>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/flappy/main.jsx'])
</head>

<body>
    <div id="flappy-root"></div>
</body>

</html>
