import { httpAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { COACH_MAX_MESSAGE_CHARS } from "../../packages/models/src/coach";
import { sha256Hex } from "../mcp/tokens";
import {
  bearerKey,
  fail,
  headers,
  json,
  retryAfterSeconds,
  unauthorized,
} from "./rest";

type Message = { role: "user" | "assistant"; content: string };
function isMessage(value: unknown): value is Message {
  if (!value || typeof value !== "object") return false;
  return (
    "role" in value &&
    (value.role === "user" || value.role === "assistant") &&
    "content" in value &&
    typeof value.content === "string" &&
    value.content.length > 0 &&
    value.content.length <= 700
  );
}

const maxBytes = 32 * 1024;
async function readTurn(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0,
    text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      throw new RangeError();
    }
    text += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(text + decoder.decode());
  if (
    !input ||
    typeof input !== "object" ||
    Object.keys(input).some((k) => k !== "message" && k !== "history")
  )
    return null;
  const history: unknown = input.history === undefined ? [] : input.history;
  if (
    typeof input.message !== "string" ||
    input.message.trim().length < 2 ||
    input.message.length > COACH_MAX_MESSAGE_CHARS ||
    !Array.isArray(history) ||
    history.length > 8 ||
    !history.every(isMessage)
  )
    return null;
  return {
    message: input.message.trim() as string,
    history: history.map(({ role, content }) => ({ role, content })),
  };
}

export const coachChat = httpAction(async (ctx, request) => {
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: headers() });
  const token = bearerKey(request);
  if (!token || token.length > 512)
    return unauthorized("Provide an OAuth access token.");
  const auth = await ctx.runMutation(internal.mcp.tokens.authorizeCoach, {
    tokenHash: await sha256Hex(token),
  });
  if ("error" in auth) {
    if (auth.error === "unauthorized") return unauthorized("The access token is invalid, expired or revoked.");
    if (auth.error === "insufficient_scope") return fail(403,auth.error,"Authorize this application with the coach scope.");
    return fail(429,auth.error,"The hourly Coach API limit was reached.",{"Retry-After":String(retryAfterSeconds())});
  }
  if (
    (request.headers.get("Content-Type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase() !== "application/json"
  )
    return fail(415, "unsupported_media_type", "Send application/json.");
  let turn;
  try {
    turn = await readTurn(request);
  } catch (error) {
    if (error instanceof RangeError)
      return fail(413, "payload_too_large", "Maximum request size is 32 KiB.");
  }
  if (!turn)
    return fail(
      400,
      "invalid_request",
      `Send a message of 2 to ${COACH_MAX_MESSAGE_CHARS} characters and up to 8 history entries of up to 700 characters each.`,
    );
  try {
    const result = await ctx.runAction(
      internal.ai.metricGeneration.externalCoachTurn,
      { userId: auth.userId, ...turn },
    );
    if ("code" in result) {
      if (result.code === "consent_required")
        return fail(
          403,
          result.code,
          "Enable AI data sharing in OneRep settings.",
        );
      if (result.code === "quota_exhausted")
        return fail(
          429,
          result.code,
          "The account’s monthly AI allowance has been used.",
        );
      return fail(
        503,
        result.code,
        "Coach could not complete the reply. Please try again later.",
      );
    }
    return json({ reply: result.reply, openui: result.openui });
  } catch {
    return fail(503, "coach_unavailable", "Coach is temporarily unavailable.");
  }
});
