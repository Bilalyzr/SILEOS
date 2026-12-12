import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "../login-form";

const auth = vi.hoisted(() => ({ error: null as string | null }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toast }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ login: vi.fn(), isLoading: false, error: auth.error, clearError: vi.fn() }) }));
vi.mock("@/hooks/use-google-oauth", () => ({
  useGoogleOAuth: () => ({ signInWithGoogle: vi.fn(), isLoading: false, pendingGoogleUser: null, pendingOtpToken: null, completeGoogleSignInWithOtp: vi.fn(), cancelGoogleOtp: vi.fn() }),
}));
vi.mock("@/lib/firebase", () => ({ isFirebaseConfigured: false }));

const mount = () =>
  render(
    <MemoryRouter>
      <LoginForm portal="campus" />
    </MemoryRouter>,
  );

beforeEach(() => {
  toast.error.mockReset();
  auth.error = null;
});

describe("login errors", () => {
  it("says a throttled address is throttled, not that the password is wrong", async () => {
    auth.error = "Too many failed sign-in attempts. Please wait 4 minutes and try again.";
    mount();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(auth.error, expect.anything()));
    expect(screen.queryByText(/don't match/i)).toBeNull();
    expect(screen.queryByText(/couldn't find an account/i)).toBeNull();
  });

  it("does not claim the account is missing when the server only said the pair did not match", async () => {
    auth.error = "Invalid email or password";
    mount();
    expect(await screen.findByText(/email and password don't match/i)).toBeTruthy();
    expect(screen.queryByText(/couldn't find an account/i)).toBeNull();
  });
});
