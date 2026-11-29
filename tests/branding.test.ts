import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf-8");

describe("the app is called HabiTrack everywhere a person can see the name", () => {
  it("page title and iOS-style app title", () => {
    const html = read("index.html");
    expect(html).toContain("<title>HabiTrack</title>");
    expect(html).toContain('content="HabiTrack"');
    expect(html).not.toMatch(/>Habits</);
  });
  it("install manifest name and short name", () => {
    const cfg = read("vite.config.ts");
    expect(cfg).toContain("name: 'HabiTrack'");
    expect(cfg).toContain("short_name: 'HabiTrack'");
  });
  it("sign-in heading, README title, notification titles", () => {
    expect(read("src/ui/AuthGate.tsx")).toContain(">HabiTrack</h1>");
    expect(read("README.md").startsWith("# HabiTrack")).toBe(true);
    expect(read("src/sw.ts")).toContain('?? "HabiTrack"');
    expect(read("supabase/functions/send-reminders/index.ts")).toContain('title: "HabiTrack"');
  });
});
