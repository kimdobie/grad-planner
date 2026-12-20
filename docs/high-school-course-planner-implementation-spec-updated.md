# High School Course Planner — Implementation Specification

## 1. Project summary

Build a browser-only high school course-planning application using **React, Vite, and React Bootstrap**.

The application helps a student explore and organize courses they may want or need to take over four years of high school, understand how their selections contribute toward graduation requirements, identify remaining requirements, and produce a counselor-friendly printable plan.

This is a **course selection planner, not a timetable builder**. Students select courses for each school year. The school determines the actual trimester and class period assignments after registration.

The application must work without an application backend, user accounts, or server-side database. Plans are saved locally in the browser and can be exported/imported as JSON.

## 2. Goals

1. Search and browse a supplied high school course catalog.
2. Select courses into one of four high school years.
3. Support courses lasting one, two, or three trimesters.
4. Allow the same catalog course to be selected more than once, including in different years.
5. Track middle-school courses already completed.
6. Track college/PSEO and online courses, including courses that replace specific high school requirements and courses that count as electives.
7. Evaluate graduation requirements and explain what remains.
8. Check whether the selected courses are theoretically schedulable within the school's annual capacity.
9. Allow multiple named plans, with local persistence.
10. Import and export plans as JSON.
11. Provide a print-friendly plan suitable for sharing with a school counselor.

## 3. Non-goals

- Do not assign actual class periods.
- Do not assign actual trimester placements to student selections.
- Do not build a student timetable.
- Do not provide accounts, cloud synchronization, or a backend.
- Do not claim that a planned PSEO, online, transfer, or external course is officially approved. Counselor/school verification remains authoritative.
- Do not assume a college course is equivalent to a high school course unless the student explicitly associates it with that requirement and the plan clearly marks it as unverified/planned until approved.

## 4. Technology

Use the following stack unless a strong technical reason requires a documented change:

- React
- Vite
- React Bootstrap and Bootstrap
- React Router if routing is useful
- Zustand for application state
- Dexie.js over IndexedDB for persistent local data
- dnd-kit for accessible sortable lists and moving courses between year lists
- Zod for import validation and runtime data validation
- Vitest and React Testing Library for tests
- CSS print styles and the browser print dialog for printing/saving PDF

Keep the app static-hosting compatible. Do not introduce server APIs or backend dependencies.

## 5. School configuration and scheduling rules

Put school-specific values in configuration data, not in UI components or scattered constants.

Initial school configuration:

```json
{
  "schoolName": "",
  "trimestersPerYear": 3,
  "standardCoursesPerTrimester": 5,
  "years": [9, 10, 11, 12],
  "creditsPerTrimester": 0.5
}
```

### 5.1 Course lengths and credits

Each trimester of a course earns 0.5 credits.

| Course length | Credits earned |
|---|---:|
| 1 trimester | 0.5 |
| 2 trimesters | 1.0 |
| 3 trimesters | 1.5 |

Unless the source data establishes an exception, calculate catalog-course credits from course length. Keep the credit calculation configurable.

### 5.2 Annual capacity

The normal capacity is five concurrent courses per trimester for three trimesters, or 15 course-trimester slots per school year.

A selected course consumes capacity equal to its trimester length:

- 1-trimester course: 1 slot
- 2-trimester course: 2 slots
- 3-trimester course: 3 slots

The student does not choose which trimester(s) a course occupies. The school does that.

The feasibility checker must determine whether the collection of selected course lengths can be packed into three trimesters with no more than five courses running in any trimester. It must not merely check that the sum of course lengths is at most 15: combinations can have a total of 15 slots and still be impossible to arrange under the per-trimester limit.

For example, the checker can model each course as occupying a subset of the three trimesters:
- length 1: any one trimester
- length 2: any two distinct trimesters
- length 3: all three trimesters

Find an assignment for all selected course instances such that each trimester has no more than five courses. This is a small bounded search problem; implement it deterministically and test it thoroughly.

Show students a simple result, such as:
- “Schedule appears feasible”
- “These selections may not fit in the available schedule”
- Explain the annual course capacity and offer useful guidance.

Do not show a hypothetical trimester timetable as if it were the student's actual schedule.

### 5.3 Additional courses

The standard capacity is five courses per trimester. The student may rarely take additional coursework outside the regular school schedule. Model external coursework separately so it does not automatically consume a regular high-school course slot. If a student adds an additional regular catalog course beyond standard capacity, show the capacity warning and allow the plan to remain editable.

