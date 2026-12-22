=== SupportBay ===
Contributors: themeshala
Tags: support, helpdesk, ticket, customer portal, envato
Requires at least: 6.7
Tested up to: 7.2
Requires PHP: 8.1
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A modern support ticket system with a customer portal, staff workspace, Envato purchase verification, reports and email notifications.

== Description ==

SupportBay turns your WordPress site into a help desk. Customers open and follow tickets in a front-end portal, and your team works from a fast staff workspace inside wp-admin.

**Customer portal**

* Registration, login, profile and password pages.
* Create tickets, reply, attach files, close and reopen tickets.
* Optional guest tickets: guests receive one email with a link that signs them in to their ticket.
* Purchases page with verification status and support expiry.

**Staff workspace**

* Ticket queues with filters, search, bulk actions, trash and permanent delete.
* Assign tickets, set priority, category, tags and custom fields.
* Internal notes, saved replies, ticket activity log and customer details.
* Reports with export.
* Roles and capabilities for agents and managers.

**Purchase verification**

* Verify Envato purchase codes when a ticket is created, and show product, license and support expiry to staff.
* The same purchase code can be used by several accounts (client, developer, manager). This can be turned off in the settings.

**Email notifications**

* Editable email templates for tickets, replies, assignment, guest tickets and more.
* Email design settings, plus weekend and holiday notices.

**Automation**

* Auto close, auto trash and auto delete of inactive tickets.
* Assign rules.

= External services =

SupportBay connects to third-party services only when you enable the related feature.

**Envato API (api.envato.com)** is used to verify purchase codes, and for the optional "Login with Envato" button. When a customer enters a purchase code, the code is sent to Envato together with your Envato personal token. For "Login with Envato", the customer is sent to Envato to sign in, and SupportBay receives their Envato username and email address. Service provided by Envato: [Terms](https://envato.com/legal/terms-and-conditions/) and [Privacy Policy](https://envato.com/legal/privacy-policy/).

**Google reCAPTCHA v3 (google.com/recaptcha)** is optional and is off by default. When enabled, the visitor's browser loads Google's script on the login, registration and guest ticket forms, and the resulting token is verified with Google. Google may receive the visitor's IP address and browser details. Service provided by Google: [Terms](https://policies.google.com/terms) and [Privacy Policy](https://policies.google.com/privacy).

= Privacy =

SupportBay stores tickets, messages, attachments and customer details in your WordPress database and uploads folder. Guest tickets create a WordPress user for the email address provided. Data is removed on uninstall only if you enable "Delete data on uninstall" in the settings.

= Source code =

The compressed JavaScript and CSS in `assets/dist` are built from the human-readable source in `assets/src` using webpack. To rebuild, run `npm install` and `npm run build` in the plugin folder.

== Installation ==

1. Upload the `supportbay` folder to `/wp-content/plugins/`, or install the plugin from the Plugins screen.
2. Activate SupportBay through the Plugins screen.
3. Go to SupportBay > Settings and review the Support portal page that is created for you.
4. Optional: connect Envato in the settings to verify purchase codes.

== Frequently Asked Questions ==

= Where do customers open tickets? =

On the Support portal page created when the plugin is activated. You can change the page in the General settings.

= Can guests create tickets? =

Yes. Turn on guest tickets in the General settings. Guests get one email with a link that signs them in.

= Can one purchase code be used by more than one customer? =

Yes, by default. Turn off "Allow the same purchase code on multiple customer accounts" in the General settings to limit a code to its first user.

= What happens to my data if I delete the plugin? =

Nothing is deleted unless "Delete data on uninstall" is enabled in the settings.

== Changelog ==

= 1.0.0 =
* Guest tickets: success notice, form reset, one email with an auto sign-in link and a new Guest Ticket email template.
* The same purchase code can be used by several customers (new setting).
* Customers can change the purchase code on their ticket and see the full code.
* Bulk "Delete Permanently"; permanent delete removes messages and attachments.
* Shared attachment picker with upload progress on every ticket form.
* Cleanup of unused styles, WordPress.org Plugin Check fixes and several other fixes.

== Upgrade Notice ==

= 1.0.0 =
First stable release. Updates the purchase verifications database key.
