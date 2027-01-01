import { describe, expect, it } from "vitest";

import {
  PairwiseCompare,
  type CompareResponse,
  type PairwiseCompareEmbeddedProps,
  type PairwiseCompareProps,
  type PairwiseCriteriaValues,
  type PairwiseCriterion,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";

const responseA: CompareResponse = { id: "a", label: "A", content: "One" };
const responseB: CompareResponse = { id: "b", label: "B", content: "Two" };
const criteria: readonly PairwiseCriterion[] = [
  { id: "accuracy", label: "Accuracy" },
];

describe("PairwiseCompare prop contract", () => {
  // These render nothing; the @ts-expect-error lines fail `pnpm typecheck`
  // if a prop combination that should be refused starts compiling.
  const shared = {
    responseA,
    responseB,
    value: null,
    onValueChange: () => {},
    rationale: "",
    onRationaleChange: () => {},
  };

  it("refuses submit props in embedded mode and validation in form mode", () => {
    const refused = [
      // @ts-expect-error Embedded mode has no onSubmit.
      <PairwiseCompare key="1" {...shared} mode="embedded" onSubmit={() => {}} />,
      // @ts-expect-error Embedded mode has no onError.
      <PairwiseCompare key="2" {...shared} mode="embedded" onError={() => {}} />,
      // @ts-expect-error Embedded mode has no submitting.
      <PairwiseCompare key="3" {...shared} mode="embedded" submitting />,
      // @ts-expect-error Form mode requires onSubmit.
      <PairwiseCompare key="4" {...shared} />,
      // @ts-expect-error Form mode requires onSubmit, even when explicit.
      <PairwiseCompare key="5" {...shared} mode="form" />,
      // @ts-expect-error showValidation belongs to embedded mode.
      <PairwiseCompare key="6" {...shared} onSubmit={() => {}} showValidation />,
      // @ts-expect-error mode is "form" or "embedded".
      <PairwiseCompare key="7" {...shared} mode="inline" onSubmit={() => {}} />,
    ];

    const accepted = [
      <PairwiseCompare key="a" {...shared} onSubmit={() => {}} />,
      <PairwiseCompare key="b" {...shared} mode="form" onSubmit={() => {}} submitting />,
      <PairwiseCompare key="c" {...shared} mode="embedded" showValidation />,
    ];

    expect(refused).toHaveLength(7);
    expect(accepted).toHaveLength(3);
  });

  it("refuses criteria without criteriaValues and onCriteriaValuesChange, in both modes", () => {
    const values: PairwiseCriteriaValues = {};
    const onChange = (next: Record<string, Preference | null>) => {
      void next;
    };
    const submit = () => {};

    const refused = [
      // @ts-expect-error Form mode: criteria alone cannot be answered.
      <PairwiseCompare key="f1" {...shared} onSubmit={submit} criteria={criteria} />,
      // @ts-expect-error Form mode: criteria needs onCriteriaValuesChange.
      <PairwiseCompare key="f2" {...shared} onSubmit={submit} criteria={criteria} criteriaValues={values} />,
      // @ts-expect-error Form mode: criteria needs criteriaValues.
      <PairwiseCompare key="f3" {...shared} onSubmit={submit} criteria={criteria} onCriteriaValuesChange={onChange} />,
      // @ts-expect-error Form mode: criteriaValues without criteria.
      <PairwiseCompare key="f4" {...shared} onSubmit={submit} criteriaValues={values} />,
      // @ts-expect-error Form mode: onCriteriaValuesChange without criteria.
      <PairwiseCompare key="f5" {...shared} onSubmit={submit} onCriteriaValuesChange={onChange} />,
      // @ts-expect-error Form mode: both answer props without criteria.
      <PairwiseCompare key="f6" {...shared} onSubmit={submit} criteriaValues={values} onCriteriaValuesChange={onChange} />,
      // @ts-expect-error Embedded mode: criteria alone cannot be answered.
      <PairwiseCompare key="e1" {...shared} mode="embedded" criteria={criteria} />,
      // @ts-expect-error Embedded mode: criteria needs onCriteriaValuesChange.
      <PairwiseCompare key="e2" {...shared} mode="embedded" criteria={criteria} criteriaValues={values} />,
      // @ts-expect-error Embedded mode: criteria needs criteriaValues.
      <PairwiseCompare key="e3" {...shared} mode="embedded" criteria={criteria} onCriteriaValuesChange={onChange} />,
      // @ts-expect-error Embedded mode: criteriaValues without criteria.
      <PairwiseCompare key="e4" {...shared} mode="embedded" criteriaValues={values} />,
      // @ts-expect-error Embedded mode: onCriteriaValuesChange without criteria.
      <PairwiseCompare key="e5" {...shared} mode="embedded" onCriteriaValuesChange={onChange} />,
      // @ts-expect-error Embedded mode: both answer props without criteria.
      <PairwiseCompare key="e6" {...shared} mode="embedded" criteriaValues={values} onCriteriaValuesChange={onChange} />,
    ];

    const accepted = [
      <PairwiseCompare key="a" {...shared} onSubmit={submit} criteria={criteria} criteriaValues={values} onCriteriaValuesChange={onChange} />,
      <PairwiseCompare key="b" {...shared} mode="embedded" criteria={criteria} criteriaValues={values} onCriteriaValuesChange={onChange} />,
      <PairwiseCompare key="c" {...shared} onSubmit={submit} criteria={[]} criteriaValues={values} onCriteriaValuesChange={onChange} />,
      <PairwiseCompare key="d" {...shared} onSubmit={submit} criteria={undefined} />,
      <PairwiseCompare key="e" {...shared} mode="embedded" />,
    ];

    // The exported names still describe each mode, criteria or not.
    const formProps: PairwiseCompareProps = {
      ...shared,
      onSubmit: submit,
      criteria,
      criteriaValues: values,
      onCriteriaValuesChange: onChange,
    };
    const embeddedProps: PairwiseCompareEmbeddedProps = {
      ...shared,
      mode: "embedded",
    };
    const onSubmitType: PairwiseCompareProps["onSubmit"] = submit;

    expect(refused).toHaveLength(12);
    expect(accepted).toHaveLength(5);
    expect([formProps, embeddedProps, onSubmitType]).toHaveLength(3);
  });

  it("refuses another mode's props on top of props that already have a type", () => {
    // With exactOptionalPropertyTypes on, `?: never` lets these through. Only a
    // typed base shows it: the same props written inline are refused either way.
    const form = (base: PairwiseCompareProps) => [
      // @ts-expect-error Form mode has no showValidation.
      <PairwiseCompare key="1" {...base} showValidation />,
      // @ts-expect-error criteria needs its values and change handler.
      <PairwiseCompare key="2" {...base} criteria={[]} />,
      // @ts-expect-error criteriaValues needs criteria.
      <PairwiseCompare key="3" {...base} criteriaValues={{}} />,
    ];
    const embedded = (base: PairwiseCompareEmbeddedProps) => [
      // @ts-expect-error Embedded mode has no onSubmit.
      <PairwiseCompare key="1" {...base} onSubmit={() => {}} />,
      // @ts-expect-error criteria needs its values and change handler.
      <PairwiseCompare key="2" {...base} criteria={[]} />,
      // @ts-expect-error criteriaValues needs criteria.
      <PairwiseCompare key="3" {...base} criteriaValues={{}} />,
    ];

    expect([form, embedded]).toHaveLength(2);
  });
});
