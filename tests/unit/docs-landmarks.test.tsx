import { cleanup, fireEvent, render, within } from "@testing-library/react";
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
        </main>,
      );
      expect(
        await axe(container, { runOnly: ["landmark-unique"] }),
      ).toHaveNoViolations();
    },
  );
});

describe("review queue docs examples", () => {
  const itemRegion = /: Item (\d+) of (\d+)$/;

  function renderPage() {
    const doc = getComponentDoc("review-queue");
    if (!doc) throw new Error("No docs for review-queue");
    return render(
      <main>
        {doc.example}
        {doc.states?.map((state) => (
          <div key={state.id}>{state.example}</div>
        ))}
      </main>,
    );
  }

  function activePosition(queue: HTMLElement): number | null {
    for (const region of queue.querySelectorAll('[role="region"]')) {
      const match = itemRegion.exec(region.getAttribute("aria-label") ?? "");
      if (match) return Number(match[1]);
    }
    return null;
  }

  // Moves one queue to the given 1-based position with Previous and Next.
  // Returns false when the queue can't reach it, such as an empty queue.
  function moveTo(queue: HTMLElement, target: number): boolean {
    for (let guard = 0; guard < 20; guard++) {
      const position = activePosition(queue);
      if (position === null) return false;
      if (position === target) return true;
      const button = within(queue).getByRole("button", {
        name: position < target ? /^Next item/ : /^Previous item/,
      });
      if (button.hasAttribute("disabled")) return false;
      fireEvent.click(button);
    }
    return false;
  }

  const queues = (container: HTMLElement) =>
    Array.from(
      container.querySelectorAll<HTMLElement>('[data-slot="review-queue"]'),
    );

  it("keeps landmark names unique while each example steps through its items", async () => {
    const { container } = renderPage();
    for (const queue of queues(container)) {
      const start = activePosition(queue);
      if (start === null) continue;
      const total = Number(
        itemRegion.exec(
          queue
            .querySelector('[role="region"][aria-label*=": Item "]')
            ?.getAttribute("aria-label") ?? "",
        )?.[2],
      );
      for (let target = 1; target <= total; target++) {
        expect(moveTo(queue, target)).toBe(true);
        expect(
          await axe(container, { runOnly: ["landmark-unique"] }),
        ).toHaveNoViolations();
      }
    }
  });

  it("keeps landmark names unique when every example shows the same item", async () => {
    const { container } = renderPage();
    for (let target = 1; target <= 6; target++) {
      for (const queue of queues(container)) {
        if (activePosition(queue) !== null) moveTo(queue, target);
      }
      const positions = queues(container).map(activePosition);
      expect(positions.filter((p) => p === target).length).toBeGreaterThan(1);
      expect(
        await axe(container, { runOnly: ["landmark-unique"] }),
      ).toHaveNoViolations();
    }
  });
});
