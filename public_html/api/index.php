<?php

declare(strict_types=1);

$webRoot = dirname(__DIR__);
$projectRoot = dirname($webRoot);
$isLocal = basename($webRoot) === 'public_html';
$backendDirectory = $isLocal ? 'backend' : 'choir';

require $projectRoot . '/' . $backendDirectory . '/bootstrap.php';
