<?php

declare(strict_types=1);

namespace SupportBay\Modules\Portal\Services;

use InvalidArgumentException;
use RuntimeException;
use SupportBay\Common\Enums\AuthorType;
use SupportBay\Common\Enums\SourceType;
use SupportBay\Modules\Attachments\Entities\Attachment;
use SupportBay\Modules\Attachments\Services\AttachmentService;
use SupportBay\Modules\Customers\Entities\Customer;
use SupportBay\Modules\Customers\Data\CustomerProfileData;
use SupportBay\Modules\Customers\Services\CustomerService;
use SupportBay\Modules\Categories\Entities\Category;
use SupportBay\Modules\Categories\Services\CategoryService;
use SupportBay\Modules\CustomFields\Entities\CustomField;
use SupportBay\Modules\CustomFields\Services\CustomFieldService;
use SupportBay\Modules\Messages\Entities\Message;
use SupportBay\Modules\Messages\Enums\MessageType;
use SupportBay\Modules\Messages\Services\MessageService;
use SupportBay\Modules\Tickets\Entities\Ticket;
use SupportBay\Modules\Tickets\Services\TicketService;
use SupportBay\Modules\Tickets\Data\TicketQuery;
use SupportBay\Modules\Verifications\Services\VerificationService;
use SupportBay\Modules\Verifications\Entities\Verification;
use SupportBay\Core\Integrations\Contracts\PurchaseVerificationProvider;
use SupportBay\Core\Integrations\IntegrationManager;
use SupportBay\Modules\Auth\Services\OAuthLoginService;
use SupportBay\Modules\Auth\Http\OAuthRoutes;
use SupportBay\Core\Integrations\Contracts\OAuthProvider;
use SupportBay\Modules\Providers\Services\ProviderConfiguration;
use SupportBay\Modules\Providers\Services\ProviderService;
use SupportBay\Modules\Settings\Services\GeneralSettingsService;
use SupportBay\Modules\Tickets\Enums\TicketPriority;
use SupportBay\Modules\Tags\Services\TagService;

final class PortalService {
  public function __construct(
    private readonly CustomerService $customers,
    private readonly TicketService $tickets,
    private readonly VerificationService $verifications,
    private readonly MessageService $messages,
    private readonly CategoryService $categories,
    private readonly CustomFieldService $customFields,
    private readonly AttachmentService $attachments,
    private readonly IntegrationManager $integrations,
    private readonly OAuthLoginService $oauth,
    private readonly ProviderService $providers,
    private readonly ProviderConfiguration $providerConfiguration,
    private readonly OAuthRoutes $oauthRoutes,
    private readonly GeneralSettingsService $settings,
    private readonly TagService $tags,
  ) {
  }

  /** @return \SupportBay\Modules\Tags\Entities\Tag[] */
  public function tags(): array {
    return $this->tags->activeForCustomers();
  }

  /** @return \SupportBay\Modules\Tags\Entities\Tag[] */
  public function ticketTags(int $ticketId): array {
    $visible = array_fill_keys(array_map(
      static fn($tag): int => $tag->id(),
      $this->tags->activeForCustomers(),
    ), true);
    return array_values(array_filter(
      $this->tags->forTicket($ticketId),
      static fn($tag): bool => isset($visible[$tag->id()]),
    ));
  }

  /**
   * Resolve the authenticated SupportBay customer.
   */
  public function currentCustomer(): Customer {
    $userId = get_current_user_id();

    if ($userId <= 0) {
      throw new RuntimeException(
        'Authentication is required.'
      );
    }

    return $this->customers->ensureWordPressCustomer($userId);
  }

  /**
   * Get the authenticated customer's profile.
   */
  public function profile(): CustomerProfileData {
    return $this->customers->profile(
      $this->currentCustomer()->id()
    );
  }

  /**
   * Update the authenticated customer's editable profile fields.
   *
   * @param array<string, mixed> $data
   */
  public function updateProfile(array $data): CustomerProfileData {
    return $this->customers->updateProfile(
      $this->currentCustomer()->id(),
      $data,
    );
  }

  /**
   * Get the current customer's tickets.
   *
   * @return array<int, \SupportBay\Modules\Tickets\Entities\Ticket>
   */
  public function tickets(): array {
    return $this->tickets->findByCustomer(
      $this->currentCustomer()->id()
    );
  }

