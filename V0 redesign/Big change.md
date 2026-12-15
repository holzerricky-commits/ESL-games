# **ESL Teaching App — Teaching System Architecture & Implementation Roadmap**

## **1\. Purpose of This Document**

We are developing an ESL teaching application for private English tutors working primarily with children.

The purpose of this document is to define the underlying teaching system, its concepts, relationships, workflows, and desired behavior.

This is not a request to implement everything immediately.

**Your first task is to:**

1. Inspect the existing codebase and understand the current architecture.  
2. Identify which of the capabilities described below already exist.  
3. Understand how the existing PDF/curriculum engine and page-progress tracking work.  
4. Identify what needs to be extended, modified, or built from scratch.  
5. Propose a phased implementation roadmap, ordered by dependencies and importance.  
6. Present the roadmap for review before making significant architectural changes.

Do not rebuild existing functionality unnecessarily. Preserve working systems and integrate with them.

The implementation should happen incrementally, with each phase independently testable.

---

# **2\. Core Product Philosophy**

The application should help a teacher turn a flexible, experience-based teaching approach into a more structured and professional learning system.

The teacher should be able to:

* Organize a student's complete learning journey.  
* Use established curricula and teaching materials as the foundation.  
* Adapt the curriculum to each student's level and pace.  
* Prepare a clear plan for every class.  
* Teach directly from digital books inside the application.  
* Automatically track progress through the materials.  
* Carry unfinished activities into future classes.  
* Assign and review homework.  
* Maintain useful information about each student's development.

The system must remain flexible.

**The curriculum provides structure. The student determines the pace. The teacher remains in control.**

The application should assist with planning and organization, not force teachers to follow a rigid schedule.

---

# **3\. Core Architecture: Four Main Layers**

The system should distinguish between four interconnected concepts.

## **3.1 Student**

A student has one main learning program at a time.

The student profile contains information that helps the system personalize teaching and planning.

### **Basic information**

* Name  
* Age / school grade  
* Current English level  
* Current learning program  
* Class duration  
* Class frequency

Class duration should be configurable, not limited to fixed options such as 25 or 50 minutes.

### **Learning observations**

This section contains specific observations about the individual student.

Examples:

* Reads fluently but struggles with unfamiliar vocabulary.  
* Understands stories well but gives very short answers.  
* Needs repetition to retain newly learned words.  
* Can construct sentences independently but makes frequent tense mistakes.

These observations should be editable by the teacher.

AI may suggest observations based on class history and learning activities, but it should not automatically turn an isolated mistake into a permanent student weakness.

### **Individual focus areas**

These are specific areas that currently deserve additional attention.

Examples:

* Retaining previously learned vocabulary.  
* Answering comprehension questions in complete sentences.  
* Using past tense consistently.

Focus areas should be optional, temporary, and editable.

They can be added, resolved, or removed as the student develops.

Do NOT create generic learning goals such as "improve vocabulary" or "improve reading comprehension" for every student. These are too broad to provide useful information.

### **Teaching preferences**

Optional information that helps the system choose suitable activities.

Examples:

* Enjoys competitive games.  
* Prefers visual explanations.  
* Benefits from shorter reading passages.  
* Works better with frequent activity changes.

### **Important principle**

Do not make the student profile a complicated assessment form.

Only store information that can meaningfully influence teaching decisions.

The teacher should not have to constantly maintain it. AI can suggest useful updates, but teacher confirmation should be required for important observations.

---

## **3.2 Curriculum Library**

The curriculum library is the educational foundation of the system.

A student generally follows one main learning program, but that program can contain multiple connected materials.

For example:

**WonderSkills Reading**

* Reading Workshop  
* Literature  
* Teacher's Book  
* Pacing Guide  
* Scope and Sequence

These are not independent courses. They are resources belonging to one coordinated learning program.

Other examples of learning programs include:

* Houghton Mifflin Harcourt Journeys  
* WonderSkills Reading and Writing  
* Reading Explorer  
* Teacher-created presentation-based courses.

### **Existing curriculum engine**

An existing engine has already been developed.

It:

* Takes static PDF files.  
* Makes PDF pages selectable and understandable.  
* Reads the table of contents.  
* Splits books into Units, Lessons, and Lesson Parts.  
* Allows the teacher to select and use the materials in class.

