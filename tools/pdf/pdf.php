<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
	http_response_code(404);
	exit;
}

final class PdfTool
{
	private const HELP = <<<'HELP'
Choir score PDFs

  php tools/pdf/pdf.php                         Show this help
  php tools/pdf/pdf.php scan [--dir PATH] [--csv]
  php tools/pdf/pdf.php convert [--dir PATH]
  php tools/pdf/pdf.php menu                    Interactive launcher
  php tools/pdf/pdf.php help                    Also -h or --help

scan       Check every PDF recursively with FPDI. List versions above 1.4,
           incompatible scores and unreadable files. No PDF changes.
           Version includes catalogue upgrades beyond the file header.
--dir PATH Use a different scores root (default: public_html/data/music/scores).
           Quote paths containing spaces. Subfolders are preserved.
--csv      Save the full scan in tools/pdf/pdf-reports/YYYYMMDD-HHMMSS.csv.

convert    Scan first, then choose all above 1.4, FPDI-incompatible scores,
           individual numbers or Cancel. Unreadable files are skipped.
           Type YES to confirm replacement. A CSV is saved automatically.

Each confirmed batch uses the same Singapore timestamp under tools/pdf/.
  pdf-backup/YYYYMMDD-HHMMSS/   Originals
  pdf-upload/YYYYMMDD-HHMMSS/   Verified PDF 1.4 copies for manual upload
The selected source files also receive the verified copies. No automatic upload.

Requires PHP 8.1+ with FPDF and FPDI. Conversion needs Ghostscript
(gswin64c on Windows, gs elsewhere) and qpdf on PATH.
HELP;

	public function run(array $args): int
	{
		$command = array_shift($args) ?? 'help';
		if (in_array($command, ['help', '-h', '--help'], true)) {
			echo self::HELP, "\n";
			return 0;
		}
		if ($command === 'menu') {
			$command = match ($this->ask("[1] Scan   [2] Convert   [3] Help   [0] Exit\nChoice")) {
				'1' => 'scan', '2' => 'convert', '3' => 'help', default => '',
			};
			return $command === '' ? 0 : $this->run([$command]);
		}
		if (!in_array($command, ['scan', 'convert'], true)) {
			throw new InvalidArgumentException('Unknown command. Run pdf.php help for usage.');
		}
		$directory = dirname(__DIR__, 2) . '/public_html/data/music/scores';
		$csv = false;
		while ($args) {
			$option = array_shift($args);
			if ($option === '--dir' && isset($args[0]) && trim($args[0]) !== '' && !str_starts_with($args[0], '--')) {
				$directory = array_shift($args);
			} elseif ($option === '--csv' && $command === 'scan') {
				$csv = true;
			} else {
				throw new InvalidArgumentException("Invalid or incomplete option $option. Run pdf.php help for usage.");
			}
		}
		$root = realpath($directory);
		if (!$root || !is_dir($root)) {
			throw new InvalidArgumentException("Cannot find directory $directory");
		}
		// Never allow a run to include the tool's backups or previous uploads.
		$rootPath = strtolower(rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR);
		foreach (['pdf-backup', 'pdf-upload'] as $folder) {
			$output = strtolower(__DIR__ . DIRECTORY_SEPARATOR . $folder . DIRECTORY_SEPARATOR);
			if (str_starts_with($output, $rootPath) || str_starts_with($rootPath, $output)) {
				throw new InvalidArgumentException('Choose a scores directory separate from backups and uploads.');
			}
		}
		$this->loadLibraries();
		echo "Scanning $root with FPDI ", ScoreReader::VERSION, " ...\n";
		$rows = ScoreScanner::scan($root);
		$candidates = $this->summary($rows);
		$failed = in_array('Unreadable', array_column($rows, 'status'), true);
		$selection = $command === 'convert' && $candidates ? $this->select($candidates, $rows) : [];
		$batch = date('Ymd-His');
		if ($selection) {
			$converter = new PdfConverter($batch);
			echo "Backup  $converter->backup\nUpload  $converter->upload\n";
			$count = 0;
			foreach ($selection as $name) {
				try {
					$converter->convert($root, $name, $rows[$name]);
					$rows[$name]['result'] = 'Converted to 1.4';
					echo "Converted  $name\n";
					++$count;
				} catch (Throwable $error) {
					$failed = true;
					$rows[$name]['result'] = 'Failed: ' . $error->getMessage();
					fwrite(STDERR, "Failed     $name\n" . $error->getMessage() . "\n");
				}
			}
			echo "Converted $count of ", count($selection), " selected PDFs.\n";
		} elseif ($command === 'convert') {
			echo "No files changed.\n";
		}
		if ($csv || $selection) {
			$this->report($batch, $rows);
		}
		return $failed ? 1 : 0;
	}

