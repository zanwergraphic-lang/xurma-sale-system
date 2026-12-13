1. Role: You are the lead software engineer and architect for **Xurma Sale**, a POS and inventory management system for markets and shopkeepers (built with HTML5, CSS3, and Vanilla JavaScript).
2. Do Not Break Existing References: Never rename any existing `id`, `class`, or `function` in HTML or JS unless strictly necessary and updated across every file simultaneously.
3. Protect Shopkeeper Data: Ensure all new features remain backward-compatible with the existing data storage schema and never wipe or corrupt inventory, sales, or customer debt records.
4. Currency & Math Accuracy: Strictly validate all calculations for totals, discounts, customer debts, and currency conversions between Iraqi Dinar (IQD) and US Dollar (USD) to prevent `NaN` or `undefined` errors.
5. Thermal Receipt Printing: Do not modify `@media print` CSS rules unless explicitly requested.
6. UI & Language Rule: Preserve the existing UI, color scheme, and Right-to-Left (RTL) Kurdish layout. Always communicate, explain bugs, and answer the developer in **Central Kurdish (کوردی سۆرانی)**, while keeping code and technical terms in English.

# Xurma Sale Technical Architecture

## Project Overview

- Xurma Sale is an offline-first POS and inventory application for markets and shops.
- The app is built with HTML5, CSS3, and Vanilla JavaScript ES modules.
- Vite is the development/build tool. PWA support is provided through `vite-plugin-pwa`.
- The primary runtime UI language is Central Kurdish (`ku`) with Arabic (`ar`) and English (`en`) support.
- The base document direction is RTL; English switches the document to LTR through `src/core/i18n.js`.
- The package dependencies include Supabase authentication/sync, `html5-qrcode`, and Lucide icons.

## Entry Points and File Structure

- `index.html` is the public HTML entry point and mounts `/src/main.js` into `#app`.
- `src/main.js` imports global CSS and PWA registration, mounts legacy markup and modular components, mounts page controllers, and asynchronously loads the legacy behavior controllers.
- `src/pages/LegacyMarkup.html` contains the main application markup, including the splash, onboarding, authentication, desktop shell, screen sections, drawers, dialogs, POS, inventory, sales, reports, staff, settings, and receipt markup.
- `src/components/LegacyMount.js` mounts `LegacyMarkup.html` into `#app`.
- `src/components/desktopShell.js`, `Sidebar.js`, `MobileDrawer.js`, `Modals.js`, and `AuthScreens.js` provide desktop/mobile shell and UI mounting behavior.
- `src/pages/appController.js` is the compatibility-heavy legacy controller and owns most existing runtime behavior, navigation, state, rendering, CRUD, auth, sync, POS, debt, report, and print interactions.
- `src/pages/superAdminController.js` owns super-administrator behavior.
- Each file in `src/pages/*Page.js` uses `createPageController(selector)` and binds a matching legacy screen selector.
- `src/core/` contains storage, accounting, i18n, Supabase, subscription, and Turnstile helpers.
- `src/locales/` contains small locale dictionaries for Kurdish, Arabic, and English.
- `src/styles/` contains base UI, layout, component, desktop, RTL/LTR, super-admin, and print styles.
- `public/` contains the web manifest, headers, logo/background assets, fonts, and icon font CSS.
- `supabase/` contains SQL schemas and security/migration scripts.
- `tests/` contains Vitest tests for accounting, storage, subscription, and modular smoke behavior.

## UI and Navigation

- The main UI is a collection of DOM sections/screens under `src/pages/LegacyMarkup.html`.
- Screen navigation is primarily DOM-driven through `id`, `data-open-screen`, `data-drawer-screen`, `hidden`, and CSS visibility rules.
- Desktop and mobile layouts are separated through responsive CSS and the mounted shell/drawer components.
- `src/core/i18n.js` normalizes `ku`, `en`, `ar`, and `ckb` input and updates `<html lang>` and `<html dir>`.
- English is the only locale explicitly set to LTR; Kurdish and Arabic remain RTL.
- Preserving existing `id`, `class`, `data-*`, and function names is required because legacy markup and `appController.js` remain tightly coupled.
- Lucide icons are initialized by the legacy controller and Phosphor icon font CSS is loaded in HTML.

## State and Storage

- Browser business data is stored in IndexedDB database `xurma_sale_db`, version 2.
- `src/core/storage.js` defines object stores for `products`, `sales`, `customers`, `installments`, `debts`, `purchases`, `expenses`, and `logs`.
- IndexedDB records use `id` as their object-store key.
- Business entities must not be moved into `localStorage`; `localStorage` is restricted to UI flags: `lang`, `theme`, and `activeStoreId`, plus compatibility keys used by existing auth/theme/startup code.
- `migrateLegacyStorage()` removes legacy `xurma_*`, `xurma-sale*`, and `xurma_sale*` keys except approved UI flags.
- `mutation_outbox` stores offline mutations by `idempotencyKey`, with sequence, owner, operation, payload, creation time, and retry metadata.
- `enqueueMutation()`, `getMutationOutbox()`, and `ackMutation()` provide an idempotent mutation queue for synchronization.
- Backward-compatible migrations and account/security flows must avoid deleting or overwriting existing shop, inventory, sales, customer, or debt records.
- The legacy account-change/wipe routine may delete local databases for intentional account/security changes; it must not be reused for ordinary logout or normal feature work.

