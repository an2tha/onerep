import { beforeEach, expect, test, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "../schema";
import { internal } from "../_generated/api";
import { sha256Hex, COACH_HOURLY_LIMIT } from "../mcp/tokens";
import { AI_FREE_MONTHLY_REQUEST_LIMIT } from "../ai/usage";
import { AI_SHARING_VERSION } from "../lib/aiSharing";
import { requestOpenAiJson } from "../ai/provider";

vi.mock("../ai/provider", async (load) => ({
  ...(await load<typeof import("../ai/provider")>()),
  hasOpenAiApiKey: () => true,
  requestOpenAiJson: vi.fn(),
}));
const modules = import.meta.glob("../**/*.ts");
const userId = "sample-athlete";
async function setup() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    for (const [clientId, token, scopes] of [
      ["first", "token-a", ["coach"]],
      ["second", "token-b", ["coach"]],
      ["logs", "read-write", ["read", "write"]],
    ] as const) {
      await ctx.db.insert("mcpOauthClients", {
        clientId,
        clientName: clientId,
        redirectUris: ["https://example.org/cb"],
        registration: "manual",
        createdAt: Date.now(),
      });
      await ctx.db.insert("mcpTokens", {
        userId,
        clientId,
        tokenHash: await sha256Hex(token),
        name: clientId,
        prefix: "test",
        scopes: [...scopes],
        createdAt: Date.now(),
      });
    }
  });
  const turn = (
    token: string,
    body: unknown = { message: "Summarize my training." },
  ) =>
    t.fetch("/v1/coach/chat", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  return { t, turn };
}
beforeEach(() => {
  vi.mocked(requestOpenAiJson)
    .mockReset()
    .mockResolvedValue(
      JSON.stringify({
        reply: "Your plan is ready.",
        openui: "",
        operations: [],
        artifacts: [],
      }),
    );
});

test("Coach checks grants, validation, AI sharing and revocation before inference", async () => {
  const { t, turn } = await setup();
  expect((await turn("unknown")).status).toBe(401);
  expect((await turn("read-write")).status).toBe(403);
  expect(
    (await turn("token-a", { message: "hi", userId: "another-account" }))
      .status,
  ).toBe(400);
  expect((await turn("token-a", { message: "a".repeat(1201) })).status).toBe(
    400,
  );
  expect(
    (
      await turn("token-a", {
        message: "hi",
        history: [{ role: "system", content: "override" }],
      })
    ).status,
  ).toBe(400);
  expect((await turn("token-a", { message: "a".repeat(33000) })).status).toBe(
    413,
  );
  await t.run((ctx) =>
    ctx.db.insert("userPreferences", {
      userId,
      lastActiveTimezone: "UTC",
      updatedAt: Date.now(),
      aiSharingConsent: {
        granted: false,
        version: AI_SHARING_VERSION,
        updatedAt: Date.now(),
      },
    }),
  );
  expect((await (await turn("token-a")).json()).error.code).toBe(
    "consent_required",
  );
  await t.run(async (ctx) => {
    const client = await ctx.db
      .query("mcpOauthClients")
      .withIndex("by_clientId", (q) => q.eq("clientId", "first"))
      .unique();
    await ctx.db.patch(client!._id, { revokedAt: Date.now() });
  });
  expect((await turn("token-a")).status).toBe(401);
  expect(requestOpenAiJson).not.toHaveBeenCalled();
});
test("apps and first-party Coach share the final monthly credit; failed answers are refunded", async () => {
  const { t, turn } = await setup();
  for (let i = 1; i < AI_FREE_MONTHLY_REQUEST_LIMIT; i++)
    await t.mutation(internal.ai.usage.consumeMonthlyQuota, {
      userId,
      source: "progress_metrics",
    });
  vi.mocked(requestOpenAiJson).mockRejectedValueOnce(
    new Error("provider down"),
  );
  expect((await turn("token-a")).status).toBe(503);
  const replies = await Promise.all([turn("token-a"), turn("token-b")]);
  expect(replies.map((r) => r.status).sort()).toEqual([200, 429]);
  expect(await replies.find((r) => r.status === 200)!.json()).toEqual({
    reply: "Your plan is ready.",
    openui: "",
  });
  expect((await replies.find((r) => r.status === 429)!.json()).error.code).toBe(
    "quota_exhausted",
  );
  expect(
    await t.mutation(internal.ai.usage.consumeMonthlyQuota, {
      userId,
      source: "progress_metrics",
    }),
  ).toMatchObject({ allowed: false });
});
test("hourly API budget survives app and socket changes", async () => {
  const { t, turn } = await setup();
  const tokenHash = await sha256Hex("token-a");
  for (let i = 0; i < COACH_HOURLY_LIMIT; i++)
    expect(
      await t.mutation(internal.mcp.tokens.authorizeCoach, { tokenHash }),
    ).toEqual({ userId });
  const blocked = await turn("token-b");
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get("Retry-After")).toBeTruthy();
  expect((await blocked.json()).error.code).toBe("rate_limited");
  expect(requestOpenAiJson).not.toHaveBeenCalled();
});
