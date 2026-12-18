<?php

declare(strict_types=1);

namespace SupportBay\Modules\Settings\Services;

use WP_User;

/**
 * Replaces the single "Role" dropdown on the WordPress user profile screens with a
 * checkbox list so a user can hold several roles. Controlled by the General setting
 * "Enable multiple role selector for users".
 */
final class MultiRoleSelectorService {
  private const FIELD = 'sbay_user_roles';
  private const NONCE = 'sbay_user_roles_nonce';

  public function __construct(private readonly GeneralSettingsService $settings) {}

  public function register(): void {
    add_action('show_user_profile', [$this, 'render']);
    add_action('edit_user_profile', [$this, 'render']);
    add_action('profile_update', [$this, 'save'], 20, 1);
  }

  private function active(WP_User $user): bool {
    return $this->settings->multipleRoleSelectorEnabled() && current_user_can('promote_user', $user->ID);
  }

  public function render(WP_User $user): void {
    if (! $this->active($user)) { return; }
    $roles = get_editable_roles();
    if ($roles === []) { return; }
    $current = (array) $user->roles;
    $isSelf = $user->ID === get_current_user_id() && ! is_super_admin();

    wp_nonce_field('sbay_user_roles_' . $user->ID, self::NONCE);
    echo '<h2>' . esc_html__('Roles', 'supportbay') . '</h2>';
    echo '<table class="form-table" role="presentation"><tr><th>' . esc_html__('User Roles', 'supportbay') . '</th><td>';
    echo '<div class="sbay-role-selector" style="background:#fff;border:1px solid #dcdcde;padding:12px 16px;max-width:520px">';
    foreach ($roles as $slug => $details) {
      $locked = $isSelf && $slug === 'administrator' && in_array('administrator', $current, true);
      echo '<label style="display:block;margin:6px 0"><input type="checkbox" name="' . esc_attr(self::FIELD) . '[]" value="' . esc_attr((string) $slug) . '"'
        . checked(in_array($slug, $current, true), true, false) . ($locked ? ' onclick="return false" title="' . esc_attr__('You cannot remove your own administrator role.', 'supportbay') . '"' : '') . '> '
        . esc_html(translate_user_role((string) $details['name'])) . '</label>';
    }
    echo '</div></td></tr></table>';
    // The core single-role dropdown is replaced by the list above.
    echo '<style>.user-role-wrap{display:none}</style>';
    echo '<script>document.addEventListener("DOMContentLoaded",function(){var s=document.getElementById("role");if(s){s.disabled=true;}});</script>';
  }

  public function save(int $userId): void {
    if (! isset($_POST[self::FIELD], $_POST[self::NONCE]) || ! is_array($_POST[self::FIELD])) { return; }
    if (! wp_verify_nonce(sanitize_text_field(wp_unslash((string) $_POST[self::NONCE])), 'sbay_user_roles_' . $userId)) { return; }
    $user = get_userdata($userId);
    if (! $user instanceof WP_User || ! $this->active($user)) { return; }

    $editable = array_keys(get_editable_roles());
    $selected = array_values(array_intersect($editable, array_map('sanitize_key', wp_unslash($_POST[self::FIELD]))));
    // Roles this user may not manage stay untouched.
    $kept = array_values(array_diff((array) $user->roles, $editable));
    if ($userId === get_current_user_id() && ! is_super_admin() && in_array('administrator', (array) $user->roles, true)) {
      $selected[] = 'administrator';
    }
    $final = array_values(array_unique(array_merge($kept, $selected)));
    if ($final === [] || $final === array_values((array) $user->roles)) { return; }

    $primary = array_shift($final);
    $user->set_role($primary);
    foreach ($final as $role) { $user->add_role($role); }
  }
}
