import { configure, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

// The machine is shared and slow; the default 1s async window is flaky under parallel test files.
configure({ asyncUtilTimeout: 15000 });

/** Mounts a student page as camp_student with a retry-free query client. */
export function mountStudent(Page: () => React.JSX.Element) {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider></MemoryRouter>);
}
