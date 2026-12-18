<?php

declare(strict_types=1);

namespace Choir\Media;

use Choir\Pdf\ScoreDocument;
use ErrorException;
use InvalidArgumentException;
use RuntimeException;
use Throwable;

final class ScoreMerger
{
	private readonly string $music;

	public function __construct(string $musicDirectory)
	{
		$root = realpath($musicDirectory);
		if (!$root || !is_dir($root)) {
			throw new RuntimeException('Music directory is unavailable.');
		}
		$this->music = $root;
	}

	private function filename(int $eventId, string $part): string
	{
		if ($eventId < 1 || !in_array($part, ['V', 'M'], true)) {
			throw new InvalidArgumentException('Invalid event or score version.');
		}
		return "$eventId.$part.pdf";
	}

	public function version(int $eventId, string $part): ?string
	{
		$filename = $this->filename($eventId, $part);
		$folder = $this->music . DIRECTORY_SEPARATOR . 'combined';
		$path = $folder . DIRECTORY_SEPARATOR . $filename;
		clearstatcache(true);
		if (is_link($folder) || is_link($path) || (is_dir($folder) && realpath($folder) !== $folder)) {
			throw new RuntimeException("Cannot check $filename.");
		}
		if (!file_exists($path)) return null;
		$hash = is_file($path) ? @hash_file('sha256', $path) : false;
		if (!$hash) throw new RuntimeException("Cannot check $filename.");
		return $hash;
	}

	/**
	 * @param list<array{book:string, title:string}> $scores Ordered filename stems, including repeats.
	 * @param ?string $replace Expected file digest, or null for creation only.
	 * @return int Number of pages published.
	 */
	public function combine(int $eventId, string $part, array $scores, ?string $replace = null): int
	{
		$this->filename($eventId, $part);
		if (!$scores || !array_is_list($scores)) {
			throw new InvalidArgumentException('Choose at least one score.');
		}

		// Treat parser and filesystem warnings as failures, including short writes.
		set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
			if (!(error_reporting() & $level)) {
				return false;
			}
			throw new ErrorException($message, 0, $level, $file, $line);
		}, E_WARNING | E_NOTICE | E_USER_WARNING);
		try {
			$paths = $this->sources($scores);
			[$contents, $pages] = $this->render($paths);
			$this->publish($eventId, $part, $contents, $pages, $replace);
			return $pages;
		} finally {
			restore_error_handler();
		}
	}

	private function sources(array $scores): array
	{
		$directory = $this->music . DIRECTORY_SEPARATOR . 'scores';
		$books = [];
		$paths = [];
		foreach ($scores as $index => $score) {
			$book = $score['book'] ?? null;
			$title = $score['title'] ?? null;
			if (!in_array($book, ['Hymns', 'Psalms'], true) || !is_string($title)
				|| trim($title) === '' || in_array($title, ['.', '..'], true)
				|| preg_match('~[/\\\\:\x00-\x1f]~', $title)) {
				throw new InvalidArgumentException('Invalid score at position ' . ($index + 1) . '.');
			}

			$folder = $directory . DIRECTORY_SEPARATOR . $book;
			$name = $title . '.pdf';
			$path = $folder . DIRECTORY_SEPARATOR . $name;
			try {
				// Check the exact directory entry even on a case-insensitive filesystem.
				if (!isset($books[$book])) {
					if (!is_dir($folder) || realpath($folder) !== $folder || is_link($directory) || is_link($folder)) {
						throw new RuntimeException('Score book unavailable.');
					}
					$books[$book] = array_fill_keys(scandir($folder, SCANDIR_SORT_NONE), true);
				}
				if (!isset($books[$book][$name]) || is_link($path) || !is_file($path)) {
					throw new RuntimeException('Score unavailable.');
				}
			} catch (Throwable $error) {
				throw new RuntimeException("Cannot read $book/$name.", 0, $error);
			}
			$paths[] = $path;
		}
		return $paths;
	}

	private function render(array $paths): array
	{
		$pdf = new ScoreDocument();
		$source = null;
		try {
			foreach ($paths as $source) {
				$pdf->appendScore($source);
			}
			$source = null;
			return [$pdf->Output('S'), $pdf->PageNo()];
		} catch (Throwable $error) {
			$source ??= $pdf->currentSource();
			if ($source !== null) {
				$name = basename(dirname($source)) . '/' . basename($source);
				throw new RuntimeException("Cannot combine $name. Check the source PDF.", 0, $error);
			}
			throw new RuntimeException('Could not finish the combined PDF.', 0, $error);
		} finally {
			$pdf->cleanUp(true);
		}
	}

	private function publish(int $eventId, string $part, string $contents, int $pages, ?string $replace): void
	{
		$filename = $this->filename($eventId, $part);
		$folder = $this->music . DIRECTORY_SEPARATOR . 'combined';
		$target = $folder . DIRECTORY_SEPARATOR . $filename;
		$temp = null;
		try {
			if (!is_dir($folder)) {
				mkdir($folder, 0755);
			}
			if (realpath($folder) !== $folder || is_link($folder) || is_link($target)) {
				throw new RuntimeException('Invalid output location.');
			}
			$temp = tempnam($folder, 'score-');
			if ($temp === false || dirname($temp) !== $folder || file_put_contents($temp, $contents) !== strlen($contents)) {
				throw new RuntimeException('Incomplete write.');
			}
			$check = new ScoreDocument();
			try {
				if ($check->setSourceFile($temp) !== $pages) {
					throw new RuntimeException('Unexpected page count.');
				}
			} finally {
				$check->cleanUp(true);
			}

			// The web server needs read access. Replace the old file in one same-directory rename.
			if (PHP_OS_FAMILY !== 'Windows' && !chmod($temp, 0644)) {
				throw new RuntimeException('Cannot set score permissions.');
			}
			if ($this->version($eventId, $part) !== $replace) {
				throw new RuntimeException('Score changed before publication.', 409);
			}
			if (!rename($temp, $target)) {
				throw new RuntimeException('Cannot publish PDF.');
			}
			$temp = null;
		} catch (Throwable $error) {
			if ($error->getCode() === 409) throw $error;
			throw new RuntimeException("Cannot publish $filename.", 0, $error);
		} finally {
			if ($temp && is_file($temp)) {
				unlink($temp);
			}
		}
	}
}