This existing engine is an important foundation.

**Do not replace it or build a competing curriculum ingestion system without first understanding its current capabilities.**

Inspect its data models, extraction logic, page references, and existing UI.

### **Desired curriculum structure**

Conceptually, the curriculum should support:

Curriculum / Learning Program

* Materials  
  * Student Books  
  * Teacher's Books  
  * Pacing Guides  
  * Scope and Sequence  
  * PDFs and presentations  
* Units  
  * Lessons  
    * Lesson Parts  
      * Activities  
      * Exercises  
      * Vocabulary  
      * Stories  
      * Reading tasks  
      * Comprehension tasks

This is a conceptual hierarchy. Adapt it to the existing engine rather than forcing a duplicate structure.

Not every curriculum will have exactly the same organization.

### **Additional curriculum information**

The system should extract and organize relevant information from uploaded resources, especially:

**Scope and Sequence**

* Unit objectives  
* Skills and topics covered  
* Target vocabulary  
* Grammar or language focus  
* Recommended learning progression

**Pacing Guide**

* Recommended lesson sequence  
* Suggested teaching duration  
* Recommended distribution across classes

**Teacher's Book**

* Teaching instructions  
* Suggested questions  
* Additional activities  
* Comprehension guidance  
* Answer keys, where available  
* Assessment suggestions

The system should connect this information to the corresponding units, lessons, activities, and book pages.

### **Source traceability and accuracy**

Every extracted piece of curriculum information should retain its source reference whenever possible.

For example:

* Source document  
* Source page  
* Related student book  
* Related unit or lesson  
* Related student book page

AI extraction may contain errors.

The teacher must be able to inspect and correct extracted curriculum information.

Do not silently invent missing curriculum details.

---

## **3.3 Student Learning Plan**

The learning plan describes how the curriculum is adapted for an individual student.

It is distinct from the original curriculum.

The curriculum defines what the educational program contains.

The student learning plan defines how that student will work through it.

For example, one student may complete a unit in four classes while another needs seven.

Both students follow the same curriculum, but their learning plans differ.

### **The learning plan should consider:**

* Curriculum structure and recommended sequence.  
* Student's current level.  
* Individual focus areas.  
* Learning observations.  
* Class duration.  
* Class frequency.  
* Actual progress through the books.  
* Previous class results.  
* Homework status.

### **Rolling planning model**

Do not create a rigid class schedule that assumes every class will proceed exactly as planned.

Instead, use a rolling planning approach:

1. Maintain an overall curriculum outline.  
2. Generate a proposed plan for the next class.  
3. During class, track actual progress.  
4. At the end of class, identify completed and unfinished activities.  
5. Generate the next class plan using the actual progress.

The upcoming plan should remain adaptable.

The system can suggest a broader sequence for the current unit, but the next class should receive the most detailed planning.

The system should not assume that every unit must be distributed across a predetermined number of classes.

### **Teacher control**

The teacher must be able to:

* Add activities.  
* Remove activities.  
* Reorder activities.  
* Skip activities.  
* Postpone activities.  
* Add supplementary materials.  
* Change the suggested plan.  
* Override AI recommendations.

AI suggestions must never silently overwrite the teacher's established plan.

---

## **3.4 Class Session**

A class session represents one actual teaching occasion.

Every teaching occasion is a session belonging to the student's ongoing learning program.

A session should contain:

* Student reference.  
* Learning program reference.  
* Date and duration.  
* Planned activities.  
* Actual progress.  
* Materials and pages used.  
* Homework assigned.  
* Teacher notes.  
* Session completion status.

The planned class and the actual class must be distinguishable.

A session may not cover everything originally planned.

That is normal and should not be treated as a failure.

---

# **4\. The Classroom Deck**

The Deck is the teacher's landing area before and during a class.

It should quickly communicate:

1. What did we do last time?  
2. What are we planning to do today?  
3. Where should we continue?

It is not intended to be a complicated lesson-planning dashboard.

### **Main section: Done Last Time**

Display a short overview of the previous session.

Examples:

* Vocabulary  
* Sentence structure  
* Grammar practice  
* Workshop Story 1

The information should come from the previous session's actual recorded progress, not simply its original plan.

