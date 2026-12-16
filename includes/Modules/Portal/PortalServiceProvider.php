<?php

declare(strict_types=1);

namespace SupportBay\Modules\Portal;

use SupportBay\Core\Container\Container;
use SupportBay\Core\Foundation\ServiceProvider;
use SupportBay\Modules\Portal\Http\Controllers\AccountController;
use SupportBay\Modules\Portal\Http\Controllers\PortalController;
use SupportBay\Modules\Portal\Http\PortalPage;
use SupportBay\Modules\Portal\Services\AccountService;
use SupportBay\Modules\Portal\Services\PortalService;

final class PortalServiceProvider extends ServiceProvider {
  public function register(Container $container): void {
    $container->singleton(PortalService::class);
    $container->singleton(AccountService::class);
    $container->singleton(AccountController::class);
    $container->singleton(PortalController::class);
    $container->singleton(PortalPage::class);
  }

  public function boot(Container $container): void {
    $controller = $container->get(PortalController::class);

    add_action(
      'rest_api_init',
      [$controller, 'registerRoutes']
    );

    add_action(
      'rest_api_init',
      [$container->get(AccountController::class), 'registerRoutes']
    );

    add_filter('pre_get_avatar_data', [$this, 'customAvatar'], 10, 2);

    add_filter(
      'rest_pre_serve_request',
      [$controller, 'serveDownload'],
      10,
      4,
    );

    $container->get(PortalPage::class)->register();
  }

  /**
   * Use the image a user uploaded through the SupportBay portal.
   *
   * @param array<string, mixed> $args
   * @param mixed $idOrEmail
   * @return array<string, mixed>
   */
  public function customAvatar(array $args, $idOrEmail): array {
    $user = match (true) {
      $idOrEmail instanceof \WP_User => $idOrEmail,
      is_numeric($idOrEmail) => get_user_by('id', (int) $idOrEmail),
      is_string($idOrEmail) && is_email($idOrEmail) => get_user_by('email', $idOrEmail),
      default => false,
    };

    if (! $user) {
      return $args;
    }

    $url = (string) get_user_meta($user->ID, AccountService::META_AVATAR_URL, true);

    if ($url !== '') {
      $args['url'] = $url;
      $args['found_avatar'] = true;
    }

    return $args;
  }
}
