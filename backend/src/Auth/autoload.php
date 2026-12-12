<?php

declare(strict_types=1);

spl_autoload_register(static function (string $class): void {
	if (preg_match('/^Choir\\\\Auth\\\\([A-Za-z]+)$/D', $class, $matches)) {
		$file = __DIR__ . '/' . $matches[1] . '.php';
		if (is_file($file)) {
			require $file;
		}
	}
});
