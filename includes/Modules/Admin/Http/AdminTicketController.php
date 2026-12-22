<?php

declare(strict_types=1);

namespace SupportBay\Modules\Admin\Http;

use InvalidArgumentException;
use RuntimeException;
use SupportBay\Core\Authorization\CapabilityManager;
use SupportBay\Core\Http\RestResponse;
use SupportBay\Modules\Activities\Services\ActivityService;
use SupportBay\Common\Enums\AuthorType;
use SupportBay\Modules\Attachments\Services\AttachmentService;
use SupportBay\Modules\Messages\Services\MessageService;
use SupportBay\Modules\Customers\Services\CustomerService;
use SupportBay\Modules\Categories\Services\CategoryService;
use SupportBay\Modules\CustomFields\Services\CustomFieldService;
use SupportBay\Modules\Tags\Services\TagService;
use SupportBay\Modules\Tickets\Services\TicketService;
use SupportBay\Modules\Tickets\Services\TicketAccessPolicy;
use SupportBay\Modules\Verifications\Services\VerificationService;
use SupportBay\Modules\Portal\Services\PortalService;
use SupportBay\Modules\Settings\Services\GeneralSettingsService;
use SupportBay\Modules\Tickets\Data\TicketQuery;
use SupportBay\Modules\Tickets\Enums\TicketPriority;
use SupportBay\Modules\Tickets\Enums\TicketState;
use SupportBay\Modules\Tickets\Enums\TicketBulkAction;
use SupportBay\Modules\Tickets\Services\TicketLifecycleWorker;
use SupportBay\Common\Utilities\RichTextSanitizer;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

final class AdminTicketController {
  public function __construct(
    private readonly TicketService $tickets,
    private readonly CustomerService $customers,
    private readonly CategoryService $categories,
    private readonly CustomFieldService $customFields,
    private readonly TagService $tags,
    private readonly VerificationService $verifications,
    private readonly ActivityService $activities,
    private readonly MessageService $messages,
    private readonly AttachmentService $attachments,
    private readonly TicketAccessPolicy $access,
    private readonly PortalService $portal,
    private readonly GeneralSettingsService $settings,
    private readonly TicketLifecycleWorker $lifecycle,
  ) {
  }

  public function registerRoutes(): void {
    register_rest_route('sbay/v1', '/admin/tickets/create-options', [
      'methods' => 'GET', 'callback' => [$this, 'createOptions'],
      'permission_callback' => [$this, 'canCreateForCustomer'],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/customer-purchases', [
      'methods' => 'GET', 'callback' => [$this, 'customerPurchases'],
      'permission_callback' => [$this, 'canCreateForCustomer'],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/create-for-customer', [
      'methods' => 'POST', 'callback' => [$this, 'createForCustomer'],
      'permission_callback' => [$this, 'canCreateForCustomer'],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/customers', [
      [
        'methods' => 'GET', 'callback' => [$this, 'searchCustomers'],
        'permission_callback' => [$this, 'canCreateForCustomer'],
      ],
      [
        'methods' => 'POST', 'callback' => [$this, 'createCustomer'],
        'permission_callback' => [$this, 'canCreateForCustomer'],
      ],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/customers/(?P<id>\d+)', [
      'methods' => 'POST', 'callback' => [$this, 'updateCustomerName'],
      'permission_callback' => [$this, 'canCreateForCustomer'],
      'args' => ['id' => ['sanitize_callback' => 'absint']],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/(?P<id>\d+)/customer', [
      'methods' => 'POST', 'callback' => [$this, 'changeCustomer'],
      'permission_callback' => [$this, 'canCreateForCustomer'],
      'args' => ['id' => ['sanitize_callback' => 'absint']],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/options', [
      'methods' => 'GET', 'callback' => [$this, 'options'],
      'permission_callback' => [$this, 'permissions'],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/bulk-actions', [
      'methods' => 'POST',
      'callback' => [$this, 'bulkChangeTickets'],
      'permission_callback' => [$this, 'permissions'],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/(?P<id>\d+)/context', [
      'methods' => 'GET',
      'callback' => [$this, 'show'],
      'permission_callback' => [$this, 'permissions'],
      'args' => ['id' => ['sanitize_callback' => 'absint']],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/(?P<ticket_id>\d+)/messages/(?P<message_id>\d+)/attachments', [
      'methods' => 'POST',
      'callback' => [$this, 'uploadAttachment'],
      'permission_callback' => [$this, 'canUploadAttachment'],
      'args' => [
        'ticket_id' => ['sanitize_callback' => 'absint'],
        'message_id' => ['sanitize_callback' => 'absint'],
      ],
    ]);
    register_rest_route('sbay/v1', '/admin/attachments/(?P<id>\d+)/download', [
      'methods' => 'GET',
      'callback' => [$this, 'downloadAttachment'],
      'permission_callback' => [$this, 'canDownloadAttachment'],
      'args' => ['id' => ['sanitize_callback' => 'absint']],
    ]);
    register_rest_route('sbay/v1', '/admin/tickets/(?P<id>\d+)/actions', [
      'methods' => 'POST', 'callback' => [$this, 'changeTicket'],
      'permission_callback' => [$this, 'permissions'],
      'args' => ['id' => ['sanitize_callback' => 'absint']],
    ]);

    register_rest_route('sbay/v1', '/admin/tickets/(?P<id>\d+)/delete', [
      'methods' => 'POST',
      'callback' => [$this, 'deleteTicket'],
      'permission_callback' => [$this, 'permissions'],
      'args' => ['id' => ['sanitize_callback' => 'absint']],
    ]);
  }