  /** @return array{items: Ticket[], total: int} */
  public function searchTickets(TicketQuery $query): array {
    return $this->tickets->search(new TicketQuery(
      page: $query->page,
      perPage: $query->perPage,
      search: $query->search,
      status: $query->status,
      state: $query->state,
      priority: $query->priority,
      customerId: $this->currentCustomer()->id(),
      orderBy: $query->orderBy,
      direction: $query->direction,
    ));
  }

  /**
   * Return latest public reply authors for customer queue presentation.
   *
   * @param int[] $ticketIds
   * @return array<int, AuthorType>
   */
  public function latestReplyAuthorTypes(array $ticketIds): array {
    return $this->messages->latestReplyAuthorTypes($ticketIds);
  }

  /**
   * Return latest public reply summaries for the customer queue.
   *
   * @param int[] $ticketIds
   * @return array<int, array{author_type: AuthorType, content: string, reply_count: int}>
   */
  public function latestReplySummaries(array $ticketIds): array {
    return $this->messages->latestReplySummaries($ticketIds);
  }

  /**
   * Get the current customer's verifications.
   *
   * @return array<int, \SupportBay\Modules\Verifications\Entities\Verification>
   */
  public function verifications(): array {
    return $this->verifications->findByCustomer(
      $this->currentCustomer()->id()
    );
  }

  /**
   * Remove one of the current customer's saved purchases. Tickets that used it keep working
   * and simply lose the purchase link.
   */
  public function deleteVerification(int $verificationId): void {
    $verification = $this->verification($verificationId);

    if ($verification === null) {
      throw new RuntimeException('Purchase was not found.');
    }

    $actorId = get_current_user_id();
    foreach ($this->tickets->findByVerification($verificationId) as $ticket) {
      $this->tickets->changePurchase($ticket->id(), null, $actorId, true, 'customer');
    }

    $this->verifications->delete($verificationId);
  }

  /**
   * Resolve a current-customer verification by ID.
   */
  public function verification(
    int $verificationId,
  ): ?Verification {
    foreach ($this->verifications() as $verification) {
      if ($verification->id() === $verificationId) {
        return $verification;
      }
    }

    return null;
  }

  /**
   * Resolve a ticket owned by the current customer.
   */
  public function ticket(int $ticketId): Ticket {
    $ticket = $this->tickets->find($ticketId);
    $customer = $this->currentCustomer();

    if (
      ! $ticket ||
      $ticket->customerId() !== $customer->id() ||
      ! $ticket->state()->isAccessible()
    ) {
      throw new RuntimeException(
        'Ticket was not found.'
      );
    }

    return $ticket;
  }

  /**
   * Get customer-visible messages for an owned ticket.
   *
   * @return Message[]
   */
  public function ticketMessages(int $ticketId): array {
    $this->ticket($ticketId);

    return array_values(array_filter(
      $this->messages->findByTicket($ticketId),
      fn(Message $message): bool => $message->isVisibleToCustomer(),
    ));
  }

  /** @return Category[] */
  public function categories(): array {
    return $this->categories->active();
  }

  /** @return array<int, array{slug:string,name:string,purchase_field_label:string,license_required:bool,check_support_expiry:bool}> */
  public function purchaseProviders(): array {
    $providers = [];

    foreach ($this->integrations->all() as $integration) {
      if (! $integration instanceof PurchaseVerificationProvider) {
        continue;
      }

      $provider = $this->providers->findBySlug($integration->slug());

      if (
        ! $provider ||
        ! $provider->isEnabled() ||
        ! $this->providerConfiguration->configured($integration->slug(), 'main') ||
        ($this->providerConfiguration->has($integration->slug(), 'purchase_verification_enabled') &&
          ! filter_var(
            $this->providerConfiguration->get($integration->slug(), 'purchase_verification_enabled', false),
            FILTER_VALIDATE_BOOL,
          ))
      ) {
        continue;
      }

      $providers[] = [
        'slug' => $integration->slug(),
        'name' => sanitize_text_field((string) $this->providerConfiguration->get(
          $integration->slug(),
          'purchase_provider_option_label',
          $provider->name(),
        )) ?: $provider->name(),
        'purchase_field_label' => sanitize_text_field((string) $this->providerConfiguration->get(
          $integration->slug(),
          'purchase_field_label',
          'Purchase Code/Key',
        )),
        'license_required' => filter_var(
          $this->providerConfiguration->get($integration->slug(), 'license_required', true),
          FILTER_VALIDATE_BOOL,
        ),
        'check_support_expiry' => filter_var(
          $this->providerConfiguration->get($integration->slug(), 'check_support_expiry', true),
          FILTER_VALIDATE_BOOL,
        ),
      ];
    }

    return $providers;
  }

