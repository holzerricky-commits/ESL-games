# Payments tab UX — phased implementation plan

Last updated: 2026-12-03

**Product source of truth:** `PAYMENTS_PRODUCT.md` (especially **Payments tab UX**)

**Money rules:** Already shipped in `PAYMENTS_PHASED_PLAN.md` (Phases 0–6). This track does **not** change credits, cancel windows, FX freeze, invoice numbers, or send/paid/void math unless a bug is found while building.

**How to use this doc:** Implement **one phase at a time**. After each phase, **you test** in the app, fix issues, then start the next phase.

**Build order (locked):**

```text
0 docs → 1 shell → 2 still-to-bill labels → 3 invoice table → 4 empty states → 5 advance-only (kill look-back)
```

**Note (2026-12-03):** Phase 5 superseded Phase 2 backlog UI. Private billing is advance month-ahead only; still-to-bill / last-month-settled controls were removed from the product surface.

**Current UI baseline (pre–UX Phase 1):**

- `components/students/student-home-payments-section.tsx` is one long card: Billing group → Your payment details → Regular class → Rate → Catch-up → Draft → Invoices.
- Teacher profile is edited on every student’s Payments tab.
- Product name **Catch-up** is visible in the UI.
- Invoice history is a stacked list under everything else, not the primary view.

---

## Phase 0 — Documentation ✅

| Item | Status |
|------|--------|
| UX decisions locked in `PAYMENTS_PRODUCT.md` | Done |
| `PAYMENTS_UX_PHASED_PLAN.md` | Done |
| Cross-link from `PAYMENTS_PHASED_PLAN.md` Later | Done with this pass |

**Your test:** Read the product UX section. Confirm table-first, gear for agreement, teacher profile → Settings, no Catch-up label, no global invoices nav.

### Non-goals

- No app code in Phase 0 beyond docs.

---

## Phase 1 — Shell: primary space + gear + Settings profile

**Goal:** Opening **Payments** no longer feels like a settings form. Setup is out of the way. Your Alipay details leave the student page.

### Tasks

- [ ] Restructure the private-student **Payments** layout: main area reserved for invoices / still-to-bill actions (can still be the old lists temporarily). Top bar: short title or status line + **gear** (Agreement).
- [ ] Move into the gear (sheet or dialog): billing group, rate, pay currency, notice, last month already settled, read-only regular class + Schedule link.
- [ ] Move teacher payment profile (name, email, signature, Alipay QR) to app **Settings**. Remove that block from the student tab. Send still requires a complete profile (same checks; clearer error that points to Settings if incomplete).
- [ ] School student: short “no parent invoices” line + gear for school name only. No full invoice chrome.

### Files (expected)

- `components/students/student-home-payments-section.tsx` (split if it helps)
- `components/settings-overview.tsx` / settings page
- Existing teacher payment client APIs (reuse; do not redesign storage)

### Acceptance (you test)

- [ ] Open Ella → **Payments**: you do not see rate fields or Alipay QR until you open the gear / Settings.
- [ ] Change rate in the gear → reload → still there; draft totals still follow rate when unsent.
- [ ] App **Settings** has your payment details; fill them there; issuing an invoice still works.
- [ ] School student: no invoice form dump; group editable.

### Non-goals

- Final table columns / filters (Phase 3).
- Renaming Catch-up copy (Phase 2) can wait one phase if the shell lands first — prefer doing both in the same PR if cheap.

---

## Phase 2 — Still to bill (kill Catch-up naming)

**Goal:** The UI speaks plain money language. Same engine.

### Tasks

- [ ] Remove **Catch-up** from visible labels, hints, and buttons.
- [ ] Gear (or a compact strip above the list when needed): **Last month already settled**.
- [ ] When there are unbilled completed months: show **Still to bill** with month groups, dates, **Mark paid (no invoice)**, **Bill these months**.
- [ ] Hide the whole still-to-bill block when empty. No permanent “Caught up” section.
- [ ] Rename draft primary actions to match: e.g. **Bill these months** / **Bill [month]** instead of “Make catch-up draft.”
- [ ] Keep `catch_up` (or equivalent) in code/types if useful; do not surface that string in the UI.

### Acceptance (you test)

- [ ] Search the Payments UI: no “Catch-up” / “Caught up” copy.
- [ ] Set last month already settled to November → December completed classes appear under Still to bill.
- [ ] Mark paid (no invoice) on one month → it leaves the list.
- [ ] Bill these months → creates the past-months draft (same as old catch-up draft).

### Non-goals

- Table chrome (Phase 3).
- No change to which classes are billable.

---

## Phase 3 — Invoice table + filters

**Goal:** The main view is a table of this student’s invoices (and the open draft as a row).

### Tasks

- [ ] Table columns: Status · Invoice · Period · Amount.
- [ ] Status display: Draft · Unpaid (for sent) · Paid · Void.
- [ ] Filter chips: Unpaid · Draft · Paid · All. Default Unpaid when any exist, else All.
- [ ] Sort: Draft and Unpaid first, then by date newest.
- [ ] Row / detail actions: preview, copy message, download PNG, download PDF, mark paid, void; draft: open editor (waive lines), send.
- [ ] Draft row is first-class in the same table (not a separate wall of UI above history). Still-to-bill strip may sit above the table only when non-empty.
- [ ] Do not add Client column, Recurring tabs, or “Due in N days” without due dates.

### Acceptance (you test)

- [ ] Ella with a sent unpaid invoice and a draft: both visible; Unpaid filter hides paid; actions work from the row/detail.
- [ ] Mark paid from the table → status Paid; roster marker clears when appropriate.
- [ ] Wide and narrow layouts both usable (table or dense stacked rows on small screens).

### Non-goals

- Global multi-student invoices page.
- Redesign of the PNG/PDF layout.

---

## Phase 4 — Empty states and polish

**Goal:** First open and school / settled cases feel intentional, not abandoned.

### Tasks

- [ ] Private, nothing to bill, no invoices: one short empty state + link into gear for last month already settled / rate if missing.
- [ ] Private, still to bill only: still-to-bill strip + empty table message “No invoices yet.”
- [ ] Incomplete teacher profile: issue/send points to **Settings**, not a buried block on the student.
- [ ] Quiet summary line under the tab title optional: e.g. “Settled through Nov 2026” or “1 unpaid.”

### Acceptance (you test)

- [ ] New private student with rate set and last month already settled = current month: calm empty state, gear still reachable.
- [ ] School student stays minimal.
- [ ] Send with missing QR → clear path to Settings.

### Non-goals

- Company billing.
- Nav-level Payments hub.

---

## Later (not this track)

- Multi-student **Invoices** overview — tracked in **`PAYMENTS_OVERVIEW_PHASED_PLAN.md`**
- Company / school statements
- Due dates / Late status if you later want calendar due language
