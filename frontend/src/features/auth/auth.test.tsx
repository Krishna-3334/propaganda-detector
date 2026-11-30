import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "../../lib/api";
import { AuthProvider, RequireAuth } from "./AuthContext";
import AuthPage from "./AuthPage";

function app(start: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[start]}>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/app" element={<RequireAuth><p>Workspace</p></RequireAuth>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => vi.unstubAllGlobals());

describe("authentication", () => {
  it("sends a signed-out visitor from a protected route to the sign-in form", () => {
    app("/app");
    expect(screen.getByRole("heading", { name: "Welcome back." })).toBeInTheDocument();
    expect(screen.queryByText("Workspace")).toBeNull();
  });

  it("validates the form before calling the API", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    app("/auth?mode=register");
    await userEvent.type(screen.getByLabelText("Work email"), "not-an-email");
    await userEvent.type(screen.getByLabelText("Password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Use at least 10 characters.")).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });

  it("signs in, stores the token and opens the workspace", async () => {
    const user = { id: 1, email: "a@example.org", full_name: "A", organisation: "", job_title: "", role: "analyst", created_at: "2026-11-14T00:00:00Z" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "tok", token_type: "bearer", expires_in: 60, user }), { status: 200 })));
    app("/auth");
    await userEvent.type(screen.getByLabelText("Work email"), "a@example.org");
    await userEvent.type(screen.getByLabelText("Password"), "a-long-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Workspace")).toBeInTheDocument();
    expect(tokenStore.get()).toBe("tok");
  });

  it("shows the server's message when sign-in is refused", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Incorrect email or password." }), { status: 401 })));
    app("/auth");
    await userEvent.type(screen.getByLabelText("Work email"), "a@example.org");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
  });
});
