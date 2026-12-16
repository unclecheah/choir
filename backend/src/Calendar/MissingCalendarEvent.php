<?php

declare(strict_types=1);

namespace Choir\Calendar;

use RuntimeException;

final class MissingCalendarEvent extends RuntimeException
{
	public function __construct(public readonly string $eventId)
	{
		parent::__construct('The linked calendar entry is missing.');
	}
}
