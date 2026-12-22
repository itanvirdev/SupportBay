<?php

declare(strict_types=1);

namespace SupportBay\Core;

final class UpgradeManager {
  public static function maybeUpgrade(): void {
    Activator::mergeDefaultOptions();
    $installed=(string)get_option('sbay_version','0.0.0');
    if (version_compare($installed,SBAY_VERSION,'>=')) { return; }

    foreach (self::migrations() as $version=>$migration) {
      if (version_compare($installed,$version,'<')) { $migration(); }
    }
    update_option('sbay_version',SBAY_VERSION,false);
  }

  /** @return array<string, callable():void> */
  private static function migrations(): array {
    // Ordered data migrations begin here after the consolidated v1 schema ships.
    return [
      '0.2.37' => static function (): void {
        // Lemon Squeezy support was removed: drop its provider row (which holds the saved settings),
        // detach its purchases from tickets, then delete the saved purchases.
        global $wpdb;
        $verifications = \SupportBay\Modules\Verifications\Database\PurchaseVerificationSchema::tableName();
        $tickets = \SupportBay\Modules\Tickets\Database\TicketSchema::tableName();
        $wpdb->query($wpdb->prepare(
          'UPDATE %i SET purchase_verification_id = NULL WHERE purchase_verification_id IN (SELECT id FROM %i WHERE provider = %s)',
          $tickets,
          $verifications,
          'lemonsqueezy'
        ));
        $wpdb->delete($verifications, ['provider' => 'lemonsqueezy']);
        $wpdb->delete(\SupportBay\Modules\Providers\Database\ProviderSchema::tableName(), ['slug' => 'lemonsqueezy']);
      },
    ];
  }
}
