import { describe, expect, it } from "vitest";

import {
  EMPTY_RESPONSE_FEEDBACK,
  describeResponseFeedbackIssue,
  getResponseFeedbackCompletion,
  getResponseFeedbackDecision,
  validateResponseFeedback,
  type FeedbackReason,
  type ResponseFeedbackInput,
  type ResponseFeedbackIssue,
  type ResponseFeedbackValue,
} from "@/registry/evalcn/ui/response-feedback-state";

const reasons: readonly FeedbackReason[] = [
  { id: "incorrect", label: "Incorrect" },
  { id: "incomplete", label: "Incomplete" },
  { id: "off-topic", label: "Off topic" },
];

const good: ResponseFeedbackValue = { verdict: "good", reasonIds: [], comment: "" };
const bad: ResponseFeedbackValue = { verdict: "bad", reasonIds: [], comment: "" };

const input = (over: Partial<ResponseFeedbackInput> = {}): ResponseFeedbackInput => ({
  responseId: "response-1",
  reasons,
  value: EMPTY_RESPONSE_FEEDBACK,
  ...over,
});

/** For values TypeScript would refuse, as a JavaScript app could pass them. */
const untyped = (over: Record<string, unknown>) =>
  ({ ...input(), ...over }) as unknown as ResponseFeedbackInput;

describe("validateResponseFeedback", () => {
  it("accepts an empty value, with and without reasons", () => {
    expect(EMPTY_RESPONSE_FEEDBACK).toEqual({ verdict: null, reasonIds: [], comment: "" });
    expect(validateResponseFeedback(input())).toEqual([]);
    expect(validateResponseFeedback(input({ reasons: undefined }))).toEqual([]);
    expect(validateResponseFeedback(input({ reasons: [] }))).toEqual([]);
  });

  it("rejects a blank response id", () => {
    expect(validateResponseFeedback(input({ responseId: "" }))).toEqual([{ type: "empty-response-id" }]);
    expect(validateResponseFeedback(input({ responseId: "  " }))).toEqual([{ type: "empty-response-id" }]);
  });

  it("rejects a required rule with no reasons to pick", () => {
    expect(validateResponseFeedback(input({ reasonRule: "required", reasons: [] }))).toEqual([
      { type: "no-reasons" },
    ]);
    expect(validateResponseFeedback(input({ reasonRule: "required", reasons: undefined }))).toEqual([
      { type: "no-reasons" },
    ]);
  });

  it("rejects blank ids and labels, and reports each repeated id once", () => {
    expect(
      validateResponseFeedback(input({ reasons: [{ id: " ", label: "A" }, { id: "b", label: "" }] })),
    ).toEqual([
      { type: "empty-reason-id", index: 0 },
      { type: "empty-reason-label", index: 1 },
    ]);
    const a = { id: "a", label: "A" };
    expect(validateResponseFeedback(input({ reasons: [a, a, a] }))).toEqual([
      { type: "duplicate-reason-id", id: "a" },
    ]);
    // Two blank ids are both empty, never also duplicates.
    expect(
      validateResponseFeedback(input({ reasons: [{ id: "", label: "A" }, { id: "", label: "B" }] })),
    ).toEqual([
      { type: "empty-reason-id", index: 0 },
      { type: "empty-reason-id", index: 1 },
    ]);
  });

  it("rejects a picked reason that isn't in the list, whatever the verdict", () => {
    for (const verdict of ["good", "bad", null] as const) {
      expect(
        validateResponseFeedback(input({ value: { verdict, reasonIds: ["incorrect", "rude"], comment: "" } })),
      ).toEqual([{ type: "unknown-reason", id: "rude" }]);
    }
  });

  it("treats names like constructor as ordinary ids", () => {
    const value = { ...bad, reasonIds: ["constructor"] };
    expect(validateResponseFeedback(input({ value }))).toEqual([
      { type: "unknown-reason", id: "constructor" },
    ]);
    expect(
      validateResponseFeedback(input({ value, reasons: [{ id: "constructor", label: "Constructor" }] })),
    ).toEqual([]);
  });

  it("reports several problems in order: response id, rule, reasons, value", () => {
    expect(
      validateResponseFeedback(
        untyped({
          responseId: "",
          reasonRule: "always",
          reasons: [{ id: "a", label: "" }],
          value: { verdict: "up", reasonIds: ["z"], comment: "" },
        }),
      ),
    ).toEqual([
      { type: "empty-response-id" },
      { type: "unknown-reason-rule" },
      { type: "empty-reason-label", index: 0 },
      { type: "unknown-verdict" },
      { type: "unknown-reason", id: "z" },
    ]);
  });

  it("reports bad untyped input instead of throwing", () => {
    expect(validateResponseFeedback(untyped({ responseId: 7 }))).toEqual([{ type: "empty-response-id" }]);
    expect(validateResponseFeedback(untyped({ reasonRule: null }))).toEqual([{ type: "unknown-reason-rule" }]);
    // Not a list at all, so there's no second issue about it being empty.
    expect(validateResponseFeedback(untyped({ reasons: null, reasonRule: "required" }))).toEqual([
      { type: "invalid-reasons" },
    ]);
    expect(validateResponseFeedback(untyped({ reasons: [null] }))).toEqual([
      { type: "empty-reason-id", index: 0 },
      { type: "empty-reason-label", index: 0 },
    ]);
    for (const value of [
      null,
      undefined,
      "good",
      { verdict: "good", comment: "" },
      { verdict: "good", reasonIds: "incorrect", comment: "" },
      { verdict: "good", reasonIds: [3], comment: "" },
      { verdict: "good", reasonIds: [] },
    ]) {
      expect(validateResponseFeedback(untyped({ value }))).toEqual([{ type: "invalid-value" }]);
    }
  });
});