  public function canCreateForCustomer(): bool|WP_Error {
    return current_user_can(CapabilityManager::CREATE_TICKET_FOR_CUSTOMER)
      ? true
      : new WP_Error('sbay_permission_denied', 'You are not allowed to create tickets for customers.', ['status' => 403]);
  }

  public function canDeleteTicket(WP_REST_Request $request): bool|WP_Error {
    return current_user_can('sbay_delete_ticket')
      ? true
      : new WP_Error('sbay_permission_denied', 'You are not allowed to delete tickets.', ['status' => 403]);
  }

  public function deleteTicket(WP_REST_Request $request): WP_REST_Response {
    $id = (int) $request->get_param('id');
    if (! $this->canDeleteTicket($request)) {
      return RestResponse::error('You are not allowed to perform this action.', 'TICKET_ACTION_DENIED', [], 403);
    }
    $ticket = $this->tickets->find($id);
    if (! $ticket) {
      return RestResponse::error('Ticket was not found.', 'TICKET_NOT_FOUND', [], 404);
    }
    if (! $this->access->canView($ticket)) {
      return RestResponse::error('You are not allowed to access this ticket.', 'TICKET_ACCESS_DENIED', [], 403);
    }
    try {
      $this->lifecycle->purge($id);
      return RestResponse::success(['id' => $id], 'Ticket permanently deleted.', [], 200);
    } catch (\Throwable $exception) {
      return RestResponse::error($exception->getMessage(), 'TICKET_DELETE_FAILED', [], 422);
    }
  }

  public function createOptions(): WP_REST_Response {
    $items = array_map(function ($customer): array {
      $user = get_user_by('id', $customer->userId());
      return [
        'id' => $customer->id(),
        'name' => $user?->display_name ?? 'Customer',
        'email' => $user?->user_email ?? '',
        'avatar_url' => $user ? (string) get_avatar_url($user->ID, ['size' => 80]) : '',
      ];
    }, $this->customers->all());
    return RestResponse::success([
      'customers' => $items,
      'purchase_providers' => $this->portal->purchaseProviders(),
      'categories' => array_map(static fn($category): array => ['id'=>$category->id(),'name'=>$category->name()], $this->categories->active()),
      'tags' => array_map(static fn($tag): array => $tag->toArray(), $this->tags->active()),
      'custom_fields' => array_map(static fn($field): array => [
        'id' => $field->id(), 'name' => $field->name(), 'type' => $field->type()->value,
        'placeholder' => $field->placeholder(), 'options' => $field->options(),
        'is_required' => $field->isRequired(), 'category_ids' => $field->categoryIds(),
      ], $this->customFields->ticketFields()),
    ], 'Ticket creation options retrieved.');
  }

  /** @return array{id:int,name:string,email:string,avatar_url:string} */
  private function customerItem(\SupportBay\Modules\Customers\Entities\Customer $customer): array {
    $user = get_user_by('id', $customer->userId());
    return [
      'id' => $customer->id(),
      'name' => $user?->display_name ?? 'Customer',
      'email' => $user?->user_email ?? '',
      'first_name' => $user ? (string) $user->first_name : '',
      'last_name' => $user ? (string) $user->last_name : '',
      'avatar_url' => $user ? (string) get_avatar_url($user->ID, ['size' => 80]) : '',
    ];
  }

  /** Search customers by name or email for the Change Ticket User popup. */
  public function searchCustomers(WP_REST_Request $request): WP_REST_Response {
    $needle = strtolower(sanitize_text_field(wp_unslash((string) $request->get_param('search'))));
    $items = [];
    foreach ($this->customers->all() as $customer) {
      $item = $this->customerItem($customer);
      if ($needle !== '' && ! str_contains(strtolower($item['name']), $needle) && ! str_contains(strtolower($item['email']), $needle)) {
        continue;
      }
      $items[] = $item;
      if (count($items) >= 30) break;
    }
    return RestResponse::success($items, 'Customers retrieved.');
  }

