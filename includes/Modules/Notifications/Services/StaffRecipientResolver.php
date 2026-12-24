<?php

declare(strict_types=1);

namespace SupportBay\Modules\Notifications\Services;

use SupportBay\Core\Authorization\CapabilityManager;
use SupportBay\Modules\Settings\Services\GeneralSettingsService;
use SupportBay\Modules\Tickets\Entities\Ticket;
use SupportBay\Modules\Tickets\Repositories\TicketRepository;
use WP_User;

/**
 * Decides who receives the staff-facing email for a ticket.
 *
 * Unassigned ticket: Support Managers (plus the admin address when enabled).
 * Assigned ticket: the assigned agent (plus Support Managers and the admin
 * address when enabled). The admin address is the fallback when nobody else
 * can be reached, so a ticket never produces no staff email.
 */
final class StaffRecipientResolver {
  public function __construct(
    private readonly TicketRepository $tickets,
    private readonly GeneralSettingsService $settings,
  ) {
  }

  /** @return string[] */
  public function forTicket(Ticket $ticket, bool $agentAlreadyNotified = false): array {
    $current = $this->tickets->find($ticket->id()) ?? $ticket;
    $emails = [];
    $agentId = $current->assignedAgentId();
    $agent = $agentId !== null ? $this->staffUser($agentId) : null;

    if ($agent && ! $agentAlreadyNotified) {
      $emails[] = (string) $agent->user_email;
    }

    if (! $agent || $this->settings->managersCopiedOnAssigned()) {
      foreach ($this->managers() as $manager) {
        $emails[] = (string) $manager->user_email;
      }
    }

    if ($this->settings->adminCopiedOnStaffEmails()) {
      $emails[] = (string) get_option('admin_email');
    }

    $emails = $this->unique($emails);

    // An agent who already received the "assigned to you" email needs no second one.
    if ($emails === [] && ! ($agent && $agentAlreadyNotified)) {
      $emails = $this->unique([(string) get_option('admin_email')]);
    }

    return $emails;
  }

  /** @return WP_User[] */
  private function managers(): array {
    $users = get_users(['role' => 'sbay_manager']);

    return array_values(array_filter(
      $users,
      static fn(WP_User $user): bool => user_can($user, CapabilityManager::VIEW_TICKETS),
    ));
  }

  private function staffUser(int $id): ?WP_User {
    $user = get_userdata($id);

    return $user instanceof WP_User && user_can($user, CapabilityManager::VIEW_TICKETS) ? $user : null;
  }

  /**
   * @param string[] $emails
   * @return string[]
   */
  private function unique(array $emails): array {
    $seen = [];

    foreach ($emails as $email) {
      $email = sanitize_email($email);
      if ($email !== '' && is_email($email)) {
        $seen[strtolower($email)] = $email;
      }
    }

    return array_values($seen);
  }
}
