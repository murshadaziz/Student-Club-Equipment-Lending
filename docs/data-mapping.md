# Data Mapping: SQLite (Assignment 2) → MongoDB / Mongoose (Assignment 3)

This document maps the Assignment 2 PHP + SQLite schema (`db/schema.sql` on branch `assignment-2`) to the Assignment 3 Mongoose schemas (`server/src/models/`).

## Collections & Fields

| Assignment 2 (SQLite) | Assignment 3 (MongoDB / Mongoose) | Notes |
|---|---|---|
| Table `users` | Collection `users` (`User`) | Same 5 seeded accounts |
| `users.id` (`INTEGER PK`) | `users._id` (`ObjectId`) | Exposed as string `id` in JSON |
| `users.name` | `users.name` (`String`, 2–80) | Trimmed |
| `users.email` (`UNIQUE`) | `users.email` (`String`, unique, lowercase) | Regex validated |
| `users.student_id` (`GLOB '[0-9]{6}'`) | `users.studentId` (`String`, unique, `/^\d{6}$/`) | CamelCase in JS/JSON |
| `users.password_hash` | `users.passwordHash` (`String`, bcrypt cost 12) | `select: false`; never returned by API |
| `users.role` (`member \| manager`) | `users.role` (`enum: ['member', 'manager']`, default `'member'`) | Self-registration always forces `'member'` |
| `users.created_at` (`datetime('now')`) | `createdAt`, `updatedAt` (`timestamps: true`) | Managed automatically by Mongoose |
| Table `items` | Collection `items` (`Item`) | Same 8 seeded items |
| `items.id` (`INTEGER PK`) | `items._id` (`ObjectId`) | Exposed as string `id` in JSON |
| `items.name` | `items.name` (`String`, 2–80) | Trimmed |
| `items.category` | `items.category` (`String`, 1–60) | Trimmed |
| `items.item_condition` (`CHECK IN ...`) | `items.condition` (`enum: ['Good', 'Fair', 'Needs repair']`) | Renamed from `item_condition` to `condition` |
| *(Computed)* `item_status()` | *(Computed)* `itemStatus()` (`server/src/utils/itemStatus.js`) | Not stored; exact port of A2 logic |
| Table `reservations` | Collection `reservations` (`Reservation`) | Same 7 seeded reservations |
| `reservations.id` (`INTEGER PK`) | `reservations._id` (`ObjectId`) | Exposed as string `id` in JSON |
| `reservations.item_id` (`FK -> items.id`) | `reservations.item` (`ObjectId` ref `'Item'`) | Populated in read responses |
| `reservations.user_id` (`FK -> users.id`) | `reservations.user` (`ObjectId` ref `'User'`) | Populated in read responses |
| `reservations.start_date` (`YYYY-MM-DD`) | `reservations.startDate` (`String`, `/^\d{4}-\d{2}-\d{2}$/`) | Kept as string so date comparisons stay identical |
| `reservations.end_date` (`>= start_date`) | `reservations.endDate` (`String`, validator `endDate >= startDate`) | Enforced in both Zod/route validation and Mongoose schema |
| `reservations.purpose` (`5–200 chars`) | `reservations.purpose` (`String`, 5–200) | Trimmed |
| `reservations.status` | `reservations.status` (`enum: pending\|approved\|rejected\|returned`) | Default `'pending'` |
| `reservations.created_at` / `updated_at` | `createdAt`, `updatedAt` (`timestamps: true`) | Managed automatically by Mongoose |
| `reservations.returned_at` | `reservations.returnedAt` (`Date \| null`) | Set on return |
| *(Not stored in A2)* | `reservations.returnChecklist` (`{ items: [Boolean x4], conditionAfter }`) | Embedded subdocument saved on return |
| *(New in A3)* | Collection `damageReports` (`DamageReport`) | `item`, `reporter`, optional `reservation`, `description` (10–500), `severity` (`minor \| major`), `status` (`open \| resolved`), `resolvedBy`, `resolvedAt`, `resolutionNote` (≤200) |

## Constraints, Indexes & Concurrency

| SQLite Mechanism (A2) | MongoDB / Mongoose Equivalent (A3) |
|---|---|
| `CHECK` constraints | Mongoose schema validators (`enum`, `minlength`, `maxlength`, `match`, custom `endDate >= startDate`) with `strict: true` |
| `idx_res_item_status (item_id, status)` | `reservationSchema.index({ item: 1, status: 1 })` |
| `idx_res_user (user_id)` | `reservationSchema.index({ user: 1 })` |
| *(New in A3)* | `damageReportSchema.index({ item: 1, status: 1, severity: 1 })`, `damageReportSchema.index({ reporter: 1 })` |
| `LIKE ... ESCAPE '\'` | `escapeRegex(q)` + case-insensitive `RegExp` |
| `BEGIN IMMEDIATE` write transaction | Overlap check → insert (or conditional `findOneAndUpdate`) → re-check for earlier overlapping booking; roll back (delete/revert) and return `409 conflict` if raced |