  /** Create a WordPress user with the default client role and link it as a customer. */
  public function createCustomer(WP_REST_Request $request): WP_REST_Response {
    try {
      $first = sanitize_text_field(wp_unslash((string) $request->get_param('first_name')));
      $last = sanitize_text_field(wp_unslash((string) $request->get_param('last_name')));
      $email = sanitize_email(wp_unslash((string) $request->get_param('email')));
      if ($first === '' || $last === '' || ! is_email($email)) {
        throw new InvalidArgumentException('First name, last name and a valid email address are required.');
      }
      $result = $this->customers->ensureGuestCustomer($email, $first, $last, $this->settings->clientUserDefaultRole());
      return RestResponse::success($this->customerItem($result['customer']), $result['account_created'] ? 'User created.' : 'A user with this email already exists.', [], 201);
    } catch (\Throwable $exception) {
      return RestResponse::error($exception->getMessage(), 'CUSTOMER_CREATE_FAILED', [], 422);
    }
  }

  /** Update the ticket user's first and last name (the email stays fixed). */
  public function updateCustomerName(WP_REST_Request $request): WP_REST_Response {
    $customer = $this->customers->find(absint($request->get_param('id')));
    $first = sanitize_text_field(wp_unslash((string) $request->get_param('first_name')));
    $last = sanitize_text_field(wp_unslash((string) $request->get_param('last_name')));
    if (! $customer) {
      return RestResponse::error('Customer was not found.', 'CUSTOMER_NOT_FOUND', [], 404);
    }
    if ($first === '' || $last === '') {
      return RestResponse::error('First name and last name are required.', 'CUSTOMER_UPDATE_INVALID', [], 422);
    }
    $result = wp_update_user([
      'ID' => $customer->userId(),
      'first_name' => $first,
      'last_name' => $last,
      'display_name' => trim($first . ' ' . $last),
    ]);
    if ($result instanceof WP_Error) {
      return RestResponse::error($result->get_error_message(), 'CUSTOMER_UPDATE_FAILED', [], 422);
    }
    return RestResponse::success($this->customerItem($customer), 'User updated.');
  }

  /** Move a ticket to another customer. */
  public function changeCustomer(WP_REST_Request $request): WP_REST_Response {
    $id = (int) $request->get_param('id');
    $existing = $this->tickets->find($id);
    if (! $existing || ! $this->access->canView($existing)) {
      return RestResponse::error('You are not allowed to access this ticket.', 'TICKET_ACCESS_DENIED', [], 403);
    }
    $customer = $this->customers->find(absint($request->get_param('customer_id')));
    if (! $customer) {
      return RestResponse::error('Customer was not found.', 'CUSTOMER_NOT_FOUND', [], 404);
    }
    try {
      $ticket = $this->tickets->changeCustomer($id, $customer->id(), get_current_user_id());
    } catch (\Throwable $exception) {
      return RestResponse::error($exception->getMessage(), 'TICKET_ACTION_FAILED', [], 422);
    }
    return RestResponse::success($ticket->toArray(), 'Ticket user changed.');
  }

  /** Verified purchase codes the customer already added, so staff can reuse them on a new ticket. */
  public function customerPurchases(WP_REST_Request $request): WP_REST_Response {
    $customerId = absint($request->get_param('customer_id'));
    if (! $customerId || ! $this->customers->find($customerId)) {
      return RestResponse::error('Customer was not found.', 'CUSTOMER_NOT_FOUND', [], 404);
    }
    $items = array_map(static function ($verification): array {
      $reference = $verification->providerReference();
      return [
        'id' => $verification->id(),
        'provider' => $verification->provider(),
        'product_name' => $verification->productName(),
        'license_type' => $verification->licenseType(),
        'support_expires_at' => $verification->supportExpiresAt(),
        'support_expired' => $verification->hasSupportExpiry() && $verification->supportExpired(),
        'code_hint' => strlen($reference) > 4 ? '••••' . substr($reference, -4) : $reference,
      ];
    }, $this->portal->customerVerifiedPurchases($customerId));
    return RestResponse::success(['items' => array_values($items)], 'Customer purchases retrieved.');
  }

