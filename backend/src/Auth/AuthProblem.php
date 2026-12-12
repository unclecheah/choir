<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthProblem extends \RuntimeException
{
	public function __construct(public readonly int $status, string $message)
	{
		parent::__construct($message);
	}
}
