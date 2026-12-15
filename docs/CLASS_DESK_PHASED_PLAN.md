# Class desk — phased implementation plan

Last updated: 2026-12-14

**How to use this doc:** One new chat implements **one phase**. Tell it the phase number. It reads this file, builds only that phase, updates the older docs that phase names, then stops.

**This file overrides**, until the phase below edits them:

- `CLASSROOM_HOME_PRODUCT.md` — Welcome is no longer a step sequence
- `CLASS_SOURCE_STRIP_PRODUCT.md` — the open-book row is books only
- `NOTEBOOK_PRODUCT.md` — strip no longer takes Notebook Tab
- `LESSON_VAULT_PHASED_PLAN.md` — Review no longer starts from the strip

Do not reopen these decisions in a later chat.

```text
1 The desk
  → 1.5A Two-column skeleton
      → 1.5B Door icons / polish
          → 2 The book row
              → 3 Past class cards
                  → 4 What this hour remembers
                      → 5 The left bar
```

---

## Decisions

The book stays the lesson. A class is a record you can open later. It is not three saved rooms and not a replay.

**Desk.** Live class start, and closing the book mid-class, land on one dark desk (`#1a1a1a`). “Welcome back, {first name}.” (first class: “Welcome,”). One today line, only if it exists. Today’s cover sits mid-size where the spread will open. **Continue** is the only filled button and opens that book at the saved page.

**Warm-up.** Quiet text on the desk, only when last time left real words or a sentence. It opens the existing word cards and sentence full screen. Leaving it returns to the desk. It does not open the book. The old step “What do you remember from last time?” is not the landing screen.

**Extra practice.** Quiet text on the desk, only when a sheet is unfinished. Opens the existing sheet stage. **Back to book** from the sheet stays.

**Prepare.** Same desk. The teacher edits warm-up words, letter mask, and Chinese. Prepare does not play the student sequence.

**Open book row.** Book chips only (title and page). Clock, **End class**, and close stay. No Opening, no **Extra practice**, no **Review**, no **Notebook**.

**Review.** Starts only from **Review N words** inside **Lesson vault**. It still hides the book. **Back to book** returns to the same page.

**Notebook.** Left-bar pin / hide is the only control. The session is never destroyed.

**Past class.** Same face as the desk, smaller in the student’s class list. Cover, lesson, page, end note, words — and only the lines that exist. Open it for the record. **Open that page** opens the real book. Ink stays on the page. The vault stays per student and lesson.

**Wrap after End class.** Unchanged. The past card’s wrap line is the note, not a replay of that screen.

**Out of this track.** Window layout. Per-class ink snapshot. Replaying warm-up or **Review**. Empty Warm-up / Content / Wrap panels. A tool grid on the desk.

---

## Look

Match the open-book desk, not a new visual language. Desk composition is a **lesson header** plus an optional **door band** below — not a side-by-side tool column and not a multi-icon launcher.

- Background is the reading mat, `#1a1a1a`, with the same soft center light the book overlay already uses. No gold wallpaper, no cards-in-cards, no tool grid.
- Type is the existing Nunito Sans. Greeting is one quiet white line — secondary to the lesson object. The today line is smaller and muted (`#b8b8bb`).
- **Lesson header:** Cover beside short meta + **Continue** (cover mid-size, max about 220px). Meta: book title; lesson · page.
- **Door band (below):** **Warm-up** / **Extra practice** as clear secondary tiles in a horizontal row when content exists — brighter quiet surface, border, icon + label; still not amber. Omit the band when empty.
- **Continue** is the only amber filled CTA (`#eab308`, dark label). **Exit** stays top left.
- Working frame: stage keeps clear safe space from Exit / chrome and bottom Back; desk body padded and capped (~760px) so the header + door band read as one cluster, not edge-to-edge.
- Screen-share test: name → cover → **Continue**. Doors sit under the lesson without competing.

A later chat checks this in the running app. A generated mock is not done.

---

## Chat opener

```text
Read docs/CLASS_DESK_PHASED_PLAN.md. Implement Phase N only. The decisions in that file override the older locked docs it names. Do not start the next phase. Stop when this phase is in the app, you have checked the Look section in the browser, and the docs this phase names are updated.
```

---

## Phase 1 — The desk

**Goal:** Live start and mid-class close show the desk. Warm-up and extra practice open from it. Prepare edits on it.

**Start from:** `components/students/simple-book-launch-shell.tsx`, `components/students/welcome-class-steps.tsx`, `components/students/student-fullscreen-map-route-client.tsx`.

- [x] Welcome and mid-class close render the desk, not steps 1–4.
- [x] Greeting, optional today line, cover, **Continue**.
- [x] **Warm-up** only when words or a sentence exist. Opens existing steps 2 and 3. Close returns to the desk.
- [x] **Extra practice** wires `welcomeExtraPractice` (today the shell discards it). Unfinished sheet only.
- [x] Prepare uses the desk and the existing word / letter / Chinese edits. It does not autoplay the student steps.
- [x] Wrap after End class is unchanged.
- [x] Book row and left bar are unchanged.
- [x] Update `docs/CLASSROOM_HOME_PRODUCT.md` so Welcome is this desk.