  public function createForCustomer(WP_REST_Request $request): WP_REST_Response {
    try {
      $customer = $this->customers->find(absint($request->get_param('customer_id')));
      if (! $customer) throw new RuntimeException('Customer was not found.');
      $subject = sanitize_text_field(wp_unslash((string) $request->get_param('subject')));
      $content = RichTextSanitizer::sanitize(wp_unslash((string) $request->get_param('content')));
      if ($subject === '' || $content === '') throw new RuntimeException('Subject and message are required.');
      $categoryId = absint($request->get_param('category_id')) ?: null;
      if ($categoryId === null && $this->categories->active() !== []) throw new InvalidArgumentException('Please select an available category.');
      $this->categories->validateSelection($categoryId);
      $values = $this->customFields->validateStaffValues($categoryId, (array) ($request->get_param('custom_fields') ?? []));
      $selectedTags = $this->tags->validateSelection((array) ($request->get_param('tag_ids') ?? []));
      $verificationId = null;
      $existingId = absint($request->get_param('purchase_verification_id'));
      $newReference = trim(sanitize_text_field(wp_unslash((string) $request->get_param('purchase_reference'))));
      if ($existingId > 0) {
        $owned = null;
        foreach ($this->portal->customerVerifiedPurchases($customer->id()) as $candidate) {
          if ($candidate->id() === $existingId) { $owned = $candidate; break; }
        }
        if (! $owned) throw new InvalidArgumentException('The selected purchase code does not belong to this customer.');
        $verificationId = $owned->id();
      } elseif ($newReference !== '') {
        $providers = $this->portal->purchaseProviders();
        $provider = sanitize_key((string) $request->get_param('provider'));
        if ($provider === '' && count($providers) === 1) { $provider = (string) $providers[0]['slug']; }
        $verificationId = $this->portal->resolvePurchaseForStaff($customer->id(), $provider, $newReference)->id();
      }
      $ticketId = $this->tickets->create(['purchase_verification_id'=>$verificationId,'allow_expired_support'=>$verificationId !== null,'customer_id'=>$customer->id(),'created_by_id'=>get_current_user_id(),'created_by_type'=>AuthorType::AGENT->value,'category_id'=>$categoryId,'subject'=>$subject,'priority'=>TicketPriority::tryFrom(sanitize_key((string)$request->get_param('priority'))) ?->value ?? TicketPriority::default()->value]);
      $openingMessage = $this->messages->create(['ticket_id'=>$ticketId,'author_id'=>get_current_user_id(),'author_type'=>AuthorType::AGENT->value,'content'=>$content]);
      foreach ($values as $fieldId => $value) {
        $this->customFields->setValue($ticketId, $fieldId, $value, get_current_user_id(), AuthorType::AGENT);
      }
      foreach ($selectedTags as $tag) { $this->tags->attach($ticketId, $tag->id(), get_current_user_id()); }
      $ticket = $this->tickets->find($ticketId);
      return RestResponse::success(array_merge($ticket?->toArray() ?? [], ['opening_message_id' => $openingMessage->id()]), 'Ticket created for customer.', [], 201);
    } catch (\Throwable $exception) { return RestResponse::error($exception->getMessage(), 'STAFF_TICKET_CREATION_FAILED', [], 422); }
  }

  public function permissions(?WP_REST_Request $request = null): bool|WP_Error {
    if (! is_user_logged_in()) {
      return new WP_Error('sbay_authentication_required', 'Authentication is required.', ['status' => 401]);
    }

    if (! current_user_can(CapabilityManager::VIEW_TICKETS)) {
      return new WP_Error('sbay_permission_denied', 'You are not allowed to view tickets.', ['status' => 403]);
    }
    $ticketId = $request ? absint($request->get_param('id') ?: $request->get_param('ticket_id')) : 0;
    if ($ticketId > 0) {
      $ticket = $this->tickets->find($ticketId);
      if (! $ticket) {
        return new WP_Error('sbay_ticket_not_found', 'Ticket was not found.', ['status' => 404]);
      }
      if (! $this->access->canView($ticket)) {
        return new WP_Error('sbay_ticket_access_denied', 'You are not allowed to access this ticket.', ['status' => 403]);
      }
    }
    return true;
  }

  public function canUploadAttachment(WP_REST_Request $request): bool|WP_Error {
    if (! current_user_can(CapabilityManager::REPLY_TICKET)) {
      return new WP_Error('sbay_permission_denied', 'You are not allowed to upload attachments.', ['status' => 403]);
    }
    return $this->permissions($request);
  }

  public function canDownloadAttachment(WP_REST_Request $request): bool|WP_Error {
    $attachment = $this->attachments->find(absint($request->get_param('id')));
    if (! $attachment) { return new WP_Error('sbay_attachment_not_found', 'Attachment was not found.', ['status' => 404]); }
    $ticket = $this->tickets->find($attachment->ticketId());
    return $ticket && $this->access->canView($ticket)
      ? true
      : new WP_Error('sbay_ticket_access_denied', 'You are not allowed to access this attachment.', ['status' => 403]);
  }

