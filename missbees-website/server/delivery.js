import { randomUUID } from "node:crypto";
import pg from "pg";
import menu from "../src/data/menu.js";

const sampleAreas = [
  { id: "demo-central", name: "Sample area: Central Maiduguri", fee: 1000 },
  { id: "demo-east", name: "Sample area: East Maiduguri", fee: 1500 },
];
const menuById = new Map(menu.map((item) => [item.id, item]));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxBodyBytes = 16384;
let pool;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function deliveryConfig(env) {
  const demo = env.DELIVERY_MODE === "demo" && env.VERCEL_ENV !== "production";
  if (!demo && env.DELIVERY_MODE !== "live") return { enabled: false };

  const areas = demo ? sampleAreas : JSON.parse(env.DELIVERY_AREAS_JSON || "[]");
  if (!Array.isArray(areas) || !areas.length || areas.some((area) =>
    typeof area?.id !== "string" || !/^[a-z0-9-]{1,50}$/.test(area.id) ||
    typeof area.name !== "string" || !area.name.trim() || area.name.length > 100 ||
    !Number.isSafeInteger(area.fee) || area.fee < 0 || area.fee > 1_000_000
  ) || new Set(areas.map((area) => area.id)).size !== areas.length) {
    throw new Error("Invalid delivery area configuration");
  }

  const canOrder = Boolean(
    env.DATABASE_URL && env.RESEND_API_KEY && env.DELIVERY_FROM_EMAIL && env.DELIVERY_STAFF_EMAIL
  );
  return {
    enabled: demo || canOrder,
    demo,
    canOrder,
    areas: areas.map(({ id, name, fee }) => ({ id, name, fee })),
  };
}

async function readOrder(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")) {
    throw new RequestError(415, "Send the order as JSON.");
  }
  let bytes = 0;
  const chunks = [];
  // Read the stream directly so Vite and Vercel use the same request validation.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBodyBytes) throw new RequestError(413, "The order is too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "The order could not be read.");
  }
}

function text(input, field, label, min, max) {
  const value = typeof input[field] === "string" ? input[field].trim() : "";
  if (value.length < min || value.length > max) {
    throw new RequestError(400, `Please check the ${label}.`);
  }
  return value;
}

function priceOrder(input, config) {
  const area = config.areas.find(({ id }) => id === input.areaId);
  if (!area) throw new RequestError(400, "Choose an available Maiduguri delivery area.");
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > menu.length) {
    throw new RequestError(400, "Choose at least one dish from the menu.");
  }

  const seen = new Set();
  const items = input.items.map((selection) => {
    const { id, quantity } = selection ?? {};
    const item = menuById.get(id);
    if (!item || seen.has(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new RequestError(400, "Choose between 1 and 20 portions per dish.");
    }
    seen.add(id);
    return { id, name: item.name, unitPrice: item.price, quantity };
  });
  const subtotal = items.reduce((total, item) => total + item.unitPrice * item.quantity, 0);
  if (input.expectedTotal !== subtotal + area.fee) {
    throw new RequestError(409, "The order price changed. Reload the page to see current prices.");
  }
  const phone = text(input, "phone", "phone number", 7, 30);
  if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) {
    throw new RequestError(400, "Enter a phone number the rider can call.");
  }

  return {
    customerName: text(input, "customerName", "name", 2, 100),
    phone,
    address: text(input, "address", "delivery address", 5, 250),
    notes: text(input, "notes", "delivery instructions", 0, 300),
    items,
    area,
    subtotal,
    total: subtotal + area.fee,
    demo: config.demo,
    paymentMethod: "pay_in_person",
  };
}

async function notifyStaff(env, reference, order) {
  const lines = [
    `Order reference: ${reference}`,
    `Customer: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `Area: ${order.area.name}`,
    `Address: ${order.address}`,
    `Instructions: ${order.notes || "None"}`,
    "",
    ...order.items.map((item) => `${item.quantity} × ${item.name} at ₦${item.unitPrice}`),
    "",
    `Food subtotal: ₦${order.subtotal}`,
    `Delivery: ₦${order.area.fee}`,
    `Collect in person: ₦${order.total}`,
  ];
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `delivery/${reference}`,
    },
    body: JSON.stringify({
      from: env.DELIVERY_FROM_EMAIL,
      to: [env.DELIVERY_STAFF_EMAIL],
      subject: `${order.demo ? "[TEST] " : ""}Missbees delivery order ${reference}`,
      text: lines.join("\n"),
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}

export function createDeliveryHandler(env = process.env, database, sendEmail = notifyStaff) {
  return async (req, res) => {
    const json = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    };

    try {
      if (req.method !== "GET" && req.method !== "POST") {
        res.setHeader("Allow", "GET, POST");
        return json(405, { error: "Method not allowed." });
      }
      const config = deliveryConfig(env);
      if (req.method === "GET") return json(200, config);
      if (!config.canOrder) return json(503, { error: "Delivery orders are currently unavailable." });

      const input = await readOrder(req);
      if (typeof input?.requestId !== "string" || !uuid.test(input.requestId)) {
        throw new RequestError(400, "The order request is invalid.");
      }
      const db = database ?? (pool ??= new pg.Pool({
        connectionString: env.DATABASE_URL,
        max: 3,
        connectionTimeoutMillis: 5000,
      }));
      const lookup = `SELECT reference, order_details, staff_notified_at
                      FROM delivery_orders WHERE request_id = $1`;
      let { rows: [saved] } = await db.query(lookup, [input.requestId]);
      if (!saved) {
        const order = priceOrder(input, config);
        const { rows } = await db.query(
          `INSERT INTO delivery_orders (reference, request_id, order_details)
           VALUES ($1, $2, $3)
           ON CONFLICT (request_id) DO NOTHING
           RETURNING reference, order_details, staff_notified_at`,
          [randomUUID(), input.requestId, JSON.stringify(order)],
        );
        [saved] = rows;
        if (!saved) ({ rows: [saved] } = await db.query(lookup, [input.requestId]));
      }

      let notified = Boolean(saved.staff_notified_at);
      if (!notified) {
        try {
          await sendEmail(env, saved.reference, saved.order_details);
          await db.query(
            "UPDATE delivery_orders SET staff_notified_at = now() WHERE reference = $1",
            [saved.reference],
          );
          notified = true;
        } catch {
          console.error(`Staff email pending for delivery order ${saved.reference}`);
        }
      }
      return json(200, {
        reference: saved.reference,
        total: saved.order_details.total,
        demo: saved.order_details.demo,
        notified,
      });
    } catch (error) {
      if (error instanceof RequestError) return json(error.status, { error: error.message });
      console.error("Delivery API failed", error.code || error.name);
      return json(500, { error: "Delivery service is unavailable. Please try again." });
    }
  };
}
