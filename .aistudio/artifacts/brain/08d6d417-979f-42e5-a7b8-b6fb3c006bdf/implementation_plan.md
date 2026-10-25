# Implementation Plan - Admin Dashboard Support Tickets Summary Cards

## Goal
Add professional summary metric cards to the Admin Dashboard Support Tickets view, positioned between the header title and the main tickets table in a single responsive row, supporting instant interactive filtering and retaining the core Teal theme (`#008080`).

## Proposed Changes

### Admin Support Tickets View (`src/components/admin/views/...` or wherever Support Tickets view is located)
- Locate the Support Tickets management component in admin views.
- Add 4 Summary Metric Cards in a single responsive grid row:
  1. **Total Tickets**: Total count of all support tickets with icon and badge.
  2. **Pending Tickets**: Count of open/pending tickets.
  3. **Resolved Tickets**: Count of resolved/closed tickets.
  4. **Account & Logistics Issues**: Count of Account and Logistics issues.
- Make cards interactive so clicking any card instantly filters the tickets table by that status or category.
- Maintain platform Teal theme (`#008080`) and ensure zero disruption to admin layout or existing features.

## Verification Plan
- Compile applet with `compile_applet`.
- Lint with `lint_applet`.
- Verify interactive filtering and card metrics display correctly.