  public function show(WP_REST_Request $request): WP_REST_Response {
    $ticket = $this->tickets->find((int) $request->get_param('id'));

    if (! $ticket) {
      return RestResponse::error('Ticket was not found.', 'TICKET_NOT_FOUND', [], 404);
    }

    $customer = null;
    if ($ticket->hasCustomer()) {
      try {
        $profile = $this->customers->profile($ticket->customerId());
        $customer = [
          'id' => $profile->customer()->id(),
          'name' => $profile->displayName(),
          'email' => current_user_can(CapabilityManager::SHOW_TICKET_USER_EMAIL) ? $profile->email() : null,
          'avatar_url' => get_avatar_url(
            $profile->customer()->userId(),
            ['size' => 96],
          ),
          'state' => $profile->customer()->state()->value,
          'first_name' => (string) (get_userdata($profile->customer()->userId())->first_name ?? ''),
          'last_name' => (string) (get_userdata($profile->customer()->userId())->last_name ?? ''),
        ];
      } catch (RuntimeException) {
        $customer = null;
      }
    }

    $category = $ticket->categoryId() !== null
      ? $this->categories->find($ticket->categoryId())
      : null;
    $verification = $ticket->purchaseVerificationId() !== null
      ? $this->verifications->find($ticket->purchaseVerificationId())
      : null;
    $agent = $ticket->assignedAgentId() ? get_userdata($ticket->assignedAgentId()) : null;
    $customValues = [];
    foreach ($this->customFields->valuesForTicket($ticket->id()) as $value) {
      $customValues[$value->fieldId()] = $value->value();
    }
    $workflowTypes = ['ticket_created', 'ticket_assigned', 'ticket_unassigned', 'status_changed', 'state_changed', 'priority_changed', 'category_changed', 'ticket_reopened', 'ticket_resolved', 'ticket_closed', 'customer_updated', 'purchase_verified'];
    $workflowActivities = [[
      'id' => 0,
      'label' => 'Ticket opened by - ' . ($customer['name'] ?? 'Customer'),
      'description' => null,
      'actor_type' => 'customer',
      'created_at' => $ticket->createdAt(),
    ]];
    foreach ($this->activities->getByTicket($ticket->id()) as $activity) {
      if (! in_array($activity->eventType()->value, $workflowTypes, true)) { continue; }
      $label = match ($activity->eventType()->value) {
        'ticket_assigned' => 'Ticket assigned on - ' . ($agent?->display_name ?? 'Support staff'),
        'ticket_unassigned' => 'Ticket unassigned',
        'customer_updated' => 'Ticket user changed',
        'purchase_verified' => 'Purchase code connected',
        default => $activity->eventType()->label(),
      };
      $workflowActivities[] = [
        'id' => $activity->id(),
        'label' => $label,
        'description' => in_array($activity->eventType()->value, ['ticket_assigned', 'ticket_unassigned'], true) ? null : $activity->description(),
        'actor_type' => $activity->actorType()->value,
        'created_at' => $activity->createdAt(),
      ];
    }

    // Other tickets from the same customer, limited to what this agent may open.
    $otherTickets = [];
    if ($ticket->hasCustomer()) {
      $others = $this->tickets->searchQueue(new TicketQuery(
        perPage: 12,
        accessAgentId: $this->access->queueScopeAgentId(),
        accessUnassigned: $this->access->canViewUnassigned(),
        customerId: $ticket->customerId(),
        orderBy: 'last_reply_at',
      ));
      foreach ($others['items'] as $item) {
        $row = $item->toArray();
        if ($row['id'] === $ticket->id() || $row['state'] === TicketState::TRASH->value) { continue; }
        $otherTickets[] = [
          'id' => $row['id'],
          'subject' => $row['subject'],
          'status' => $row['status'],
          'needs_reply' => $row['needs_reply'],
        ];
        if (count($otherTickets) === 10) { break; }
      }
    }

    return RestResponse::success([
      'customer' => $customer,
      'other_tickets' => $otherTickets,
      // Lets staff add or replace the purchase code: the enabled integrations and this customer's saved purchases.
      'purchase_options' => [
        'providers' => $this->portal->purchaseProviders(),
        'purchases' => $ticket->hasCustomer() ? array_values(array_map(static function ($item): array {
          $reference = $item->providerReference();
          return [
            'id' => $item->id(),
            'provider' => $item->provider(),
            'product_name' => $item->productName(),
            'code_hint' => strlen($reference) > 4 ? '••••' . substr($reference, -4) : $reference,
          ];
        }, $this->portal->customerVerifiedPurchases($ticket->customerId()))) : [],
      ],
      'information' => [
        'agent' => $agent ? $agent->display_name : null,
        'agent_avatar_url' => $agent ? get_avatar_url($agent->ID, ['size' => 64]) : null,
        'category' => $category?->name(),
        'priority' => $ticket->priority()->value,
        'status' => $ticket->status()->value,
        'source' => $ticket->source()->value,
      ],
      'purchase' => $verification ? [
        'provider' => $verification->provider(),
        'reference' => $verification->providerReference(),
        'product_id' => $verification->productId(),
        'product_name' => $verification->productName(),
        'license_type' => $verification->licenseType(),
        'site' => $verification->site(),
        'support_expired' => $verification->supportExpired(),
        'shared_with' => $this->verifications->sharedWithCount($verification),
        'purchased_at' => $verification->purchasedAt(),
        'support_expires_at' => $verification->supportExpiresAt(),
        'status' => $verification->status()->value,
      ] : null,
      'activities' => $workflowActivities,
      'permissions' => [
        'reply' => current_user_can(CapabilityManager::REPLY_TICKET),
        'internal_note' => current_user_can(CapabilityManager::CREATE_INTERNAL_NOTE),
        'assign' => current_user_can('sbay_assign_ticket'),
        'category' => current_user_can(CapabilityManager::CHANGE_TICKET_CATEGORY),
        'tags' => current_user_can(CapabilityManager::CHANGE_TICKET_TAGS),
        'custom_fields' => current_user_can(CapabilityManager::CHANGE_TICKET_CUSTOM_FIELDS),
        'priority' => current_user_can('sbay_change_ticket_priority'),
        'status' => current_user_can(CapabilityManager::CHANGE_TICKET_STATUS),
        'email' => current_user_can(CapabilityManager::SHOW_TICKET_USER_EMAIL),
        'verification' => current_user_can(CapabilityManager::REFRESH_VERIFICATION),
        'purchase' => $this->canChangePurchase(),
        'delete' => current_user_can(CapabilityManager::DELETE_TICKET),
        'user' => current_user_can(CapabilityManager::CREATE_TICKET_FOR_CUSTOMER),
      ],
      'attachments' => array_map(fn($attachment): array => $this->attachmentData($attachment), array_filter(
        $this->attachments->findByTicket($ticket->id()),
        static fn($attachment): bool => $attachment->isActive(),
      )),
      'tags' => array_map(static fn($tag): array => $tag->toArray(), $this->tags->forTicket($ticket->id())),
      'custom_fields' => array_map(
        static fn($field): array => [
          'id' => $field->id(),
          'name' => $field->name(),
          'type' => $field->type()->value,
          'options' => $field->options(),
          'is_required' => $field->isRequired(),
          'is_active' => $field->isActive(),
          'value' => $customValues[$field->id()] ?? null,
        ],
        $this->customFields->staffFieldsForTicket($ticket->id()),
      ),
      'options' => [
        'categories' => array_map(
          static fn($item): array => [
            'id' => $item->id(),
            'name' => $item->name(),
          ],
          $this->categories->active(),
        ),
        'tags' => array_map(static fn($tag): array => $tag->toArray(), $this->tags->active()),
        'agents' => array_map(static fn($user): array => ['id' => $user->ID, 'name' => $user->display_name, 'avatar_url' => get_avatar_url($user->ID, ['size' => 64])], get_users(['capability' => CapabilityManager::VIEW_TICKETS])),
      ],
    ], 'Ticket context retrieved.');
  }

