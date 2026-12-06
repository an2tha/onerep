import { OneRepError } from "./error.js";

export type CoachReply = { reply: string; openui: string };
export interface CoachConnection {
  send(message: string): Promise<CoachReply>;
  close(): void;
}

export async function openCoach(
  token: string,
  endpoint: string,
): Promise<CoachConnection> {
  const url = new URL(endpoint);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "wss:" &&
      !(
        url.protocol === "ws:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  ) {
    throw new Error(
      "Use a secure WebSocket endpoint or loopback ws:// without credentials or query parameters.",
    );
  }
  const socket = new WebSocket(url);
  let pending:
    | {
        id: string;
        resolve: (reply: CoachReply) => void;
        reject: (error: Error) => void;
        timer: ReturnType<typeof setTimeout>;
      }
    | undefined;
  function rejectTurn(error: Error) {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.reject(error);
    pending = undefined;
  }
  socket.addEventListener("close", () =>
    rejectTurn(
      new OneRepError(0, "connection_closed", "The Coach connection closed."),
    ),
  );
  socket.addEventListener("message", ({ data }) => {
    try {
      const frame = JSON.parse(data);
      if (!pending || frame.id !== pending.id) return;
      if (frame.type === "error") {
        rejectTurn(
          new OneRepError(
            frame.status,
            frame.code,
            frame.message,
            frame.retryAfter ?? null,
          ),
        );
      } else if (
        frame.type === "reply" &&
        typeof frame.reply === "string" &&
        typeof frame.openui === "string"
      ) {
        clearTimeout(pending.timer);
        pending.resolve({ reply: frame.reply, openui: frame.openui });
        pending = undefined;
      } else throw new Error("Invalid Coach reply");
    } catch {
      rejectTurn(
        new OneRepError(0, "invalid_response", "Invalid Coach frame."),
      );
      socket.close();
    }
  });
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      failed();
      socket.close();
    }, 15000);
    function finish() {
      clearTimeout(timeout);
      socket.removeEventListener("open", opened);
      socket.removeEventListener("error", failed);
      socket.removeEventListener("close", failed);
    }
    function opened() {
      finish();
      resolve();
    }
    function failed() {
      finish();
      reject(
        new OneRepError(
          0,
          "connection_failed",
          "Could not open the Coach WebSocket.",
        ),
      );
    }
    socket.addEventListener("open", opened);
    socket.addEventListener("close", failed);
    socket.addEventListener("error", failed);
  });
  let sequence = 0;
  return {
    async send(message) {
      if (socket.readyState !== 1)
        throw new OneRepError(
          0,
          "connection_closed",
          "The Coach connection is closed.",
        );
      if (pending)
        throw new OneRepError(
          409,
          "turn_in_progress",
          "Wait for the current reply.",
        );
      if (
        typeof message !== "string" ||
        message.trim().length < 2 ||
        message.length > 1200
      )
        throw new OneRepError(
          400,
          "invalid_request",
          "Send a message of 2 to 1200 characters.",
        );
      return new Promise<CoachReply>((resolve, reject) => {
        const id = String(++sequence);
        const timer = setTimeout(() => {
          rejectTurn(
            new OneRepError(0, "timeout", "Timed out waiting for Coach."),
          );
          socket.close();
        }, 185000);
        pending = { id, resolve, reject, timer };
        try {
          socket.send(
            JSON.stringify({
              type: "message",
              id,
              accessToken: token,
              message,
            }),
          );
        } catch {
          rejectTurn(
            new OneRepError(
              0,
              "connection_closed",
              "Could not send the message.",
            ),
          );
          socket.close();
        }
      });
    },
    close() {
      rejectTurn(
        new OneRepError(
          0,
          "connection_closed",
          "The Coach connection was closed.",
        ),
      );
      socket.close();
    },
  };
}
