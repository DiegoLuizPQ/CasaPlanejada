<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
header('Content-Type: application/manifest+json');
echo json_encode([
    'name' => 'CasaPlanejada', 'short_name' => 'CasaPlanejada',
    'description' => 'Planeje o terreno, desenhe a planta em 2D e visite a casa em 3D.',
    'lang' => 'pt-BR', 'start_url' => '/', 'display' => 'standalone',
    'background_color' => '#fcfaf4', 'theme_color' => '#174b3c',
    'icons' => array_map(fn($n) => ['src' => asset("icon-$n.png"), 'sizes' => $n.'x'.$n, 'type' => 'image/png'], [192,512]),
], JSON_UNESCAPED_SLASHES);