**Test:** Start a class with words and with none. Close the book and land on the desk, same page waiting. Open warm-up and return without opening the book. Prepare does not play the sequence.

---

## Phase 1.5A — Two-column skeleton

**Goal:** Desk is lesson | doors, not one stack. Left wins for screen share.

**Start from:** `components/students/welcome-class-steps.tsx`, `components/students/welcome-class-steps.css`.

Absorbs the earlier hierarchy pass into the left column (quieter greeting, two-line meta, cover + **Continue** as one unit).

- [x] Greeting + optional today above a two-column row.
- [x] Left: cover + short meta + **Continue**.
- [x] Right: Warm-up / Extra practice door tiles when content exists (label-only; icons in 1.5B).
- [x] Empty doors omit the right column (`--solo`); no dead gutter.
- [x] Narrow viewports stack doors under the lesson.
- [x] Update Look in this file and Welcome look in `docs/CLASSROOM_HOME_PRODUCT.md`.

**Test:** Two clear columns when doors exist. Solo lesson when they omit. **Continue** is the only amber fill.

---

## Phase 1.5B — Door icons / polish

**Goal:** Right-column doors get icons and final hierarchy polish.

**Start from:** same welcome-class desk CSS/markup.

- [x] Icon + label on Warm-up (`Sparkles`) and Extra practice (`FileText`) tiles.
- [x] Spacing / type polish for the two-column face (doors align with lesson; quieter than **Continue**).
- [x] Screen-share pass; Look notes doors as icon + label quiet tiles.

**Test:** With both doors, one door, and none. Prepare Warm-up still edits and returns to the desk.

---

## Phase 2 — The book row

**Goal:** The open-book top row is books only. The other doors already exist.

**Start from:** `components/students/fullscreen-book-overlay/sections/ClassSourceStrip.tsx`, `LessonVaultPanel.tsx`.

- [ ] Strip chips are books only. One selected. A chip leaves a full-screen stage and shows that book.
- [ ] Remove Opening, **Extra practice**, **Review**, and **Notebook** from the strip.
- [ ] **Review N words** in the vault panel still opens **Review**. **Back to book** still restores the page.
- [ ] **Extra practice** opens from the desk only. **Back to book** from a sheet stays.
- [ ] If **Notebook** was owning the screen, show the book and leave the notebook pinned. Do not destroy the session.
- [ ] Clock, **End class**, and close stay.
- [ ] Update `docs/CLASS_SOURCE_STRIP_PRODUCT.md`, the strip parts of `docs/NOTEBOOK_PRODUCT.md`, and the Review-shortcut note in `docs/LESSON_VAULT_PHASED_PLAN.md`.

**Test:** Two books swap from the row. **Review** still starts from the vault. A sheet still opens from the desk and returns to the same page. Notebook pin / hide still works from the left bar.

---

## Phase 3 — Past class cards

**Goal:** A finished class uses the desk’s face. No new stored fields.

**Start from:** `components/students/tabs/student-classes-tab.tsx`. Session fields already there: `classEndNote`, `learnedWords`, book place.

- [ ] Finished class row: cover, lesson, page, end note if any, learned words if any.
- [ ] Missed and cancelled are not dressed as taught.
- [ ] Opening a past class shows that record on the dark desk, past tense. No empty Warm-up, Content, or Wrap blocks.
- [ ] **Open that page** opens the real book at that page.
- [ ] Live desk, book row, and left bar stay as they are.

**Test:** A class with a note and words shows those lines. A class with neither does not show empty sections. **Open that page** lands on the real page.

---

## Phase 4 — What this hour remembers

**Goal:** The past card can show what this class did. The vault is not moved into the class.

- [ ] Leaving warm-up stores skipped, or the words used and whether the sentence was completed, on the session.
- [ ] A vault card saved while the class is live records that class id. One vault per student and lesson remains.
- [ ] The past card shows a warm-up line only when a warm-up happened, the words saved this hour, and an extra-practice sheet finished this class. Omit anything missing.
- [ ] Desk layout and book row stay as they are.

**Test:** Do a warm-up, save a word, finish a sheet, end the class. The past card shows those three facts. The word is still in **Lesson vault** for that lesson. Skipping warm-up leaves no warm-up line.

---

## Phase 5 — The left bar

**Goal:** The left bar is tools that leave the page visible.

**Start from:** `components/students/fullscreen-book-overlay/sections/BookWorkspaceLeftBar.tsx`.

- [ ] Keep Notebook pin / hide, vocabulary, reading checks, exercises, listening, **Lesson vault**, translate, pictures, toolbox.
- [ ] Page activities show only when this spread has them.
- [ ] Close moves off the bar, next to the clock and **End class**.
- [ ] Page list moves off the bar, onto the book’s page controls.
- [ ] Lesson settings and Coach on phone sit at the bottom, quieter than translate.
- [ ] Do not add Opening, **Review**, **Extra practice**, or a second Notebook control.

**Test:** Close, End, and the page list still work. Pin / hide still works. A spread without vocabulary does not show vocabulary.