  public function options(): WP_REST_Response {
    return RestResponse::success([
      'categories' => array_map(static fn($item): array => [
        'id' => $item->id(),
        'name' => $item->name(),
      ], $this->categories->active()),
      'tags' => array_map(static fn($tag): array => $tag->toArray(), $this->tags->active()),
      'custom_fields' => array_map(static fn($field): array => [
        'id' => $field->id(),
        'name' => $field->name(),
        'type' => $field->type()->value,
        'options' => $field->options(),
        'category_ids' => $field->categoryIds(),
      ], $this->customFields->ticketFields()),
      'agents' => array_map(static fn($user): array => ['id' => $user->ID, 'name' => $user->display_name, 'avatar_url' => get_avatar_url($user->ID, ['size' => 64])], get_users(['capability' => CapabilityManager::VIEW_TICKETS])),
    ], 'Ticket queue options retrieved.');
  }

  public function changeTicket(WP_REST_Request $request): WP_REST_Response {
    $id = (int) $request->get_param('id');
    $existing=$this->tickets->find($id);
    if (! $existing || ! $this->access->canView($existing)) {
      return RestResponse::error('You are not allowed to access this ticket.','TICKET_ACCESS_DENIED',[],403);
    }
    $action = sanitize_key((string) $request->get_param('action'));
    $value = $request->get_param('value');
    $capability = match ($action) {
      'assignment' => 'sbay_assign_ticket',
      'category' => CapabilityManager::CHANGE_TICKET_CATEGORY,
      'tag_add', 'tag_remove' => CapabilityManager::CHANGE_TICKET_TAGS,
      'custom_field' => CapabilityManager::CHANGE_TICKET_CUSTOM_FIELDS,
      'purchase' => CapabilityManager::CHANGE_TICKET_CUSTOM_FIELDS,
      'priority' => 'sbay_change_ticket_priority', 'state' => CapabilityManager::CHANGE_TICKET_STATUS,
      default => '',
    };
    $allowed = $action === 'purchase' ? $this->canChangePurchase() : ($capability !== '' && current_user_can($capability));
    if (! $allowed) {
      return RestResponse::error('You are not allowed to perform this action.', 'TICKET_ACTION_DENIED', [], 403);
    }

    try {
      $ticket = match ($action) {
        'assignment' => $this->tickets->changeAssignment($id, absint($value) ?: null, get_current_user_id()),
        'category' => $this->tickets->changeCategory($id, absint($value) ?: null, get_current_user_id()),
        'tag_add' => $this->changeTag($id, absint($value), true),
        'tag_remove' => $this->changeTag($id, absint($value), false),
        'custom_field' => $this->changeCustomField($id, (array) $value),
        'purchase' => $this->changePurchase($existing, (array) $value),
        'priority' => $this->tickets->changePriority($id, TicketPriority::from(sanitize_key((string) $value)), get_current_user_id()),
        'state' => $this->tickets->changeState($id, TicketState::from(sanitize_key((string) $value)), get_current_user_id()),
      };
    } catch (\Throwable $exception) {
      return RestResponse::error($exception->getMessage(), 'TICKET_ACTION_FAILED', [], 422);
    }
    return RestResponse::success($ticket->toArray(), 'Ticket updated.');
  }

