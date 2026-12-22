<?php

declare(strict_types=1);

namespace SupportBay\Modules\Admin;

use SupportBay\Core\Authorization\CapabilityManager;
use SupportBay\Modules\Settings\Services\GeneralSettingsService;

final class AdminPage {
  private const TICKETS_SLUG = 'supportbay';
  private const REPORTS_SLUG = 'supportbay-reports';
  private const SETTINGS_SLUG = 'supportbay-settings';

  public function __construct(private readonly GeneralSettingsService $settings) {}

  /** @var array<string, string> */
  private const SECTIONS_BY_HOOK = [
    'toplevel_page_supportbay' => 'tickets',
    'supportbay_page_supportbay-reports' => 'reports',
    'supportbay_page_supportbay-settings' => 'settings',
  ];

  public function register(): void {
    add_action('admin_menu', [$this, 'registerMenu']);
    add_action('admin_enqueue_scripts', [$this, 'enqueueAssets']);
    add_action('admin_bar_menu', [$this, 'registerAdminBar'], 80);
    add_action('admin_enqueue_scripts', [$this, 'enqueueAdminBarStyle'], 20);
    add_action('wp_enqueue_scripts', [$this, 'enqueueAdminBarStyle'], 20);
  }

  public function registerAdminBar(\WP_Admin_Bar $bar): void {
    if (! current_user_can('sbay_access_dashboard')) {
      return;
    }

    $bar->add_node([
      'id' => 'supportbay',
      'title' => '<span class="sbay-ab-icon" aria-hidden="true"></span><span class="ab-label">' . esc_html__('SupportBay', 'supportbay') . '</span>',
      'href' => admin_url('admin.php?page=' . self::TICKETS_SLUG),
    ]);

    $items = [
      ['supportbay-tickets', __('Support Tickets', 'supportbay'), CapabilityManager::VIEW_TICKETS, admin_url('admin.php?page=' . self::TICKETS_SLUG), ''],
      ['supportbay-reports', __('Reports', 'supportbay'), CapabilityManager::VIEW_REPORTS, admin_url('admin.php?page=' . self::REPORTS_SLUG), ''],
      ['supportbay-settings', __('Settings', 'supportbay'), CapabilityManager::MANAGE_SETTINGS, admin_url('admin.php?page=' . self::SETTINGS_SLUG), 'sbay-ab-sep'],
      ['supportbay-portal', __('Visit Portal', 'supportbay'), 'sbay_access_dashboard', $this->settings->portalUrl(), 'sbay-ab-sep'],
    ];

    foreach ($items as [$id, $label, $capability, $href, $class]) {
      if (! current_user_can($capability)) {
        continue;
      }
      $bar->add_node([
        'id' => $id,
        'parent' => 'supportbay',
        'title' => esc_html($label),
        'href' => $href,
        'meta' => array_filter([
          'class' => $class,
          'target' => $id === 'supportbay-portal' ? '_blank' : '',
          'rel' => $id === 'supportbay-portal' ? 'noopener' : '',
        ]),
      ]);
    }
  }

  public function enqueueAdminBarStyle(): void {
    if (! is_admin_bar_showing() || ! current_user_can('sbay_access_dashboard')) {
      return;
    }

    wp_add_inline_style(
      'admin-bar',
      '#wpadminbar #wp-admin-bar-supportbay .sbay-ab-icon{display:inline-block;width:20px;height:20px;margin:6px 6px 0 0;float:left;background:url("' . $this->menuIcon() . '") center/contain no-repeat}'
      . '#wpadminbar .sbay-ab-sep{border-top:1px solid #3c434a}',
    );
  }

  public function registerMenu(): void {
    add_menu_page(
      __('SupportBay', 'supportbay'),
      __('SupportBay', 'supportbay'),
      'sbay_access_dashboard',
      self::TICKETS_SLUG,
      [$this, 'render'],
      $this->menuIcon(),
      26,
    );

    add_submenu_page(
      self::TICKETS_SLUG,
      __('Support Tickets', 'supportbay'),
      __('Support Tickets', 'supportbay'),
      CapabilityManager::VIEW_TICKETS,
      self::TICKETS_SLUG,
      [$this, 'render'],
    );
    add_submenu_page(
      self::TICKETS_SLUG,
      __('Reports', 'supportbay'),
      __('Reports', 'supportbay'),
      CapabilityManager::VIEW_REPORTS,
      self::REPORTS_SLUG,
      [$this, 'render'],
    );
    add_submenu_page(
      self::TICKETS_SLUG,
      __('Settings', 'supportbay'),
      __('Settings', 'supportbay'),
      CapabilityManager::MANAGE_SETTINGS,
      self::SETTINGS_SLUG,
      [$this, 'render'],
    );
  }

