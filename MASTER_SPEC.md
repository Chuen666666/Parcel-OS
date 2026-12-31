Parcel OS — Universal Order & Parcel Management Platform
1. Project Overview

Build a cross-platform personal order and parcel management platform called Parcel OS.

Parcel OS aims to solve a common modern shopping problem: people purchase products from many different e-commerce platforms, independent stores, small websites, and social commerce sellers. Notifications arrive through different channels, including email, SMS, mobile applications, and websites.

Users often lose track of:

Which orders have been placed.
Which orders have been confirmed or cancelled.
Which products have shipped.
Which parcels are in transit.
Which parcels have arrived at convenience stores.
Which parcels require collection.
Which orders use cash on delivery.
Which orders have already been paid.
Which parcels have been returned or refunded.
Which notifications are advertisements rather than genuine order updates.

Parcel OS should automatically collect, interpret, organize, associate, and track order-related information across different sources.

The primary product philosophy is:

Any store. Any notification source. Any device. One unified order management system.

The system should minimize manual work as much as technically possible.

2. Core Product Principles
2.1 Cloud-first

All important data must be stored centrally in the cloud.

Never make a user's primary order database dependent on a specific phone, browser, or computer.

Users must be able to access the same information from:

iPhone
iPad
Android phones
Android tablets
Windows
macOS
Linux
Other modern browsers

Changing devices must not result in data loss.

2.2 Cross-platform by design

The main user interface should be a responsive web application and PWA.

Native applications should be developed when they provide capabilities that browsers cannot reliably offer.

2.3 Automation-first

The system should automatically detect orders and updates whenever possible.

Users should not need to manually enter every purchase.

2.4 Deterministic-first

Use conventional software engineering techniques before considering AI.

Prefer:

Rule-based classification.
Regex extraction.
HTML and MIME parsing.
Finite-state machines.
Deterministic matching.
Hash-based deduplication.
Merchant-specific templates.
Explicit validation rules.

AI should be optional and disabled by default.

2.5 Evidence-based status updates

Never update an order or parcel status solely because a notification contains an ambiguous keyword.

Every important state transition must have traceable supporting evidence.

When evidence is insufficient, preserve the previous verified status.

2.6 Extensibility

The system must support new merchants and notification formats without requiring a dedicated integration for every store.

Unknown merchants must be supported through generic parsing mechanisms.

3. Target Market and Initial Environment

Initial target market: Taiwan.

Primary shopping platforms:

Shopee Taiwan
momo
PChome
Books.com.tw / 博客來
Other e-commerce platforms
Small independent online stores
Brand-owned shopping websites
Shopify stores
WooCommerce stores
Social commerce sellers

Primary email provider:

Gmail

Notification sources:

Email
SMS
Website
Mobile application notifications
Browser-based information
User-shared content

The architecture should support additional countries, languages, email providers, and shopping platforms in the future.

4. Cross-Platform Architecture

Use a cloud-centric architecture.

Central Cloud Core

Responsible for:

User accounts.
Orders.
Packages.
Products.
Merchant information.
Payment records.
Logistics events.
Notification records.
Device management.
Source connections.
Automation rules.
User preferences.
Client Applications

Initial:

Responsive Web Application.
PWA.

Future:

Native iOS application.
Native Android application.
Browser extensions.
Optional desktop wrapper.

Additional interfaces:

LINE Bot.
Discord Bot.
Other messaging integrations.

All clients must use the same backend APIs and centralized database.

Synchronization

Implement:

REST APIs.
WebSocket or realtime subscriptions.
Push notifications.
Offline-friendly local caching.
Conflict resolution.
Automatic synchronization after reconnecting.

Use PostgreSQL as the source of truth.

5. Notification Collection Architecture

Build independent collectors that feed a unified event ingestion system.

5.1 Gmail Connector — Highest Priority

Implement Gmail OAuth authentication.

Use minimum necessary permissions.

Prefer read-only Gmail access.

Use:

Gmail API.
Gmail Push Notifications.
Google Cloud Pub/Sub.
Periodic watch renewal.
Incremental message synchronization.

The connector should:

Connect the user's Gmail account.
Discover relevant shopping emails.
Retrieve new messages.
Normalize message content.
Pass messages to the classification engine.
Extract order-related information.
Associate events with existing orders.
Update order and package records.

Support:

Order confirmation.
Payment confirmation.
Shipping confirmation.
Delivery updates.
Convenience-store arrival.
Cancellation.
Refund.
Return.
Payment failure.

Do not assume every email from a shopping domain is an order notification.

Handle Gmail API quotas, OAuth verification requirements, token security, and watch expiration.

