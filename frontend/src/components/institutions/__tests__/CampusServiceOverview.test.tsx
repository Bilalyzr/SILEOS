import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { CampusServiceOverview, isServiceRole } from "../CampusServiceOverview";

afterEach(cleanup);

describe("service role overview", () => {
  it.each([
    ["finance", "Fees & payments", "/institutions/3/finance"],
    ["warden", "Blocks, rooms & passes", "/institutions/3/hostel"],
    ["transport", "Routes & boarding", "/institutions/3/transport"],
  ] as const)("%s sees Today and its own service, not a learner overview", (role, title, href) => {
    render(
      <MemoryRouter>
        <CampusServiceOverview role={role} base="/institutions/3" campusName="Green College" />
      </MemoryRouter>,
    );
    expect(screen.getByText("Green College")).toBeTruthy();
    expect(screen.getByRole("link", { name: new RegExp(title) }).getAttribute("href")).toBe(href);
    expect(screen.getByRole("link", { name: /Today/ }).getAttribute("href")).toBe("/institutions/3/today");
    expect(screen.queryByText(/My batches/)).toBeNull();
  });
  it("recognises only the three service roles", () => {
    expect(["finance", "warden", "transport"].every(isServiceRole)).toBe(true);
    expect(["owner", "admin", "teacher", "student", "parent", undefined].some((r) => isServiceRole(r))).toBe(false);
  });
});
