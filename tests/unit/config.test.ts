import { describe, expect, it } from "vitest";
import { brand } from "@/config/brand";
import { AI_TASKS, getAiTaskConfig } from "@/config/ai";
import { parseServerEnv } from "@/lib/env";

describe("brand", () => {
  it("uses the placeholder product name, not the parent company", () => {
    expect(brand.name).toBe("GBP Pro");
    expect(brand.name.toLowerCase()).not.toContain("sarvatra");
  });
});

describe("AI model per task", () => {
  it("defaults to the approved split: Sonnet for posts/replies, Opus for the audit", () => {
    expect(getAiTaskConfig("posts", {}).model).toBe("claude-sonnet-5-5");
    expect(getAiTaskConfig("reviewReplies", {}).model).toBe("claude-sonnet-5-5");
    expect(getAiTaskConfig("audit", {}).model).toBe("claude-opus-5-5");
    expect(getAiTaskConfig("reportSummary", {}).model).toBe("claude-sonnet-5-5");
  });

  it("can be overridden per task by env var without touching other tasks", () => {
    const env = { AI_MODEL_POSTS: "claude-opus-5-5" };
    expect(getAiTaskConfig("posts", env).model).toBe("claude-opus-5-5");
    expect(getAiTaskConfig("reviewReplies", env).model).toBe("claude-sonnet-5-5");
  });

  it("rejects unknown model names loudly", () => {
    expect(() => getAiTaskConfig("audit", { AI_MODEL_AUDIT: "gpt-whatever" })).toThrow(
      /not an allowed model/,
    );
  });

  it("has a config for every task", () => {
    for (const task of AI_TASKS) expect(getAiTaskConfig(task, {}).maxTokens).toBeGreaterThan(0);
  });
});

describe("server env", () => {
  it("defaults both providers to mock so nothing real is called by accident", () => {
    const env = parseServerEnv({});
    expect(env.GBP_PROVIDER).toBe("mock");
    expect(env.MESSAGING_PROVIDER).toBe("mock");
  });

  it("treats blank values (KEY= in .env files) as not set", () => {
    const env = parseServerEnv({ ANTHROPIC_API_KEY: "", GBP_PROVIDER: "  " });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.GBP_PROVIDER).toBe("mock");
  });

  it("rejects an invalid provider value", () => {
    expect(() => parseServerEnv({ GBP_PROVIDER: "scraper" })).toThrow(/GBP_PROVIDER/);
  });

  it("never builds public links on localhost when running on Vercel", () => {
    const prod = { VERCEL: "1", VERCEL_ENV: "production", VERCEL_URL: "gbppro-abc123.vercel.app" };
    // Missing APP_URL: the project's production domain, not the one-off deployment.
    expect(
      parseServerEnv({ ...prod, VERCEL_PROJECT_PRODUCTION_URL: "gbppro-pi.vercel.app" }).APP_URL,
    ).toBe("https://gbppro-pi.vercel.app");
    // Left at the local default by mistake: same.
    expect(
      parseServerEnv({
        ...prod,
        VERCEL_PROJECT_PRODUCTION_URL: "gbppro-pi.vercel.app",
        APP_URL: "http://localhost:3000",
      }).APP_URL,
    ).toBe("https://gbppro-pi.vercel.app");
    // A real APP_URL always wins.
    expect(parseServerEnv({ ...prod, APP_URL: "https://reviews.example.in" }).APP_URL).toBe(
      "https://reviews.example.in",
    );
    // A preview links to itself.
    expect(parseServerEnv({ ...prod, VERCEL_ENV: "preview" }).APP_URL).toBe(
      "https://gbppro-abc123.vercel.app",
    );
    // Off Vercel (this computer) nothing changes.
    expect(parseServerEnv({}).APP_URL).toBe("http://localhost:3000");
  });
});
