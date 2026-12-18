<?php

declare(strict_types=1);

namespace Choir\Events;

use Choir\Auth\AuthProblem;
use Choir\Media\ScoreMerger;
use InvalidArgumentException;
use RuntimeException;

final class EventScores
{
	public function __construct(private readonly EventStore $events, private readonly ScoreMerger $merger)
	{
	}

	public function combine(int $id, array $input): array
	{
		$revision = $input['revision'] ?? null;
		$part = $input['part'] ?? null;
		$replace = $input['replace'] ?? null;
		if ($id < 1 || array_diff_key($input, array_flip(['revision', 'part', 'scores', 'replace']))
			|| !is_string($revision) || !preg_match('/^[a-f0-9]{64}$/D', $revision)
			|| !in_array($part, ['V', 'M'], true)
			|| (array_key_exists('replace', $input) && (!is_string($replace) || !preg_match('/^[a-f0-9]{64}$/D', $replace)))) {
			throw new AuthProblem(400, 'Invalid score request. Reopen Combine Hymns.');
		}
		$scores = $this->scores($input['scores'] ?? null);
		return $this->events->withReviewedEvent($id, $revision, function () use ($id, $revision, $part, $scores, $replace) {
			try {
				$version = $this->merger->version($id, $part);
				$result = ['id' => $id, 'part' => $part];
				// Confirmation applies to this event, ordered draft and exact existing PDF only.
				$token = $version === null ? null : hash('sha256', json_encode(
					[$id, $revision, $part, $scores, $version], JSON_THROW_ON_ERROR
				));
				if ($replace === null && $token !== null) {
					return $result + ['confirmReplace' => $token];
				}
				if ($replace !== $token) {
					throw new AuthProblem(409, 'The score changed. Review the current file before replacing it.');
				}

				$pages = $this->merger->combine($id, $part, $scores, $version);
				return $result + ['pages' => $pages, 'replaced' => $version !== null];
			} catch (AuthProblem $error) {
				throw $error;
			} catch (InvalidArgumentException | RuntimeException $error) {
				throw new AuthProblem($error->getCode() === 409 ? 409 : 422, $error->getMessage());
			}
		});
	}

	private function scores(mixed $items): array
	{
		if (!is_array($items) || !array_is_list($items) || !$items) {
			throw new AuthProblem(422, 'Choose at least one score.');
		}
		$scores = [];
		foreach ($items as $index => $item) {
			if (!$item instanceof \stdClass || count((array) $item) !== 2
				|| !in_array($item->book ?? null, ['Hymns', 'Psalms'], true)
				|| !is_string($item->title ?? null) || trim($item->title) === ''
				|| preg_match_all('/./us', $item->title) > 255 || preg_match('~[/\\\\:\x00-\x1f]~', $item->title)) {
				throw new AuthProblem(422, 'Invalid score at position ' . ($index + 1) . '.');
			}
			$scores[] = ['book' => $item->book, 'title' => $item->title];
		}
		return $scores;
	}
}
