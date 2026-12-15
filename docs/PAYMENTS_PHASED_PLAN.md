# Payments — phased implementation plan

Last updated: 2026-12-03

**Product source of truth:** `PAYMENTS_PRODUCT.md`

**Status:** Phases 0–6 shipped. Keep this doc as build history. Do not delete.

**How this was used:** One phase at a time. After each phase, test in the app, fix issues, then start the next. Phase 5 needed a real draft from Phase 3. Phase 6 needed a settled student from Phase 2 and a send path from Phase 4.

**Build order (locked):**

```text
0 docs → 1 agreement → 2 catch-up list → 3 draft on screen → 4 send and mark paid → 5 credits from real cancels → 6 next month appears
```

**Current codebase baseline (pre–Phase 1):**

- Student home sections: Now, Classes, Books, Learning, Settings (`StudentHomeSection` in `lib/students/types.ts`). Default section is Now.
- Class statuses: `planned`, `prepared`, `in_progress`, `completed`, `cancelled`, `missed`. Move keeps the same session id. Cancel marks `cancelled` with no who/when. Erase deletes the row, including completed classes.
- No rate, billing group, invoice, or payment status on the student.
- Tuto (separate project) fetches `@fawazahmed0/currency-api` and maps RMB to CNY. Its invoice generator is demo data. Do not port it.

---

## Phase 0 — Documentation ✅

| Item | Status |
|------|--------|
| `PAYMENTS_PRODUCT.md` | Done |
| `PAYMENTS_PHASED_PLAN.md` | Done |

**Your test:** Read the product doc. Confirm pay-ahead, the 24-hour default, catch-up before the next month, and Erase staying blocked for billed classes.

### Non-goals

- No app code.

---

## Phase 1 — Agreement ✅

**Goal:** **Payments** exists on the student home. You can set how a student pays. Nothing is billed yet.

### Tasks

- [x] Add a `payments` home section. Label it **Payments**. Keep Now as the section that opens with the student. `resolveStudentHomeSection` must accept `payments` so the URL does not bounce back to Now.
- [x] Per student, save: billing group (`private` or a named school), USD rate in cents, pay currency (default RMB), notice hours (default 24).
- [x] Private is the default group. A named school is enough to mark “no parent invoice.”
- [x] School students see the group and a short line that parent invoices do not include them. Rate can stay empty.
- [x] The private rate field names the student’s usual class length from the weekly time (e.g. **USD per 25-min class** / **USD per 50-min class**). The stored value is still one price for one of those classes.
- [x] Payments shows the regular class (day, time, length) read-only from the weekly time, with a link to Schedule. Do not edit length on Payments.
- [x] Reload keeps what you typed.

### Files (expected)

- `lib/students/types.ts`
- `lib/students/student-setup-status.ts`
- `components/students/student-home-sections.tsx`
- New Payments section component
- Student record load/save (same path as the rest of the student)

### Acceptance (you test)

- [x] Open a student → land on Now. Payments is a tab, not the landing page.
- [x] Set a private rate (for example 17.50), RMB, 24 hours. The field names their class length when they have a weekly time. Reload. It is still there.
- [x] Set notice to 0. The help text says free parent cancel anytime before class.
- [x] Move one student to a school name. The page says they are not on parent invoices.
- [x] Now, Classes, and the book behave as before.

### Non-goals

- No invoice, PDF, roster badge, or cancel-dialog change.
- No company statement.

---

## Phase 2 — Catch-up list ✅

**Goal:** You can say what is already paid, and see completed classes that are not.

### Tasks

- [x] **Last month already settled** (`paidThroughMonth`) a calendar month, in the student’s timezone. Completed classes in that month and earlier are settled, even when no PDF exists.
- [x] List completed classes after that month, grouped by month, with dates and lengths under the month.
- [x] Mark a single older month settled without moving **last month already settled** past a later unbilled month.
- [x] On **Classes**, an ended completed class shows **Unbilled** or **Settled**. No amounts yet.
- [x] A school student has no catch-up list.

### Acceptance (you test)

- [x] Ella: set last month already settled to November 2026. November classes are settled. December completed classes show as unbilled.
- [x] Another private student: mark one old month settled. Those classes leave the list. A later unbilled month stays.
- [x] A school student shows no “you should invoice this.”
- [x] A month you mark settled is not billed later if you regenerate the list.

### Non-goals

- No draft totals, RMB, or PDF.
- Do not auto-create a catch-up invoice. The list is the checklist.

---

## Phase 3 — One draft on screen ✅

**Goal:** One invoice you can read and fix before it is frozen.

### Tasks

- [x] From the catch-up list, make one catch-up draft: completed unbilled classes only, one row per month, dates behind the row. It does not include the next month ahead.
- [x] From a chosen month, make one month draft: classes still on that month’s calendar, plus completed classes in that month that are not settled. Ella’s first one is December.
- [x] USD line totals and a USD total, in cents, displayed with two decimals. Show class length on the line.
- [x] You can take a class off the draft (waive) before send. A missed class is included as a charged no-show and can be waived here.
- [x] Saving the draft does not freeze a rate and does not mark classes covered.
- [x] A school student cannot start a draft.