### 5.4 Repeated courses

A student may select the same course more than once. Do not use `courseId` alone as the identity of a planned course instance. Each selection needs a unique `instanceId`.

The requirements engine must not assume that every repeat earns additional graduation credit or satisfies a requirement again. Repeated-course credit and requirement treatment must be driven by explicit school policy/configuration when available. Until policy is known, flag repeated selections for review rather than silently counting them as additional requirement credit.

## 6. Source data

The project will receive two source datasets:

1. A course catalog spreadsheet, already downloaded from the school's online catalog. It contains at least:
   - Course ID
   - Course name/description
   - Prerequisites
   - Course description
   - Course length (1, 2, or 3 trimesters)
2. A document listing graduation requirements and accepted ways to fulfill them. This will be converted into structured data (likely a spreadsheet, then JSON).

Do not invent course information or graduation requirements. Preserve source values and record any normalization decisions. If a field is missing or ambiguous, flag it for review rather than guessing.

Create a repeatable data conversion/import process or documented conversion script for turning the supplied spreadsheets into versioned JSON files.

Suggested static data files:

```text
src/data/
  school-config.json
  courses.json
  requirements.json
```

Include metadata such as dataset version, source document/catalog year, and last updated date.

## 7. Data model

Use stable IDs and versioned schemas. The following is a conceptual model; refine field names as appropriate while preserving the behaviors.

### 7.1 Catalog course

```ts
type CatalogCourse = {
  id: string;                 // Preserve as string, e.g. "142234"
  name: string;               // e.g. "Honors Spanish 3"
  prerequisites: string[];    // List of course IDs
  description: string;
  lengthTrimesters: 1 | 2 | 3;
  subjectArea?: string;
  honors?: boolean;
  ib?: boolean;
  required?: boolean;
  elective?: boolean;
};
```

Do not infer a credit value from a course title. For standard catalog courses, calculate credits using `lengthTrimesters * creditsPerTrimester`, subject to repeat-credit rules.

### 7.2 Plan

The plan data model must not contain GPA values or GPA snapshots.

```ts
type StudentPlan = {
  id: string;
  name: string;
  createdAt: string;          // ISO timestamp
  updatedAt: string;          // ISO timestamp
  studentName?: string;
  graduationYear?: number;
  yearSelections: YearSelection[];
  middleSchoolCourses: CompletedCourse[];
  externalCourses: ExternalCourse[];
  notes?: string;
};
```

Each plan is independent. Support creating, renaming, duplicating, deleting, and switching plans.

### 7.3 Year selections

```ts
type YearSelection = {
  grade: 9 | 10 | 11 | 12;
  courses: PlannedCourseInstance[];
};

type PlannedCourseInstance = {
  instanceId: string;         // Unique even when courseId repeats
  courseId: string;
  notes?: string;
};
```

Do not store period or trimester assignments. The selected catalog course's length is read from the catalog and used for annual feasibility and credit calculations.

### 7.4 Completed middle-school courses

Track these separately from the four-year high-school year lists.

```ts
type CompletedCourse = {
  id: string;
  courseId?: string;          // Optional catalog match
  name: string;
  institution?: string;
  completionGrade?: number;   // e.g. 7 or 8
  credits?: number;
  subjectArea?: string;
  completionStatus: "completed";
  notes?: string;
};
```

A middle-school course may count toward graduation only when the requirements data/policy says it qualifies. Do not assume every middle-school course counts.

### 7.5 External coursework

Support two distinct use cases:

**A. Explicit replacement/substitution for a required high-school course**

Example: American Literature 1001 (college/PSEO) replaces the high-school requirement Language Arts 12.

```ts
type CourseSubstitution = {
  id: string;
  requiredCourseId: string;
  replacementCourse: {
    name: string;
    institution?: string;
    deliveryType: "pseo" | "college" | "online" | "other";
    credits?: number;
  };
  status: "planned" | "in-progress" | "completed";
  approvalStatus: "unverified" | "submitted" | "approved" | "rejected";
  notes?: string;
};
```

The substitution is attached to the specific required high-school course/requirement. Display the required course and the replacement course together. A planned, unverified substitution must be clearly distinguished from an approved/completed fulfillment.

**B. Additional external course counting toward an elective**

