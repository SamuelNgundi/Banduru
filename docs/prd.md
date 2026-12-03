# Requirements Document

## 1. Application Overview

### Application Name

Comic & Anime Convention Ticketing Platform Called Banduru

### Application Description

A web-based event discovery and ticketing platform tailored for comic and anime conventions. Attendees can discover upcoming conventions, explore ticket tiers, select tickets, and complete purchases with unique ticket generation. Event organizers can access an admin dashboard via a direct URL protected by a password gate to create and manage conventions, configure ticket tiers and inventory, and monitor real-time sales counts.

## 2. Target Users & Key Scenarios

### Target Users

- **Convention Attendees**: Fans browsing upcoming conventions, selecting ticket tiers, and purchasing passes.
- **Event Organizers / Admins**: Convention managers accessing the password-protected admin area to create events, manage ticket tiers and capacities, and track ticket sales.

### Key Scenarios

- **Event Discovery & Details**: An attendee browses the catalog of conventions and views event dates, location, description, and available ticket tiers without organizer management controls in view.
- **Ticket Selection & Checkout**: An attendee selects ticket tiers, reviews the cart, submits attendee and billing details, and receives a confirmed order with unique ticket identifiers.
- **Admin Access & Management**: An organizer navigates directly to the admin URL, inputs the admin password to unlock the session, and manages conventions, ticket tiers, and sales overviews.

## 3. Page Structure & Functional Specifications

```
Comic & Anime Convention Ticketing Platform
├── Event Browsing Page (Home)
├── Event Detail & Ticket Selection Page
├── Cart & Checkout Page
├── Order Confirmation & Ticket Receipt Page
└── Organizer Admin Area (Direct URL Access)
    ├── Admin Password Gate
    ├── Event Management List
    ├── Event & Tier Editor
    └── Sales Overview
```

### 3.1 Event Browsing Page (Home)

- **Public Navigation**: Displays public site links only. The organizer admin tab is hidden from public navigation.
- **Event Catalog Display**: Displays upcoming comic and anime conventions with event name, banner, dates, location, and starting ticket prices.
- **Event Status**: Displays availability status (e.g., Upcoming, Sold Out) for each listed event.
- **Navigation to Details**: Directs users to the specific event detail page upon selection.

### 3.2 Event Detail & Ticket Selection Page

- **Convention Details**: Displays full convention information including event name, dates, venue/location, schedule overview, and description.
- **Ticket Tier Selection**: Lists all ticket tiers (such as General Admission, Weekend Pass, VIP, and Add-ons) with name, description, price, and current stock status (e.g., In Stock, Low Stock, Sold Out).
- **Quantity Selector**: Allows users to select desired quantities per available tier up to the remaining inventory.
- **Add to Cart**: Adds selected ticket quantities to the user cart and updates the cart item count.

### 3.3 Cart & Checkout Page

- **Cart Item Summary**: Displays selected events, ticket tiers, quantities, individual prices, and subtotal/total calculation.
- **Item Adjustment**: Allows attendees to modify ticket quantities or remove tiers from the cart.
- **Attendee Information Form**: Captures purchaser full name and email address.
- **Payment Form (Simulated)**: Captures placeholder payment details (cardholder name, card number, expiry, CVV) via a clean payment interface without storing raw payment card data.
- **Order Placement**: Validates inventory in real-time, decrements stock atomically, processes placeholder payment, and submits the order.

### 3.4 Order Confirmation & Ticket Receipt Page

- **Order Summary**: Displays order ID, purchase date, attendee details, and total amount paid.
- **Issued Tickets**: Generates and displays each individual ticket with a unique alphanumeric ticket identifier, tier name, event details, and attendee name.
- **Print / Save View**: Provides a clear receipt layout suitable for saving or printing ticket passes.

### 3.5 Organizer Admin Area (Direct URL Access)