  public function bulkChangeTickets(WP_REST_Request $request): WP_REST_Response {
    $ids = array_slice(array_values(array_unique(array_filter(
      array_map('absint', (array) $request->get_param('ticket_ids')),
    ))), 0, 100);
    $action = TicketBulkAction::tryFrom(sanitize_key((string) $request->get_param('action')));
    $value = $request->get_param('value');

    if ($ids === [] || ! $action) {
      return RestResponse::error('Ticket IDs and a supported bulk action are required.', 'TICKET_BULK_ACTION_INVALID', [], 422);
    }

    $capability = match ($action) {
      TicketBulkAction::ASSIGNMENT => 'sbay_reassign_ticket',
      TicketBulkAction::CATEGORY => CapabilityManager::CHANGE_TICKET_CATEGORY,
      TicketBulkAction::TAG_ADD, TicketBulkAction::TAG_REMOVE => CapabilityManager::CHANGE_TICKET_TAGS,
      TicketBulkAction::CUSTOM_FIELD => CapabilityManager::CHANGE_TICKET_CUSTOM_FIELDS,
      TicketBulkAction::PRIORITY => 'sbay_change_ticket_priority',
      TicketBulkAction::STATE => CapabilityManager::CHANGE_TICKET_STATUS,
      TicketBulkAction::DELETE => 'sbay_delete_ticket',
    };

    if (! current_user_can($capability)) {
      return RestResponse::error('You are not allowed to perform this bulk action.', 'TICKET_BULK_ACTION_DENIED', [], 403);
    }

    $denied=array_filter($ids,fn(int $id):bool=>($ticket=$this->tickets->find($id))===null||!$this->access->canView($ticket));
    if ($denied!==[]) {
      return RestResponse::error('One or more tickets are outside your permitted queue.','TICKET_ACCESS_DENIED',['ticket_ids'=>array_values($denied)],403);
    }

    if ($action === TicketBulkAction::DELETE) {
      $deleted = [];
      $failed = [];
      foreach ($ids as $id) {
        try {
          $this->lifecycle->purge($id);
          $deleted[] = $id;
        } catch (\Throwable $exception) {
          $failed[$id] = $exception->getMessage();
        }
      }

      return RestResponse::success(['updated' => $deleted, 'failed' => $failed], 'Bulk ticket action completed.', [
        'requested' => count($ids),
        'updated' => count($deleted),
        'failed' => count($failed),
      ]);
    }

    if ($action === TicketBulkAction::CUSTOM_FIELD) {
      $fieldValue = (array) $value;
      $fieldId = absint($fieldValue['field_id'] ?? 0);
      if ($fieldId === 0 || ! array_key_exists('value', $fieldValue)) {
        return RestResponse::error('A custom field and value are required.', 'TICKET_BULK_ACTION_INVALID', [], 422);
      }
      $result = $this->customFields->bulkSetValues(
        $ids,
        $fieldId,
        $fieldValue['value'],
        get_current_user_id(),
      );
    } else {
      $normalizedValue = $action === TicketBulkAction::ASSIGNMENT && $value === 'me'
        ? get_current_user_id()
        : $value;
      $result = $this->tickets->bulkChange($ids, $action, $normalizedValue, get_current_user_id());
    }

    return RestResponse::success([
      'updated' => array_map(static fn($ticket): array => $ticket->toArray(), $result['updated']),
      'failed' => $result['failed'],
    ], 'Bulk ticket action completed.', [
      'requested' => count($ids),
      'updated' => count($result['updated']),
      'failed' => count($result['failed']),
    ]);
  }

  /** Connect a purchase to a ticket: one the customer already added, or a newly typed code. */
  /** Agents who can edit a ticket's data, and anyone who can refresh verifications, may connect a purchase code. */
  private function canChangePurchase(): bool {
    return current_user_can(CapabilityManager::CHANGE_TICKET_CUSTOM_FIELDS)
      || current_user_can(CapabilityManager::REFRESH_VERIFICATION);
  }