```ts
type ExternalElectiveCourse = {
  id: string;
  name: string;
  institution?: string;
  deliveryType: "pseo" | "college" | "online" | "other";
  credits: number;
  status: "planned" | "in-progress" | "completed";
  approvalStatus: "unverified" | "submitted" | "approved" | "rejected";
  fulfillment: "elective";
  notes?: string;
};
```

The UI may present both types under a single “External courses” area, but the data model and evaluation behavior must preserve the distinction.

External coursework does not automatically occupy regular high-school course slots. It can be associated with a year for planning/display purposes.

### 7.6 Course shortlist / favorites

Maintain a student-facing shortlist of catalog courses marked with a star.

- A student can star or unstar a course directly from a course result row and from its detail view.
- Provide a “Shortlist” filter/view in the course catalog so students can return to saved options without searching the full catalog again.
- Shortlisted courses are discovery/favorites only; starring a course does not add it to the four-year plan or count toward any requirement.
- Store favorite course IDs in local app settings (rather than in an individual plan), so the shortlist is available when switching between named plans on the same browser/device.
- If a catalog update removes a favorited course, preserve/report the unknown ID gracefully and do not crash.
- Star controls must be keyboard accessible and have accessible names/states (for example, “Add Honors Biology to shortlist” / “Remove Honors Biology from shortlist”).

### 7.7 Graduation honors eligibility

The planner must show whether the current plan appears to meet the school's three graduation-honors levels. These are separate from the ordinary graduation requirements summary.

For the 2027–28 Anoka-Hennepin guide, the documented thresholds are:

| Recognition | Minimum cumulative weighted GPA | Honors-course credit requirement |
|---|---:|---|
| Category I — Honors | 3.3 | No minimum honors-course credits |
| Category II — High Honors | 3.6 | At least 6 honors-course credits during high school |
| Category III — Highest Honors | 3.9 | At least 10 honors-course credits from two or more departments during high school |

Rules for evaluation and display:

- A course earns honors credit only when completed with a C or higher. For planned courses, count the credit as *potential/planned* honors credit and clearly label it as conditional on the student completing each course with a C or higher.
- Calculate honors-course credits from course credit values, not course counts. Count a course toward potential honors credits only when `honors: true`; do not assume `ib: true` alone qualifies. If the source later confirms another qualifying classification, document that rule explicitly.
- Highest Honors must also count distinct departments represented by qualifying honors-course credits. Use `subjectArea` only when the source-backed data establishes that it corresponds to the department categories used by the guide. Do not infer a department; show a data warning when it cannot be determined.
- Do not collect, store, request, calculate, or track a student's GPA. There must be no GPA input, GPA field in the plan/settings, GPA history, or GPA-based eligibility calculation.
- Show a **“May be eligible for High Honors”** indicator when the planned courses reach at least 6 potential honors-course credits. Show a **“May be eligible for Highest Honors”** indicator when the planned courses reach at least 10 potential honors-course credits from two or more identified departments.
- These are possibility indicators only, not eligibility determinations. Beside each indicator, show an explanatory message that final eligibility also depends on the student's cumulative weighted GPA (3.6 for High Honors; 3.9 for Highest Honors), and that the app does not collect or verify GPA.
- Planned honors credits are conditional on completing each course with a C or higher. Clearly label the credit total as potential/planned, not earned.
- If a threshold is not met, show the current potential-credit total and the remaining credit/department gap, without asking for GPA.
- Treat planned-course results as projections, not guarantees or official graduation determinations. The guide determines non-PSEO status at the end of Trimester 2 of senior year and PSEO status after the fall semester; display this timing as an informational note.
- The separate academic-letter GPA thresholds are not graduation-honors levels and must not be substituted for these rules.

## 8. Graduation requirements engine

This is a core domain module and must be implemented independently of React components. It must be testable with plain data fixtures.

Do not hardcode graduation rules in components. Represent rules as structured data derived from the school's actual requirements document.

The exact rule schema must be finalized after inspecting the requirements source. It should be capable of representing, as needed:

- Required specific courses
- Minimum credits in a subject/category
- Minimum number of qualifying courses
- A choice among accepted courses
- Explicit course substitutions/equivalencies
- Elective credit requirements
- Middle-school coursework where accepted
- College/PSEO and online coursework where accepted
- Rules requiring a combination of courses/credits

Do not build an unnecessarily generic expression language unless the actual source requirements require it. Prefer a small set of explicit, typed rule forms with clear evaluation semantics.

### 8.1 Evaluation inputs