### **Main section: Planned for Today**

Display the current proposed class plan.

Example:

**Target Vocabulary**

* Selected words from Unit 3\.

**Story**

* Workshop — Story 2\.

**Language Focus**

* Synonyms.

**Comprehension**

* Story questions.

The Deck should display concise task names and topics.

However, each item should be connected to more detailed underlying information:

* Related book.  
* Page number or page range.  
* Activity or exercise.  
* Target vocabulary.  
* Related curriculum objectives.  
* Teacher's instructions, where available.

Clicking an item should allow the teacher to open the corresponding page or activity directly.

This is a combination of a simple overview and precise curriculum references.

### **Deck behavior**

The Deck should prioritize the lesson plan.

Materials and books are important but should not compete visually with the main teaching plan.

Keep the interface clean and easy to scan during live classes.

Avoid unnecessary dashboard widgets, decorative clutter, and redundant progress indicators.

---

# **5\. Automatic Progress Tracking**

An existing system already tracks which digital book pages have been completed and which have not.

This existing functionality should become the primary source of truth for page-level progress.

**Inspect and reuse it. Do not create a second independent page-tracking mechanism.**

### **Desired behavior**

During class:

* Teacher opens a digital book.  
* Teacher navigates through the pages.  
* Existing tracking records page progress.  
* The system understands which unit, lesson, story, and activity those pages belong to.

After class:

* The system identifies completed pages.  
* Identifies unfinished content.  
* Determines whether a story or lesson part remains incomplete.  
* Updates the student's learning progress.  
* Uses this information to generate the next class plan.

### **Important distinction**

Viewing a page does not necessarily mean the student has mastered its content.

The system should distinguish between:

**Content progress**

* Page completed.  
* Activity completed.  
* Story completed.  
* Lesson part completed.

**Learning understanding**

* Student understood the material.  
* Student struggled.  
* Student needs more practice.  
* Student demonstrated mastery.

Content progress can be inferred from the existing page-tracking system where its rules are reliable.

Learning understanding may require teacher input, assessment results, or other evidence.

Do not assume mastery just because a page has been completed.

### **Activity completion**

Some activities may span multiple pages. Others may be contained on one page.

The system should use the curriculum's structure and page references to understand these relationships.

If an activity cannot confidently be classified as completed, it should remain uncertain rather than being marked complete automatically.

---

# **6\. Adaptive Class Planning Engine**

This is a central part of the application.

The planning engine should combine structured curriculum data, student information, and actual progress.

### **Inputs**

**Curriculum**

* Scope and Sequence.  
* Pacing Guide.  
* Teacher's Book.  
* Student Book.  
* Unit and lesson structure.  
* Activities and learning objectives.

**Student**

* Current level.  
* Individual focus areas.  
* Learning observations.  
* Teaching preferences.  
* Class duration.  
* Class frequency.

**Progress**

* Completed pages.  
* Unfinished pages.  
* Completed activities.  
* Previous sessions.  
* Previous homework.  
* Teacher observations.

### **Output**

A proposed class plan containing:

* Activities in a sensible sequence.  
* Target vocabulary.  
* Stories and reading tasks.  
* Language focus.  
* Comprehension activities.  
* Homework review, where applicable.  
* Estimated time per activity.  
* References to relevant book pages and resources.

### **Estimated time**

Activity duration should be treated as an estimate, not a strict schedule.

For example, a 50-minute session might be proposed as:

| Activity | Estimated time |
| ----- | ----- |
| Review previous vocabulary | 5 min |
| Introduce new vocabulary | 10 min |
| Read Workshop Story 2 | 20 min |
| Synonyms | 10 min |
| Comprehension questions | 5 min |

If the student progresses faster than expected, the teacher should be able to continue to the next activity.

If the student needs more time, unfinished content should carry forward.

The system should never require the teacher to fill unused time with unrelated conversation or artificial activities.

### **Core and optional activities**

Where curriculum information allows it, distinguish between:

**Core activities**

* Important curriculum content.  
* Activities that should normally be completed.

**Optional activities**

* Additional practice.  
* Games.  
* Reinforcement.  
* Supplementary exercises.

This helps the planning engine prioritize when class time is limited.

### **Planning logic**