5.2 Other Email Providers

Design the connector architecture to support:

Outlook / Microsoft Graph.
Other IMAP-compatible providers where appropriate.

Do not tightly couple the order engine to Gmail.

5.3 SMS Collection

Important platform limitation:

iOS does not allow ordinary third-party applications to freely read all SMS messages.

Support alternative ingestion methods:

iOS Share Extension.
iOS Shortcuts.
Manual text sharing.
Android notification access with explicit user permission.
Other legitimate integrations.

Never rely on unauthorized SMS access.

5.4 Mobile Application Notifications

iOS applications cannot generally read notifications generated by unrelated applications.

Android may support notification collection through an explicitly authorized Notification Listener Service.

Do not assume the same functionality exists on iOS.

For iOS, prioritize:

Email-based alternatives.
Official platform integrations.
Share Extensions.
Shortcuts.
User-authorized browser imports.
5.5 Browser Extensions

Develop:

Safari Web Extension.
Chrome Extension.

Allow users to import order information from websites they are already logged into.

The extension should:

Detect supported order pages.
Read only user-authorized page content.
Extract relevant order information.
Send normalized data to Parcel OS.
Avoid collecting unrelated browsing information.

Do not bypass authentication, CAPTCHA, anti-bot controls, or website access restrictions.

5.6 Generic Share Import

Allow users to share:

Email text.
SMS text.
Screenshots.
Web pages.
Order confirmation pages.

The ingestion system should accept these as alternative sources.

6. Universal Order Recognition Engine

This is one of the most important components.

The system must recognize orders from unknown merchants, including small independent websites that have never been explicitly integrated.

Do not require every merchant to have a dedicated connector.

6.1 Generic Parsing

Implement:

MIME parsing.
HTML parsing.
Text normalization.
Regex extraction.
URL extraction.
Currency recognition.
Date parsing.
Phone number extraction.
Tracking number extraction.
Order number extraction.
Merchant identification.

Support Traditional Chinese, Simplified Chinese, and English initially.

6.2 Merchant Identification

Identify merchants using:

Sender email.
Email domain.
Display name.
Website domain.
Message content.
Previously verified merchant records.

Maintain a Merchant Registry.

Each merchant should support multiple notification templates.

6.3 Unknown Merchant Support

When an unknown merchant sends a valid order confirmation:

Detect the likely transaction.
Extract available information.
Create a merchant record.
Create an order if evidence is sufficient.
Record the original source.
Store parsing results.
Allow future messages from the same merchant to reuse matching rules.

The system must not require manual merchant registration before accepting an order.

6.4 Template Learning

When generic parsing cannot identify a field:

Preserve the original notification.
Place uncertain fields into a review queue.
Allow the user to correct the result.
Save the corrected merchant-specific template.
Reuse the template for future notifications.

Template learning must be versioned and testable.

7. Notification Intelligence Engine

The platform must distinguish genuine transactional notifications from advertising.

This is especially important for platforms such as momo, where promotional notifications may use wording that resembles shipping or arrival notifications.

7.1 Notification Categories

Classify messages into:

Order confirmation.
Payment confirmation.
Shipping notification.
In-transit notification.
Convenience-store arrival.
Home delivery.
Pickup reminder.
Cancellation.
Refund.
Return.
Payment failure.
Advertisement.
Promotional restock notification.
General marketing.
Unknown.
7.2 Rule-Based Classification

Use positive and negative signals.

Positive signals:

Existing order number.
Tracking number.
Pickup code.
Explicit transaction details.
Known transactional email template.
Matching existing order.
Shipping carrier information.

Negative signals:

Promotional language.
Limited-time offers.
Buy-now calls to action.
Discount campaigns.
New product announcements.
Restock promotions.
Lack of transaction context.

Use configurable weighted scoring if appropriate.

However, classification and event validation must remain separate.

A notification that is not classified as an advertisement is not automatically a genuine logistics event.

7.3 Merchant Notification Profiles

Maintain notification-quality profiles.

Different notification types from the same merchant must be evaluated independently.

Example:

momo promotional push: low transactional reliability.
momo order confirmation email: high transactional reliability.
momo shipping notification: validate using order context.

Allow users to label notifications as:

Advertisement.
Genuine order update.
Incorrect classification.

Use feedback to improve deterministic rules and merchant templates.

Never blindly blacklist an entire merchant because some of its notifications are promotional.

8. Order and Package Data Model

Orders and packages must be separate entities.

One order may contain multiple packages.

One package may contain multiple logistics events.

Recommended entities:

