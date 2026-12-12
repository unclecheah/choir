<?php

declare(strict_types=1);

final class BackgroundImages
{
	private const EXTENSIONS = ['avif', 'gif', 'jpeg', 'jpg', 'png', 'webp'];

	public function __construct(private readonly string $directory)
	{
	}

	public function urls(): array
	{
		try {
			$files = new FilesystemIterator($this->directory);
		} catch (UnexpectedValueException) {
			return [];
		}

		$urls = [];
		foreach ($files as $file) {
			if ($file->isLink() || !$file->isFile()) {
				continue;
			}

			if (in_array(strtolower($file->getExtension()), self::EXTENSIONS, true)) {
				$urls[] = '/backgrounds/' . rawurlencode($file->getFilename());
			}
		}

		return $urls;
	}
}