  /**
   * Verified purchases a staff member can attach to a ticket for the given customer.
   *
   * @return Verification[]
   */
  public function customerVerifiedPurchases(int $customerId): array {
    return array_values(array_filter(
      $this->verifications->findByCustomer($customerId),
      static fn (Verification $verification): bool => $verification->isVerified(),
    ));
  }

  /**
   * Resolve a purchase code typed by staff for a customer. Support expiry is not enforced
   * for staff-created tickets.
   */
  public function resolvePurchaseForStaff(int $customerId, string $provider, string $reference): Verification {
    $provider = sanitize_key($provider);
    $reference = trim($reference);
    $available = [];
    foreach ($this->purchaseProviders() as $option) {
      $available[$option['slug']] = $option;
    }
    if (! isset($available[$provider])) {
      throw new InvalidArgumentException('Please select an available purchase provider.');
    }
    if ($reference === '') {
      throw new InvalidArgumentException(sprintf('%s is required.', esc_html($available[$provider]['purchase_field_label'])));
    }

    $context = $this->providerConfiguration->all($provider);
    if ($this->verifications->findByReference($provider, $reference, $customerId) === null && empty($context['access_token'])) {
      $context = array_merge($this->oauth->providerContext($customerId, $provider), $context);
    }
    $context['check_support_expiry'] = false;

    $verification = $this->verifications->resolveTicketEntitlement($provider, $reference, $customerId, $context);
    $customer = $this->customers->find($customerId);
    if ($customer && ! $customer->isVerified()) {
      $this->customers->verify($customer->id());
    }

    return $verification;
  }

  /** @return array<int, array{slug:string,name:string,url:string}> */
  public function oauthLoginProviders(): array {
    $providers = [];
    foreach ($this->integrations->all() as $integration) {
      if (! $integration instanceof OAuthProvider) {
        continue;
      }
      $provider = $this->providers->findBySlug($integration->slug());
      if (! $provider || ! $provider->isEnabled() || ! $this->providerConfiguration->configured($provider->slug(), 'oauth')) {
        continue;
      }
      if (! filter_var($this->providerConfiguration->get($provider->slug(), 'oauth_login_enabled', false), FILTER_VALIDATE_BOOL)) {
        continue;
      }
      $providers[] = [
        'slug' => $provider->slug(),
        'name' => $provider->name(),
        'url' => $this->oauthRoutes->connectUrl($provider->slug()),
      ];
    }
    return $providers;
  }

  /**
   * Return customer-safe OAuth provider connection summaries.
   *
   * @return array<int, array<string, mixed>>
   */
  public function providerConnections(): array {
    $customer = $this->currentCustomer();
    $connected = [];

    foreach ($this->customers->providerConnections($customer->id()) as $connection) {
      $connected[$connection['provider']] = $connection['reference'];
    }

    $providers = [];

    foreach ($this->integrations->all() as $integration) {
      if (! $integration instanceof OAuthProvider) {
        continue;
      }

      $storedProvider = $this->providers->findBySlug($integration->slug());

      if (
        ! $storedProvider ||
        ! $storedProvider->isEnabled() ||
        ! $this->providerConfiguration->configured($integration->slug(), 'oauth') ||
        ! filter_var(
          $this->providerConfiguration->get(
            $integration->slug(),
            'oauth_login_enabled',
            false,
          ),
          FILTER_VALIDATE_BOOL,
        )
      ) {
        continue;
      }

      $reference = $connected[$integration->slug()] ?? null;

      $providers[] = [
        'slug' => $integration->slug(),
        'name' => $integration->name(),
        'connected' => $reference !== null,
        'reference' => $reference !== null
          ? $this->maskProviderReference($reference)
          : null,
        'connect_url' => $this->oauthRoutes->connectUrl(
          $integration->slug()
        ),
      ];
    }

    return $providers;
  }

  /**
   * Let the ticket owner connect, or change, the purchase code of their ticket.
   *
   * @param array<string, mixed> $data
   */
  public function attachPurchase(int $ticketId, array $data): Ticket {
    $ticket = $this->ticket($ticketId);
    $customer = $this->currentCustomer();
    [$verification, $providerContext] = $this->resolvePurchase($customer, $data);
    if ($verification === null) {
      throw new InvalidArgumentException('Please enter a purchase code.');
    }
    if (! $customer->isVerified()) {
      $this->customers->verify($customer->id());
    }

    return $this->tickets->changePurchase(
      $ticket->id(),
      $verification->id(),
      $customer->userId(),
      ! (bool) ($providerContext['check_support_expiry'] ?? true),
      AuthorType::CUSTOMER->value,
    );
  }

