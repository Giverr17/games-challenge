<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>Whack-a-Mole</title>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/whack-a-mole/main.jsx'])
</head>

<body>
    <div id="whack-a-mole-root"></div>
</body>

</html>
