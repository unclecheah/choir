<?php

declare(strict_types=1);

namespace Choir\Events;

use DirectoryIterator;

final class EventMedia
{
	private const PART_ORDER = ['D' => '1', 'S' => '2', 'A' => '3', 'T' => '4', 'B' => '5'];
	private readonly string $root;
	private readonly array $audioExt;
	private array $files = [];

	public function __construct(string $webRoot, array $config)
	{
		$this->root = realpath($webRoot . '/data') ?: '';
		$extensions = is_array($config['audioExt'] ?? null) ? $config['audioExt'] : ['m4a', 'mp3'];
		$this->audioExt = array_unique(array_filter($extensions, static fn($extension) => is_string($extension) && preg_match('/^[a-z0-9]+$/D', $extension)));
	}

	public function scoreCatalogue(): array
	{
		$books = ['Hymns' => [], 'Psalms' => []];
		foreach (array_keys($books) as $book) {
			$directory = 'music/scores/' . $book;
			foreach ($this->filenames($directory) as $file) {
				if (!str_ends_with(strtolower($file), '.pdf')) {
					continue;
				}
				$title = substr($file, 0, -4);
				if ($this->isFilename($title) && $this->path($directory . '/' . $file) !== null) {
					$books[$book][] = $title;
				}
			}
			sort($books[$book], SORT_NATURAL | SORT_FLAG_CASE);
		}
		return $books;
	}

	public function hymn(array $hymn): array
	{
		$title = $hymn['title'] ?? '';
		$hymn['score'] = null;
		$hymn['recordings'] = [];
		if (!$this->isFilename($title)) {
			return $hymn;
		}

		$isPsalm = strcasecmp(trim($hymn['type'] ?? ''), 'Psalm') === 0 || strncasecmp($title, 'Psalm', 5) === 0;
		$categories = $isPsalm ? ['Psalms', 'Hymns'] : ['Hymns', 'Psalms'];
		foreach ($categories as $category) {
			$hymn['score'] ??= $this->urlFor('music/scores/' . $category . '/' . $title . '.pdf');
			if (!$hymn['recordings']) {
				$hymn['recordings'] = $this->recordings('music/media/' . $category, $title);
			}
		}
		return $hymn;
	}

	public function eventFiles(int $id, ?string $date): array
	{
		$paths = [
			'Vocal score' => 'music/combined/' . $id . '.V.pdf',
			'Musician score' => 'music/combined/' . $id . '.M.pdf',
			'PowerPoint slides' => $date ? $this->slides($id, $date) : null,
		];
		$files = [];
		foreach ($paths as $label => $path) {
			$url = $path === null ? null : $this->urlFor($path);
			if ($url !== null) {
				if (str_starts_with($path, 'music/combined/')) {
					// A replacement keeps its filename. Give changed content a fresh browser URL.
					$version = @hash_file('sha256', $this->root . '/' . $path);
					if ($version) $url .= '?v=' . substr($version, 0, 16);
				}
				$files[] = ['label' => $label, 'url' => $url];
			}
		}
		return $files;
	}

	private function slides(int $id, string $date): ?string
	{
		$prefix = 'CTK ' . str_replace('-', '', $date) . ' ';
		$numbered = [];
		$legacy = [];
		foreach ($this->filenames('ppt') as $name) {
			if (!str_starts_with($name, $prefix) || !str_ends_with(strtolower($name), '.pptx') || !$this->path('ppt/' . $name)) {
				continue;
			}
			if (preg_match('/\.(-?\d+)\.pptx$/iD', $name, $match)) {
				if ((int) $match[1] === $id) {
					$numbered[] = $name;
				}
			} else {
				$legacy[] = $name;
			}
		}
		$candidates = $numbered ?: $legacy;
		return count($candidates) === 1 ? 'ppt/' . $candidates[0] : null;
	}

	private function recordings(string $directory, string $title): array
	{
		$prefix = $title . '.';
		$groups = [];
		foreach ($this->filenames($directory) as $name) {
			if (!str_starts_with($name, $prefix)
				|| !preg_match('/^(?:(?<part>(?:[DSATB][12]?)+)\.)?(?<extension>[a-z0-9]+)$/iD', substr($name, strlen($prefix)), $match)) {
				continue;
			}
			$extension = strtolower($match['extension']);
			if ($extension !== 'link' && !in_array($extension, $this->audioExt, true)) {
				continue;
			}
			$relative = $directory . '/' . $name;
			$part = $this->orderedPart(strtoupper($match['part']));
			if ($extension === 'link') {
				$url = $this->recordingUrl($relative);
				if ($url !== null) {
					$groups[$part]['urls'][] = $url;
				}
			} elseif ($url = $this->urlFor($relative)) {
				$groups[$part]['audio'][$extension][] = $url;
			}
		}
		uksort($groups, self::compareParts(...));
		$recordings = [];
		foreach ($groups as $part => $group) {
			$sources = [];
			foreach ($this->audioExt as $extension) {
				$sources = array_merge($sources, $group['audio'][$extension] ?? []);
			}
			$recordings[] = ['part' => $part, 'sources' => $sources, 'urls' => array_values(array_unique($group['urls'] ?? []))];
		}
		return $recordings;
	}

	private function orderedPart(string $part): string
	{
		preg_match_all('/[DSATB][12]?/', $part, $match);
		$voices = $match[0];
		usort($voices, self::compareParts(...));
		return implode('', $voices);
	}

	private static function compareParts(string $left, string $right): int
	{
		return strcmp(self::partOrder($left), self::partOrder($right));
	}

	private static function partOrder(string $part): string
	{
		return preg_replace_callback('/([DSATB])([12]?)/', static fn($voice) => self::PART_ORDER[$voice[1]] . ($voice[2] ?: '0'), $part);
	}

	private function recordingUrl(string $relative): ?string
	{
		$path = $this->path($relative);
		if ($path === null) {
			return null;
		}
		$text = file_get_contents($path, false, null, 0, 4097);
		if ($text === false || strlen($text) > 4096) {
			return null;
		}
		$url = trim(str_starts_with($text, "\xEF\xBB\xBF") ? substr($text, 3) : $text);
		return filter_var($url, FILTER_VALIDATE_URL) && in_array(strtolower((string) parse_url($url, PHP_URL_SCHEME)), ['http', 'https'], true)
			? $url : null;
	}

	private function isFilename(string $name): bool
	{
		return $name !== '' && $name !== '.' && $name !== '..'
			&& !str_contains($name, '/') && !str_contains($name, '\\') && !preg_match('/[\x00-\x1f]/', $name);
	}

	private function filenames(string $directory): array
	{
		if (!isset($this->files[$directory])) {
			$this->files[$directory] = [];
			$path = $this->path($directory, directory: true);
			if ($path !== null) {
				foreach (new DirectoryIterator($path) as $entry) {
					if ($entry->isFile()) {
						$this->files[$directory][] = $entry->getFilename();
					}
				}
				sort($this->files[$directory], SORT_STRING);
			}
		}
		return $this->files[$directory];
	}

	private function urlFor(string $relative): ?string
	{
		return $this->path($relative) === null ? null : '/data/' . implode('/', array_map(rawurlencode(...), explode('/', $relative)));
	}

	private function path(string $relative, bool $directory = false): ?string
	{
		if ($this->root === '') {
			return null;
		}
		$path = realpath($this->root . '/' . $relative);
		if ($path === false || !str_starts_with($path, $this->root . DIRECTORY_SEPARATOR)) {
			return null;
		}
		return ($directory ? is_dir($path) : is_file($path)) ? $path : null;
	}
}
