<?php

declare(strict_types=1);

namespace SupportBay\Modules\Messages\Services;

use SupportBay\Modules\Messages\Entities\Message;

/**
 * Picks the part of a long conversation that is sent to the browser.
 *
 * The first message (the starter) is always part of the first page. Later
 * pages hold the messages that came before a given message id.
 */
final class MessageWindow {
  public const DEFAULT_LIMIT = 20;
  public const MAX_LIMIT = 100;

  /**
   * @param Message[] $messages Messages ordered oldest first.
   * @return array{items:Message[],total:int}
   */
  public static function slice(array $messages, int $limit = self::DEFAULT_LIMIT, int $beforeId = 0): array {
    $messages = array_values($messages);
    $total = count($messages);
    $limit = max(1, min(self::MAX_LIMIT, $limit));

    if ($total === 0) {
      return ['items' => [], 'total' => 0];
    }

    $starter = $messages[0];
    $rest = array_slice($messages, 1);

    if ($beforeId > 0) {
      $older = array_values(array_filter(
        $rest,
        static fn(Message $message): bool => $message->id() < $beforeId,
      ));

      return ['items' => array_slice($older, -$limit), 'total' => $total];
    }

    if (count($rest) <= $limit) {
      return ['items' => $messages, 'total' => $total];
    }

    return ['items' => array_merge([$starter], array_slice($rest, -$limit)), 'total' => $total];
  }
}
