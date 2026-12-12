import { cleanup, render } from "@testing-library/react";
import { axe } from "jest-axe";
import { afterEach, describe, expect, it } from "vitest";

import { componentSlugs, getComponentDoc } from "../../app/docs/content";

afterEach(cleanup);

describe("docs page examples", () => {
  // A docs page shows its main example and every state example at once, so a
  // screen reader lists all their landmarks together. Two with the same role
  // and name can't be told apart in that list.
  it.each(componentSlugs)(
    "gives every landmark in the %s examples its own name",
    async (slug) => {
      const doc = getComponentDoc(slug);
      if (!doc) throw new Error(`No docs for ${slug}`);
      const { container } = render(
        <main>
          {doc.example}
          {doc.states?.map((state) => (
            <div key={state.id}>{state.example}</div>
          ))}
        </main>
      );
      expect(
        await axe(container, { runOnly: ["landmark-unique"] })
      ).toHaveNoViolations();
    }
  );
});
