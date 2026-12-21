# Student onboarding, demo classes, and personalized learning plans

Last updated: 2026-12-17

**Status:** Parked. Planned — not implemented. Do not build until this track is resumed.

**Purpose:** Turn initial student information, curriculum choices, and demo-class observations into a personalized learning plan the teacher can approve and share with parents.

**When resuming:** Inspect the existing student creation flow, `StudentRecord`, Learning Programs, curriculum structures, and class-session architecture. Design S1 only. Do not implement the whole system at once.

---

## Product vision

Student creation should be more than adding a name to the student list.

It should be a guided process where the teacher defines the initial teaching conditions, the system analyzes the available information, and AI generates a recommended learning plan.

The teacher reviews and approves the plan before regular classes begin.

As lessons take place, homework is reviewed, and progress is recorded, the student's learning history gradually improves future recommendations.

**Core principle:** Curriculum provides structure. Student determines the pace. Teacher remains in control.

---

## Student onboarding workflow

### Stage 1 — Student information

Collect the essential information:

- Student name.
- Age.
- School grade.
- Previous English-learning experience.
- Parent contact information.
- Other relevant teacher observations.

### Stage 2 — Initial learning setup

The teacher makes the important decisions:

- Which book or Learning Program to use.
- Assumed English level.
- Class duration.
- Class frequency.
- Preferred lesson structure.
- Initial learning priorities.

The teacher should be able to select existing books and connected Learning Programs rather than manually entering curriculum information.

### Stage 3 — Demo class

If a demo class has not already taken place, the student can remain in an initial or assessment stage.

The demo class helps validate the assumed level and identify the student's actual strengths and difficulties.

### Stage 4 — AI learning-plan generation

The engine analyzes:

1. Selected curriculum and book structure.
2. Student age and school grade.
3. Assumed English level.
4. Demo-class observations, if available.
5. Class duration and frequency.
6. Teacher-defined priorities.

It then generates a personalized learning recommendation.

### Stage 5 — Teacher review

The teacher receives:

- One primary recommended plan.
- A few alternative plans.
- Explanations for each recommendation.
- Estimated progression and pacing.
- Suggested lesson structure.

The teacher can edit, combine, reject, or approve the suggestions.

AI must never assign a plan automatically.

### Stage 6 — Parent proposal

Generate a professional, parent-facing learning proposal.

The teacher can edit it before sharing.

### Stage 7 — Activate student

After teacher approval and, where applicable, parent agreement, activate the Learning Program and begin regular classes.

A student should be saveable as a draft before the plan is finalized.

---

## AI learning-plan generator

### Inputs

**Curriculum**

- Selected books.
- Units, lessons and activities.
- Curriculum objectives.
- Teacher's guides and pacing recommendations, where available.

**Student profile**

- Age and school grade.
- Assumed English level.
- Previous learning experience.
- Demo-class observations.
- Known strengths and difficulties.

**Teaching conditions**

- Lesson duration.
- Weekly frequency.
- Lesson structure.
- Available teaching time.

### Expected output

**A. Main recommendation**

The most suitable starting plan based on the available information.

**B. Alternative plans**

- More intensive progression.
- More gradual progression with additional reinforcement.

Alternatives should be meaningful, not just different schedules.

**C. Explanation**

Explain why the recommendation makes sense for the student.

**D. Suggested learning structure**

| Element | Example |
|---|---|
| Main objective | Improve sentence construction |
| Curriculum | Book A, Units 1–6 |
| Frequency | 2 lessons/week |
| Duration | 50 minutes |
| Vocabulary | 10–15 words/week |
| Grammar | One main focus/week |
| Review | Regular vocabulary and grammar reinforcement |
| Estimated duration | 12–16 weeks |

All values are illustrative. The engine must calculate recommendations from the actual curriculum and teaching conditions.

The plan is an initial direction, not a guarantee of results.

---

## AI analysis experience

The planning process should have a polished, engaging loading experience rather than a generic spinner.

Possible stages:

1. Understanding selected learning materials.
2. Mapping curriculum objectives.
3. Evaluating the initial student level.
4. Calculating realistic pacing.
5. Building the personalized plan.
6. Preparing the parent proposal.

Show genuine progress based on actual completed processing stages. Do not simulate a percentage or claim that analysis is complete when it isn't.

The experience should feel like the app is building a learning profile.

---