The evaluator receives:
- School requirements configuration
- Course catalog
- Student plan
- Explicit substitution records
- Completed middle-school courses
- External courses

### 8.2 Evaluation outputs

Return structured results for each requirement, including:
- Requirement ID and name
- Required amount (credits/count/specific course)
- Earned/completed amount
- Planned amount
- Remaining amount
- Status
- Which course instances or external records were counted
- Any warnings, unverified substitutions, or policy ambiguities
- Human-readable explanation of what remains

Use distinct states such as:
- Complete
- Planned / expected to complete
- In progress
- Incomplete
- Needs counselor verification
- Cannot determine from supplied data

### 8.3 Credit accounting

Avoid double-counting.

A single course/credit may be eligible for more than one category, but it must not create more total earned credits than it actually earns. Define allocation rules from the school's requirements document. Do not assume that a course can satisfy multiple distinct requirements simultaneously unless the policy allows it.

Keep these concepts distinct:
- Total credits earned
- Credits planned
- Credits in progress
- Credits allocated to individual graduation requirements

A course substitution should fulfill the associated required course only according to its status and approval. It must not also be counted as a separate elective unless the school policy explicitly permits that.

### 8.4 Planned versus completed

The UI must clearly distinguish:
- Already completed requirements
- Requirements expected to be met by the current plan
- Requirements that remain unplanned
- Requirements dependent on counselor approval

Never present a plan as an official graduation certification.

## 9. User experience and screens

### 9.1 Main planner

Use a responsive layout with:
- Course search/catalog panel
- Four-year plan area
- Graduation requirement summary

The main plan area shows four year sections (grades 9–12). Each year contains a simple list of selected courses.

Each course row should show:
- Course ID (e.g. `142234`)
- Course name (e.g. `Honors Spanish 3`)
- Course length
- Calculated credits, if applicable
- Warnings/indicators where relevant
- Remove action

Allow:
- Add course to a selected year
- Move course between years
- Reorder within a year (optional)
- Remove a course
- Select the same course more than once
- View course details

Do not expose trimester/period placement controls.

Drag-and-drop is useful for moving/reordering course instances between year lists, but provide accessible non-drag alternatives (such as an “Move to year” action). Drag-and-drop must not be the only way to operate the planner.

### 9.2 Course search

Support:
- Search by course ID
- Search by course name
- Search by description
- Filter by the grade the student is planning for (9, 10, 11, or 12); this is a planning-context filter and should default to the currently selected target year when practical. The current `CatalogCourse` shape has no `gradesAllowed` field, so do not claim that this filter proves a course is officially available to that grade.
- Filter to shortlisted/starred courses
- Filter by subject/category when data exists
- Filter by course length
- Filter by requirement/category when the data supports this

Course detail view should show:
- ID and name
- Shortlist star control/state
- Description
- Length
- Source-backed course classifications (Honors, IB, required, elective), when present
- Prerequisites
- Graduation requirement relationships, when known

### 9.3 Prerequisite and grade validation

When a student selects a course:
- Warn if prerequisites are not satisfied by completed coursework or planned coursework in an earlier high-school year.
- A prerequisite planned in the same year as the wanted course, or in a later year, does not satisfy the prerequisite for that wanted course. The warning must appear on the wanted course row/card in the plan, not only in a general validation panel.
- Evaluate each prerequisite against the course's position in the four-year plan. Account for completed middle-school courses where the catalog/policy supports a match.
- If the prerequisite data includes conditional requirements (such as teacher approval, placement, or a minimum grade) that cannot be evaluated from the plan, show a separate “verification needed” warning rather than treating the prerequisite as satisfied.
- Do not necessarily block the selection; students may be exploring possible plans.
- Explain the reason for each warning, including the missing prerequisite course name/ID and the relevant year-order issue.
- Recompute warnings whenever a course is added, removed, moved, or the plan's year assignments change.

### 9.4 Suggested math pathway validation

Use the school's suggested math pathway and grade-level placement charts to identify whether a planned math course is a recommended next step.

The initial 2027–28 guide data includes the following source-derived recommendations:

