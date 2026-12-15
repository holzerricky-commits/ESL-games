# Classroom home — product decisions (locked)

Last updated: 2026-12-14

**Status:** Live start, mid-class close, and Prepare share one dark desk. Phased ship track: **`CLASS_DESK_PHASED_PLAN.md`** (overrides older Welcome copy in this file until each phase edits it).

**UI names (teacher-facing):** Classroom home · Welcome · Class · Review · Prepare

**Source plan:** Turn the current book-selection screen into Tuto’s classroom home. It should feel like the beginning and end of a real lesson, not simply a PDF launcher.

**Related:** `CLASS_DESK_PHASED_PLAN.md` (desk phases), `PROJECT_CONTEXT.md` (book-first, class start/end moments), `MILESTONE.md`, `LESSON_HUB_AND_MULTI_BOOK_PRODUCT.md` (later multi-book lobby — not this screen), `READING_CHECKS_PRODUCT.md` (today’s wrap already shows check counts).

---

## Why

The start/end screen is the right *place*. The landing is one quiet desk on the reading mat — not a step sequence and not a dashboard.

The student on screen share should immediately know: **who they are**, **what today is** (if set), and **which book to continue**.

---

## Who this screen is for

- **You (the teacher)** operating the app on a call while screen-sharing.
- The student **sees** Welcome and Review. They do not operate the app in v1.
- **Prepare** uses the **same desk** to edit warm-up words, letter mask, and Chinese. It does not play the student warm-up sequence. Opening the book from Prepare is still **Continue** (clock off).
- Not a learner-owned dashboard. Not a dense analytics page.

---

## Three states, one home

| State | Student-facing job | When |
|-------|--------------------|------|
| **Welcome** | Let’s begin. | After Start class / Enter / auto-start, and when closing the book mid-class. |
| **Class** | Let’s teach. | Book / board open. |
| **Review** | Look what we accomplished. | After you confirm End class, before Done returns you to the roster. |

**Prepare** lands on the same desk face (teacher edits only). Notes live on the student Classes tab.

All three share the **same visual language** as the open-book teaching desk (reading mat, book covers, light text on dark). Class itself stays out of the way once the book is open.

Do **not** rebuild the book viewer as part of this track.

---

## Preserve what already works

- Same reading mat as the open book so Welcome / Class / Review feel like one desk.
- Book covers as the main entry into teaching materials.
- Clean, uncluttered layout (no cream dashboard cards).
- Existing open-book behavior (today’s book hint, last page, shortcuts).
- Existing first-class vs welcome-back greeting.
- Existing Review goodbye + reading-check counts (when any were marked).
- Existing teacher recap note after class.

---

## Locked defaults (v1)

| Decision | Choice |
|----------|--------|
| Mental model | One **classroom home**: Welcome desk → Class → Review wrap |
| Visual identity | Teaching **reading mat** (`#1a1a1a` soft center light). Lesson header + door band; amber **Continue** accent only. No gold wallpaper, no cards-in-cards, no tool grid. |
| Main action | **Continue** opens today’s book at the saved page |
| Information density | Compact. Empty lines collapse. Plenty of empty mat. |
| Greeting | One line, white, screen-share readable — not a hero |
| Warm-up / Extra practice | Quiet muted text on the desk, only when content exists |
| Honesty | Only show numbers and “you learned X” when the app actually knows. Prefer hide over invent. |
| Age | One product. Younger students: simpler words. Older: tighter copy. Not two apps. |
| Lesson Hub | **Not this track.** Hub / carousel / Focus-Dock-Park stays deferred. |

---

## Welcome — the desk

**Visual layout:** Lesson header + optional door band on the open-book reading mat. Type is Nunito Sans. Greeting is one quiet white line — secondary to the lesson. Optional today line is muted (`#b8b8bb`). **Header:** cover beside short meta + amber **Continue** (mid-size cover; book title; lesson · page). **Below:** Warm-up / Extra practice as a horizontal row of clear secondary door tiles only when content exists; band omits when empty. Still not amber. **Exit** stays top left. Screen-share: name → cover → **Continue**.

**Not a step sequence.** The old “What do you remember from last time?” landing is gone.

**Information on the desk:**

1. Greeting — `Welcome back, {first name}.` First class: `Welcome, {first name}.` (No name: `Welcome.` / `Welcome back.`)
2. One today line, only if it exists
3. Today’s cover (mid-size where the spread will open)
4. **Continue** — opens that book at the saved page
5. **Warm-up** — muted text, only when last time left real words or a sentence
6. **Extra practice** — muted text, only when a practice sheet is unfinished

### Warm-up

Quiet text on the desk. Opens the existing word cards and (when present) the cloze sentence full screen. Leaving it returns to the desk. It does **not** open the book.

### Extra practice

Quiet text on the desk when a sheet is unfinished. Opens the existing sheet stage. **Back to book** from the sheet stays.

### Prepare on this desk

Same desk face. The teacher edits warm-up words, letter mask, and Chinese from the warm-up stage. Prepare does not autoplay the student sequence. Streak and other-book library are not on this landing.

### Class streak

Streak stays on **Review** (end-of-class wrap), not on the Welcome desk.

---

## Review — End class state

After End class, return to the **same** classroom home, transformed into a concise recap. Unchanged by the desk track.

**Student-facing hierarchy:**

1. “Great work, Ella!”
2. Today’s class — duration / book / lesson
3. You learned — new vocabulary and concepts (only if known)
4. You practiced — speaking, grammar, listening, etc. (from today’s goals if set)
5. Your answers — e.g. reading-check and exercise scores **when any happened**
6. Words to review
7. Small progress / streak celebration

Feel like an achievement summary, not a corporate report.

**Teacher-facing extra (same underlying facts, more detail):**

