<?php

declare(strict_types=1);

namespace SupportBay\Dev;

use SupportBay\Core\Testing\Assert;
use SupportBay\Core\Testing\FlowTest;
use SupportBay\Modules\Admin\AdminPage;

final class ReactAdminFlowTest extends FlowTest {
  protected static function title(): string {
    return 'React Admin Flow Test';
  }

  protected static function execute(...$services): void {
    /** @var AdminPage $adminPage */
    [$adminPage] = $services;

    echo "🚀 Starting SupportBay React Admin Flow Test...\n\n";

    wp_set_current_user(1);

    Assert::true(
      has_action('admin_menu', [$adminPage, 'registerMenu']) !== false,
      'SupportBay administrator menu hook is registered.'
    );

    $adminPage->enqueueAssets('toplevel_page_supportbay');
    $adminPage->enqueueAssets('supportbay_page_supportbay-reports');
    $adminPage->enqueueAssets('supportbay_page_supportbay-settings');

    Assert::true(
      wp_style_is('supportbay-admin', 'enqueued'),
      'Compiled administrator stylesheet is enqueued.'
    );
    Assert::true(
      wp_script_is('supportbay-admin', 'enqueued'),
      'Compiled React administrator application is enqueued.'
    );

    $bootstrap = wp_scripts()->get_data('supportbay-admin', 'before');

    Assert::true(
      is_array($bootstrap)
      && str_contains(implode('', $bootstrap), 'restNonce')
      && str_contains(implode('', $bootstrap), 'adminUrl')
      && str_contains(implode('', $bootstrap), 'tickets')
      && str_contains(implode('', $bootstrap), 'reports')
      && str_contains(implode('', $bootstrap), 'settings')
      && str_contains(implode('', $bootstrap), 'canExportReports')
      && str_contains(implode('', $bootstrap), 'canManageSavedReplies')
      && str_contains(implode('', $bootstrap), 'canManageCategories')
      && str_contains(implode('', $bootstrap), 'canManageTags')
      && str_contains(implode('', $bootstrap), 'canManageCustomFields')
      && str_contains(implode('', $bootstrap), 'canManageRoles')
      && str_contains(implode('', $bootstrap), 'ticketListAutoRefreshEnabled')
      && str_contains(implode('', $bootstrap), 'ticketListAutoRefreshInterval')
      && str_contains(implode('', $bootstrap), 'attachmentPopupPreviewEnabled'),
      'Each administrator page receives authenticated API configuration and its active section.'
    );

    ob_start();
    $adminPage->render();
    $markup = (string) ob_get_clean();

    Assert::true(
      str_contains($markup, 'supportbay-admin-app')
      && str_contains($markup, 'Support Tickets')
      && str_contains($markup, 'Reports')
      && str_contains($markup, 'Settings'),
      'Administrator page renders the shared PHP navigation and React mount point.'
    );

    $providerWorkspace = file_get_contents(
      dirname(__DIR__, 2) . '/assets/src/admin/EnvatoLoginWorkspace.tsx'
    );

    Assert::true(
      is_string($providerWorkspace)
      && str_contains($providerWorkspace, "adminGet<ProviderItem[]>('providers')")
      && str_contains($providerWorkspace, 'providers/${envato.id}/configuration')
      && str_contains($providerWorkspace, 'providers/${provider.id}/configuration')
      && str_contains($providerWorkspace, 'providers/${provider.id}/enable')
      && str_contains($providerWorkspace, "field.type === 'secret'")
      && str_contains($providerWorkspace, 'autoComplete="new-password"')
      && ! str_contains($providerWorkspace, 'client_secret'),
      'Settings includes schema-driven, secret-safe provider configuration and lifecycle controls.'
    );

    $settingsWorkspace = file_get_contents(
      dirname(__DIR__, 2) . '/assets/src/admin/SettingsWorkspace.tsx'
    );
    $weekendWorkspace = file_get_contents(
      dirname(__DIR__, 2) . '/assets/src/admin/WeekendHolidayWorkspace.tsx'
    );
    $autoCloseWorkspace = file_get_contents(
      dirname(__DIR__, 2) . '/assets/src/admin/AutoCloseWorkspace.tsx'
    );
    $templateWorkspace = file_get_contents(
      dirname(__DIR__, 2) . '/assets/src/admin/NotificationTemplateWorkspace.tsx'
    );

    Assert::true(
      is_string($autoCloseWorkspace)
      && str_contains($settingsWorkspace, '<AutoCloseWorkspace/>')
      && str_contains($autoCloseWorkspace, 'Auto-Close Inactive Tickets')
      && str_contains($autoCloseWorkspace, 'Auto-Trash Closed Tickets')
      && str_contains($autoCloseWorkspace, 'Auto-Delete Trashed Tickets')
      && str_contains($autoCloseWorkspace, 'Exclude Tags')
      && str_contains($autoCloseWorkspace, 'This action is irreversible.'),
      'Settings includes the three-stage automated ticket lifecycle policy.'
    );

    Assert::true(
      is_string($weekendWorkspace)
      && str_contains($settingsWorkspace, '<WeekendHolidayWorkspace/>')
      && str_contains($weekendWorkspace, 'Weekend Status')
      && str_contains($weekendWorkspace, 'Add Weekend Day')
      && str_contains($weekendWorkspace, 'Holiday Status')
      && str_contains($weekendWorkspace, 'Add Holiday')
      && str_contains($weekendWorkspace, 'Show Portal Notice')
      && str_contains($weekendWorkspace, 'Send Email Notice')
      && str_contains($weekendWorkspace, '{{ticket_user}}')
      && str_contains($weekendWorkspace, '{{site_name}}'),
      'Settings includes WordPress-timezone weekend and holiday availability controls.'
    );

    Assert::true(
      is_string($templateWorkspace)
      && str_contains($templateWorkspace, "adminGet<NotificationTemplate[]>('admin/notification-templates')")
      && str_contains($templateWorkspace, 'Edit Email Notification')
      && str_contains($templateWorkspace, '<RichTextEditor')
      && str_contains($templateWorkspace, 'placeholderOptions={placeholders}')
      && str_contains($templateWorkspace, 'Email Notifications')
      && str_contains($templateWorkspace, 'admin/notification-templates/${draft.event}/${draft.recipient_type}')
      && ! str_contains(strtolower($templateWorkspace), 'smtp'),
      'Email Notifications provides a protected template list and rich-text modal editor with placeholder insertion without SMTP configuration.'
    );

    $adminBundle = '';
    foreach (glob(dirname(__DIR__, 2) . '/assets/dist/*.js') ?: [] as $bundlePath) {
      $adminBundle .= (string) file_get_contents($bundlePath);
    }

    Assert::true(
      is_string($adminBundle)
      && str_contains($adminBundle, 'Email Notifications')
      && str_contains($adminBundle, 'Edit Email Notification')
      && str_contains($adminBundle, 'Placeholders')
      && ! str_contains($adminBundle, 'Delivery Logs')
      && str_contains($adminBundle, 'Support Tickets Report')
      && str_contains($adminBundle, 'Daily support activity'),
      'Compiled administrator chunks contain the complete lazy-loaded settings and report workspaces.'
    );
  }
}
