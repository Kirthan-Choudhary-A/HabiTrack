import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in for the Supabase client: each test decides what getSession / signInWithPassword return.
const auth = {
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
};
let supabaseValue: unknown = { auth };
vi.mock("../../src/sync/supabase", () => ({ get supabase() { return supabaseValue; } }));

import { AuthGate } from "../../src/ui/AuthGate";

const session = { user: { email: "me@example.com" } };
beforeEach(() => {
  supabaseValue = { auth };
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signInWithPassword.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AuthGate", () => {
  it("shows the HabiTrack sign-in form and nothing of the app when signed out", async () => {
    render(<AuthGate>{() => <div>the app</div>}</AuthGate>);
    expect(await screen.findByRole("heading", { name: "HabiTrack" })).toBeTruthy();
    expect(screen.getByPlaceholderText("Email")).toBeTruthy();
    expect(screen.getByPlaceholderText("Password")).toBeTruthy();
    expect(screen.queryByText("the app")).toBeNull();
  });

  it("shows nothing but a loading line before the session is known (no flash of the sign-in form)", async () => {
    auth.getSession.mockReturnValue(new Promise(() => {})); // never answers
    render(<AuthGate>{() => <div>the app</div>}</AuthGate>);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(screen.queryByPlaceholderText("Email")).toBeNull();
  });

  it("signs in with the typed email and password and shows the server's error text when it fails", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    render(<AuthGate>{() => <div>the app</div>}</AuthGate>);
    await userEvent.type(await screen.findByPlaceholderText("Email"), "me@example.com");
    await userEvent.type(screen.getByPlaceholderText("Password"), "wrong-pass");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "me@example.com", password: "wrong-pass" });
    expect(await screen.findByText("Invalid login credentials")).toBeTruthy();
    expect(screen.queryByText("the app")).toBeNull();
  });

  it("shows the app, given the session, once signed in", async () => {
    auth.getSession.mockResolvedValue({ data: { session } });
    render(<AuthGate>{(s) => <div>the app for {s?.user.email}</div>}</AuthGate>);
    expect(await screen.findByText("the app for me@example.com")).toBeTruthy();
  });

  it("follows a later sign-in or sign-out from the auth listener", async () => {
    let listener: (e: string, s: unknown) => void = () => {};
    auth.onAuthStateChange.mockImplementation((cb: typeof listener) => { listener = cb; return { data: { subscription: { unsubscribe: vi.fn() } } }; });
    render(<AuthGate>{() => <div>the app</div>}</AuthGate>);
    await screen.findByPlaceholderText("Email");
    listener("SIGNED_IN", session);
    expect(await screen.findByText("the app")).toBeTruthy();
    listener("SIGNED_OUT", null);
    await waitFor(() => expect(screen.queryByText("the app")).toBeNull());
    expect(screen.getByPlaceholderText("Email")).toBeTruthy();
  });

  it("runs the app directly, local-only, when no Supabase is configured", () => {
    supabaseValue = null;
    render(<AuthGate>{(s) => <div>local app, session: {String(s)}</div>}</AuthGate>);
    expect(screen.getByText(/local app, session: null/)).toBeTruthy();
  });
});