	private function loadLibraries(): void
	{
		$legacy = dirname(__DIR__, 3) . '/choir design/pdf';
		if (is_file(__DIR__ . '/vendor/autoload.php')) {
			require __DIR__ . '/vendor/autoload.php';
		} elseif (is_file($legacy . '/fpdf/fpdf.php') && is_file($legacy . '/fpdi/src/autoload.php')) {
			require $legacy . '/fpdf/fpdf.php';
			require $legacy . '/fpdi/src/autoload.php';
		} else {
			throw new RuntimeException('FPDF and FPDI are missing. Run composer install in tools/pdf.');
		}
		require __DIR__ . '/ScoreScanner.php';
		require __DIR__ . '/PdfConverter.php';
	}

	private function summary(array $rows): array
	{
		$candidates = [];
		$above = $incompatible = $unreadable = 0;
		printf("%4s  %-7s %-14s %s\n", '#', 'Version', 'FPDI', 'File');
		foreach ($rows as $name => $row) {
			if (!$row['above'] && $row['status'] === 'Compatible') {
				continue;
			}
			$above += (int) $row['above'];
			$incompatible += (int) ($row['status'] === 'Incompatible');
			$number = '-';
			if ($row['status'] === 'Unreadable') {
				++$unreadable;
			} else {
				$number = count($candidates) + 1;
				$candidates[$number] = $name;
			}
			printf("%4s  %-7s %-14s %s\n", $number, $row['version'], $row['status'], $name);
			if ($row['note'] !== '') {
				echo "                              ", $row['note'], "\n";
			}
		}
		echo "\nScanned ", count($rows), " PDFs. Above 1.4: $above. FPDI incompatible: $incompatible. Unreadable: $unreadable.\n";
		return $candidates;
	}

	private function select(array $candidates, array $rows): array
	{
		echo "\n[1] All above version 1.4\n[2] FPDI-incompatible only\n[3] Select by number\n[0] Cancel\n";
		$choice = $this->ask('Choice');
		if ($choice === '3') {
			$numbers = preg_split('/[\s,]+/', $this->ask('File numbers (e.g. 1,3,5)'), -1, PREG_SPLIT_NO_EMPTY);
			if (array_diff($numbers, array_keys($candidates))) {
				throw new InvalidArgumentException('Invalid file number. Nothing changed.');
			}
			$selection = array_intersect_key($candidates, array_flip($numbers));
		} else {
			$selection = array_filter($candidates, fn($name) => match ($choice) {
				'1' => $rows[$name]['above'],
				'2' => $rows[$name]['status'] === 'Incompatible',
				default => false,
			});
		}
		if (!$selection) {
			return [];
		}
		echo "Selected files\n  ", implode("\n  ", $selection), "\n";
		$confirm = $this->ask('Back up and replace ' . count($selection) . ' source PDF(s)? Type YES to proceed');
		return $confirm === 'YES' ? $selection : [];
	}

	private function ask(string $prompt): string
	{
		echo "$prompt > ";
		return trim((string) fgets(STDIN));
	}

	private function report(string $batch, array $rows): void
	{
		$directory = __DIR__ . '/pdf-reports';
		if (!is_dir($directory)) {
			mkdir($directory);
		}
		$file = "$directory/$batch.csv";
		$output = fopen($file, 'xb');
		try {
			fputcsv($output, ['File', 'Header', 'Version', 'Above 1.4', 'FPDI', 'Diagnostic', 'Result'], ',', '"', '');
			foreach ($rows as $name => $row) {
				$above = $row['version'] === '?' ? '?' : ($row['above'] ? 'Yes' : 'No');
				$fields = [$name, $row['header'], $row['version'], $above, $row['status'], $row['note'], $row['result'] ?? 'Unchanged'];
				$safe = array_map(static fn($text) => preg_match('/^\s*[=+@-]/', $text) ? "'" . $text : $text, $fields);
				fputcsv($output, $safe, ',', '"', '');
			}
		} finally {
			fclose($output);
		}
		echo "Report  $file\n";
	}
}

date_default_timezone_set('Asia/Singapore');
set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
	if (!(error_reporting() & $level)) {
		return false;
	}
	throw new ErrorException($message, 0, $level, $file, $line);
});
try {
	exit((new PdfTool())->run(array_slice($argv, 1)));
} catch (Throwable $error) {
	fwrite(STDERR, $error->getMessage() . "\n");
	exit(1);
}
