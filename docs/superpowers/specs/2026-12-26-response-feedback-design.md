# Response Feedback design

Approved by the owner on 2026-12-26, for reviewers. The owner writes the two component files.

## What it's for

A reviewer judges many AI responses quickly: thumbs up or down, and what was wrong after a thumbs down. It's for when a full rubric is too much.

**It fails if** a misclick gets saved as a judgment, a thumbs up carries leftover reasons, or an answer lands on the wrong response.

**Not in this version:** saving on the first click, a middle option, stars, translated text, and clearing an answer. A live app that wants one-click saving can use embedded mode and save from `onValueChange`.

## Approaches

1. **Its own component, split into a logic file and a display file (picked).** It follows Confidence Rating, so it's easy to review and test.
2. **A two-level preset of Confidence Rating.** Less code, but that decision stores a position on a scale, and it has no reasons to pick from.
3. **Two buttons that save on click.** Faster for people using a live app, but a misclick becomes data, and there's no point where a missing reason can be caught.

## What the reviewer sees

```text
Was this response good? (required)
( ) Good   (•) Bad

What was wrong? (pick at least one)
[x] Incorrect   [ ] Incomplete   [ ] Off topic
Anything else?  [______________________]

[ Save ]   Ctrl / Cmd + Enter to submit
```

The thumbs icons sit next to the words and are decoration.

## Rules

- **Verdict:** `"good"`, `"bad"`, or `null` while nothing is picked. Native radios with visible words.
- **Reasons:** the app supplies them, each with an `id` and a `label`. There's no built-in list.
- **`reasonRule`:** `"off"`, `"optional"` (default) or `"required"`. Required means at least one picked reason. A comment alone doesn't count, so an app that wants a way out adds its own "Other" reason.
- **When they show:** reasons and the comment show only after a thumbs down, and never when the rule is `"off"`. Without a list, only the comment shows.
- **Changing the verdict** keeps the picked reasons and the comment in the value.
- **The decision** always has `responseId` and `verdict`. A `"good"` decision has nothing else.
- **A `"bad"` decision** has `reasonIds` when reasons were asked for, in the order of the app's list. `[]` means the reviewer was asked and picked none. No `reasonIds` means they weren't asked, because the rule is `"off"` or there's no list. It has a trimmed `comment` only when there's text and the rule isn't `"off"`.
- **A new `responseId` starts fresh.** A save still running for the last response never shows its result on the next one. The app still owns `value`, and supplies the new response's own.
- **Rejected in words, in place of the form:** an empty response id, an unknown rule, a reasons list that isn't a list, a required rule with no reasons, empty or repeated reason ids, empty labels, a malformed value, an unknown verdict, and a picked reason that isn't in the list.
- **Modes, saving, keyboard and focus** work as they do in Confidence Rating, including Ctrl / Cmd + Enter, keeping the answer after a failed save, and one save at a time.

## Left to the builder

Styling within the theme's tokens, the icons, and how the code is organized inside the two files. The selected verdict must be clear without color. Text in the tests is fixed.

## Calls made while writing this up

These weren't in the design discussed in chat, so check them:

- A thumbs up or down is always required. In embedded mode, the outer form decides whether to insist on it.
- `reasonIds` is left out when nobody asked, so "none picked" and "not asked" stay different in the data.
- The component restarts itself on a new `responseId`, instead of asking the app to set a `key`.
- It's planned for v0.10.0, the next release.
