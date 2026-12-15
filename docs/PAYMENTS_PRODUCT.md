# Payments — product decisions (locked)

Last updated: 2026-12-06

**Status:** Money rules + student **Payments** UX shipped. Next track: **global Invoices overview** — decisions below; build order in **`PAYMENTS_OVERVIEW_PHASED_PLAN.md`**. Student tab UX history: **`PAYMENTS_UX_PHASED_PLAN.md`**. Money build history: **`PAYMENTS_PHASED_PLAN.md`**.

**Builds on:** Class statuses and Move / Cancel / Missed in `CLASS_SCHEDULE_LIFECYCLE_PRODUCT.md`. The calendar stays the source of truth for what happened. Payments decides what it costs.

---

## Why

Invoices are made by hand. Some private parents are waiting on a bill for classes that already happened. Ella paid November and, as of 2 December 2026, has not been billed for December. The app already knows the classes, the lengths, the cancellations, and the moves. The invoice should be a frozen bill of those classes, not a second place to retype the month.

---

## Who this is for

- **You (the teacher)**, on the student home, when you are not screen-sharing the call.
- Private parents pay. They see a PDF you keep and an image you paste into WeChat.
- School students are tagged so they are left out. The company pays after the class. That bill is a later track.

Not a parent login. Not a payment processor. Alipay cannot tell the app that a transfer arrived. **Mark paid** stays a button you press.

---

## Still open (does not block Phase 1)

Defaults below are enough to build. Fill these in while testing Phase 1 and Phase 2.

| Question | Default until you say otherwise |
|----------|----------------------------------|
| Which students are school? Roster today: Yushang, Parker, Linda, Cara, Cassie, Ella, Eliana, Augustine. | Everyone is **Private** until you move them. |
| Does every private parent pay Alipay in RMB? | Yes. A student can be given another pay currency later without changing the USD price. |

---

## Locked defaults (v1)

| Decision | Choice |
|----------|--------|
| Who gets a parent invoice | **Private** billing group only |
| When they pay | In advance, for one calendar month of classes still on the calendar |
| When the draft appears | About five days before that month starts (lazy when you open **Payments**). Sending a few days late is the same draft. |
| What you sell | The scheduled classes in that month. A five-week month can be 9. A short month can be 7. Not a flat 8. |
| Price | USD for one of that student’s usual classes (the weekly length, e.g. 25 or 50 minutes), stored in whole cents, always shown with two decimals. The field names the length. A 25-minute student and a 50-minute student each have their own rate. |
| Amount they pay | RMB, frozen when you send. The printed RMB is the number to pay. |
| Free-cancel notice | 24 hours, per student, overridable. **0** = free parent cancel anytime before class starts (no notice). A late cancel inside the window still keeps the class covered. Not a separate “premium” type. |
| Numbers | One sequence for you (`#006`, `#007`), never reused, including voided invoices |
| First use | Advance from now. No auto backlog from past completed classes. Manual **Bill [month]** if you need a specific month. |
| Send | You mark sent. The app does not email or message anyone. |
| Payments tab layout | Invoice table first. Agreement behind a gear. Teacher payment profile in app **Settings**. |

---

## Where it sits

**Payments** is a section on the student home, beside **Settings**. Opening a student still lands on **Now**.

**Now**, the live timer, the book, and the header you screen-share stay about teaching. They do not show what the parent owes.

**Classes** may show the invoice number once a completed class is covered. The roster shows a private student who has a draft or an unpaid invoice.

Teacher identity lives in app **Settings** (once for every student): your name, email, signature, Alipay QR. Not on the student **Payments** tab.

**Invoices** is a top-level nav page (beside Students): the cross-student action queue for drafts to send, months that should have a draft, and unpaid bills. Student **Payments** stays the place for agreement, waive lines, and full history. The roster marker remains a quiet hint; it does not replace the overview.

---

## Payments tab UX (locked)

**Job of the tab:** see this student’s bills — unpaid, draft, paid — and act on one. Not a settings form.

### Primary view

A table (or dense list that reads as a table on wide screens) for **this student only**.

| Column | Content |
|--------|---------|
| Status | **Draft** · **Unpaid** (sent, not paid) · **Paid** · **Void** |
| Invoice | `#006`, or — for a draft |
| Period | December 2026 (or “Nov–Dec 2026” for a multi-month past bill) |
| Amount | Pay currency total when sent/paid; USD total while draft |

Filter chips above: **Unpaid · Draft · Paid · All** (default **Unpaid**, or **All** when nothing unpaid).

Sort: unpaid and drafts first, then newest.

Row actions (on the row or a detail sheet): preview, copy WeChat line, download image, download PDF, mark paid, delete (unpaid only). Draft also: edit lines / waive, send.

