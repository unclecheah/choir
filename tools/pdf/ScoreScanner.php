<?php

declare(strict_types=1);

use setasign\Fpdi\Fpdi;
use setasign\Fpdi\PdfParser\CrossReference\CrossReferenceException;

final class ScoreReader extends Fpdi
{
	/** Test the same page import and final document write used for combining scores. */
	public function check(string $file, string &$version): array
	{
		try {
			$count = $this->setSourceFile($file);
			$catalogue = $this->getPdfReader($this->currentReaderId)->getPdfVersion();
			if (version_compare($catalogue, $version, '>')) {
				$version = $catalogue;
			}
			if (!$count) {
				throw new RuntimeException('No pages found.');
			}
			$pages = [];
			for ($page = 1; $page <= $count; ++$page) {
				$template = $this->importPage($page);
				$size = $this->getTemplateSize($template);
				$dimensions = [$size['width'], $size['height']];
				$pages[] = $dimensions;
				$this->AddPage($size['orientation'], $dimensions);
				$this->useTemplate($template);
			}
			$this->Output('S');
			return $pages;
		} finally {
			$this->cleanUp(true);
		}
	}
}

final class ScoreScanner
{
	public static function header(string $file): string
	{
		$header = file_get_contents($file, false, null, 0, 1024);
		if (!preg_match('~%PDF-(\d+\.\d+)~', $header, $match)) {
			throw new RuntimeException('Missing PDF header.');
		}
		return $match[1];
	}

	public static function scan(string $root): array
	{
		$files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
		$rows = [];
		foreach ($files as $file) {
			if ($file->isLink() || !$file->isFile() || strtolower($file->getExtension()) !== 'pdf') {
				continue;
			}
			$path = $file->getPathname();
			$name = str_replace(DIRECTORY_SEPARATOR, '/', substr($path, strlen($root) + 1));
			$rows[$name] = self::inspect($path);
		}
		ksort($rows, SORT_NATURAL | SORT_FLAG_CASE);
		return $rows;
	}

	private static function inspect(string $path): array
	{
		$header = $version = '?';
		$status = 'Compatible';
		$note = '';
		$hash = null;
		try {
			$header = $version = self::header($path);
			$hash = hash_file('sha256', $path);
			(new ScoreReader())->check($path, $version);
		} catch (Throwable $error) {
			$compressed = $error instanceof CrossReferenceException && $error->getCode() === CrossReferenceException::COMPRESSED_XREF;
			$status = $compressed ? 'Incompatible' : 'Unreadable';
			$note = $compressed ? 'Compressed cross-reference stream' : $error->getMessage();
		}
		$above = $version !== '?' && version_compare($version, '1.4', '>');
		return compact('header', 'version', 'status', 'above', 'note', 'hash');
	}
}