- Class duration
- Activities completed
- Correct answers
- New vocabulary
- Vocabulary needing review
- Areas of strength / needing practice
- Teacher notes (existing recap / session log)

Student and teacher can share the same data. The teacher sees more. Private teacher pages stay teacher-only; the shared Review is what the student sees on screen share.

Existing reading-check wrap counts stay. Expand them into this recap — do not replace the ceremony with a different world.

---

## Class (during the lesson)

Once a book is open: **get out of the way**.

- Book / board / split workspace with the usual thin classroom controls
- Mid-class close returns to the **Welcome desk** (same page waiting), not a step sequence
- In-overlay book chips are `CLASS_SOURCE_STRIP_PRODUCT.md` (later desk phases trim that row)
- Do not hang celebrations, streak popups, or recap chrome over the open book

---

## Visual and UX principles

- Match the open-book desk, not a new visual language
- Comfortable scale; avoid oversized controls
- Plenty of empty mat on purpose
- Prioritize content and actions over decoration
- Same type, spacing, radii, icons, and interaction language as the rest of Tuto
- When books are present, the **book remains the strongest visual**
- Avoid excessive cards, badges, gradients, animations, or gamification
- Animations: subtle and purposeful; respect reduced motion

---

## Age considerations

| Ages | Tone |
|------|------|
| **5–8** | Simpler wording, stronger visual cues, fewer competing elements |
| **9–14** | More compact information, less decorative UI |
| **Teacher** | More controls and detail than the student-facing view |

One product; adapt density and language. Do not fork into two designs.

---

## What NOT to do

- Do not make Welcome a multi-step ceremony again
- Do not put scan / generate / approve here
- Do not turn Welcome into a generic SaaS dashboard
- Do not cover the screen with analytics
- Do not make the greeting a hero that overpowers **Continue**
- Do not add gamification everywhere
- Do not invent a second full-screen gold world separate from the teaching desk
- Do not redesign the book viewer as part of this task
- Do not make Warm-up / Extra practice into pills or icon rows
- Do not invent progress (“8 new words”, “100 words learned”) the app did not record
- Do not build Lesson Hub, map-behind-book, or RPG loot on this screen
- Do not shame a broken streak

---

## Definition of success

- Live start and mid-class close land on the desk, not steps 1–4
- A student can open the correct book with **Continue** without searching
- Warm-up opens and returns to the desk without opening the book
- Unfinished Extra practice is reachable from the desk
- Prepare edits warm-up on the desk without playing the student sequence
- Completing a class still feels rewarding through Review
- Welcome, Class, and Review feel like one coherent Tuto experience

**Design direction in one sentence:** Make Tuto feel like one classroom desk: Welcome is the book closed on the teaching mat, class opens the spread, and Review returns to the same desk with what they achieved. Prepare uses that same closed-book desk for warm-up edits.

---

## Relationship to other tracks

| Track | Relationship |
|-------|----------------|
| **Class desk phases** | `CLASS_DESK_PHASED_PLAN.md` — Phase 1 ships this desk; later phases trim the open-book row and past-class cards. |
| **Current welcome / wrap screen** | This *is* that screen. Evolve it; do not replace the route. |
| **Lesson Hub** | Later, larger lobby (carousel, two-book Focus/Dock/Park). Do not build a second welcome popup. |
| **Student home** | Roster and teacher page per kid. Classroom home is the **live lesson** stage (Welcome / Wrap), not the roster. |
| **Prepare** | Same desk as Welcome for warm-up edits; **Continue** opens the book with clock off. |
| **Reading checks / book exercises** | Feed honest “your answers” into Review. Do not merge those products into this screen. |
| **Student knowledge (vocab bank)** | Unlocks richer “you learned / words to review.” Warm-up uses vault soft words when present. |
| **AI lesson prep** | Can later draft today’s goals. v1 today line is pulled from saved prep. |

---

## Changelog

- **2026-12-14** — Desk header + door band: cover/meta/Continue on top; Warm-up / Extra practice horizontal band below.
- **2026-12-14** — Stronger desk doors: brighter secondary tiles; Continue stays only amber CTA.
- **2026-12-14** — Door icons / polish (Phase 1.5B): Warm-up and Extra practice as icon + label quiet tiles (`CLASS_DESK_PHASED_PLAN.md`).
- **2026-12-14** — Two-column desk skeleton (Phase 1.5A): lesson left, doors right; empty doors collapse (`CLASS_DESK_PHASED_PLAN.md`).
- **2026-12-14** — Desk hierarchy absorbed into left column: quieter greeting; cover + two-line meta + **Continue**.
- **2026-12-14** — Welcome is the dark desk (greeting, optional today line, cover, **Continue**, optional Warm-up / Extra practice). Prepare uses the same desk. Step sequence and “What do you remember…” landing retired (`CLASS_DESK_PHASED_PLAN.md` Phase 1).
- **2026-11-05** — Welcome continuity-first: warm-up tokens + today/last lead; mid-size book Continue CTA. Giant hero cover retired.
- **2026-11-05** — Welcome cover-centered desk + mat-native soft tokens; two-pane rail retired.
- **2026-11-05** — Welcome / Wrap / mid-class shelf use the teaching reading mat (cover-led, no cream cards). Full-bleed gold world retired.
- **2026-09-16** — Prepare opens the book, not a teacher desk. Yellow stays Welcome / Wrap.
- **2026-08-19** — Split: yellow home is Welcome / Wrap. Teacher desk is Today’s class (`CLASS_PREP_DESK_PRODUCT.md`).
- **2026-08-19** — End-class Review recap on the yellow home (Phase 4). Compact scores; no teacher notes on the shared goodbye.
- **2026-08-19** — Locked from classroom-home plan: Prep → Class → Review on the existing warm start/end screen.