Users
id
email
created_at
Devices
id
user_id
device_type
device_name
push_token
last_seen_at
Source Connections
id
user_id
provider
authorization_status
encrypted_credentials
last_sync_at
Merchants
id
name
domains
sender_addresses
country
notification_profile
Orders
id
user_id
merchant_id
merchant_order_number
order_date
total_amount
currency
payment_method
payment_status
order_status
recipient_profile_id
created_at
Order Items
id
order_id
product_name
quantity
unit_price
subtotal
Packages
id
order_id
carrier
tracking_number
delivery_method
package_status
destination_store
pickup_code
estimated_delivery
Logistics Events
id
package_id
event_type
event_time
source_id
evidence_id
confidence
created_at
Raw Events
id
user_id
source_type
source_identifier
raw_content_reference
received_at
classification
processing_status
Identity Profiles
id
user_id
recipient_name
aliases
phone_numbers
addresses
Payment Records
id
order_id
payment_method
payment_status
amount
transaction_reference
Parsing Templates
id
merchant_id
version
template_definition
test_cases
active_status

Use proper indexes, unique constraints, foreign keys, and audit trails.

Protect sensitive personal information.

9. Order Matching and Deduplication Engine

Notifications from multiple sources may describe the same order.

For example:

Shopee order confirmation arrives by email.
A carrier sends an SMS.
A convenience store sends another notification.
A browser import provides the tracking number.

All events should update the correct existing order or package.

Matching priorities:

Exact merchant order number.
Exact tracking number.
Verified payment transaction reference.
Merchant + product + amount + time.
Recipient identity and delivery information.
Other supporting evidence.

Use deterministic matching first.

Do not automatically merge ambiguous orders.

Support multiple recipient names and aliases because users may place COD orders under different names.

Deduplication must be idempotent.

The same event received multiple times must not create duplicate orders or logistics records.

10. Finite-State Machine

Implement explicit order and package state machines.

Order States
Pending.
Confirmed.
Payment pending.
Paid.
Processing.
Shipped.
Completed.
Cancelled.
Refunded.
Returned.
Package States
Created.
Awaiting shipment.
Shipped.
In transit.
Out for delivery.
Arrived at store.
Delivered.
Picked up.
Delivery failed.
Returning.
Returned.

States should be adapted to each logistics provider.

Do not assume all carriers use identical status definitions.

State Transition Rules
Every transition must have evidence.
Duplicate events must be idempotent.
Old events must not overwrite newer verified events.
Ambiguous events must not cause irreversible changes.
Refund and cancellation must be handled separately from logistics.
Exceptional transitions must be supported explicitly.

Maintain a complete event history.

11. Logistics Tracking

Build a carrier abstraction layer.

Support future integrations with Taiwan logistics providers, including:

7-ELEVEN / 交貨便.
FamilyMart / 全家店到店.
Hi-Life.
Chunghwa Post.
Black Cat.
Other domestic and international carriers.

Prefer official APIs or authorized integrations.

Do not assume a public tracking endpoint exists for every carrier.

When official integrations are unavailable:

Use tracking links.
Accept tracking updates from email and SMS.
Allow user-authorized website imports.
Use scheduled checks only where permitted.

Do not invent tracking information.

12. Payment Management

Support:

Credit card.
Debit card.
Cash on delivery.
Bank transfer.
Digital payment.
Unknown payment method.

Distinguish:

Order total.
Amount paid.
Amount due.
Refund amount.
Payment confirmation.

Cash-on-delivery orders must be clearly visible.

Support recipient aliases and different order names.

Never assume a parcel is paid merely because it has shipped.

13. User Interface

The UI should be modern, clean, responsive, and practical.

Main Dashboard

Display:

Total active orders.
Packages in transit.
Packages arriving today.
Packages waiting for pickup.
Cash-on-delivery parcels.
Cancelled orders.
Refunds.
Orders requiring attention.
Order List

Filters:

Merchant.
Status.
Payment method.
Delivery method.
Recipient.
Date.
Tracking status.
Order Details

Show:

Merchant.
Products.
Order number.
Total amount.
Payment information.
Packages.
Logistics timeline.
Original notification evidence.
Event history.
Notification Center

Show:

Genuine transaction notifications.
Advertisements filtered out.
Unmatched events.
Parsing failures.
Suspicious notifications.
Duplicate events.
Automation Dashboard

Show:

Connected sources.
Last synchronization.
Collection errors.
Parsing success rate.
Unmatched notification count.
Manual intervention count.
Device connections.
Settings

Include:

Connected email accounts.
Device management.
Notification preferences.
Merchant rules.
Recipient profiles.
Data export.
Account security.
Privacy controls.
14. AI Policy

