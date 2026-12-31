# Splitly core MVP API

Base path: `/api/v1`. All endpoints below require an active Bearer access token. Existing auth and account endpoints are unchanged. IDs are PostgreSQL BIGINT values serialized as strings; request IDs may also be safe positive JSON integers. Money is returned as exact decimal strings (up to two decimal places). Send decimal strings for amounts and percentages rather than floating point. There is no currency conversion; use one currency consistently across Splitly.

Success responses follow `{ "success": true, "data": { ... } }`. Delete endpoints return 204 with no body. Errors follow the existing `{ "success": false, "error": { "code": "...", "message": "..." } }` envelope. All collections return an empty array rather than 404 when the accessible resource has no items. Resources outside the owner's scope return 404, including when they exist, to prevent enumeration.

## Contacts

| Method | Path | Input | Response data |
|---|---|---|---|
| POST | /contacts | name (required); email, phone (optional or null) | contact (201) |
| GET | /contacts | — | contacts |
| GET | /contacts/:contactId | — | contact |
| PATCH | /contacts/:contactId | at least one of name, email, phone | contact |
| DELETE | /contacts/:contactId | — | 204 |

Contact records are private to their owner. Phone must be a valid international number (E.164); email and phone are optional. A contact referenced by a group member cannot be deleted (409 CONTACT_IN_USE). The application's private creator contact is not exposed in contacts CRUD.

## Groups and members

| Method | Path | Input | Response data |
|---|---|---|---|
| POST | /groups | name | group (201) |
| GET | /groups | — | groups |
| GET | /groups/:groupId | — | group |
| PATCH | /groups/:groupId | name | group |
| DELETE | /groups/:groupId | — | 204 |
| POST | /groups/:groupId/members | contactId | member (201) |
| GET | /groups/:groupId/members | — | members |
| DELETE | /groups/:groupId/members/:memberId | — | 204 |

Group management is creator-only. A new group atomically includes its creator as a member via an owner-private self contact. Member objects contain id, groupId, contactId, name, isSelf. Only owner-owned contacts can join; duplicate memberships are rejected (409). The creator cannot be removed, and members referenced by any expense cannot be removed until those expenses are removed. Group deletion is explicitly destructive: it cascades associated expenses, participants and membership rows, but normal contacts remain.

## Expenses, splitting and participants

| Method | Path | Input | Response data |
|---|---|---|---|
| POST | /groups/:groupId/expenses | full expense input below | expense (201) |
| GET | /groups/:groupId/expenses | — | expenses |
| GET | /groups/:groupId/expenses/:expenseId | — | expense |
| GET | /expenses/:expenseId | — | expense |
| PATCH | /expenses/:expenseId | complete updated expense or only description | expense |
| DELETE | /expenses/:expenseId | — | 204 |
| GET | /expenses/:expenseId/participants | — | participants |
| PATCH | /expenses/:expenseId/participants/:groupMemberId | status: settled / unsettled | participant |

Create and replace the complete expense and participant allocation in one transaction. The client never supplies status on creation. All participants and payer must be members of the same group. The payer can be a participant but is not required to be.

Equal example:

```json
{
  "paidByGroupMemberId": "101",
  "description": "Dinner",
  "amount": "100.01",
  "splitMethod": "equal",
  "participants": [{"groupMemberId":"101"}, {"groupMemberId":"102"}]
}
```

For exact splitting use `splitMethod: "exact"` and supply `amountOwed` on every participant, totaling the expense. For percentage splitting use `splitMethod: "percentage"` and supply `percentage` on every participant, totaling exactly 100.00. Equal remainder cents are distributed in request order; percentage remainder cents use largest remainder, ties in request order. The selected participants must each receive at least 0.01 because the schema requires positive shares. At most 100 participants per expense. Positive total up to 9,999,999,999.99.

Expense responses include id, groupId, paidByGroupMemberId, description, amount, splitMethod, createdAt, updatedAt, participants (groupMemberId, amountOwed, status).

A description-only PATCH preserves the existing allocation. A financial PATCH replaces all shares atomically; isolated participant POST, DELETE, and amount changes are intentionally not exposed because they could violate the total. To change the set of participants, use the full expense PATCH. Percentage weights are not persisted in the current schema; only the actual shares are persisted. The frontend loads an existing percentage split as the exact allocated amounts for editing, or lets the user enter new percentages. The payer's own share is not an outstanding debt.

Status is a full-share settled/unsettled flag, not a payment ledger or confirmation flow. A settled share has no outstanding balance. To edit the financial allocation or delete a settled expense, reopen the settled shares first; description can still be edited. This differs from a full settlement history feature.

## Balances and dashboard

| Method | Path | Response data |
|---|---|---|
| GET | /groups/:groupId/balances | balances (groupMemberId, name, isSelf, netBalance) |
| GET | /dashboard | summary (groupCount, contactCount, expenseCount, youAreOwed, youOwe), recentExpenses (latest 10) |

Each unsettled non-self participant share contributes a positive amount to the payer and the negative equivalent to its debtor. Net sum across a group is zero. The dashboard amounts are gross outstanding credits/debts for the current user's self member across their owned groups, not a simplified debt-reduction algorithm. All values are derived from persisted expense data; there are no independently mutable balance records.

## Error behaviors

- 400 for invalid requests, IDs, non-positive amounts, mismatched splits, or a payer/participant from another group.
- 401 if missing/invalid/expired token or session.
- 404 for missing or inaccessible resource; 409 when a contact/member is in use, duplicate membership, creator removal, or financial editing of settled shares.
- The original authentication and user-profile routes retain their previous error behavior.

## MVP limitations

This implementation follows the approved contact-only / creator-only model, not the old SRS's registered-member collaboration and multiple-admin concept. It does not implement a separate settlement transaction/history/partial-payment ledger, notifications beyond existing authentication emails, multi-currency, pagination, or system administration. Before deploying to an established production database, back up and inspect legacy groups/expenses. Existing groups are not assigned a creator self member by the migration; the new creator member is created for new groups only. Existing data with invalid payer/member relationships or non-cent amounts may cause the migration to fail rather than silently alter the data.
