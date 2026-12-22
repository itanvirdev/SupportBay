<?php

declare(strict_types=1);

namespace SupportBay\Core\Database;

use RuntimeException;

final class DatabaseInstaller {
  public static function maybeInstall(): void {
    if ((string) get_option('sbay_db_version', '') !== SBAY_DB_VERSION) {
      self::install();
    }
  }

  /** Purchase codes can be used by several customers: replace the old one-owner unique key. */
  private static function dropLegacyVerificationIndex(): void {
    global $wpdb;

    $table = \SupportBay\Modules\Verifications\Database\PurchaseVerificationSchema::tableName();
    $legacy = $wpdb->get_var($wpdb->prepare(
      "SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = %s AND INDEX_NAME = 'provider_reference' LIMIT 1",
      $table,
    ));

    if ($legacy === 'provider_reference') {
      $wpdb->query("ALTER TABLE {$table} DROP INDEX provider_reference");
    }
  }

  public static function install(): void {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';

    global $wpdb;

    foreach (MigrationRegistry::tables() as $table) {
      $wpdb->last_error = '';
      dbDelta($table::schema());

      if ($wpdb->last_error !== '') {
        throw new RuntimeException(
          sprintf(
            'Database migration failed for %s: %s',
            esc_html($table::tableName()),
            esc_html($wpdb->last_error),
          )
        );
      }

      $installed = $wpdb->get_var($wpdb->prepare(
        'SHOW TABLES LIKE %s',
        $table::tableName(),
      ));

      if ($installed !== $table::tableName()) {
        throw new RuntimeException(
          sprintf(
            'Database migration did not create %s.',
            esc_html($table::tableName()),
          )
        );
      }
    }

    self::dropLegacyVerificationIndex();

    update_option('sbay_db_version', SBAY_DB_VERSION);
  }
}
