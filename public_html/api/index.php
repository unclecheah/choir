<?php

declare(strict_types=1);

$webRoot = dirname(__DIR__);
$projectRoot = dirname($webRoot);
$isLocal = basename($webRoot) === 'public_html';
$backendDirectory = $isLocal ? 'backend' : 'choir';
$backgroundDirectory = $isLocal ? $projectRoot . '/frontend/public/backgrounds' : $webRoot . '/backgrounds';

require $projectRoot . '/' . $backendDirectory . '/bootstrap.php';