  private function changePurchase(\SupportBay\Modules\Tickets\Entities\Ticket $ticket, array $value): \SupportBay\Modules\Tickets\Entities\Ticket {
    if (! $ticket->hasCustomer()) {
      throw new RuntimeException('Link a ticket user before adding a purchase code.');
    }
    $customerId = $ticket->customerId();
    $existingId = absint($value['verification_id'] ?? 0);
    $reference = trim(sanitize_text_field(wp_unslash((string) ($value['reference'] ?? ''))));
    if ($existingId > 0) {
      $owned = null;
      foreach ($this->portal->customerVerifiedPurchases($customerId) as $candidate) {
        if ($candidate->id() === $existingId) { $owned = $candidate; break; }
      }
      if (! $owned) throw new InvalidArgumentException('The selected purchase does not belong to this customer.');
      $verificationId = $owned->id();
    } elseif ($reference !== '') {
      $providers = $this->portal->purchaseProviders();
      $provider = sanitize_key((string) ($value['provider'] ?? ''));
      if ($provider === '' && count($providers) === 1) { $provider = (string) $providers[0]['slug']; }
      $verificationId = $this->portal->resolvePurchaseForStaff($customerId, $provider, $reference)->id();
    } else {
      throw new InvalidArgumentException('Select a saved purchase or enter a purchase code.');
    }
    return $this->tickets->changePurchase($ticket->id(), $verificationId, get_current_user_id(), true);
  }

  private function changeTag(int $ticketId, int $tagId, bool $attach): \SupportBay\Modules\Tickets\Entities\Ticket {
    if ($attach) { $this->tags->attach($ticketId, $tagId, get_current_user_id()); }
    else { $this->tags->detach($ticketId, $tagId, get_current_user_id()); }
    return $this->tickets->find($ticketId)
      ?? throw new RuntimeException('Ticket was not found.');
  }

  /** @param array<string, mixed> $data */
  private function changeCustomField(int $ticketId, array $data): \SupportBay\Modules\Tickets\Entities\Ticket {
    $this->customFields->setValue(
      $ticketId,
      absint($data['field_id'] ?? 0),
      $data['value'] ?? null,
      get_current_user_id(),
    );
    return $this->tickets->find($ticketId)
      ?? throw new RuntimeException('Ticket was not found.');
  }

  public function uploadAttachment(WP_REST_Request $request): WP_REST_Response {
    $ticketId = (int) $request->get_param('ticket_id');
    $message = $this->messages->find((int) $request->get_param('message_id'));
    $file = $request->get_file_params()['file'] ?? null;

    if (! $this->tickets->find($ticketId) || ! $message || $message->ticketId() !== $ticketId || ! is_array($file)) {
      return RestResponse::error('A valid ticket, message, and file are required.', 'ATTACHMENT_INVALID', [], 422);
    }

    try {
      $attachment = $this->attachments->storeUploadedFile($file, [
        'message_id' => $message->id(),
        'ticket_id' => $ticketId,
        'uploaded_by_id' => get_current_user_id(),
        'uploaded_by_type' => AuthorType::AGENT->value,
      ]);
    } catch (\Throwable $exception) {
      return RestResponse::error($exception->getMessage(), 'ATTACHMENT_UPLOAD_FAILED', [], 422);
    }

    return RestResponse::success($this->attachmentData($attachment), 'Attachment uploaded.', [], 201);
  }

  public function downloadAttachment(WP_REST_Request $request): WP_REST_Response {
    $attachment = $this->attachments->find((int) $request->get_param('id'));

    if (! $attachment || ! $attachment->isActive() || ! is_file($attachment->path())) {
      return RestResponse::error('Attachment was not found.', 'ATTACHMENT_NOT_FOUND', [], 404);
    }

    return RestResponse::success(['attachment_id' => $attachment->id()], 'Attachment authorized.');
  }

  public function serveDownload(bool $served, mixed $result, WP_REST_Request $request, WP_REST_Server $server): bool {
    if ($served || ! preg_match('#^/sbay/v1/admin/attachments/(?P<id>\d+)/download$#', $request->get_route(), $matches) || ! $result instanceof WP_REST_Response || $result->get_status() !== 200) {
      return $served;
    }

    $attachment = $this->attachments->find((int) $matches['id']);
    if (! $attachment || ! $attachment->isActive() || ! is_file($attachment->path())) {
      return $served;
    }

    while (ob_get_level() > 0) { ob_end_clean(); }
    $filename = sanitize_file_name($attachment->originalName()) ?: 'attachment.' . $attachment->extension();
    header('Content-Type: ' . $attachment->mimeType());
    header('Content-Length: ' . (string) filesize($attachment->path()));
    header('Content-Disposition: attachment; filename="' . $filename . '"; filename*=UTF-8\'\'' . rawurlencode($filename));
    header('Cache-Control: private, no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    readfile($attachment->path()); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_readfile -- streams a large file without loading it into memory.
    $this->attachments->recordDownload($attachment->id());
    return true;
  }

  private function attachmentData(object $attachment): array {
    return [
      'id' => $attachment->id(),
      'message_id' => $attachment->messageId(),
      'original_name' => $attachment->originalName(),
      'file_size' => $attachment->fileSize(),
      'mime_type' => $attachment->mimeType(),
    ];
  }
}