| Current course / starting point | Recommended next course(s) |
|---|---|
| Grade 8: MS Algebra | HS Intermediate Algebra |
| Grade 8: Honors HS Intermediate Algebra | Honors HS Geometry with College Foundations |
| Grade 8: Honors HS Geometry | Honors HS Algebra II |
| Grade 8: Advanced Mathematics | Ask the Advanced Math teacher for the appropriate course |
| Grade 9: HS Intermediate Algebra | HS Geometry with College Foundations or Honors HS Geometry with College Foundations |
| Grade 9: Honors HS Geometry | Honors HS Algebra II |
| Grade 9: Honors HS Algebra II | Honors Precalculus |
| Grade 9: Honors Precalculus | AP Calculus AB |
| Grade 10: Honors HS Geometry | HS Algebra II or Honors HS Algebra II |
| Grade 10: Honors HS Geometry with College Foundations | Honors HS Algebra II |
| Grade 10: HS Algebra II | College Honors College Algebra through Modeling or College Honors College Algebra |
| Grade 10: Honors HS Algebra II | Honors Precalculus or AP Statistics |
| Grade 10: Honors Precalculus | AP Calculus AB or AP Statistics |
| Grade 10: AP Calculus AB | AP Calculus BC or AP Statistics |

The guide also describes the core high-school sequence as HS Intermediate Algebra, then HS Geometry with College Foundations (or Honors HS Geometry with College Foundations), then HS Algebra II (or Honors HS Algebra II). The Grade 11 chart's extracted column alignment is unresolved and must not be guessed.

- When a student adds a math course to a year, compare it with the recommended next-course options based on the student's preceding/current math course and the year-to-year sequence.
- If the selected course is not one of the recommended next courses for that pathway, show a warning directly on the selected math course in the plan.
- The warning is advisory, not a block. Students may have legitimate alternate placements, prior coursework, teacher recommendations, or school-specific options.
- Explain which preceding course/pathway was used and list the recommended next-course options when the source data supports that explanation.
- Distinguish “not shown as a recommended next step” from “not allowed” or “prerequisite not met.” Do not conflate pathway guidance with catalog prerequisites or grade eligibility.
- Support middle-school starting points (including MS Algebra, Honors HS Intermediate Algebra, Honors HS Geometry, and Advanced Mathematics) when relevant to a student's entered completed coursework.
- Represent the pathways as structured, versioned data derived from the 2027–28 registration guide, not as hardcoded conditionals in React components.
- The Grade 11 chart extraction has ambiguous merged/blank cells: do not guess the mapping of its six “Next year take...” cells to the three current-course headings. Flag those cases for review and avoid issuing a definitive recommendation until the original chart alignment is verified.
- Preserve source eligibility notes for College Honors math courses and school availability notes for AP/IB courses. Where eligibility depends on GPA/class rank, placement tests, teacher recommendation, or school location, show “check eligibility/availability” rather than claiming the student qualifies.

### 9.5 Annual feasibility

For each year, display:
- Number of selected course instances
- Total course-trimester load
- Whether the selection can theoretically fit within the five-course-per-trimester limit
- A clear warning when no valid trimester packing exists

Do not confuse the total course-trimester load with a proof of feasibility. Run the packing check described in section 5.2.

### 9.6 External courses

Provide a clear workflow to:
1. Replace a specific required course with a PSEO/college/online course.
2. Add a custom external course that counts toward elective credit.

Make the distinction obvious in the UI.

### 9.7 Middle-school courses

Provide a separate “Courses completed before high school” area. Students can add catalog-matched or custom entries, and indicate completion grade/credits where relevant.

### 9.8 Plan management

Support:
- Create plan
- Rename plan
- Duplicate plan
- Delete plan (with confirmation)
- Switch active plan

Students may create multiple scenarios (for example, different elective choices or different levels of advanced coursework).

### 9.9 Requirements summary

Show a readable summary of each requirement:
- Complete
- Expected/planned
- Remaining
- Needs verification

Clicking a requirement should show which courses are contributing to it and what is still needed.

Avoid presenting a single misleading completion percentage as the only summary. A percentage can be supplementary if the requirement rules support a meaningful calculation.

### 9.10 Honors and math pathway data

Add versioned static data files for the new source-derived guidance, or extend the existing requirements/catalog data with equivalent typed structures:

- `honors-rules.json`: GPA thresholds (display-only explanatory information), required potential honors credits, department-count rules, credit eligibility conditions, and determination timing. Do not implement GPA collection or GPA tracking.
- `math-pathways.json`: current-course to recommended-next-course relationships, grade-level chart context, source notes, eligibility notes, and unresolved/ambiguous mappings.