### Acceptance (you test)

- [x] Ella’s December draft matches the classes on her calendar plus any December class already completed. Count is the calendar’s count, not a fixed 8.
- [x] A five-class week pattern that spans five weeks counts every occurrence.
- [x] Remove one class from the draft. The total drops by one rate. Put it back.
- [x] Reload. The draft is still a draft.
- [x] Changing the rate after the draft exists updates the draft total, because it is not sent yet.

### Non-goals

- No PDF, image, RMB freeze, or invoice number.
- No automatic credit from Cancel yet. Waive-on-the-draft is the manual version.

---

## Phase 4 — Send and mark paid ✅

**Goal:** A sent invoice is frozen, numbered, and payable. You can record that they paid.

### Tasks

- [x] Teacher payment profile, once: name, email, signature image, Alipay QR.
- [x] Send fetches the RMB rate, stores USD cents, RMB fen, the rate, and the rate date on the invoice. Printed rate × USD total = printed RMB. If the fetch fails, send stays disabled.
- [x] Global invoice number, never reused.
- [x] Statuses: draft, sent, paid, void. Paid stores the date and the amount received.
- [x] Covered class ids are stored at send. A later rate edit does not change this invoice.
- [x] One-page PDF, a phone-width PNG (large RMB total, large QR, invoice number), and a one-line paste message.
- [x] Void keeps the number and releases classes that are not already on a later invoice, so you can reissue.
- [x] Roster: a private student with a draft or a sent-unpaid invoice shows a quiet marker. Now still does not show an amount.

### Acceptance (you test)

- [x] Send Ella’s December draft. RMB matches the math. The image is readable on a phone and the QR is large enough to scan.
- [x] Edit her rate afterwards. The sent invoice is unchanged.
- [x] Mark paid, with today’s date and the RMB amount. The roster marker clears.
- [x] A second send, for someone else, gets the next number.
- [x] Void a test invoice. That number is not reused.

### Non-goals

- No email or WeChat send.
- No credit from a real cancel yet (next phase).
- No automatic next-month draft.

---

## Phase 5 — Credits from real cancels ✅

**Goal:** Cancel, move, miss, and erase do the money thing the product doc describes.

### Tasks

- [x] Cancel asks **Parent** or **Me**, and stores who and when.
- [x] Parent cancel outside the notice window, and any cancel by you, adds a USD-cent credit of that class onto the next draft.
- [x] Parent cancel inside the window leaves the class covered.
- [x] Move does not change coverage.
- [x] Missed stays a charged no-show on the next draft until you waive it. Reschedule of that same class drops the no-show charge.
- [x] A class added after send is an extra line on the next draft.
- [x] A fix to a class that is already on a sent invoice writes a credit line. It does not edit the sent invoice.
- [x] Erase is allowed for a future class that was never billed. Erase is blocked for a completed class and for any covered class.
- [x] On break, and removing a weekly time, mention unused prepaid classes when there are any, and turn them into credit.

### Acceptance (you test)

- [x] Prepaid class, parent cancels two days ahead, 24-hour window → next draft is one class cheaper, with a credit line you can read.
- [x] Parent cancels one hour ahead → next draft is not cheaper.
- [x] You cancel → credit, even inside the window.
- [x] Move a covered class into next month → it does not appear as a new charge.
- [x] Erase a future never-billed class → gone. Erase a completed class → refused, class still there.
- [x] Leave a no-show as Missed → it is on the draft, and waiving it removes the charge.

### Non-goals

- No Alipay refund.
- No change to how Missed is detected.
- No company bill.

---

## Phase 6 — Next month appears ✅

**Goal:** After a student is settled, you do not have to remember to start the draft.

### Tasks

- [x] A private student with no unbilled completed classes and no sent-unpaid catch-up gets next month’s draft about five days before the month starts.
- [x] The draft includes leftover credit and any uncovered extra classes as their own lines.
- [x] A zero total is a statement with no QR.
- [x] On break, or a month with no classes, creates nothing.
- [x] A school student still gets nothing.
- [x] Nothing marks itself sent.

### Acceptance (you test)

- [x] Settle a private student through the current month. The next month’s draft is there (or appears when you open Payments inside the five-day window; a manual “make next month” is fine if the window has not opened yet, as long as the contents follow the rules).
- [x] Put that student on break. No new draft.
- [x] A school student still has no draft.

### Non-goals

- Reminders, email, and school statements.

---

## Later (not a phase here)

- **Payments tab UX** — tracked in **`PAYMENTS_UX_PHASED_PLAN.md`** (table-first, agreement gear, teacher profile in Settings). Does not rewrite money rules.
- **Global Invoices overview** — tracked in **`PAYMENTS_OVERVIEW_PHASED_PLAN.md`**.
- Company billing: a statement of completed classes for a school group, paid after teaching. Same class list, different timing.