  /**
   * Resolve the purchase a customer chose: one already connected to their account, or a typed code.
   *
   * @param array<string, mixed> $data
   * @return array{0: ?Verification, 1: array<string, mixed>}
   */
  private function resolvePurchase(Customer $customer, array $data): array {
    $availableProviders = [];
    foreach ($this->purchaseProviders() as $availableProvider) {
      $availableProviders[$availableProvider['slug']] = $availableProvider;
    }
    $provider = sanitize_key((string) ($data['provider'] ?? ''));
    $reference = trim((string) ($data['purchase_reference'] ?? ''));
    if ($provider === '' && count($availableProviders) === 1) {
      $provider = (string) array_key_first($availableProviders);
    }

    // A purchase the customer already connected can be reused instead of typing the code again.
    $selected = null;
    $selectedId = absint($data['purchase_verification_id'] ?? 0);
    if ($selectedId > 0) {
      foreach ($this->customerVerifiedPurchases($customer->id()) as $candidate) {
        if ($candidate->id() === $selectedId) { $selected = $candidate; break; }
      }
      if ($selected === null) {
        throw new InvalidArgumentException('The selected purchase does not belong to your account.');
      }
      $provider = $selected->provider();
      $reference = '';
    }

    $providerOption = $provider !== '' ? ($availableProviders[$provider] ?? null) : null;
    if ($availableProviders !== [] && $providerOption === null) {
      throw new InvalidArgumentException('Please select an available purchase provider.');
    }
    if ($providerOption && $providerOption['license_required'] && $reference === '' && $selected === null) {
      throw new InvalidArgumentException(sprintf('%s is required.', esc_html($providerOption['purchase_field_label'])));
    }

    $verification = $selected;
    $providerContext = $selected !== null ? $this->providerConfiguration->all($provider) : [];
    if ($providerOption && $reference !== '') {
      $existingVerification = $this->verifications->findByReference($provider, $reference, $customer->id());
      $providerContext = $this->providerConfiguration->all($provider);
      if ($existingVerification === null && empty($providerContext['access_token'])) {
        $providerContext = array_merge(
          $this->oauth->providerContext($customer->id(), $provider),
          $providerContext,
        );
      }
      $verification = $this->verifications->resolveTicketEntitlement(
        $provider,
        $reference,
        $customer->id(),
        $providerContext,
      );
    }

    if ($verification && ! $customer->isVerified()) {
      $this->customers->verify($customer->id());
    }

    return [$verification, $providerContext];
  }

  /**
   * Create a customer ticket with its opening message.
   *
   * @param array<string, mixed> $data
   */
  public function createTicket(array $data): Ticket {
    $customer = $this->currentCustomer();
    $categoryId = absint($data['category_id'] ?? 0) ?: null;

    if ($categoryId === null && $this->categories->active() !== []) {
      throw new InvalidArgumentException(
        'Please select an available category.'
      );
    }

    $this->categories->validateSelection($categoryId);

    $customFieldValues = $this->customFields->validateCustomerValues(
      $categoryId,
      (array) ($data['custom_fields'] ?? []),
    );
    $selectedTags = $this->tags->validateSelection((array) ($data['tag_ids'] ?? []), true);

    $subject = trim((string) ($data['subject'] ?? ''));
    $content = trim((string) ($data['content'] ?? ''));

    if ($subject === '') {
      throw new InvalidArgumentException('Ticket subject is required.');
    }

    if ($content === '') {
      throw new InvalidArgumentException('Opening message is required.');
    }

    [$verification, $providerContext] = $this->resolvePurchase($customer, $data);

    $ticketId = $this->tickets->create([
      'customer_id'              => $customer->id(),
      'created_by_id'            => $customer->userId(),
      'created_by_type'          => AuthorType::CUSTOMER->value,
      'purchase_verification_id' => $verification?->id(),
      'allow_expired_support'     => ! (bool) ($providerContext['check_support_expiry'] ?? true),
      'category_id'              => $categoryId,
      'subject'                  => $subject,
      'priority'                 => TicketPriority::default()->value,
      'source'                   => SourceType::WEB->value,
    ]);

    try {
      $message = $this->messages->create([
        'ticket_id'   => $ticketId,
        'author_id'   => $customer->userId(),
        'author_type' => AuthorType::CUSTOMER->value,
        'type'        => MessageType::REPLY->value,
        'content'     => $content,
      ]);

      $savedCustomFieldIds = [];
      foreach ($customFieldValues as $fieldId => $value) {
        $this->customFields->setValue(
          $ticketId,
          $fieldId,
          $value,
          $customer->userId(),
          AuthorType::CUSTOMER,
        );
        $savedCustomFieldIds[] = $fieldId;
      }
      foreach ($selectedTags as $tag) {
        $this->tags->attach($ticketId, $tag->id(), $customer->userId());
      }
    } catch (InvalidArgumentException|RuntimeException $exception) {
      foreach ($savedCustomFieldIds ?? [] as $fieldId) {
        $this->customFields->removeValue($ticketId, $fieldId);
      }
      if (isset($message)) {
        $this->messages->delete($message->id());
      }
      $this->tickets->delete($ticketId);

      throw $exception;
    }

    $ticket = $this->tickets->find($ticketId);

    if (! $ticket) {
      throw new RuntimeException('Failed to create ticket.');
    }

    return $ticket;
  }