AI is not required for the primary system.

Default architecture must work without LLM services.

Only consider AI when:

A message has an unfamiliar structure.
Generic parsing fails.
A merchant uses highly inconsistent wording.
A user explicitly requests AI assistance.

If AI is enabled:

It may suggest structured fields.
It must not directly modify verified order states.
Its results must pass deterministic validation.
Its use should be visible and configurable.
Sensitive information should be minimized before external processing.

The core platform must remain functional if all AI services are unavailable.

15. Security and Privacy

Implement:

OAuth-based account connections.
Encrypted credentials.
Least-privilege permissions.
Secure session management.
Row-level security.
User data isolation.
Audit logs.
Data deletion.
Data export.
Secure webhook validation.
Rate limiting.

Do not store email passwords.

Do not collect unrelated messages or browsing data.

Do not bypass website security or access restrictions.

Preserve source references so users can understand why the system created or updated an order.

16. Suggested Technology Stack
Frontend
Next.js.
TypeScript.
Responsive design.
PWA.
Tailwind CSS.
Backend
Supabase.
PostgreSQL.
Supabase Auth.
Supabase Realtime.
Edge Functions or dedicated backend workers.
Integrations
Gmail API.
Google Cloud Pub/Sub.
Microsoft Graph in the future.
APNs.
Firebase Cloud Messaging.
Web Push.
Native Applications
SwiftUI for iOS.
Kotlin for Android.
Browser Extensions
Safari Web Extension.
Chrome Extension.
Background Processing
Queue-based event processing.
Scheduled synchronization.
Retry mechanisms.
Idempotent workers.

Do not over-engineer the initial release.

17. Development Roadmap
Phase 1 — Core Platform

Highest priority.

Build:

User authentication.
Cloud database.
Responsive Web/PWA.
Gmail OAuth.
Gmail synchronization.
Raw event ingestion.
Rule-based classification.
Basic order extraction.
Order and package management.
Cross-device synchronization.

Acceptance criteria:

A Gmail order confirmation can automatically create an order.
Multiple devices show the same order.
Duplicate emails do not create duplicate orders.
The system can distinguish obvious advertisements from transactions.
Phase 2 — Universal Recognition

Build:

Generic email parser.
Unknown merchant detection.
Merchant Registry.
Parsing templates.
User correction interface.
Rule learning.
Notification Intelligence Engine.
Evidence-based state transitions.

Acceptance criteria:

Previously unsupported merchants can be recognized through generic parsing.
Merchant-specific rules can be created from corrected examples.
Ambiguous notifications cannot automatically overwrite verified logistics status.
Phase 3 — Logistics and Payments

Build:

Carrier abstraction.
Logistics tracking.
COD management.
Payment records.
Pickup reminders.
Cancellation and refund tracking.
Multiple package support.
Phase 4 — Additional Collectors

Build:

Safari Extension.
Chrome Extension.
iOS Share Extension.
iOS Shortcuts integration.
Android Notification Listener.
Additional email providers.
Phase 5 — Native Applications and Ecosystem

Build:

Native iOS app.
Native Android app.
Device push notifications.
LINE Bot.
Discord Bot.
Family sharing.
Advanced automation.
18. Non-Goals and Important Restrictions

Do not:

Require users to manually register every merchant.
Depend entirely on official e-commerce APIs.
Assume iOS can read notifications from other applications.
Assume iOS allows unrestricted SMS access.
Treat advertisements as logistics updates.
Use AI for simple deterministic parsing.
Merge orders without sufficient evidence.
Overwrite verified states with ambiguous events.
Build separate independent databases for different devices.
Claim integrations work before verifying their technical availability.
19. Success Metrics

Measure:

Automatic order discovery rate.
Order extraction accuracy.
Merchant identification accuracy.
Advertisement false-positive rate.
False logistics update rate.
Duplicate order rate.
Event matching accuracy.
Percentage of orders requiring manual correction.
Synchronization latency.
Collector uptime.
Percentage of unknown merchants successfully parsed.

Prioritize reducing false logistics updates and incorrect order associations over maximizing raw automation coverage.

20. Final Product Vision

Parcel OS should become a universal personal shopping and delivery management system.

Users should not need to remember:

Where they purchased something.
Which email contained the order.
Which app sent the notification.
Which carrier is delivering the parcel.
Whether they selected cash on delivery.
Whether the package has arrived.

The system should collect available information automatically, understand the transaction, associate related events, and present a unified, trustworthy view across all devices.

Core philosophy:

Any store. Any notification source. Any device.

One account. One database. One unified view.

Deterministic first. Automation first. Cloud first. AI optional.