Keep these datasets separate from UI components. Include source page, guide year, extraction/verification status, and notes for ambiguous chart alignments. Do not treat an unverified mapping as authoritative.

## 10. Local persistence

Use IndexedDB through Dexie.js.

Suggested stores:
- `plans`
- `appSettings` (including catalog course shortlist/favorite IDs). Do not store GPA or GPA-related student input.
- `metadata`

The catalog and requirements are static, versioned JSON bundled with the application.

Requirements:
- Save plan changes automatically.
- Restore plans on reload.
- Handle IndexedDB errors gracefully.
- Store schema/data version information.
- Add migration support when the plan schema changes.
- Do not store sensitive student data beyond what is needed for planning.
- Provide a way to delete a plan and all its local data.

Explain in the UI that local plans are stored in the current browser/device and are not automatically synchronized to other devices.

## 11. JSON import/export

Support exporting:
- One plan as JSON
- Optionally all plans as a backup JSON file

Include:
- `formatVersion`
- Application identifier
- Export timestamp
- Plan data
- Relevant catalog/requirements version metadata

On import:
1. Read the selected file.
2. Validate with Zod.
3. Check supported format version.
4. Validate IDs and data types.
5. Identify catalog course IDs that are no longer present.
6. Do not silently discard unknown course references.
7. Show a useful import preview/warning summary.
8. Let the user import as a new plan or replace an existing plan.
9. Avoid overwriting an existing plan without confirmation.

Do not assume a course ID will remain present forever. Preserve enough original course name/description information in the plan or import diagnostics to explain missing references.

## 12. Print-friendly counselor report

Create a dedicated print view, not a printout of the interactive application screen.

Include:
- School name
- Student name (optional)
- Plan name
- Graduation year (optional)
- Four annual course lists
- Course IDs and course names
- Course lengths and planned credits where useful
- Middle-school completed courses
- External/PSEO/online courses
- Explicit course substitutions and their verification status
- Graduation requirement summary
- Potential High Honors / Highest Honors indicators based on planned honors credits and department coverage, with explanatory GPA-threshold messages; no GPA input or tracking
- Math pathway warnings and prerequisite warnings
- Remaining requirements and warnings
- Student/counselor notes area
- Space for counselor comments/signature if appropriate

Use `@media print` CSS to:
- Hide navigation, buttons, interactive controls, and irrelevant UI
- Use readable typography and page margins
- Avoid splitting a course row or requirement block across pages where possible
- Ensure the report works in grayscale
- Include page breaks thoughtfully

Use the browser print dialog so the user can print or save as PDF. No PDF library is required.

## 13. Accessibility and usability

- Use semantic HTML and React Bootstrap components appropriately.
- Ensure keyboard access to all actions.
- Provide accessible alternatives to drag-and-drop.
- Maintain visible focus indicators.
- Use labels for form fields and meaningful accessible names for icon-only buttons.
- Do not communicate status by color alone.
- Support zoom and responsive layouts.
- Test with keyboard-only navigation and a screen reader where practical.

## 14. Suggested project structure

```text
src/
  app/
    App.jsx
    routes.jsx
    providers.jsx
  components/
    CourseSearch/
    CourseDetails/
    CourseRow/
    YearCourseList/
    RequirementSummary/
    RequirementDetails/
    PlanSelector/
    ExternalCourseForm/
    SubstitutionForm/
    ConfirmDialog/
  features/
    planner/
      PlannerPage.jsx
      plannerStore.js
      plannerService.js
    requirements/
      requirementEngine.js
      requirementEvaluator.js
      requirementSchemas.js
    honors/
      honorsEvaluator.js
      honorsSchemas.js
    mathPathways/
      mathPathwayEvaluator.js
      mathPathwaySchemas.js
    plans/
      planService.js
      planImport.js
      planExport.js
    externalCourses/
    middleSchool/
    print/
      PrintPlan.jsx
      print.css
  data/
    school-config.json
    courses.json
    requirements.json
    honors-rules.json
    math-pathways.json
  db/
    database.js
    migrations/
  hooks/
  utils/
  styles/
    custom.scss
```

Keep domain logic (requirements evaluation, feasibility packing, credit calculation, prerequisite checks, import validation) outside React components.

## 15. Testing requirements

Write unit tests for domain logic before relying on UI tests.

### 15.1 Feasibility checker tests