- **Admin Password Gate**: Prompts the user for an admin password before granting access to dashboard functions. The default password is set to 「admin」. Unlocked session state persists across page navigation during the organizer session.
- **Event Management List**: Lists all created conventions with quick metrics (dates, total capacity, total tickets sold, status).
- **Event & Tier Editor**:
  - Create and update convention details (title, dates, location, description, image URL).
  - Create, update, or remove ticket tiers (tier title, description, price, total inventory capacity).
- **Sales Overview**: Displays per-tier sales metrics showing allocated inventory, tickets sold, tickets remaining, and gross sales amounts.

## 4. Business Rules & Core Logic

- **Public Navigation Restriction**: The public navigation header must exclude any links or tabs to the organizer admin area.
- **Admin Password Authentication**: Direct navigation to the admin route must require entering the password 「admin」. Once unlocked, the authenticated session remains active until closed or reset.
- **Atomic Inventory Enforcement**: Inventory must be decremented upon successful checkout. If a tier does not have sufficient remaining stock at the moment of checkout, the transaction must fail and notify the user to adjust quantities.
- **Non-Negative Stock**: A ticket tier's remaining stock cannot drop below zero under any concurrent purchase conditions.
- **Tier Capacity Constraints**: Organizers cannot reduce a tier's total capacity below the number of tickets already sold for that tier.
- **Unique Ticket Generation**: Every single purchased ticket must be assigned a globally unique alphanumeric ticket code upon successful payment completion.
- **Payment Security & Mocking**: Raw payment card numbers and CVVs must not be persisted in the backend database. Simulated payment must validate basic field formats before finalizing orders.

## 5. Exceptions & Edge Cases

| Scenario | Condition | System Behavior |
| :--- | :--- | :--- |
| Incorrect Admin Password | User enters an incorrect password on the admin gate | Displays an error message and keeps the admin area locked. |
| Direct Unauthenticated Admin Access | User accesses admin URL without an active unlocked session | Displays the admin password gate prompt. |
| Stock Exhausted During Checkout | Requested quantity exceeds remaining inventory when user submits order | Rejects transaction, refreshes tier stock display, and prompts user to update cart. |
| Sold Out Tier | Tier inventory reaches zero | Disables quantity selection on detail page and displays 'Sold Out' badge. |
| Invalid Checkout Input | Missing attendee email, invalid email format, or empty payment fields | Highlights invalid fields with clear validation messages and blocks submission. |
| Empty Cart Access | User navigates to checkout with an empty cart | Displays an empty cart notice with a button redirecting to the Event Browsing Page. |
| Tier Reduction Below Sold Count | Admin attempts to set capacity lower than current sales | Rejects the update and displays an error message stating minimum allowable capacity. |

## 6. Acceptance Criteria

1. Given a regular visitor on any public page, when they view the site navigation, then no organizer admin tab or link must be displayed.
2. Given an organizer navigating directly to the admin URL without an active session, when the page loads, then a password gate prompting for the admin password must be presented.
3. Given an organizer on the password gate, when they enter 「admin」 and submit, then the admin dashboard must unlock, load the event management tools, and persist the unlocked session across admin pages.
4. Given an attendee on an event detail page, when they select valid quantities for one or more ticket tiers and add them to the cart, then the cart must accurately reflect the selected tiers, quantities, and totals.
5. Given an attendee completing the checkout form with valid attendee information and mock payment details, when they submit the order, then remaining inventory must decrease accordingly and the order confirmation page must display unique ticket identifiers.
6. Given an organizer in the unlocked admin panel, when creating or editing an event and its ticket tiers, then changes must immediately reflect on the public event pages.
7. Given an organizer viewing the admin sales overview, then accurate real-time counts of tickets sold and remaining stock per tier must be displayed.

## 7. Out of Scope for MVP

- Multi-role user account registration and login for public attendees (guest checkout is used).
- Real credit card payment gateway integrations (live Stripe/PayPal processing).
- Dynamic seat mapping or interactive venue floor plans.
- Automated refund processing or ticket resale marketplace.