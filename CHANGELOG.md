# Changelog

0.8.0 is the first tagged release. Versions before it were never tagged, so their numbers only mark when each component was added. Most fixes from that time are only in the git history. The main ones that could have affected saved data are listed under 0.8.0.

## Unreleased

### Added

- The docs are online at [evalcn.vercel.app](https://evalcn.vercel.app), with a live example of every component.
- evalcn is in shadcn's public registry directory, so you can install with a short name such as `@evalcn/pairwise-compare`. The docs now use it. The GitHub address still works, and it's the one to use for pinning a release.
- The components work on React 18.3, and CI checks it.

### Fixed

- The installed files compile with TypeScript's `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` settings on. They used to add up to 94 errors to your build. Optional props also accept `undefined`, so `label={maybeLabel}` works with the second setting, and props that can't be used together, such as Review Queue's `flagged` without `onFlaggedChange`, are still rejected.
- On React 18, a selected answer could disappear from the screen when criteria changed order. Rubric Builder did this when you moved a criterion. Rubric Scorer and Pairwise Compare did it when your app passed the same criteria in another order. The value your app held was still right.
- Review Queue lost keyboard focus after a failed save, or after saving the last item, in a React 18 app that still uses `ReactDOM.render`.
- Pairwise Compare crashed when untyped data gave it `null` criteria, a `null` in the list or a `null` title. Broken criteria show a configuration error now, and a `null` title counts as no title. `PairwiseConfigError` has a new type for this, `invalid-criteria`. Copy it again to get the fix.
- An item with a missing or broken rubric, response or list of criteria no longer takes down the whole Human Review Workbench. It says what's wrong when you get to it, and the others still work. Each response now needs an id that's a string, and the two in a pair need different ones. Before, an item without them could be saved. Copy Human Review Workbench and Pairwise Compare again to get the fix.

If you use React 18 and copied Pairwise Compare, Review Queue, Rubric Builder, Rubric Scorer or Human Review Workbench, copy it again.

## 0.9.0

### Fixed

- Rubric Builder no longer breaks the build of a new Next.js 16 app. Those apps turn Cache Components on, and Next.js then refuses the random keys the builder made while a page was prerendered. If you copied the builder before 0.9.0, copy it again. Putting the client component inside `<Suspense>` also works, unless you create the draft in a Server Component.
- The installed files pass the ESLint rules that a new Next.js 16 app comes with. Human Review Workbench, Pairwise Compare, Review Queue and Rubric Builder had errors.

### Changed

- evalcn is now built and tested with Next.js 16.5 and React 19.3. It used to be Next.js 15.5 and React 19.1, which are no longer tested.
- Rubric Builder's draft keys made outside the browser are now `server-draft-1`, `server-draft-2` and so on, where they used to be random. The count starts over in each server process, so don't combine parts made in different processes into one draft. Keys made in the browser are still random.

## 0.8.0

### Added

- **Eval Run Summary**: one evaluation run against an optional baseline. It shows case counts, a pass rate worked out with the formula you pick, and your own metrics. When two runs can't be compared, it says why.
- Every component installs straight from GitHub with the shadcn CLI. Before this, you had to clone the repository and run it first.
- Rubric Builder's criteria open and close, one at a time or all together.

### Fixed

- Every component now compiles outside Next.js. Pairwise Compare, Human Review Workbench and Rubric Builder used to fail a typecheck without Next.js's types.
- React can give a component a different id in the browser than it had on the server. When that happened, labels and descriptions could point at nothing, a saved answer could look unselected, and Rubric Builder could lose focus. Every component now notices and switches to a new id. Text typed or an answer picked before the page finishes loading can still be lost in that case.
- Holding Enter on a submit button sends a judgment once. It used to send it again and again.
- Focus returns to the form after a successful submit, and stays in Review Queue when one of its buttons turns itself off.
- Rubric Scorer shows "Enter a number." for text that isn't a number, such as "1e", and no longer carries that text over to the next item.
- Score Delta and Expected / Actual treat a change exactly equal to `tolerance` as within it.
- Expected / Actual shows invisible characters as escapes such as `\u200b`, so two values that differ no longer look the same.
- Long words without a break wrap in Rubric Scorer, Review Queue and Confidence Rating.

### If you copied a component before 0.8.0

- **Check the results you've saved.** Earlier copies had bugs that could save a wrong or repeated judgment:
  - Rubric Scorer, before 0.6.0: typing a decimal or a negative number in a number box could save the wrong score. Typing 1.05 saved 15, and typing -0.5 saved 0.5.
  - Rubric Scorer, before 0.8.0: a number criterion with an unknown `direction`, such as a typo, was scored as if higher were better.
  - Review Queue, before 0.6.0: holding Ctrl+Enter or Cmd+Enter could save one item after another, and the last one twice.
  - Any form with a submit button, before 0.8.0: holding Enter on the button could send the same judgment many times.
  - Human Review Workbench includes Rubric Scorer and Review Queue, so it had the same bugs.
- Data that used to slip through is now rejected with a reason. Rubric Scorer, Eval Matrix and Model Leaderboard reject an unknown `direction`. Rubric Scorer also rejects an unknown `kind` and an option value that's only spaces. Model Leaderboard also rejects missing or malformed metrics and sample counts.
- `RubricIssueCode` gains `invalid-direction` and `invalid-kind`, and `RubricIssueField` gains `direction` and `kind`. `EvalMatrixConfigError` gains `invalid-direction`. `LeaderboardConfigError` gains `invalid-direction`, `invalid-entry-metrics` and `invalid-metric-value`. `SpanConfigIssue` gains `invalid-text`. If your code handles every value of one of these types, add the new ones.
- An Eval Matrix column's `threshold` can now also be `null`, which means no threshold.
- If you pass your own `submitting`, Rubric Scorer and Span Annotator no longer say the judgment was submitted. Return the promise from `onSubmit` to get that message.
- The questions in Pairwise Compare and Confidence Rating now have the role `radiogroup` instead of `group`. In form mode, Confidence Rating's outer element is now a `div` with the form inside it. Update any tests or styles that look for the old ones.

## 0.7.0

### Added

- **Confidence Rating**: how sure a reviewer is of their own judgment, on a short scale of labeled levels, with an optional or required reason.
- **Rubric Builder**: write a rubric or revise one, with ids locked once scores exist, a list of the changes that affect saved scores and an optional test run.
- `validateRubric` in Rubric Scorer says which criterion and field each problem is in.

### Upgrade note for Rubric Scorer

Labels can no longer be blank. This covers the labels of criteria, anchors and options, and the Yes and No labels. A rubric with a blank one used to show a control with no name, or a choice named only by its number. Now the whole rubric is rejected with an `empty-label` problem. Before you update, fill in any blank labels in the rubrics you've saved.

## 0.6.0

### Added

- **Score Delta**: a metric's change from its baseline, with the verdict in words.
- **Expected / Actual**: an expected JSON value compared with the actual one, field by field.

## 0.5.0

### Added

- **Span Annotator**: tag ranges of text in a plain-text response, with the mouse or the keyboard.

## 0.4.0

### Added

- **Eval Matrix**: scores in a table, with missing results and missed thresholds written out.
- **Model Leaderboard**: models listed by the ranks you give them, with confidence intervals and sample counts.

## 0.3.0

### Added

- **Review Queue**: work through items one at a time, with skip, flags, undo and a warning before a reviewer leaves an unsaved draft.
- **Human Review Workbench**: Review Queue, Pairwise Compare and Rubric Scorer put together, with one save per item.

## 0.2.0

### Added

- **Rubric Scorer**: score a response against a rubric with number, Yes / No and choice criteria, and get a weighted overall score.

## 0.1.0

### Added

- **Pairwise Compare**: compare two responses to the same prompt, with a preference, a rationale and highlighted differences.
