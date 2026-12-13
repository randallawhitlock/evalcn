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
        </main>
      );
      expect(
        await axe(container, { runOnly: ["landmark-unique"] })
      ).toHaveNoViolations();
    }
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
      </main>
    );
  }

  // The 1-based position and the item count from the queue's item region
  // label, or null when the queue shows no item (an empty or invalid queue).
  function readPosition(queue: HTMLElement) {
    for (const region of queue.querySelectorAll('[role="region"]')) {
      const match = itemRegion.exec(region.getAttribute("aria-label") ?? "");
      if (match) return { position: Number(match[1]), total: Number(match[2]) };
    }
    return null;
  }

  // Moves one queue to the given 1-based position with Previous and Next.
  // Returns false when the queue can't reach it.
  function moveTo(queue: HTMLElement, target: number): boolean {
    for (let guard = 0; guard < 20; guard++) {
      const current = readPosition(queue);
      if (current === null) return false;
      if (current.position === target) return true;
      const button = within(queue).getByRole("button", {
        name: current.position < target ? /^Next item/ : /^Previous item/,
      });
      if (button.hasAttribute("disabled")) return false;
      fireEvent.click(button);
    }
    return false;
  }

  const queues = (container: HTMLElement) =>
    Array.from(
      container.querySelectorAll<HTMLElement>('[data-slot="review-queue"]')
    );

  it("keeps landmark names unique while each example steps through its items", async () => {
    const { container } = renderPage();
    for (const queue of queues(container)) {
      const start = readPosition(queue);
      if (start === null) continue;
      for (let target = 1; target <= start.total; target++) {
        expect(moveTo(queue, target)).toBe(true);
        expect(
          await axe(container, { runOnly: ["landmark-unique"] })
        ).toHaveNoViolations();
      }
    }
  });

  it("keeps landmark names unique when every example shows the same item", async () => {
    const { container } = renderPage();
    const total = Math.max(
      ...queues(container).map((queue) => readPosition(queue)?.total ?? 0)
    );
    expect(total).toBeGreaterThan(1);
    for (let target = 1; target <= total; target++) {
      for (const queue of queues(container)) moveTo(queue, target);
      const shown = queues(container).filter(
        (queue) => readPosition(queue)?.position === target
      );
      expect(shown.length).toBeGreaterThan(1);
      expect(
        await axe(container, { runOnly: ["landmark-unique"] })
      ).toHaveNoViolations();
    }
  });
});
