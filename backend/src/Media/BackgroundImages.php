<?php

declare(strict_types=1);

final class BackgroundImages
{
	private const PUBLIC_PATH = '/images/backgrounds';
	private const EXTENSIONS = ['avif', 'gif', 'jpeg', 'jpg', 'png', 'webp'];

	public function __construct(private readonly string $webRoot)
	{
	}

	public function urls(): array
	{
		try {
			$files = new FilesystemIterator($this->webRoot . self::PUBLIC_PATH);
		} catch (UnexpectedValueException) {
			return [];
		}

		$urls = [];
		foreach ($files as $file) {
			if ($file->isLink() || !$file->isFile()) {
				continue;
			}

			if (in_array(strtolower($file->getExtension()), self::EXTENSIONS, true)) {
				$urls[] = self::PUBLIC_PATH . '/' . rawurlencode($file->getFilename());
			}
		}

		return $urls;
	}
}
