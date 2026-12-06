// The socket owns only its bounded conversation history. Convex reauthorizes
// every turn and owns the athlete's quota, including concurrent connections.
export function serveConversation(socket, origin, sendRequest = fetch) {
  let history = [];
  let credential;
  let busy = false;
  let idle;
  const armIdle = () => {
    clearTimeout(idle);
    idle = setTimeout(() => socket.close(1000, "Idle conversation"), 120_000);
  };
  const send = (frame) => {
    if (socket.readyState === 1) socket.send(JSON.stringify(frame));
  };
  const error = (id, status, code, message, retryAfter = null) =>
    send({ type: "error", id, status, code, message, retryAfter });
  socket.addEventListener("close", () => {
    clearTimeout(idle);
    history = [];
    credential = undefined;
  });
  socket.addEventListener("message", async ({ data }) => {
    if (typeof data !== "string" || data.length > 8192) {
      socket.close(1009, "Invalid frame size");
      return;
    }
    let frame;
    try {
      frame = JSON.parse(data);
    } catch {
      socket.close(1007, "Expected JSON");
      return;
    }
    if (
      !frame ||
      frame.type !== "message" ||
      typeof frame.id !== "string" ||
      !/^[\w-]{1,64}$/.test(frame.id)
    ) {
      socket.close(1008, "Invalid message envelope");
      return;
    }
    const { id, message, accessToken } = frame;
    if (
      typeof accessToken !== "string" ||
      !accessToken ||
      accessToken.length > 512 ||
      /\s/.test(accessToken) ||
      (credential !== undefined && credential !== accessToken)
    ) {
      error(id, 401, "unauthorized", "Use one OAuth token per conversation.");
      socket.close(1008, "Unauthorized");
      return;
    }
    if (
      typeof message !== "string" ||
      message.trim().length < 2 ||
      message.length > 1200
    ) {
      error(
        id,
        400,
        "invalid_request",
        "Send a message of 2 to 1200 characters.",
      );
      return;
    }
    if (busy) {
      error(id, 409, "turn_in_progress", "Wait for the current reply.");
      return;
    }
    busy = true;
    credential = accessToken;
    clearTimeout(idle);
    try {
      const response = await sendRequest(new URL("/v1/coach/chat", origin), {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message, history }),
        signal: AbortSignal.timeout(180_000),
      });
      if (response.status >= 300 && response.status < 400) throw new Error("Unexpected upstream redirect");
      const result = await response.json();
      if (!response.ok) {
        error(
          id,
          response.status,
          result.error?.code ?? "coach_unavailable",
          result.error?.message ?? "Coach is unavailable.",
          response.headers.get("Retry-After"),
        );
        if (response.status === 401 || response.status === 403)
          socket.close(1008, "Access denied");
        return;
      }
      if (typeof result.reply !== "string" || typeof result.openui !== "string")
        throw new Error("Invalid upstream result");
      history = [
        ...history,
        { role: "user", content: message.slice(0, 700) },
        { role: "assistant", content: result.reply.slice(0, 700) },
      ].slice(-8);
      send({ type: "reply", id, reply: result.reply, openui: result.openui });
    } catch {
      error(id, 503, "coach_unavailable", "The reply could not be delivered.");
    } finally {
      busy = false;
      if (socket.readyState === 1) armIdle();
    }
  });
  armIdle();
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/coach/chat")
      return new Response("Not found", { status: 404 });
    if (
      request.method !== "GET" ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket"
    )
      return new Response("Use a WebSocket connection.", {
        status: 426,
        headers: { Upgrade: "websocket" },
      });
    if (url.search)
      return new Response("Send credentials in the message frame.", {
        status: 400,
      });
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    serveConversation(server, env.COACH_HTTP_ORIGIN);
    return new Response(null, { status: 101, webSocket: client });
  },
};
