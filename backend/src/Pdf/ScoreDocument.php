<?php

declare(strict_types=1);

namespace Choir\Pdf;

use RuntimeException;
use setasign\Fpdi\Fpdi;

require_once dirname(__DIR__, 2) . '/lib/fpdf/fpdf.php';
require_once dirname(__DIR__, 2) . '/lib/fpdi/src/autoload.php';

class ScoreDocument extends Fpdi
{
	/** Append every visible page at its original size. Return dimensions in millimetres. */
	public function appendScore(string $file, ?string &$version = null): array
	{
		$count = $this->setSourceFile($file);
		if ($version !== null) {
			$catalogue = $this->getPdfReader($this->currentReaderId)->getPdfVersion();
			if (version_compare($catalogue, $version, '>')) {
				$version = $catalogue;
			}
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
		return $pages;
	}

	// FPDI can still be reading a source's fonts and images during Output().
	public function currentSource(): ?string
	{
		return $this->currentReaderId;
	}
}
