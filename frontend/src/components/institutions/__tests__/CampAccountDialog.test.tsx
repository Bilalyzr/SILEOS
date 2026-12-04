import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { CampAccountDialog } from "../CampAccountDialog";
import * as api from "@/api/institutions";

vi.mock("@/api/institutions", async () => {
  const actual = await vi.importActual<typeof api>("@/api/institutions");
  return { ...actual, institutionApi: { ...actual.institutionApi, createAccount: vi.fn() } };
});
const createAccount = api.institutionApi.createAccount as unknown as ReturnType<typeof vi.fn>;

afterEach(() => cleanup());

describe("CampAccountDialog", () => {
  it("offers Camp-Teacher and Camp-Student, then shows the credentials once", async () => {
    createAccount.mockResolvedValue({
      user_id: 9, email: "asha@college.edu", display_name: "Asha", account_role: "camp_teacher",
      institution_role: "teacher", temporary_password: "S3cret-pass",
    });
    const changed = vi.fn().mockResolvedValue(undefined);
    render(<CampAccountDialog institutionId={4} close={() => undefined} changed={changed} />);
    expect(screen.getByRole("option", { name: "Camp-Teacher" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Camp-Student" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: "asha@college.edu" } });
    fireEvent.change(screen.getByLabelText(/^Role/), { target: { value: "teacher" } });
    fireEvent.click(screen.getByRole("button", { name: "Create ID" }));
    await waitFor(() => expect(screen.getByTestId("camp-credentials")).toBeInTheDocument());
    expect(createAccount).toHaveBeenCalledWith(4, expect.objectContaining({ role: "teacher", email: "asha@college.edu" }));
    expect(screen.getByDisplayValue("S3cret-pass")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Camp-Teacher")).toBeInTheDocument();
    expect(changed).toHaveBeenCalled();
  });

  it("offers Camp-Admin to the owner only", () => {
    const { unmount } = render(<CampAccountDialog institutionId={4} close={() => undefined} changed={async () => undefined} />);
    expect(screen.queryByRole("option", { name: "Camp-Admin" })).toBeNull();
    unmount();
    render(<CampAccountDialog institutionId={4} isOwner close={() => undefined} changed={async () => undefined} />);
    expect(screen.getByRole("option", { name: "Camp-Admin" })).toBeInTheDocument();
  });

  it("a Camp-Admin may also mint Camp-Parents", () => {
    render(
      <CampAccountDialog
        institutionId={4}
        actorRole="admin"
        close={() => undefined}
        changed={async () => undefined}
      />,
    );
    expect(screen.getByRole("option", { name: "Camp-Parent" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Camp-Admin" })).toBeNull();
  });

  it("a Camp-Teacher or Camp-Parent may mint Camp-Students only", () => {
    for (const actorRole of ["teacher", "parent"] as const) {
      const { unmount } = render(
        <CampAccountDialog
          institutionId={4}
          actorRole={actorRole}
          close={() => undefined}
          changed={async () => undefined}
        />,
      );
      expect(screen.getByRole("option", { name: "Camp-Student" })).toBeInTheDocument();
      expect(screen.queryByRole("option", { name: "Camp-Teacher" })).toBeNull();
      expect(screen.queryByRole("option", { name: "Camp-Parent" })).toBeNull();
      expect(screen.queryByRole("option", { name: "Camp-Admin" })).toBeNull();
      unmount();
    }
  });

  it("shows the server's reason when the ID cannot be created", async () => {
    createAccount.mockRejectedValue({ response: { data: { detail: "An account with this email already exists. Invite it from People instead." } } });
    render(<CampAccountDialog institutionId={4} close={() => undefined} changed={async () => undefined} />);
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: "asha@college.edu" } });
    fireEvent.click(screen.getByRole("button", { name: "Create ID" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("already exists"));
  });
});
