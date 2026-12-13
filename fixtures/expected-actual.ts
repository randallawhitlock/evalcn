import type { JsonValue } from "../registry/evalcn/ui/expected-actual";
import type { ExpectedActualFixture } from "./types";

/**
 * Synthetic cases for the Expected / Actual demo and end-to-end harness.
 *
 * Every value below was invented for this file. None of it is real model
 * output or a benchmark result.
 */

export const expectedActualMetadata = {
  source: "synthetic",
  note: "These values are invented for the demo. They are not real model output or benchmark results.",
} as const;

/** Exactly 1,500 characters of filler. Only the one word at the start changes. */
function filler(word: string): string {
  const sentence = "The synthetic reviewer reads the answer again and takes careful notes. ";
  const text = `The quick brown fox jumps over the lazy ${word}. ` + sentence.repeat(25);
  return text.slice(0, 1500);
}

/** A string of the given length that differs from the other only at one index. */
function padded(length: number, differsAt: number | null): string {
  const chars = Array.from({ length }, (_, index) => String.fromCharCode(97 + (index % 26)));
  if (differsAt !== null) chars[differsAt] = "#";
  return chars.join("");
}

/** Short slugs, joined with commas and no spaces, so the compact JSON has no break opportunity. */
function slugs(count: number, changed: number | null): string[] {
  return Array.from({ length: count }, (_, index) => {
    const number = String(index).padStart(3, "0");
    return index === changed ? `swapped-${number}` : `route-${number}`;
  });
}

const numbers = (count: number, offset: number): JsonValue =>
  Array.from({ length: count }, (_, index) => index + offset);

export const expectedActualFixtures: readonly ExpectedActualFixture[] = [
  {
    id: "invoice",
    label: "Synthetic invoice",
    expected: {
      invoice: {
        id: "INV-1042",
        customer: { name: "Example Co", tier: "standard" },
        lines: [
          { sku: "A-1", quantity: 2, unitPrice: 9.5 },
          { sku: "B-7", quantity: 1, unitPrice: 20 },
        ],
        currency: "USD",
        notes: "Net 30",
      },
    },
    actual: {
      invoice: {
        id: "INV-1042",
        customer: { name: "Example Co", tier: "premium" },
        lines: [
          { sku: "A-1", quantity: 2, unitPrice: 9.5 },
          { sku: "B-7", quantity: 1, unitPrice: 20 },
        ],
        currency: "USD",
        paidInFull: false,
      },
    },
  },
  {
    id: "tool-call",
    label: "Synthetic tool call",
    expected: {
      name: "set_quantity",
      arguments: { itemId: "A-1", quantity: 1, gift: false },
    },
    actual: {
      name: "set_quantity",
      arguments: { itemId: "A-1", quantity: "1", gift: false },
    },
  },
  {
    id: "label",
    label: "Synthetic label",
    expected: "positive",
    actual: "positive",
  },
  {
    id: "null-vs-missing",
    label: "Synthetic null and missing fields",
    expected: { middleName: null, nickname: "Sam", suffix: null },
    actual: { middleName: null, suffix: "Jr." },
  },
  {
    id: "long-text",
    label: "Synthetic long text",
    expected: { summary: filler("dog") },
    actual: { summary: filler("cat") },
  },
  {
    id: "truncated",
    label: "Synthetic truncated text",
    expected: padded(3000, null),
    actual: padded(3000, 2600),
  },
  {
    id: "many-rows",
    label: "Synthetic many rows",
    expected: numbers(2340, 0),
    actual: numbers(2340, 1),
  },
  {
    id: "long-compact",
    label: "Synthetic long compact values",
    expected: {
      routes: slugs(62, null).join(","),
      bundle: slugs(62, null),
    },
    actual: {
      routes: slugs(62, 30).join(","),
      bundle: { slugs: slugs(62, 30) },
    },
  },
];
