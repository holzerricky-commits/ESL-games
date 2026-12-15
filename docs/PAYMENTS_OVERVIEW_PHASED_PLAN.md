# Global Invoices overview — phased implementation plan

Last updated: 2026-12-06

**Product source of truth:** `PAYMENTS_PRODUCT.md` (especially **Global Invoices overview**)

**Depends on:** Student **Payments** tab + money rules already shipped. Do not rewrite credit/cancel/FX/send math unless a bug blocks the overview.

**How to use this doc:** Implement **one phase at a time**. After each phase, **you test** in the app, fix issues, then start the next phase in a **new chat**.

**Build order (locked):**

```text
0 docs → 1 nav + read-only queue → 2 actions from the list → 3 needs-draft create → 4 empty/polish
```

**Current baseline (pre–Phase 1):**

- Nav: Dashboard, Students, Schedule, Books, Games, Settings — no Invoices.
- Roster `paymentMarker`: `draft` | `unpaid` | null on private students.
- Month-ahead auto window: `nextMonthDraftTargetKey` in `lib/students/payment-draft.ts` (5 days before next month; late OK first 5 days of month).
- Send / mark paid / copy / PNG live on student **Payments** only.

---

## Phase 0 — Documentation ✅

| Item | Status |
|------|--------|
| Global overview locked in `PAYMENTS_PRODUCT.md` | Done |
| `PAYMENTS_OVERVIEW_PHASED_PLAN.md` | Done |
| Cross-link from `PAYMENTS_UX_PHASED_PLAN.md` Later | Done with this pass |

**Your test:** Confirm nav **Invoices**, row kinds Draft / Needs draft / Unpaid, and that paid history stays on the student tab.

### Non-goals

- No app code in Phase 0 beyond docs.

---

## Phase 1 — Nav + read-only action queue

**Goal:** One page lists everyone you need to deal with. Clicking a row opens that student’s **Payments**. No send/mark-paid from the list yet.

### Tasks

- [ ] Add **Invoices** to `APP_NAV_ITEMS` → `/invoices`.
- [ ] Build a selector/view model: private students only; rows for existing **Draft**, **Unpaid** (sent), and **Needs draft** (in `nextMonthDraftTargetKey` window, rate set, no draft for that month, month not already invoiced as sent/paid).
- [ ] Table (or dense list): Status · Student · Period · Amount · quiet next hint.
- [ ] Filters: **Needs send** (Draft + Needs draft, default) · **Unpaid** · **All actionable**.
- [ ] Sort: Needs draft / Draft first, then Unpaid oldest first; name as tie-break.
- [ ] Student name (and row) links to `/students/[id]?tab=payments`.
- [ ] Unit tests for the queue builder (who appears / who does not: school, no rate, outside window, already has draft).

### Acceptance (you test)

- [ ] Nav shows **Invoices**; page loads.
- [ ] A private student with a draft appears under Needs send; school student does not.
- [ ] A private student with only a paid invoice does not appear (unless they also have draft/unpaid/needs draft).
- [ ] Click Ella → lands on her **Payments** tab.
- [ ] Outside the five-day window, no **Needs draft** rows for next month.

### Non-goals

- Copy / download / mark sent / mark paid / create draft from this page (Phase 2–3).
- Paid/void archive on this page.

---

## Phase 2 — Happy-path actions on the list

**Goal:** Send and chase without opening every student when the draft is already right.

### Tasks

- [ ] Draft row: Copy WeChat message, Download image, Mark sent (reuse student send path: allocate number, FX, freeze assets, teacher profile complete — same errors, point to Settings if profile incomplete).
- [ ] Unpaid row: Copy message, Download image (and PDF if easy), Mark paid (date + amount defaults like student tab).
- [ ] After action, queue refreshes; roster markers stay consistent.
- [ ] Waive lines, delete unpaid, agreement → still only on student **Payments** (link is enough).

### Acceptance (you test)

- [ ] From **Invoices**, mark a draft sent → becomes Unpaid on this page; student tab matches.
- [ ] Copy message works; PNG downloads.
- [ ] Mark paid on Unpaid → row leaves the queue (or leaves Unpaid filter).
- [ ] Missing Alipay QR → clear error / path to Settings; no half-sent invoice.

### Non-goals

- Create draft from Needs draft (Phase 3).
- Bulk “send all.”

---

## Phase 3 — Needs draft → create

**Goal:** When the month window is open, start the draft from the overview.

### Tasks

- [ ] Needs draft row: **Create draft** uses the same month-ahead starter as student **Bill [month]** for `nextMonthDraftTargetKey`.
- [ ] On success, row becomes Draft (Phase 2 actions apply); optional stay on overview.
- [ ] If create fails (no classes that month, on break, etc.), show the same clear error as the student tab.
- [ ] Open still goes to student **Payments**.

### Acceptance (you test)

- [ ] Inside the window, private student with rate and calendar classes → Create draft → draft appears on overview and on student tab.
- [ ] Month with zero classes → no silent empty invoice; error or no Needs draft row (match product: no invoice for empty months — prefer not listing Needs draft when the month would be empty).
- [ ] Outside the window, Create draft is not offered as Needs draft (manual bill remains on student tab only).

### Non-goals

- Bulk create all Needs draft.
- Changing the five-day window rules.

---

## Phase 4 — Empty states and polish ✅

**Goal:** Calm when nothing is due; scannable when something is.

### Tasks

- [x] Empty Needs send: short line (“Nothing to send”) — not a fake dashboard.
- [x] Quiet counts in the page header (e.g. 2 drafts · 1 unpaid).
- [x] On-break private with unpaid/draft still listed; settled on-break with nothing actionable hidden.
- [x] Mobile: dense stacked rows OK; actions reachable.

### Acceptance (you test)

- [ ] All private students settled, outside window → empty state, nav still works.
- [ ] Header counts match the filters.
- [ ] Narrow width usable.

### Non-goals

- Revenue charts, company statements, due-date “Late” language.

---

## Later (not this track)

- Bulk send
- Full paid archive on `/invoices`
- Company / school statements
- Due dates / Late pills