  public function enqueueAssets(string $hook): void {
    $section = self::SECTIONS_BY_HOOK[$hook] ?? null;

    if ($section === null) {
      return;
    }

    if ($section === 'settings' || $section === 'tickets') {
      wp_enqueue_editor();
    }

    if ($section === 'settings') {
      wp_enqueue_media();
    }

    $scriptPath = SBAY_PLUGIN_PATH . 'assets/dist/supportbay-admin.js';
    $stylePath = SBAY_PLUGIN_PATH . 'assets/dist/supportbay-admin.css';

    if (! file_exists($scriptPath) || ! file_exists($stylePath)) {
      return;
    }

    wp_enqueue_style(
      'supportbay-admin',
      SBAY_PLUGIN_URL . 'assets/dist/supportbay-admin.css',
      [],
      (string) filemtime($stylePath),
    );
    wp_add_inline_style('supportbay-admin',$this->settings->supportBayCss());
    wp_enqueue_script(
      'supportbay-admin',
      SBAY_PLUGIN_URL . 'assets/dist/supportbay-admin.js',
      [],
      (string) filemtime($scriptPath),
      true,
    );
    wp_add_inline_script(
      'supportbay-admin',
      'window.supportBayAdmin = ' . wp_json_encode([
        'restUrl'   => esc_url_raw(rest_url('sbay/v1/')),
        'restNonce' => wp_create_nonce('wp_rest'),
        'siteName'  => sanitize_text_field(get_bloginfo('name')),
        'adminUrl'  => esc_url_raw(admin_url('admin.php?page=' . self::TICKETS_SLUG)),
        'userName'  => sanitize_text_field(wp_get_current_user()->display_name),
        'canManageCustomers' => current_user_can(CapabilityManager::MANAGE_CUSTOMERS),
        'canViewVerifications' => current_user_can(CapabilityManager::VIEW_VERIFICATIONS),
        'canExportReports' => current_user_can(CapabilityManager::EXPORT_REPORTS),
        'canManageSavedReplies' => current_user_can(CapabilityManager::MANAGE_SAVED_REPLIES),
        'canManageCategories' => current_user_can(CapabilityManager::MANAGE_CATEGORIES),
        'canManageTags' => current_user_can(CapabilityManager::MANAGE_TAGS),
        'canManageCustomFields' => current_user_can(CapabilityManager::MANAGE_CUSTOM_FIELDS),
        'canManageRoles' => current_user_can(CapabilityManager::MANAGE_ROLES),
        'ticketListAutoRefreshEnabled' => $this->settings->ticketListAutoRefreshEnabled(),
        'ticketListAutoRefreshInterval' => $this->settings->ticketListAutoRefreshInterval(),
        'attachmentPopupPreviewEnabled' => $this->settings->attachmentPopupPreviewEnabled(),
        'ticketStatusLabels' => $this->settings->ticketStatusLabels(),
        'siteUtcOffsetMinutes' => (int) round(wp_timezone()->getOffset(new \DateTimeImmutable('now')) / 60),
        'section'   => $section,
      ]) . ';',
      'before',
    );
  }

  public function render(): void {
    $section = $this->currentSection();

    if (! current_user_can($this->capabilityFor($section))) {
      wp_die(esc_html__('You are not allowed to access SupportBay.', 'supportbay'));
    }

    $links = [
      'tickets' => [__('Support Tickets', 'supportbay'), self::TICKETS_SLUG],
      'reports' => [__('Reports', 'supportbay'), self::REPORTS_SLUG],
      'settings' => [__('Settings', 'supportbay'), self::SETTINGS_SLUG],
    ];

    echo '<div class="wrap sbay-admin-page">';
    echo '<header class="sbay-admin-php-header">';
    echo '<a class="sbay-admin-php-brand" href="' . esc_url(admin_url('admin.php?page=' . self::TICKETS_SLUG)) . '">';
    echo '<img src="' . esc_url($this->settings->dashboardLogoUrl()) . '" alt="' . esc_attr__('SupportBay', 'supportbay') . '"></a>';
    echo '<nav aria-label="' . esc_attr__('SupportBay administration', 'supportbay') . '">';

    foreach ($links as $linkSection => [$label, $slug]) {
      $class = $section === $linkSection ? ' class="is-active" aria-current="page"' : '';
      // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $class is a fixed attribute string.
      echo '<a' . $class . ' href="' . esc_url(admin_url('admin.php?page=' . $slug)) . '">' . esc_html($label) . '</a>';
    }

    echo '</nav></header><div id="supportbay-admin-app"></div></div>';
  }

  private function currentSection(): string {
    $page = isset($_GET['page']) ? sanitize_key(wp_unslash($_GET['page'])) : self::TICKETS_SLUG;

    return match ($page) {
      self::REPORTS_SLUG => 'reports',
      self::SETTINGS_SLUG => 'settings',
      default => 'tickets',
    };
  }

  private function capabilityFor(string $section): string {
    return match ($section) {
      'reports' => CapabilityManager::VIEW_REPORTS,
      'settings' => CapabilityManager::MANAGE_SETTINGS,
      default => CapabilityManager::VIEW_TICKETS,
    };
  }

  /** SupportBay mark as a WordPress menu icon (grey, so WordPress can recolour it for hover and active states). */
  private function menuIcon(): string {
    $file = SBAY_PLUGIN_DIR . 'assets/images/supportbay-mark.svg';
    $svg = is_readable($file) ? (string) file_get_contents($file) : '';
    if ($svg === '') { return 'dashicons-sos'; }
    return 'data:image/svg+xml;base64,' . base64_encode(str_replace(['#0BBC5C', 'viewBox="0 0 100 54"'], ['#a7aaad', 'viewBox="0 -23 100 100"'], $svg));
  }
}
