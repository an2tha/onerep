import { test, expect } from "bun:test";
import { OneRep, OneRepError, OneRepOAuth } from "./src/index";

test("routes encode IDs, separate query and body, and retain DELETE payloads", async () => {
  const requests: Request[] = [];
  const api = new OneRep({
    accessToken: "test",
    fetch: (async (url, init) => {
      requests.push(new Request(url, init));
      return Response.json({});
    }) as typeof fetch,
  });
  await api.call("update_recipe", { id: "a/b", name: "Soup" });
  await api.call("get_range", { start: "2026-11-01", end: "2026-11-09" });
  await api.call("unmark_rest_days", { dates: ["2026-11-01"] });
  expect(new URL(requests[0].url).pathname).toBe("/v1/recipes/a%2Fb");
  expect(await requests[0].json()).toEqual({ name: "Soup" });
  expect(requests[1].url).toEndWith("?start=2026-11-01&end=2026-11-09");
  expect(await requests[2].json()).toEqual({ dates: ["2026-11-01"] });
  expect(requests[2].headers.get("authorization")).toBe("Bearer test");
});

test("OAuth binds state and PKCE to the callback, preserves server errors", async () => {
  let sent = 0;
  const oauth = new OneRepOAuth({
    clientId: "test",
    redirectUri: "https://example.org/callback",
    fetch: (async () => {
      sent++;
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }) as typeof fetch,
  });
  const { url, transaction } = await oauth.authorize();
  const challenge = new URL(url).searchParams.get("code_challenge");
  expect(challenge).toBe(
    Buffer.from(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(transaction.verifier),
      ),
    ).toString("base64url"),
  );
  await expect(
    oauth.exchange(
      "https://example.org/callback?state=wrong&code=x",
      transaction,
    ),
  ).rejects.toBeInstanceOf(OneRepError);
  expect(sent).toBe(0);
  await expect(
    oauth.exchange(
      "https://example.org/callback?state=" + transaction.state + "&code=x",
      transaction,
    ),
  ).rejects.toMatchObject({ code: "invalid_grant" });
  expect(sent).toBe(1);
});

test("callback query parameters must match the registration", async () => {
  const oauth = new OneRepOAuth({
    clientId: "test",
    redirectUri: "https://example.org/callback?tenant=alice",
  });
  const { transaction } = await oauth.authorize();
  for (const query of ["tenant=bob", "tenant=alice&tenant=bob", ""]) {
    await expect(
      oauth.exchange(
        "https://example.org/callback?state=" +
          transaction.state +
          "&code=x&" +
          query,
        transaction,
      ),
    ).rejects.toMatchObject({ code: "invalid_callback" });
  }
});

test("Coach WebSocket keeps bounded history, propagates quota failures, and rejects overlapping turns", async () => {
  const { serveConversation } = await import("../../workers/coach-chat.js");
  const original = globalThis.WebSocket;
  const histories: unknown[] = [];
  const tokens: string[] = [];
  let release!: () => void;
  let hold = true;
  class Endpoint extends EventTarget {
    readyState = 1;
    peer!: Endpoint;
    send(data: string) {
      queueMicrotask(() =>
        this.peer.dispatchEvent(new MessageEvent("message", { data })),
      );
    }
    close() {
      if (this.readyState !== 1) return;
      this.readyState = this.peer.readyState = 3;
      this.dispatchEvent(new Event("close"));
      this.peer.dispatchEvent(new Event("close"));
    }
  }
  class TestSocket extends Endpoint {
    constructor(url: URL) {
      super();
      expect(url.toString()).toBe("ws://localhost/v1/coach/chat");
      const server = new Endpoint();
      this.peer = server;
      server.peer = this;
      serveConversation(
        server,
        "http://localhost",
        async (_url: URL, init: RequestInit) => {
          const body = JSON.parse(String(init.body));
          histories.push(body.history);
          tokens.push(new Headers(init.headers).get("Authorization")!);
          if (hold)
            await new Promise<void>((resolve) => {
              release = resolve;
              hold = false;
            });
          if (body.message === "limit")
            return Response.json(
              { error: { code: "rate_limited", message: "Hourly limit" } },
              { status: 429, headers: { "Retry-After": "14" } },
            );
          return Response.json({
            reply: "Reply to " + body.message,
            openui: "",
          });
        },
      );
      queueMicrotask(() => this.dispatchEvent(new Event("open")));
    }
  }
  globalThis.WebSocket = TestSocket as unknown as typeof WebSocket;
  try {
    const api = new OneRep({ accessToken: "sample" });
    const chat = await api.connectCoach("ws://localhost/v1/coach/chat");
    try {
      const first = chat.send("first turn");
      await expect(chat.send("overlap")).rejects.toMatchObject({
        code: "turn_in_progress",
      });
      release();
      expect(await first).toEqual({ reply: "Reply to first turn", openui: "" });
      await chat.send("second turn");
      expect(histories[1]).toEqual([
        { role: "user", content: "first turn" },
        { role: "assistant", content: "Reply to first turn" },
      ]);
      for (let i = 0; i < 5; i++) await chat.send("next " + i);
      await expect(chat.send("limit")).rejects.toMatchObject({
        status: 429,
        code: "rate_limited",
        retryAfter: "14",
      });
      expect(histories.at(-1)).toHaveLength(8);
      expect(new Set(tokens)).toEqual(new Set(["Bearer sample"]));
    } finally {
      chat.close();
    }
    await expect(chat.send("closed")).rejects.toMatchObject({
      code: "connection_closed",
    });
    await expect(
      api.connectCoach("ws://public.example/chat"),
    ).rejects.toThrow();
  } finally {
    globalThis.WebSocket = original;
  }
});