When there is a draft or unpaid invoice, that work is at the top of the list — not below a wall of setup fields.

### Advance-only (no look-back backlog)

Private billing looks **ahead**, not through old completed classes:

1. About five days before a month starts (and a few days late into that month), opening **Payments** can create that month’s **draft**.
2. You can also **Bill [month]** manually (defaults to next month).
3. Loop: draft → mark sent (**Unpaid**) → **Mark paid**.
4. No **Still to bill** strip, no **Mark paid (no invoice)**, no **Last month already settled** in the gear.

Legacy `catch_up` invoices/drafts may still render if present in stored data. New drafts are month-ahead only.

### Agreement (gear)

Rare edits live behind a gear / **Agreement** control on the **Payments** tab — not as open sections above the table:

- Billing group (Private / school name)
- USD rate (length-labeled), pay currency, notice hours
- Read-only regular class line + link to **Schedule**

A school student: gear (or a short line) for the group only. No invoice table chrome beyond “no parent invoices.”

### Not on this tab

- Your name, email, signature, Alipay QR → app **Settings**
- **All invoices / Single / Recurring** tabs → out (wrong product model)
- A **Client** column → out (you are already on that student)
- SaaS “Late · Due in 14 days” copy → out unless we later add due dates. Use **Draft / Unpaid / Paid / Void**.

---

## Global Invoices overview (locked)

**Job:** Answer “who do I need to invoice or chase this week?” without opening every student.

**Where:** Nav item **Invoices** → `/invoices` (label may be **Payments** only if it stays clear vs student-tab **Payments**; prefer **Invoices**).

**Who appears:** Private students only. School / on-break with nothing actionable stay out (on-break may still show if they have an unpaid or draft).

### Rows (action queue)

One row per actionable item (not one row per student if they have both a draft and an unpaid — two rows is fine).

| Kind | Meaning |
|------|---------|
| **Draft** | Open draft ready to review / send |
| **Needs draft** | Inside the month-ahead auto window (`nextMonthDraftTargetKey`), private, has rate, no draft yet for that month, and not already covered by a sent/paid invoice for that period |
| **Unpaid** | Sent invoice, not marked paid |

Paid and void history stays on the student **Payments** table. The overview is not a full archive.

### Columns

| Column | Content |
|--------|---------|
| Status | Draft · Needs draft · Unpaid |
| Student | Name (link to student **Payments**) |
| Period | Billing month label |
| Amount | Draft: USD total. Unpaid: pay-currency total. Needs draft: — or estimated USD if cheap to show |
| Next | Primary action hint |

Filter chips: **Needs send** (Draft + Needs draft, default) · **Unpaid** · **All actionable**.

Sort: Needs draft and Draft first (by period, then name), then Unpaid (oldest sent first).

### Actions

**Phase 1 (read-only queue):** row opens that student’s **Payments** (`?tab=payments`). Copy/download/mark sent/paid can wait one phase.

**Phase 2 (happy-path from the list):**

- Draft: copy WeChat line, download image, mark sent (same rules as student tab: teacher profile complete, FX ok).
- Unpaid: copy line, download image/PDF, mark paid.
- Needs draft: **Create draft** (same month-ahead builder as student tab) or Open.

Heavy edits (waive a line, agreement gear, delete unpaid) stay on the student page.

### Not this page

- Editing rates / notice / billing group
- Teacher Alipay QR upload
- SaaS Recurring / Single tabs
- Revenue charts
- Inventing invoices that ignore the student’s calendar
- Company / school statements

---

## Billing groups

A student belongs to one group.

| Group | v1 |
|-------|----|
| **Private** | Parent invoices, pay ahead |
| Any named school (School 1, School 2, …) | No parent draft, including past-month bills. Company statement comes later: completed classes, paid after teaching, same class list. |

The group field exists now so school students are not billed by mistake and the later company bill is not a rewrite.

---

## The agreement

Per private student (edited in the gear):

- USD rate for one of that student’s usual classes (label shows the weekly length, e.g. **USD per 25-min class**)
- Pay currency (RMB by default)
- Notice window (24 hours by default; **0** = anytime before class)
- Billing group

Invoice history is the table, not an agreement field. Settlement cutoff fields may still exist unused in storage.

A school student only needs the group. No rate required until company billing exists.

The rate is not per minute. Eight 25-minute classes are eight times the 25-minute rate. A student with more than one length still has one rate for now; the field falls back to **USD per class** until their weekly times share a length.

**Regular class** is read-only in the gear. Day, time, and length come from the weekly time on **Schedule**. Do not edit length on Payments.

---

## What a class does to money

