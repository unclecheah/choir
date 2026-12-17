<?php

declare(strict_types=1);

final class PdfConverter
{
	private readonly string $gs;
	public readonly string $backup;
	public readonly string $upload;

	public function __construct(string $batch)
	{
		$this->gs = PHP_OS_FAMILY === 'Windows' ? 'gswin64c' : 'gs';
		$this->run([$this->gs, '--version']);
		$this->run(['qpdf', '--version']);
		$this->backup = __DIR__ . '/pdf-backup/' . $batch;
		$this->upload = __DIR__ . '/pdf-upload/' . $batch;
		// Exclusive batch directories keep previous runs intact even on a timestamp collision.
		mkdir($this->backup, 0755, true);
		mkdir($this->upload, 0755, true);
	}

	public function convert(string $root, string $name, array $row): void
	{
		$source = $root . '/' . $name;
		$backup = $this->backup . '/' . $name;
		$upload = $this->upload . '/' . $name;
		$this->checkSource($source, $row['hash']);
		$this->copyVerified($source, $backup, $row['hash']);

		// Keep the replacement beside the source so the last rename stays on one filesystem.
		$temp = tempnam(dirname($source), 'pdf');
		$expanded = null;
		try {
			$input = $backup;
			if ($row['status'] === 'Incompatible') {
				// Let FPDI measure the original pages even when the xref stream blocks it.
				$expanded = tempnam(sys_get_temp_dir(), 'xref');
				$this->run(['qpdf', '--object-streams=disable', $backup, $expanded], allowWarnings: true);
				$input = $expanded;
			}
			$version = ScoreScanner::header($input);
			$original = (new ScoreReader())->check($input, $version);
			$this->writePdf($input, $temp);
			$this->verify($temp, $original);
			$hash = hash_file('sha256', $temp);
			$this->copyVerified($temp, $upload, $hash);
			try {
				$this->checkSource($source, $row['hash']);
				if (PHP_OS_FAMILY !== 'Windows') {
					chmod($temp, fileperms($source) & 0777);
				}
				rename($temp, $source);
			} catch (Throwable $error) {
				unlink($upload);
				throw $error;
			}
		} finally {
			foreach ([$expanded, $temp] as $path) {
				if ($path && is_file($path)) {
					unlink($path);
				}
			}
		}
	}

	private function checkSource(string $source, string $hash): void
	{
		clearstatcache(true, $source);
		if (is_link($source) || hash_file('sha256', $source) !== $hash) {
			throw new RuntimeException('Source changed since scanning. Scan again.');
		}
	}

	private function copyVerified(string $from, string $to, string $hash): void
	{
		if (!is_dir(dirname($to))) {
			mkdir(dirname($to), 0755, true);
		}
		try {
			if (!copy($from, $to) || hash_file('sha256', $to) !== $hash) {
				throw new RuntimeException("Copy verification failed for $to");
			}
		} catch (Throwable $error) {
			if (is_file($to)) {
				unlink($to);
			}
			throw $error;
		}
	}

	private function writePdf(string $input, string $temp): void
	{
		// Reading via stdin also handles long Windows paths and special characters in hymn titles.
		$args = [
			$this->gs, '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-dPDFSTOPONERROR',
			'-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.4', '-dAutoRotatePages=/None',
			'-dDownsampleColorImages=false', '-dDownsampleGrayImages=false', '-dDownsampleMonoImages=false',
			'-dAutoFilterGrayImages=false', '-dGrayImageFilter=/FlateEncode',
			'-dAutoFilterColorImages=false', '-dColorImageFilter=/FlateEncode',
			'-sOutputFile=' . str_replace('%', '%%', $temp),
		];
		$this->run([...$args, '-'], input: $input);
		try {
			$this->run(['qpdf', '--check', $temp]);
		} catch (RuntimeException $error) {
			if (!str_contains(strtolower($error->getMessage()), 'invalid jpeg data')) {
				throw $error;
			}
			// Some scans carry malformed JPEG streams. Decode them and use lossless compression.
			$this->run([...$args, '-dPassThroughJPEGImages=false', '-'], input: $input);
			$this->run(['qpdf', '--check', $temp]);
		}
	}

	private function verify(string $path, array $original): void
	{
		$version = ScoreScanner::header($path);
		$converted = (new ScoreReader())->check($path, $version);
		if ($version !== '1.4' || count($original) !== count($converted)) {
			throw new RuntimeException('Unexpected PDF version or page count.');
		}
		foreach ($original as $index => [$width, $height]) {
			[$w, $h] = $converted[$index];
			if (abs($w - $width) > 0.1 || abs($h - $height) > 0.1) {
				throw new RuntimeException('Page dimensions changed on page ' . ($index + 1));
			}
		}
	}

	private function run(array $args, bool $allowWarnings = false, ?string $input = null): void
	{
		$streams = [1 => ['pipe', 'w'], 2 => ['redirect', 1]];
		if ($input !== null) {
			$streams[0] = ['file', $input, 'rb'];
		}
		$process = proc_open($args, $streams, $pipes, options: ['bypass_shell' => true]);
		$message = trim(stream_get_contents($pipes[1]));
		fclose($pipes[1]);
		$code = proc_close($process);
		if ($allowWarnings && $code === 3) {
			fwrite(STDERR, "$message\n");
		} elseif ($code !== 0) {
			throw new RuntimeException("$args[0] failed ($code). $message");
		}
	}
}