Prefer deterministic rules for things that can be reliably determined:

* Page completion.  
* Activity sequence.  
* Curriculum references.  
* Unfinished work.  
* Homework status.  
* Class duration constraints.

Use AI where it adds genuine value:

* Understanding extracted teaching materials.  
* Interpreting curriculum guidance.  
* Suggesting activity sequences.  
* Estimating time.  
* Adapting recommendations to student observations.  
* Suggesting additional practice.

The AI should generate proposals, not control the teaching sequence independently.

---

# **7\. Carry-Over Logic**

Unfinished activities must automatically move into the next class plan.

Example:

**Class 14**

* Vocabulary — completed.  
* Workshop Story 2 — completed.  
* Synonyms — unfinished.  
* Comprehension questions — not reached.

**Class 15 — Updated proposal**

* Continue Synonyms.  
* Complete Comprehension questions.  
* Start Literature Story 1\.

The system should preserve the original curriculum references.

An unfinished task should not be duplicated as a new curriculum activity.

It should remain the same learning-plan item or activity, with its status and planned session updated appropriately.

The system should distinguish between:

* Not started.  
* In progress.  
* Completed.  
* Skipped intentionally.  
* Carried over.

A skipped activity should not automatically be treated as unfinished work that must always return.

The teacher should be able to decide whether it should be skipped permanently or revisited later.

---

# **8\. Homework System**

Homework must be integrated into the class planning workflow.

It should not be treated as an unrelated feature.

### **Student homework preferences**

Each student should have a configurable homework policy.

Three options:

**1\. Regular homework**

* Homework is normally assigned.  
* The next class plan includes homework review when an assignment exists.

**2\. Optional homework**

* The teacher decides whether to assign homework after each class.

**3\. No homework**

* Homework is disabled by default for this student.  
* The teacher can still deliberately assign an exception when necessary.

This is a student-level preference, not a permanent restriction.

### **Homework assignment**

Homework can be created from:

* A book page.  
* A specific exercise.  
* Vocabulary.  
* Writing tasks.  
* Custom teacher instructions.  
* Supplementary materials.

A homework assignment should contain:

* Student reference.  
* Assignment description.  
* Related curriculum material, where applicable.  
* Source page or resource.  
* Date assigned.  
* Expected completion date, if used.  
* Status.

### **Homework status**

Support at least:

* Assigned.  
* Completed.  
* Not completed.  
* Reviewed.

"No homework assigned" must be a valid and explicit state.

An empty homework section should not imply that an assignment was forgotten.

### **Homework review**

If homework exists, the next class plan should automatically include a homework review item.

The review should be connected to the original assignment.

The teacher should be able to:

* Review the work.  
* Add comments.  
* Record difficulties.  
* Mark it reviewed.  
* Create additional practice if needed.

### **Future student-facing functionality**

In the future, students should have their own accounts and student-facing interface.

They should be able to:

* View assigned homework.  
* Submit homework.  
* Complete digital exercises.  
* Practice vocabulary.  
* Receive feedback where supported.  
* See appropriate learning progress.

This is NOT required for the initial implementation.

However, design the homework data structure so it can support student accounts and submissions later without requiring a complete redesign.

---

# **9\. End-of-Class Workflow**

At the end of a session, the application should present a short review before finalizing the class.

This should be lightweight and mostly populated automatically.

### **Suggested structure**

**A. What we covered**

* Completed activities.  
* Completed pages.  
* Stories or lesson parts finished.

**B. What remains**

* Unfinished activities.  
* Unfinished pages.  
* Work to carry over.

**C. Homework**

* Homework assigned.  
* No homework assigned.  
* Homework exception, if the student's default preference is no homework.

**D. Teacher notes**

* Optional observations.  
* Difficulties.  
* Positive developments.  
* Things to revisit.

Teacher notes should be optional.

The application should not ask the teacher to manually repeat information it already knows from digital book progress.

### **After confirmation**

When the teacher finishes the session:

1. Save the completed session.  
2. Update the student's progress.  
3. Save homework, if assigned.  
4. Carry unfinished activities forward.  
5. Update individual learning observations or focus-area suggestions where appropriate.  
6. Generate a proposed plan for the next session.  
7. Return to the student's Deck.

