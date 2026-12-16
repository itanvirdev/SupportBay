<?php

declare(strict_types=1);

namespace SupportBay\Modules\Portal\Http\Controllers;

use InvalidArgumentException;
use RuntimeException;
use SupportBay\Core\Http\RestResponse;
use SupportBay\Modules\Portal\Services\AccountService;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

final class AccountController {
  private const NAMESPACE = 'sbay/v1';

  public function __construct(private readonly AccountService $account) {
  }

  public function registerRoutes(): void {
    $routes = [
      ['/portal/account', 'GET', 'show'],
      ['/portal/account/name', 'POST', 'updateName'],
      ['/portal/account/avatar', 'POST', 'uploadAvatar'],
      ['/portal/account/avatar', 'DELETE', 'removeAvatar'],
      ['/portal/account/password', 'POST', 'changePassword'],
    ];

    foreach ($routes as [$route, $method, $callback]) {
      register_rest_route(self::NAMESPACE, $route, [
        'methods'             => $method,
        'callback'            => [$this, $callback],
        'permission_callback' => [$this, 'permissions'],
      ]);
    }
  }

  public function permissions(): bool|WP_Error {
    return is_user_logged_in()
      ? true
      : new WP_Error('sbay_authentication_required', 'Authentication is required.', ['status' => 401]);
  }

  public function show(): WP_REST_Response {
    return $this->run(fn(): array => $this->account->account(), 'Account retrieved.');
  }

  public function updateName(WP_REST_Request $request): WP_REST_Response {
    return $this->run(fn(): array => $this->account->updateName(
      sanitize_text_field(wp_unslash((string) $request->get_param('first_name'))),
      sanitize_text_field(wp_unslash((string) $request->get_param('last_name'))),
    ), 'Name updated.');
  }

  public function uploadAvatar(WP_REST_Request $request): WP_REST_Response {
    $files = $request->get_file_params();

    return $this->run(
      fn(): array => $this->account->uploadAvatar($files['avatar'] ?? []),
      'Profile image updated.',
    );
  }

  public function removeAvatar(): WP_REST_Response {
    return $this->run(fn(): array => $this->account->removeAvatar(), 'Profile image removed.');
  }

  public function changePassword(WP_REST_Request $request): WP_REST_Response {
    return $this->run(function () use ($request): array {
      // Passwords are not sanitised: they must be used exactly as typed.
      $this->account->changePassword(
        (string) $request->get_param('current_password'),
        (string) $request->get_param('new_password'),
        (string) $request->get_param('confirm_password'),
      );

      return [];
    }, 'Password changed.');
  }

  /** @param callable(): array<string, mixed> $action */
  private function run(callable $action, string $message): WP_REST_Response {
    try {
      return RestResponse::success($action(), $message);
    } catch (InvalidArgumentException|RuntimeException $exception) {
      return RestResponse::error($exception->getMessage(), 'ACCOUNT_UPDATE_FAILED', [], 422);
    }
  }
}
