<?php

declare(strict_types=1);

use Choir\Media\ScoreMerger;
use Choir\Pdf\ScoreDocument;

if (PHP_SAPI !== 'cli') {
	http_response_code(404);
	exit;
}

require_once dirname(__DIR__) . '/src/Pdf/ScoreDocument.php';
require_once dirname(__DIR__) . '/src/Media/ScoreMerger.php';

final class ScoreMergerTest
{
	public function run(): void
	{
		$root = sys_get_temp_dir() . '/choir-merge-' . bin2hex(random_bytes(12));
		if (!mkdir($root, 0700)) {
			throw new RuntimeException('Cannot create test folder.');
		}
		try {
			mkdir("$root/scores");
			mkdir("$root/scores/Hymns");
			mkdir("$root/scores/Psalms");
			$this->checkMerge($root);
		} finally {
			foreach (['combined', 'scores/Hymns', 'scores/Psalms'] as $folder) {
				$path = "$root/$folder";
				if (!is_dir($path)) {
					continue;
				}
				foreach (new FilesystemIterator($path) as $file) {
					unlink($file->getPathname());
				}
				rmdir($path);
			}
			rmdir("$root/scores");
			rmdir($root);
		}
	}

	private function checkMerge(string $root): void
	{
		$title = "King's Song [F6]";
		$hymn = ['book' => 'Hymns', 'title' => $title];
		$psalm = ['book' => 'Psalms', 'title' => $title];
		$this->fixture("$root/scores/Hymns/$title.pdf", [[140, 210], [240, 150]]);
		$this->fixture("$root/scores/Psalms/$title.pdf", [[180, 180]]);
		file_put_contents("$root/scores/Hymns/Broken.pdf", 'Invalid PDF');
		$merger = new ScoreMerger($root);
		$voice = "$root/combined/42.V.pdf";
		$music = "$root/combined/42.M.pdf";

		$count = $merger->combine(42, 'V', [$hymn, $psalm, $hymn]);
		$this->expect($count === 5, 'Incorrect page count.');
		$this->dimensions($voice, [[140, 210], [240, 150], [180, 180], [140, 210], [240, 150]]);
		$this->expect(!str_contains(file_get_contents($voice), '/Outlines'), 'Unexpected bookmarks.');
		$merger->combine(42, 'M', [$psalm]);
		$this->dimensions($music, [[180, 180]]);
		$original = hash_file('sha256', $voice);
		$other = hash_file('sha256', $music);

		foreach ([
			[42, 'V', [], 'at least one'],
			[0, 'V', [$hymn], 'Invalid event'],
			[42, 'X', [$hymn], 'Invalid event'],
			[42, 'V', [['book' => '..', 'title' => $title]], 'position 1'],
			[42, 'V', [$hymn, ['book' => 'Hymns', 'title' => '../x']], 'position 2'],
			[42, 'V', [['book' => 'Hymns', 'title' => 'broken']], 'Hymns/broken.pdf'],
			[42, 'V', [$hymn, ['book' => 'Hymns', 'title' => 'Missing']], 'Hymns/Missing.pdf'],
			[42, 'V', [$psalm, ['book' => 'Hymns', 'title' => 'Broken'], $hymn], 'Hymns/Broken.pdf'],
		] as [$id, $part, $scores, $expected]) {
			$this->fails(fn() => $merger->combine($id, $part, $scores), $expected);
			$this->expect(hash_file('sha256', $voice) === $original, 'Previous score changed on failure.');
		}

		// A directory at the final filename prevents publication after the temporary write.
		mkdir("$root/combined/43.V.pdf");
		$this->fails(fn() => $merger->combine(43, 'V', [$psalm]), 'Cannot publish 43.V.pdf');
		rmdir("$root/combined/43.V.pdf");
		$this->expect(scandir("$root/combined") === ['.', '..', '42.M.pdf', '42.V.pdf'], 'Unexpected leftover file.');
		$this->fails(fn() => $merger->combine(42, 'V', [$psalm]), 'Score changed');
		$this->fails(fn() => $merger->combine(42, 'V', [$psalm], $other), 'Score changed');
		$this->expect(hash_file('sha256', $voice) === $original, 'Unconfirmed overwrite.');
		$merger->combine(42, 'V', [$psalm, $hymn], $original);
		$this->dimensions($voice, [[180, 180], [140, 210], [240, 150]]);
		$this->expect(hash_file('sha256', $music) === $other, 'Musician score changed during vocal replacement.');
		echo "Score merger tests passed.\n";
	}

	private function fixture(string $path, array $sizes): void
	{
		$pdf = new FPDF();
		foreach ($sizes as [$width, $height]) {
			$pdf->AddPage($width > $height ? 'L' : 'P', [$width, $height]);
			$pdf->Rect(5, 5, $width - 10, $height - 10);
		}
		$pdf->Output('F', $path);
	}

	private function dimensions(string $path, array $expected): void
	{
		$pdf = new ScoreDocument();
		try {
			$pages = $pdf->appendScore($path);
			$this->expect(count($pages) === count($expected), 'Unexpected number of pages.');
			foreach ($expected as $index => [$width, $height]) {
				[$w, $h] = $pages[$index];
				$this->expect(abs($w - $width) < 0.01 && abs($h - $height) < 0.01, 'Page order or size changed.');
			}
		} finally {
			$pdf->cleanUp(true);
		}
	}

	private function fails(callable $action, string $expected): void
	{
		try {
			$action();
		} catch (InvalidArgumentException | RuntimeException $error) {
			$this->expect(str_contains($error->getMessage(), $expected), $error->getMessage());
			return;
		}
		throw new RuntimeException("Expected failure containing $expected");
	}

	private function expect(bool $pass, string $message): void
	{
		if (!$pass) {
			throw new RuntimeException($message);
		}
	}
}

(new ScoreMergerTest())->run();