The next-class plan should remain a proposal until the teacher reviews or confirms it.

AI must not silently overwrite the established learning plan.

---

# **10\. Future-Proofing**

The initial system is teacher-facing.

The teacher controls the app and screen-shares it with students.

The student does not currently need an account.

However, the architecture should be prepared for future capabilities.

### **Future student portal**

* Student login and accounts.  
* Student dashboard.  
* Homework viewing and submission.  
* Vocabulary practice.  
* Interactive exercises.  
* Learning progress overview.

### **Future AI capabilities**

* Curriculum analysis and extraction.  
* Automatic suggestions for individual learning focus areas.  
* Learning difficulty detection based on repeated evidence.  
* Personalized vocabulary and grammar practice.  
* Better time estimates based on historical session data.  
* Suggestions for revisiting previously taught material.

These features should not make the initial architecture unnecessarily complicated.

Build the foundations that are needed now, and avoid implementing speculative functionality prematurely.

---

# **11\. Important Data Model Concepts**

The following entities should be considered when designing the database and application architecture.

This is a conceptual list, not a requirement to create every entity as a separate database table. Reuse existing models where appropriate.

| Entity | Purpose |
| ----- | ----- |
| Student | Individual learner |
| Learning Program | Main curriculum assigned to a student |
| Curriculum | Structured educational program |
| Material | PDF, book, teacher guide, pacing guide, presentation |
| Unit | Curriculum unit |
| Lesson | Lesson within a unit |
| Lesson Part | Subdivision of a lesson |
| Activity | Specific task, exercise, story, or learning activity |
| Curriculum Reference | Connection between content and its source pages |
| Learning Plan | Personalized curriculum progression for a student |
| Class Session | One actual teaching occasion |
| Class Plan Item | An activity planned for a particular session |
| Progress Record | Actual progress through pages and activities |
| Homework Assignment | Homework created for a student |
| Homework Review | Review and feedback associated with an assignment |
| Student Observation | Teacher-confirmed information about the learner |
| Focus Area | Temporary individual area requiring attention |
| Teacher Note | Optional session or student note |

Important relationships:

* A student has one main active learning program.  
* A learning program can contain multiple materials.  
* A curriculum contains structured units, lessons, and activities.  
* A student has a personalized learning plan based on a curriculum.  
* A student has multiple class sessions.  
* A session has planned activities and actual progress.  
* A class plan item references curriculum content where applicable.  
* Homework assignments belong to a student and may reference curriculum content.  
* Homework reviews belong to assignments.  
* Progress records connect the student to the relevant curriculum content.

The same curriculum activity may be used by different students at different times.

Avoid duplicating the original curriculum content for every student.

---

# **12\. Implementation Priorities**

The implementation should be phased.

The following is the proposed order. Review it against the existing codebase and adjust it if dependencies suggest a better sequence.

## **Phase 0 — Codebase and Architecture Audit**

Before implementation:

* Inspect existing student models.  
* Inspect the curriculum/PDF engine.  
* Inspect PDF text extraction and selectable page functionality.  
* Inspect the TOC and Unit/Lesson/Lesson Part structure.  
* Inspect existing page-progress tracking.  
* Inspect the classroom Deck.  
* Inspect existing homework-related functionality, if any.  
* Inspect how class sessions are currently represented.  
* Identify existing reusable components and services.

Deliverable: an architecture audit and a gap analysis.

## **Phase 1 — Core Data Model**

Establish or refine:

* Student profile.  
* Learning program.  
* Curriculum and material relationships.  
* Student learning plan.  
* Class session.  
* Class plan items.  
* Progress records.  
* Homework preferences.

Prioritize compatibility with existing data.

Deliverable: a stable foundation for the teaching workflow.

## **Phase 2 — Curriculum Intelligence**

Extend the existing curriculum engine to support:

* Scope and Sequence information.  
* Pacing Guide information.  
* Teacher's Book information.  
* Learning objectives.  
* Vocabulary and language focus.  
* Activity extraction.  
* Connections between curriculum content and source pages.

Provide a way to inspect and correct extracted data.

Deliverable: structured curriculum information that can support lesson planning.

## **Phase 3 — Student Learning Plan**

Implement:

* Student-specific learning plans.  
* Curriculum progression.  
* Individual focus areas.  
* Student observations.  
* Teaching preferences.  
* Manual adjustments to the learning sequence.

Deliverable: a personalized learning journey for each student.

## **Phase 4 — Class Planning Engine**

Implement the first version of rolling class planning.

It should:

* Generate the next class plan.  
* Use curriculum information.  
* Consider student information.  
* Consider class duration.  
* Consider actual progress.  
* Include homework review when needed.  
* Carry unfinished activities forward.  
* Support manual teacher adjustments.

Start with reliable rules and simple AI assistance. Do not make the entire planning process dependent on AI.

Deliverable: an editable, useful proposed plan for the next class.

## **Phase 5 — Deck Integration**

Integrate the planning system into the classroom Deck.

Main sections:

* Done Last Time.  
* Planned for Today.  
* Links to book pages and activities.  
* Continue to today's lesson.

Ensure the Deck displays the actual previous-session results and current proposed plan.

Deliverable: a clear teaching overview that works during live classes.

## **Phase 6 — End-of-Class Workflow**

Implement:

* Automatic session summary.  
* Completed and unfinished activity overview.  
* Homework assignment.  
* Optional teacher notes.  
* Session confirmation.  
* Next-session proposal generation.

Deliverable: a complete session lifecycle.

## **Phase 7 — Homework Management**

Implement:

* Student homework preferences.  
* Homework creation.  
* Explicit no-homework state.  
* Homework review.  
* Homework history.

Deliverable: a functional teacher-facing homework system.

## **Phase 8 — Future Student Portal**

Only after the teacher-facing system is stable:

* Student accounts.  
* Student dashboard.  
* Homework submissions.  
* Practice activities.  
* Student progress view.

Deliverable: a student-facing experience connected to the existing teaching system.

---

# **13\. Non-Negotiable Product Principles**

1. The teacher remains in control of the learning plan.  
2. The curriculum is the educational foundation, not an inflexible schedule.  
3. The student's actual pace determines progression.  
4. Unfinished activities carry forward naturally.  
5. Page progress should reuse the existing tracking system.  
6. Page completion must not be confused with learning mastery.  
7. AI suggestions must be reviewable and editable.  
8. The Deck should remain simple and focused.  
9. Student profiles should contain meaningful individual information, not generic educational checklists.  
10. Homework preferences must support students who normally receive no homework.  
11. The initial product is teacher-facing.  
12. Future student-facing functionality should be supported by the architecture without being built prematurely.  
13. Avoid unnecessary duplication of curriculum data, progress tracking, or existing functionality.

---

# **14\. Your Immediate Task: Produce an Implementation Plan**

After reading this document, do NOT immediately begin implementing all phases.

First, inspect the existing project and return a structured technical proposal.

Your response should include:

### **A. Current architecture overview**

Explain how the existing application currently handles:

* Students.  
* Curriculum and PDF materials.  
* Units and lessons.  
* Digital book navigation.  
* Page completion tracking.  
* Classroom Deck.  
* Class sessions.

### **B. Existing functionality mapping**

For each requirement in this document, classify it as:

* Already implemented.  
* Partially implemented.  
* Missing.  
* Needs investigation.

### **C. Recommended architecture**

Describe:

* Proposed data models.  
* Relationships.  
* Services and responsibilities.  
* How the existing engine will integrate.  
* How the planning engine will work.  
* How progress will be connected to class sessions.

Avoid unnecessary rewrites.

### **D. Implementation roadmap**

Provide a prioritized sequence of small, manageable implementation tasks.

For each task, specify:

* What will change.  
* Why it is needed.  
* Dependencies.  
* Which existing files or modules are likely involved.  
* Acceptance criteria.  
* Potential risks.

### **E. Database and migration considerations**

Identify required changes and how existing student data, books, page progress, and sessions will be preserved.

### **F. Open questions**

Identify any decisions that cannot safely be made from the current codebase or this specification.

Do not invent assumptions where the existing implementation needs investigation.

### **G. Recommended first implementation step**

Tell me what should be implemented first and why.

**Important:** Present this audit and roadmap first. Wait for approval before beginning substantial implementation.

The goal is to build a coherent teaching system incrementally, not to rewrite the entire application or add a large collection of disconnected features.