  /**
   * Create a presales ticket without purchase entitlement requirements.
   *
   * @param array<string, mixed> $data
   * @return array{ticket: Ticket, account_created: bool}
   */
  public function createGuestTicket(array $data): array {
    if (! $this->settings->guestTicketCreationEnabled()) {
      throw new RuntimeException('Guest ticket creation is currently disabled.');
    }

    $firstName = trim((string) ($data['first_name'] ?? ''));
    $lastName = trim((string) ($data['last_name'] ?? ''));
    $email = sanitize_email((string) ($data['email'] ?? ''));
    $subject = trim((string) ($data['subject'] ?? ''));
    $content = trim((string) ($data['content'] ?? ''));

    if ($firstName === '' || $lastName === '' || ! is_email($email)) {
      throw new InvalidArgumentException('First name, last name, and a valid email address are required.');
    }

    if ($subject === '') {
      throw new InvalidArgumentException('Ticket subject is required.');
    }

    if (trim(wp_strip_all_tags($content)) === '') {
      throw new InvalidArgumentException('Ticket description is required.');
    }

    $identity = $this->customers->ensureGuestCustomer(
      $email,
      $firstName,
      $lastName,
      'subscriber',
    );
    $customer = $identity['customer'];
    $ticketId = $this->tickets->create([
      'customer_id' => $customer->id(),
      'created_by_id' => $customer->userId(),
      'created_by_type' => AuthorType::GUEST->value,
      'category_id' => null,
      'subject' => $subject,
      'priority' => TicketPriority::default()->value,
      'source' => SourceType::WEB->value,
    ]);

    try {
      $message = $this->messages->create([
        'ticket_id' => $ticketId,
        'author_id' => $customer->userId(),
        'author_type' => AuthorType::GUEST->value,
        'type' => MessageType::REPLY->value,
        'content' => $content,
      ]);

      foreach ((array) ($data['files'] ?? []) as $file) {
        if (! is_array($file) || ($file['name'] ?? '') === '') {
          continue;
        }

        $this->attachments->storeUploadedFile($file, [
          'message_id' => $message->id(),
          'ticket_id' => $ticketId,
          'uploaded_by_id' => $customer->userId(),
          'uploaded_by_type' => AuthorType::GUEST->value,
        ], true);
      }
    } catch (InvalidArgumentException|RuntimeException $exception) {
      if (isset($message)) {
        $this->messages->delete($message->id());
      }
      $this->tickets->delete($ticketId);
      throw $exception;
    }

    $ticket = $this->tickets->find($ticketId);

    if (! $ticket) {
      throw new RuntimeException('Failed to create guest ticket.');
    }

    // The guest receives a single email (with a sign-in link) from the notification system.
    return [
      'ticket' => $ticket,
      'account_created' => $identity['account_created'],
    ];
  }

  /** @return CustomField[] */
  public function customFields(?int $categoryId = null): array {
    return $this->customFields->applicable($categoryId, true);
  }

