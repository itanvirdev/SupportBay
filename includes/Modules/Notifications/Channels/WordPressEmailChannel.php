<?php

declare(strict_types=1);

namespace SupportBay\Modules\Notifications\Channels;

use SupportBay\Modules\Notifications\Contracts\NotificationChannel;
use SupportBay\Modules\Notifications\Data\NotificationData;
use SupportBay\Modules\Notifications\Services\EmailLayout;

final class WordPressEmailChannel implements NotificationChannel {
  public function __construct(private readonly EmailLayout $layout) {}

  public function channel(): string {
    return 'email';
  }

  public function provider(): ?string {
    return 'wordpress';
  }

  public function send(NotificationData $notification): bool {
    $isHtml = array_filter(
      $notification->headers(),
      static fn(string $header): bool => stripos($header, 'text/html') !== false,
    ) !== [];

    return wp_mail(
      $notification->recipient(),
      $notification->subject(),
      $isHtml ? $this->layout->wrap($notification->content()) : $notification->content(),
      $notification->headers(),
    );
  }
}