At minimum:
- One-trimester courses can be packed.
- Two-trimester courses can be placed in any two distinct trimesters.
- Three-trimester courses occupy all three trimesters.
- A feasible combination is accepted.
- A combination whose total load is within 15 but cannot be packed is rejected.
- More than 15 total course-trimester slots is rejected.
- Empty year is feasible.
- Duplicate course selections are treated as separate course instances.
- External coursework does not consume regular course capacity unless configured to do so.

### 15.2 Requirements engine tests

At minimum:
- Specific required course completed.
- Specific required course planned.
- Explicit substitution planned but unverified.
- Explicit substitution approved/completed.
- External elective course contributes only to eligible elective requirements.
- Middle-school course counts only when policy allows it.
- Repeated course does not double-count unless policy permits it.
- A course is not accidentally counted twice toward total credits.
- Missing/unknown course references produce warnings rather than crashes.
- Incomplete requirements report accurate remaining amounts.

### 15.3 Honors eligibility tests

At minimum:
- The app never asks for, stores, or calculates a student's GPA.
- High Honors potential indicator appears when the plan contains at least 6 potential honors-course credits; its message states the 3.6 cumulative weighted GPA threshold is also required for final eligibility.
- Highest Honors potential indicator appears when the plan contains at least 10 potential honors-course credits from at least two identified departments; its message states the 3.9 cumulative weighted GPA threshold is also required for final eligibility.
- Planned honors credits are labeled potential and assume a C or higher.
- Courses not marked `honors: true` do not contribute honors credits unless a separately documented source rule explicitly establishes otherwise. Do not assume `ib: true` alone qualifies as an honors course.
- Missing department metadata prevents a definitive Highest Honors potential indicator; show a data/department verification message instead.
- The evaluator explains credit and department shortfalls without attempting to assess GPA.
- Honors graduation timing notes distinguish PSEO from non-PSEO students.

### 15.4 Math pathway tests

At minimum:
- A recommended next math course does not produce a pathway warning.
- A math course outside the recommended next-course choices produces a warning on that planned course.
- Moving/removing an earlier math course recomputes pathway warnings.
- Middle-school math starting points are evaluated when supported by the source data.
- Pathway warnings remain distinct from prerequisite and grade-eligibility warnings.
- Ambiguous Grade 11 chart mappings do not produce a definitive recommendation.
- Eligibility/availability notes are surfaced without being treated as guaranteed qualification.

### 15.5 Persistence and import/export tests

- Create, update, duplicate, rename, and delete plans.
- Reload persisted plans.
- Export and re-import a plan without data loss.
- Reject malformed JSON.
- Handle unsupported format versions.
- Preserve or report unknown course IDs.
- Ensure duplicate course instances retain unique IDs.

### 15.6 UI tests

- Search and filter catalog courses by target grade.
- Star/unstar courses and view the shortlist.
- Add/remove courses from each year.
- Add the same course more than once.
- Move a course between years.
- Show prerequisite and grade warnings on the affected planned course.
- Show suggested math pathway warnings on the affected planned course.
- Show High Honors and Highest Honors eligibility/projection indicators.
- Add a substitution and an external elective.
- Show requirements changes after plan edits.
- Print view includes all relevant information and omits interactive controls.

## 16. Implementation sequence

Build in increments. Do not attempt to implement all features in one pass.

### Phase 0 — Inspect and normalize source data

1. Inspect the actual course catalog spreadsheet.
2. Inspect the actual graduation requirements document/spreadsheet.
3. Document ambiguous fields and policy questions.
4. Convert source data to versioned JSON.
5. Validate unique course IDs and course lengths.
6. Produce a data quality report.
7. Do not invent missing requirements or equivalencies.

**Deliverable:** versioned `courses.json`, `requirements.json`, and `school-config.json`, plus documented unresolved questions.

### Phase 1 — Domain model and core logic

1. Define and validate TypeScript/JSDoc types and Zod schemas.
2. Implement credit calculations.
3. Implement annual feasibility packing algorithm.
4. Implement prerequisite/grade validation using prior-year ordering.
5. Implement suggested math pathway evaluation from verified source data.
6. Implement graduation honors eligibility evaluation.
7. Implement requirements evaluator using the actual requirements data.
8. Add comprehensive unit tests.

**Deliverable:** tested domain layer independent of React.

### Phase 2 — Core planner UI

