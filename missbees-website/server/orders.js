import pg from "pg";

export function calendarDateIsValid(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let pool;

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function getDatabase(env) {
  return (pool ??= new pg.Pool({
    connectionString: env.DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 5000,
  }));
}

export async function readOrderBody(req, maxBytes = 16 * 1024) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")) {
    throw new RequestError(415, "Send the order as JSON.");
  }
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new RequestError(413, "The order is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readOrder(req, maxBytes) {
  const raw = await readOrderBody(req, maxBytes);
  try {
    const body = JSON.parse(raw.toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new RequestError(400, "The order could not be read.");
  }
}

export function text(input, field, label, min, max) {
  const value = typeof input[field] === "string" ? input[field].trim() : "";
  if (value.length < min || value.length > max) {
    throw new RequestError(400, `Please check the ${label}.`);
  }
  return value;
}

export function phoneNumber(input) {
  const phone = text(input, "phone", "phone number", 7, 30);
  if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) {
    throw new RequestError(400, "Enter a phone number we can call.");
  }
  return phone;
}

export async function sendOrderEmail(env, { from, to, subject, message, html, replyTo, key }) {
  const sender = from.includes("<") ? from : `Missbees <${from}>`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ from: sender, to: [to], subject, text: message, html, reply_to: replyTo }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}

export function orderEndpoint(handler, methods = ["GET", "POST"]) {
  return async (req, res) => {
    const json = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    };
    try {
      if (!methods.includes(req.method)) {
        res.setHeader("Allow", methods.join(", "));
        return json(405, { error: "Method not allowed." });
      }
      return json(200, await handler(req));
    } catch (error) {
      if (error instanceof RequestError) return json(error.status, { error: error.message });
      console.error("Order API failed", error.code || error.name);
      return json(500, { error: "The order service is unavailable. Please try again." });
    }
  };
}