  /**
   * Return customer-visible stored custom-field values for an owned ticket.
   *
   * @return array<int, array{field: CustomField, value: \SupportBay\Modules\CustomFields\Entities\TicketCustomFieldValue}>
   */
  public function ticketCustomFieldValues(int $ticketId): array {
    $ticket = $this->ticket($ticketId);
    return $this->customFields->customerValuesForTicket($ticket->id());
  }

  private function maskProviderReference(string $reference): string {
    $length = strlen($reference);

    if ($length <= 4) {
      return str_repeat('*', $length);
    }

    return substr($reference, 0, 2)
      . str_repeat('*', max(4, $length - 4))
      . substr($reference, -2);
  }

  /**
   * Add a customer reply to an owned ticket.
   */
  public function reply(int $ticketId, string $content): Message {
    $ticket = $this->ticket($ticketId);
    $customer = $this->currentCustomer();

    if (! $ticket->status()->canReceiveReplies()) {
      throw new RuntimeException(
        'This ticket cannot receive new replies.'
      );
    }

    if (trim($content) === '') {
      throw new InvalidArgumentException('Reply content is required.');
    }

    return $this->messages->create([
      'ticket_id'   => $ticket->id(),
      'author_id'   => $customer->userId(),
      'author_type' => AuthorType::CUSTOMER->value,
      'type'        => MessageType::REPLY->value,
      'content'     => $content,
    ]);
  }

  /**
   * Get active attachments belonging to a customer-visible message.
   *
   * @return Attachment[]
   */
  public function messageAttachments(Message $message): array {
    return array_values(array_filter(
      $this->attachments->findByMessage($message->id()),
      fn(Attachment $attachment): bool => $attachment->isActive(),
    ));
  }

  /**
   * Upload a file to a customer-owned, customer-visible message.
   *
   * @param array<string, mixed> $file
   */
  public function uploadAttachment(
    int $ticketId,
    int $messageId,
    array $file,
  ): Attachment {
    $ticket = $this->ticket($ticketId);
    $message = $this->messages->find($messageId);
    $customer = $this->currentCustomer();

    if (
      ! $message ||
      $message->ticketId() !== $ticket->id() ||
      ! $message->isVisibleToCustomer()
    ) {
      throw new RuntimeException('Message was not found.');
    }

    if (count($this->messageAttachments($message)) >= 5) {
      throw new InvalidArgumentException(
        'A message can have up to five attachments.'
      );
    }

    return $this->attachments->storeUploadedFile($file, [
      'message_id'       => $message->id(),
      'ticket_id'        => $ticket->id(),
      'uploaded_by_id'   => $customer->userId(),
      'uploaded_by_type' => AuthorType::CUSTOMER->value,
    ],true);
  }

  /**
   * Close a ticket owned by the current customer.
   */
  public function closeTicket(int $ticketId): Ticket {
    $this->ticket($ticketId);

    if (! $this->settings->customerTicketCloseEnabled()) {
      throw new RuntimeException('Customers cannot close tickets.');
    }

    return $this->tickets->close($ticketId);
  }

  /**
   * Reopen a closed ticket owned by the current customer.
   */
  public function reopenTicket(int $ticketId): Ticket {
    $this->ticket($ticketId);

    if ($this->settings->closedTicketReplyDisabled()) {
      throw new RuntimeException('Closed tickets cannot be reopened.');
    }

    return $this->tickets->reopen($ticketId);
  }

  /**
   * Resolve an attachment the current customer may download.
   */
  public function downloadableAttachment(int $attachmentId): Attachment {
    $attachment = $this->attachments->find($attachmentId);

    if (
      ! $attachment ||
      ! $attachment->isActive() ||
      ! $attachment->isStoredLocally() ||
      $attachment->isInfected()
    ) {
      throw new RuntimeException('Attachment was not found.');
    }

    $ticket = $this->ticket($attachment->ticketId());
    $message = $this->messages->find($attachment->messageId());

    if (
      ! $message ||
      $message->ticketId() !== $ticket->id() ||
      ! $message->isVisibleToCustomer() ||
      ! is_file($attachment->path()) ||
      ! is_readable($attachment->path()) ||
      (
        $attachment->hasChecksum() &&
        ! hash_equals(
          (string) $attachment->checksum(),
          (string) hash_file('sha256', $attachment->path()),
        )
      )
    ) {
      throw new RuntimeException('Attachment was not found.');
    }

    return $attachment;
  }

  /**
   * Record a successful customer attachment download.
   */
  public function recordAttachmentDownload(int $attachmentId): void {
    $this->attachments->recordDownload($attachmentId);
  }
}
