import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FactList } from "@/components/shared/FactList";

describe("FactList", () => {
  it("renders figures and rows as text, never as JSON", () => {
    const { container } = render(<FactList data={{ academic_year: "2026-27", active: true, batches: [{ name: "CSE-A", strength: 2 }] }} />);
    expect(screen.getByText("Academic year")).toBeInTheDocument();
    expect(screen.getByText("CSE-A")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[{}]|\[object/);
  });
});
