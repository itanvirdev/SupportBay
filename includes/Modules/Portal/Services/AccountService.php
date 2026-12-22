<?php

declare(strict_types=1);

namespace SupportBay\Modules\Portal\Services;

use InvalidArgumentException;
use RuntimeException;
use SupportBay\Modules\Customers\Repositories\CustomerRepository;
use WP_User;

/**
 * Account actions for the signed-in portal user: name, profile image, password.
 */
final class AccountService {
  public const META_AVATAR_URL = 'sbay_avatar_url';
  public const META_AVATAR_ID = 'sbay_avatar_id';
  private const ATTACHMENT_FLAG = '_sbay_avatar';
  private const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
  private const MIN_PASSWORD_LENGTH = 8;

  public function __construct(
    private readonly PortalService $portal,
    private readonly CustomerRepository $customers,
  ) {
  }

  /** @return array<string, mixed> */
  public function account(): array {
    $user = $this->user();
    $customer = $this->portal->currentCustomer();

    return [
      'first_name'   => (string) get_user_meta($user->ID, 'first_name', true),
      'last_name'    => (string) get_user_meta($user->ID, 'last_name', true),
      'display_name' => (string) $user->display_name,
      'email'        => (string) $user->user_email,
      'avatar_url'   => $customer->avatarUrl() ?: get_avatar_url($user->ID, ['size' => 96]),
      'has_custom_avatar' => (bool) get_user_meta($user->ID, self::META_AVATAR_URL, true),
    ];
  }

  /** @return array<string, mixed> */
  public function updateName(string $firstName, string $lastName): array {
    $user = $this->user();
    $firstName = trim($firstName);
    $lastName = trim($lastName);

    if ($firstName === '' || $lastName === '') {
      throw new InvalidArgumentException('First name and last name are required.');
    }

    if ($this->length($firstName) > 100 || $this->length($lastName) > 100) {
      throw new InvalidArgumentException('Names must be 100 characters or fewer.');
    }

    $result = wp_update_user([
      'ID'           => $user->ID,
      'first_name'   => $firstName,
      'last_name'    => $lastName,
      'display_name' => trim($firstName . ' ' . $lastName),
    ]);

    if (is_wp_error($result)) {
      throw new RuntimeException(esc_html($result->get_error_message()));
    }

    return $this->account();
  }

  /**
   * @param array<string, mixed> $file One entry from $_FILES.
   * @return array<string, mixed>
   */
  public function uploadAvatar(array $file): array {
    $user = $this->user();

    if (empty($file['tmp_name']) || ! empty($file['error'])) {
      throw new InvalidArgumentException('Please choose an image to upload.');
    }

    if ((int) ($file['size'] ?? 0) > self::MAX_AVATAR_BYTES) {
      throw new InvalidArgumentException('The image must be 2 MB or smaller.');
    }

    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';

    $uploaded = wp_handle_upload($file, [
      'test_form' => false,
      'mimes'     => [
        'jpg|jpeg|jpe' => 'image/jpeg',
        'png'          => 'image/png',
        'gif'          => 'image/gif',
        'webp'         => 'image/webp',
      ],
    ]);

    if (! is_array($uploaded) || isset($uploaded['error'])) {
      throw new InvalidArgumentException(
        is_array($uploaded) ? esc_html((string) $uploaded['error']) : 'The image could not be uploaded.'
      );
    }

    $attachmentId = wp_insert_attachment([
      'post_mime_type' => (string) $uploaded['type'],
      'post_title'     => 'SupportBay avatar',
      'post_status'    => 'inherit',
      'post_author'    => $user->ID,
    ], (string) $uploaded['file']);

    if (is_wp_error($attachmentId) || (int) $attachmentId <= 0) {
      throw new RuntimeException('The image could not be saved.');
    }

    wp_update_attachment_metadata(
      $attachmentId,
      wp_generate_attachment_metadata($attachmentId, (string) $uploaded['file'])
    );
    update_post_meta($attachmentId, self::ATTACHMENT_FLAG, 1);

    $url = wp_get_attachment_image_url($attachmentId, 'thumbnail') ?: (string) $uploaded['url'];

    $this->discardPreviousAvatar($user->ID);
    update_user_meta($user->ID, self::META_AVATAR_ID, $attachmentId);
    update_user_meta($user->ID, self::META_AVATAR_URL, esc_url_raw($url));
    $this->customers->update($this->portal->currentCustomer()->id(), [
      'avatar_url' => esc_url_raw($url),
    ]);

    return $this->account();
  }

  /** @return array<string, mixed> */
  public function removeAvatar(): array {
    $user = $this->user();
    $this->discardPreviousAvatar($user->ID);
    delete_user_meta($user->ID, self::META_AVATAR_ID);
    delete_user_meta($user->ID, self::META_AVATAR_URL);
    $this->customers->update($this->portal->currentCustomer()->id(), [
      'avatar_url' => null,
    ]);

    return $this->account();
  }

  public function changePassword(
    string $current,
    string $new,
    string $confirm,
  ): void {
    $user = $this->user();

    if ($current === '' || $new === '' || $confirm === '') {
      throw new InvalidArgumentException('Please fill in all password fields.');
    }

    if (! wp_check_password($current, $user->user_pass, $user->ID)) {
      throw new InvalidArgumentException('Your current password is incorrect.');
    }

    if ($this->length($new) < self::MIN_PASSWORD_LENGTH) {
      throw new InvalidArgumentException(
        sprintf('The new password must be at least %d characters.', (int) self::MIN_PASSWORD_LENGTH)
      );
    }

    if ($new !== $confirm) {
      throw new InvalidArgumentException('The new passwords do not match.');
    }

    if ($new === $current) {
      throw new InvalidArgumentException('Choose a password different from the current one.');
    }

    wp_set_password($new, $user->ID);
    // wp_set_password() ends every session; keep this one signed in.
    wp_clear_auth_cookie();
    wp_set_current_user($user->ID);
    wp_set_auth_cookie($user->ID, true);
  }

  private function discardPreviousAvatar(int $userId): void {
    $previous = (int) get_user_meta($userId, self::META_AVATAR_ID, true);

    if ($previous > 0 && get_post_meta($previous, self::ATTACHMENT_FLAG, true)) {
      wp_delete_attachment($previous, true);
    }
  }

  private function user(): WP_User {
    $user = wp_get_current_user();

    if (! $user instanceof WP_User || $user->ID <= 0) {
      throw new RuntimeException('Authentication is required.');
    }

    return $user;
  }

  private function length(string $value): int {
    return function_exists('mb_strlen') ? mb_strlen($value) : strlen($value);
  }
}