describe("describeResponseFeedbackIssue", () => {
  it("says each problem in words", () => {
    const text: [ResponseFeedbackIssue, string][] = [
      [{ type: "empty-response-id" }, "The response id can't be empty."],
      [{ type: "unknown-reason-rule" }, 'The reason rule has to be "off", "optional" or "required".'],
      [{ type: "invalid-reasons" }, "The reasons have to be a list."],
      [{ type: "no-reasons" }, "A reason is required, but there are no reasons to pick."],
      [{ type: "empty-reason-id", index: 0 }, "Reason 1 has no id."],
      [{ type: "duplicate-reason-id", id: "a" }, 'Two or more reasons share the id "a".'],
      [{ type: "empty-reason-label", index: 1 }, "Reason 2 has no label."],
      [{ type: "invalid-value" }, "The value needs a verdict, a list of reason ids and a comment."],
      [{ type: "unknown-verdict" }, 'The verdict has to be "good", "bad" or null.'],
      [{ type: "unknown-reason", id: "rude" }, 'The picked reason "rude" isn\'t in the list of reasons.'],
    ];
    for (const [issue, expected] of text) expect(describeResponseFeedbackIssue(issue)).toBe(expected);
  });
});

describe("getResponseFeedbackCompletion", () => {
  it("needs a verdict first, then a reason only for a required thumbs down", () => {
    const status = (over: Partial<ResponseFeedbackInput>) => getResponseFeedbackCompletion(input(over));
    expect(status({})).toEqual({ status: "incomplete", missing: ["verdict"] });
    expect(status({ reasonRule: "required" })).toEqual({ status: "incomplete", missing: ["verdict"] });
    expect(status({ value: good, reasonRule: "required" })).toEqual({ status: "complete" });
    expect(status({ value: bad })).toEqual({ status: "complete" });
    expect(status({ value: bad, reasonRule: "off" })).toEqual({ status: "complete" });
    expect(status({ value: bad, reasonRule: "required" })).toEqual({
      status: "incomplete",
      missing: ["reason"],
    });
    expect(status({ value: { ...bad, reasonIds: ["incorrect"] }, reasonRule: "required" })).toEqual({
      status: "complete",
    });
  });

  it("doesn't take a comment in place of a required reason", () => {
    expect(
      getResponseFeedbackCompletion(input({ value: { ...bad, comment: "Wrong year" }, reasonRule: "required" })),
    ).toEqual({ status: "incomplete", missing: ["reason"] });
  });

  it("carries the issues when the setup is invalid", () => {
    expect(getResponseFeedbackCompletion(input({ responseId: "", value: good }))).toEqual({
      status: "invalid",
      issues: [{ type: "empty-response-id" }],
    });
  });
});

describe("getResponseFeedbackDecision", () => {
  it("is null while the answer is incomplete or invalid", () => {
    expect(getResponseFeedbackDecision(input())).toBeNull();
    expect(getResponseFeedbackDecision(input({ value: bad, reasonRule: "required" }))).toBeNull();
    expect(getResponseFeedbackDecision(input({ value: good, responseId: "" }))).toBeNull();
  });

  it("leaves reasons and comment out of a thumbs up, even when the value still holds them", () => {
    const value: ResponseFeedbackValue = { verdict: "good", reasonIds: ["incorrect"], comment: "Old note" };
    expect(getResponseFeedbackDecision(input({ value }))).toEqual({
      responseId: "response-1",
      verdict: "good",
    });
  });

  it("puts reasons in the order of the list, once each, and trims the comment", () => {
    const value: ResponseFeedbackValue = {
      verdict: "bad",
      reasonIds: ["off-topic", "incorrect", "off-topic"],
      comment: "  Wrong year\n",
    };
    expect(getResponseFeedbackDecision(input({ value }))).toEqual({
      responseId: "response-1",
      verdict: "bad",
      reasonIds: ["incorrect", "off-topic"],
      comment: "Wrong year",
    });
    // The reviewer's own text and picks are left alone.
    expect(value.comment).toBe("  Wrong year\n");
    expect(value.reasonIds).toEqual(["off-topic", "incorrect", "off-topic"]);
  });

  it("tells none picked apart from not asked", () => {
    // toStrictEqual, because a key set to undefined isn't the same as no key.
    expect(getResponseFeedbackDecision(input({ value: { ...bad, comment: "   " } }))).toStrictEqual({
      responseId: "response-1",
      verdict: "bad",
      reasonIds: [],
    });
    expect(
      getResponseFeedbackDecision(input({ value: { ...bad, comment: "Wrong" }, reasons: undefined })),
    ).toStrictEqual({ responseId: "response-1", verdict: "bad", comment: "Wrong" });
    expect(getResponseFeedbackDecision(input({ value: bad, reasons: [] }))).toStrictEqual({
      responseId: "response-1",
      verdict: "bad",
    });
    expect(
      getResponseFeedbackDecision(
        input({ value: { verdict: "bad", reasonIds: ["incorrect"], comment: "Hidden" }, reasonRule: "off" }),
      ),
    ).toStrictEqual({ responseId: "response-1", verdict: "bad" });
  });

  it("doesn't change frozen input", () => {
    const frozen = input({
      reasons: Object.freeze([...reasons]),
      value: Object.freeze({ ...bad, reasonIds: Object.freeze(["off-topic", "incorrect"]) }),
    });
    expect(() => getResponseFeedbackDecision(Object.freeze(frozen))).not.toThrow();
  });
});