## Parent-facing learning proposal

The generated proposal should be separate from the internal teacher dashboard.

It should be suitable for sharing with parents through WeChat or another channel.

Suggested contents:

- Short introduction to the student.
- Current estimated English level.
- Learning objectives.
- Selected books and materials.
- Lesson frequency and duration.
- Proposed lesson structure.
- Expected progression.
- What parents can expect from lessons.

The teacher must be able to edit the proposal before sharing.

Clearly distinguish estimated progress from guaranteed results.

---

## Demo class system

### Purpose

A demo class is a structured teaching observation, not a regular lesson and not a formal standardized examination.

Its purpose is to discover what the student can actually do, validate the assumed level, and provide evidence for the first learning plan.

### Before the demo

AI prepares a flexible assessment session based on:

- Age and school grade.
- Assumed English level.
- Selected or potential learning materials.
- Teacher's initial expectations.

Suggested areas to assess:

- Vocabulary.
- Reading fluency.
- Reading comprehension.
- Grammar.
- Sentence construction.
- Speaking and confidence.
- Listening, where appropriate.

### During the demo

The teacher teaches normally, with suggested activities available.

The teacher should be able to record observations without interrupting the lesson.

The system should not force a rigid test sequence.

### After the demo

AI summarizes:

- What the student did well.
- Where the student struggled.
- Skills that appear stronger or weaker than expected.
- Possible recurring mistakes.
- Recommended starting level.
- Suggested learning priorities.
- Adjustments to the initial curriculum and pacing.

The teacher reviews and confirms the observations.

### Example observations

- Reads fluently but struggles with unfamiliar vocabulary.
- Understands stories but gives very short answers.
- Knows grammar rules but struggles to use them spontaneously.
- Speaks confidently but makes frequent tense mistakes.

These observations are more useful than a generic level label alone.

### Important rule

A demo class must not automatically create permanent learning-profile conclusions.

Observations are provisional until confirmed by the teacher and supported by further lessons.

---

## How everything connects

1. Student onboarding.
2. Initial learning setup.
3. Demo class and initial observations.
4. Curriculum analysis.
5. AI learning-plan generator.
6. Teacher approval.
7. Parent proposal.
8. Active Learning Program.
9. Regular classes, homework and progress tracking.
10. Continuous refinement based on actual learning history.

### Connection to existing architecture

Reuse and extend:

- Student records.
- Learning Programs.
- Existing curriculum and book-library structures.
- Class sessions.
- ClassPlanItem.
- Content Progress.
- Homework assignments and reviews.
- Teacher-confirmed learning observations.

Do not create a parallel student-management or curriculum system.

The Learning Program remains the connection between the student and their selected materials.

---

## Implementation phases

| Phase | Scope | Status |
|---|---|---|
| S1 | Student onboarding and initial setup | Planned |
| S2 | Demo class workflow and assessment | Planned |
| S3 | AI learning-plan generation | Planned |
| S4 | Teacher review and parent proposal | Planned |
| S5 | Adaptive learning plan connected to class history | Planned |

### S1 — Student onboarding

Build a guided student creation process with all essential initial decisions.

### S2 — Demo class

Build preparation, observation capture, and post-class assessment.

### S3 — AI learning-plan generation

Connect student information, curriculum analysis, and teaching conditions to generate recommendations.

### S4 — Teacher review and parent proposal

Allow the teacher to refine the recommendation and generate a shareable proposal.

### S5 — Adaptive learning

Use confirmed observations, class outcomes, homework, and curriculum progress to improve future recommendations.

---

## Design and architecture principles

- Teacher remains in control of all important decisions.
- AI recommends; it does not silently change student records.
- Initial level is an assumption until validated.
- Demo-class observations are provisional.
- Curriculum completion and mastery remain separate.
- Class duration and frequency influence realistic pacing.
- Lesson plans remain flexible because students progress at different speeds.
- Parent proposals are generated from teacher-approved information.
- Existing student and curriculum systems are extended, not replaced.
- The interface should remain calm, clear, and teacher-focused.

---

## Deliberately excluded

- Student accounts and student portal.
- Automatic student enrollment.
- AI-generated class plans without teacher approval.
- Guaranteed learning outcomes.
- Formal standardized testing and certification.

These can be considered separately in the future.

---

## Goal

Turn student creation into the starting point of a continuous, personalized teaching journey.