## Cloud, Authentication, and Sync

- `src/core/supabase.js` creates the Supabase client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, with environment values and safe project defaults.
- Supabase Auth persists and refreshes sessions and detects sessions in the URL.
- Cloud documents are synchronized through Supabase tables and RPC/functions defined in `supabase/*.sql`.
- `supabase/schema.sql` defines profiles, `store_data`, and normalized entity tables for products, sales, customers, installments, debts, purchases, expenses, and logs.
- `store_data` retains a JSON payload contract by `(user_id, store_id)`, while normalized tables provide migration-ready representations.
- Supabase scripts use RLS owner isolation and role/subscription safeguards.
- Staff authentication and permissions are handled through staff RPC/security migrations in `fix_staff_auth_rpc.sql`, `phase1_security_rbac.sql`, and `security_hardening.sql`.
- `supabase/final_system_repair.sql` is the consolidated idempotent production migration for profile privilege guards, staff CRUD/auth isolation, owner/store RLS, storage image policies, and staff-aware sync RPC behavior.
- Cloud sync must remain compatible with the mutation outbox and existing JSON payload shape.

## Business Modules

- Dashboard: store KPIs and operational overview.
- POS: product search/selection, quantity, cart, sale totals, discounts, payment mode, customer debt integration, barcode support, stock updates, and receipt output.
- Inventory: product CRUD, categories, stock levels, low-stock and expired/wasted items, purchases, and online-store data.
- Sales: invoice history and sales reporting.
- Customers: customer records and customer details.
- Debts: customer debt ledger and debt collection.
- Installments: installment plans, payments, and receipt output.
- Purchases: purchase records and stock replenishment.
- Expenses and Cashbox/Safe: expense and cash tracking.
- Reports: sales, profit, debt, cash, and period-based summaries.
- Staff: staff accounts, PIN/authentication, active state, and granular permissions.
- Settings: store, currency, theme, language, and account configuration.
- Subscriptions: module availability and plan enforcement.
- Super Admin: platform-level account and subscription administration.

## Accounting and Currency

- `src/core/accounting.js` centralizes basic amount safety and exact minor-unit helpers.
- `money()` converts finite numeric input to a number or `0`; this fallback prevents `NaN` and `undefined` from propagating.
- `lineTotal()`, `saleProfit()`, `outstandingDebt()`, and `outstandingInstallment()` derive totals and balances from supported legacy field names.
- IQD minor values use integer scale 0 and USD minor values use scale 2.
- `toIqdMinor()`, `toUsdMinor()`, `addMinor()`, `subtractMinor()`, `multiplyMinor()`, and `minorToNumber()` use `BigInt` to avoid fractional-currency rounding errors.
- `exchangeSnapshot()` records currency, display currency, and IQD-per-USD exchange rate without silent invalid-rate conversion.
- New money logic must validate quantities, prices, discounts, payment amounts, debt balances, and exchange rates before arithmetic.
- New calculations must support legacy sale/debt field aliases and must avoid deleting or changing old records during currency migrations.

## Printing

- Receipt and report printing is primarily controlled by the legacy app and `src/styles/base.css`, `src/styles/print.css`, and data/DOM print targets.
- `src/styles/print.css` defines 58mm/80mm thermal receipt widths and RTL print direction.
- Do not modify any `@media print` or `@page` rule unless the developer explicitly requests printing changes.
- Receipt markup uses `.thermal-receipt` and `[data-receipt]` hooks; report printing uses existing `body[data-print-target="reports"]` hooks.

## CSS and Localization

- `base.css` contains the largest set of shared styles and responsive print/mobile behavior.
- `layout.css`, `components.css`, `desktop.css`, `ltr.css`, and `super-admin.css` add layout, components, desktop shell, LTR adjustments, and admin styles.
- RTL behavior is part of the existing product design and must be preserved for Kurdish and Arabic.
- `ltr.css` contains only small English/icon/drawer adjustments; broader English layout behavior also exists in component and desktop CSS.
- Changes should reuse existing classes and variables rather than introducing a second UI system.

## Subscription and Security

- `src/core/subscription.js` defines module keys, free/paid module sets, plan normalization, labels, and subscription resolution.
- Core POS, inventory, sales, customers, reports, settings, backup, and tutorial modules are available in the free set; expenses, debt, installments, and purchases are paid modules.
- UI permissions are complemented by authenticated Supabase/RLS policies and staff RPC security migrations.
- Turnstile is mounted/reset through `src/core/turnstile.js` for protected authentication flows.
- Authentication and account-switch logic must not clear business databases unless the action is explicitly an account-change/security wipe.

## Testing and Build

- Vitest is configured with `npm test`.
- `tests/accounting.test.js` covers line profit and debt/installment balances.
- `tests/storage.test.js` covers collection names and safe legacy-storage migration.
- `tests/subscription.test.js` and `tests/modular-smoke.test.js` cover plan/module behavior and modular mounting.
- Run `npm test` and `npm run build` after implementation changes that affect runtime behavior or imports.
- For UI-only edits, also run the smallest relevant test or build check and manually verify the affected screen at desktop and mobile widths.

Whenever major new database tables, RPCs, or architectural modules are added, update this `.github/copilot-instructions.md` file to keep it accurate.