1. Create the React/Vite/React Bootstrap application shell.
2. Implement course search/filter/details, including target-grade filtering and shortlist stars.
3. Implement four year course lists.
4. Add/remove/repeat/move course instances.
5. Show annual feasibility, prerequisite, grade, and math pathway warnings on relevant course rows.
6. Show graduation honors eligibility/projection indicators.
7. Connect requirements summary to the plan.

**Deliverable:** usable high-school course selection planner.

### Phase 3 — Prior and external coursework

1. Add middle-school completed course entry.
2. Add explicit course substitution workflow.
3. Add custom external elective workflow.
4. Add status and counselor-verification indicators.
5. Integrate all coursework into requirements evaluation.

**Deliverable:** complete coursework and substitution workflows.

### Phase 4 — Plan management and persistence

1. Implement Dexie database.
2. Autosave plans.
3. Implement multiple plan management.
4. Implement JSON import/export and validation.
5. Add schema migration/version handling.

**Deliverable:** durable local plans and portable backups.

### Phase 5 — Print report and polish

1. Implement dedicated counselor print view.
2. Add print CSS and page-break handling.
3. Test print and save-as-PDF.
4. Accessibility and responsive testing.
5. Add user-facing guidance about local storage and counselor verification.

**Deliverable:** release-ready browser application.

## 17. Important unresolved questions

The implementation agent must not invent answers to these. Resolve them by inspecting the school's actual source documents or flag them for the project owner.

1. What are the exact graduation requirements and requirement categories?
2. Are credits always 0.5 per trimester, including all special courses?
3. How are repeated courses treated for earned credit and graduation requirements?
4. Which middle-school courses can count toward graduation, and how?
5. Which PSEO/college/online courses are accepted as substitutions, and who approves equivalencies?
6. How are elective credits calculated and categorized?
7. Are there courses that have special scheduling restrictions beyond their trimester length?
8. Are prerequisites advisory or mandatory, and can a prerequisite be satisfied by a concurrent course?
9. Does the five-course-per-trimester capacity have any exceptions or special cases?
10. Are there graduation requirement differences based on a student's graduation year?
11. What is the verified mapping for the Grade 11 math placement chart's merged/blank cells?
12. Which math pathway recommendations and eligibility notes apply at each school, and are there additional current placement rules?
13. What source-backed course-to-department mapping should be used to count departments for Highest Honors?

When uncertain, expose a warning or “needs counselor verification” status rather than making a policy assumption.

## 18. Acceptance criteria

The application is ready for initial release when:

- A student can search the supplied course catalog and see accurate course details.
- A student can filter courses by the grade (9, 10, 11, or 12) they are planning for.
- A student can star/unstar catalog courses and return to a persistent shortlist across named plans on the same device.
- A student can add courses to grades 9, 10, 11, and 12.
- A student can select the same course multiple times as separate instances.
- The app calculates course credits from trimester length using the configured school rule.
- The app evaluates whether each year's selected course lengths can theoretically fit into the school's three-trimester/five-course capacity.
- The app warns about grade eligibility and prerequisites without preventing exploratory planning; prerequisite warnings account for prior-year ordering and appear on the wanted course.
- The app warns on a planned math course when it is not recommended by the applicable verified math pathway, without treating advisory guidance as a hard prerequisite.
- The app displays “May be eligible” indicators for High Honors and Highest Honors based on potential honors credits and department coverage, with explanatory GPA-threshold messages. The app does not collect or track GPA and does not claim to determine final eligibility.
- A student can record middle-school coursework.
- A student can designate a PSEO/college/online course as a replacement for a specific required high-school course.
- A student can add a custom external course toward elective credit.
- Graduation requirement results distinguish completed, planned, remaining, and unverified items.
- Requirements evaluation does not silently double-count credits.
- A student can create and manage multiple named plans.
- Plans persist locally after closing/reopening the browser.
- A student can export and import plans as JSON.
- A student can print or save a readable counselor report as PDF.
- The app runs as a static browser application without a backend.
- Domain logic has automated tests covering feasibility, credit accounting, substitutions, repeats, and requirements evaluation.

## 19. Agent execution guidance

Before implementing the UI, inspect the actual source spreadsheets/documents and report the structure of the data and any ambiguities. Do not fabricate course records or graduation requirements.

Implement the domain logic and tests before building the full planner UI. Keep business rules configurable and data-driven. Make small, reviewable changes and provide a summary of files changed, tests run, and unresolved policy questions at the end of each phase.

If a requirement cannot be determined from the supplied data, represent it as unresolved and ask the project owner rather than guessing.