Each class is covered by at most one invoice. The month is the student’s timezone (already on the student; Shanghai when unset).

An advance invoice lists the class ids still on that month’s calendar. When it is paid, those ids are covered.

| What happened | Money |
|---------------|--------|
| Completed | Stays covered. Nothing new to pay. |
| Moved | Same class, still covered, even if it lands in the next month. A move is not a cancel. |
| Parent cancels outside the notice window | Credit returns. |
| You cancel | Credit returns. |
| Parent cancels inside the notice window | Stays covered. The slot was spent. |
| Missed (no-show) | Stays covered, and the draft shows it as a charged no-show you can waive before sending. |
| Missed, then rescheduled | Same class again. It is not also a no-show charge. |
| Added after they paid | Not on that invoice. It is an extra line on the next one. |

A credit is the USD cents of that class, so a later rate change does not turn one old class into a more expensive one. The next invoice is smaller by that credit. If the credit is larger than the next month, the rest waits. A zero total does not get a QR.

A shortfall (more taught than prepaid) and the month ahead are separate lines on the next invoice, with one amount to pay. Teaching does not stop when the balance is short.

A sent invoice never changes. If you later fix a class that was already on it, the next invoice gets a credit line. The old PDF stays as it was sent.

---

## Cancellation needs a time and a person

Today **Cancel** only marks the class cancelled. A free cancel and a late cancel look the same, so the rule cannot be applied afterwards.

The cancel confirm asks **Parent** or **Me**, and the class stores that choice and the time. The notice window is class start minus that time, in the student’s timezone.

**Move** stays as it is.

**Erase this class** may delete a future class that was never billed (a calendar mistake). It may not delete a completed class, or any class already covered by an invoice. Waiving a charge is a credit on the next invoice, not a deleted row.

**On break**, and removing a weekly time, mention unused prepaid classes only when that student has some. Those become credit.

Automatic **Missed** (the laptop was closed) stays as it is. It must not send itself onto a bill. It appears on the draft, and you waive or keep it before send.

---

## The invoice

**Month ahead** is the product path: the calendar for one month, plus credit lines and extra lines. Manual **Bill [month]** can target the current or a chosen month the same way.

Do not combine “past due” and “please also prepay next month” into one WeChat total — that is how the wrong amount gets paid.

On the page they see:

- Invoice number, sent date, the month, the student
- Lines: count, length, rate, USD amount. Dates available behind a month row.
- USD total (the class record) and RMB total (the amount to pay), the rate, and the date of the rate
- The rate times the USD total equals the printed RMB. If the rate cannot be fetched, send stays off. Do not print a guessed RMB figure.
- QR, with the RMB amount repeated beside it, and the invoice number as the Alipay note
- Your name and email

Money is stored as whole USD cents and whole RMB fen.

The rate comes from the same public source Tuto already uses (`@fawazahmed0/currency-api`), once, at send, and is saved on the invoice. RMB and CNY are the same currency. Do not copy Tuto’s demo invoice generator.

You get three artifacts from that frozen snapshot:

- A one-page PDF you keep
- A phone-width image you paste into WeChat (large RMB total, large QR)
- A one-line paste: who, which month, how many classes, the RMB amount, the invoice number

Statuses in data: **draft**, **sent**, **paid** (legacy **void** may still exist in old files). On the table, **sent** shows as **Unpaid** until marked paid. Paid stores the date and the amount received. Delete removes an unpaid invoice from the list; that number is not reused.

---

## How billing starts

1. Tag school students. They drop out of every parent list.
2. Set the private student’s USD rate in **Agreement**.
3. From now on: draft the month ahead (auto in the five-day window, or **Bill [month]**), send, mark paid.
4. Past classes outside the app are ignored for backlog — settle those offline if needed.
5. A month with no classes, or a student on break, produces no invoice.

---

## Out of scope (money v1 + student UX + overview v1)

- Company / school statements
- Overview as a full paid/void archive (student **Payments** keeps history)
- Fapiao, payment links, in-app email, WeChat reminders
- Editing a sent invoice in place
- Partial-payment workflows beyond recording the amount received
- A separate cancellation tab
- Packages that are not “this calendar month”
- Putting a balance on **Now** or the live timer
- SaaS invoice console tabs (All / Single / Recurring)
- Changing credit, cancel, FX, or send math unless a bug is found

---

## Success

You open **Invoices**, see every private draft and unpaid in one list, send from there when you can, and only open a student for waives or agreement changes. On a student **Payments** tab you still see that kid’s table without scrolling past rate fields and your Alipay QR. A parent who cancels in time sees a smaller bill next month, without a partial Alipay refund. A school student never appears on a parent invoice.
