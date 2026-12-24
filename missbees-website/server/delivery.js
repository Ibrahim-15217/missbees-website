import { randomUUID } from "node:crypto";
import { deliveryArea } from "../src/data/delivery.js";
import menu from "../src/data/menu.js";
import { brandedEmail, emailMoney } from "./email-template.js";
import { getDatabase, phoneNumber, readOrder, RequestError, sendOrderEmail, text, uuid } from "./orders.js";

const menuById = new Map(menu.map((item) => [item.id, item]));

export async function deliveryAvailability(db) {
  const { rows: [settings] } = await db.query("SELECT paused, sold_out_ids FROM delivery_settings WHERE singleton");
  return { paused: settings.paused, soldOutIds: settings.sold_out_ids };
}

export async function updateDeliveryAvailability(db, { action, paused, id, soldOut }) {
  if (action === "set-paused" && typeof paused === "boolean") {
    await db.query("UPDATE delivery_settings SET paused = $1 WHERE singleton", [paused]);
  } else if (action === "set-sold-out" && menuById.has(id) && typeof soldOut === "boolean") {
    await db.query(
      `UPDATE delivery_settings SET sold_out_ids = CASE
         WHEN NOT $2 THEN array_remove(sold_out_ids, $1)
         WHEN $1 = ANY(sold_out_ids) THEN sold_out_ids
         ELSE array_append(sold_out_ids, $1) END WHERE singleton`,
      [id, soldOut],
    );
  } else {
    throw new RequestError(400, "Choose a valid delivery availability setting.");
  }
}

function deliveryConfig(env) {
  const demo = env.DELIVERY_MODE === "demo" && env.VERCEL_ENV !== "production";
  if (!demo && env.DELIVERY_MODE !== "live") return { enabled: false };

  const canOrder = Boolean(
    env.DATABASE_URL && env.RESEND_API_KEY && env.DELIVERY_FROM_EMAIL && env.DELIVERY_STAFF_EMAIL
  );
  return {
    enabled: demo || canOrder,
    demo,
    canOrder,
    areas: [deliveryArea],
  };
}

function customerDetails(input) {
  return {
    customerName: text(input, "customerName", "name", 2, 100),
    phone: phoneNumber(input),
    address: text(input, "address", "delivery address", 5, 250),
    notes: text(input, "notes", "delivery instructions", 0, 300),
  };
}

function matchesOrder(input, order) {
  return input.areaId === order.area.id
    && input.expectedTotal === order.total
    && Object.entries(customerDetails(input)).every(([field, value]) => value === order[field])
    && Array.isArray(input.items)
    && input.items.length === order.items.length
    && order.items.every(({ id, quantity }) =>
      input.items.some((item) => item?.id === id && item.quantity === quantity));
}

function priceOrder(input, config) {
  const area = config.areas.find(({ id }) => id === input.areaId);
  if (!area) throw new RequestError(400, "Reload the page to see the current Maiduguri delivery option.");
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
  return {
    ...customerDetails(input),
    items,
    area,
    subtotal,
    total: subtotal + area.fee,
    demo: config.demo,
    paymentMethod: "pay_in_person",
  };
}

export async function notifyDeliveryStaff(env, reference, order) {
  return sendOrderEmail(env, {
    from: env.DELIVERY_FROM_EMAIL,
    to: env.DELIVERY_STAFF_EMAIL,
    subject: `${order.demo ? "[TEST] " : ""}Missbees delivery order ${reference}`,
    ...brandedEmail({
      demo: order.demo,
      title: "New food delivery order",
      intro: "Review the order and confirm arrangements with the customer. Payment is due in person.",
      details: [
        ["Order reference", reference],
        ["Customer", order.customerName],
        ["Phone", order.phone],
        ["Area", order.area.name],
        ["Address", order.address],
        ["Instructions", order.notes || "None"],
        ["Dishes", order.items.map((item) => `${item.quantity} × ${item.name} at ${emailMoney(item.unitPrice)}`).join("\n")],
        ["Food subtotal", emailMoney(order.subtotal)],
        ["Delivery fee", emailMoney(order.area.fee)],
        ["Collect in person", emailMoney(order.total)],
      ],
    }),
    key: `delivery/${reference}`,
  });
}

export function createDeliveryHandler(env = process.env, database, sendEmail = notifyDeliveryStaff) {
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
      if (req.method === "GET") {
        const availability = config.canOrder ? await deliveryAvailability(database ?? getDatabase(env)) : {};
        return json(200, { ...config, ...availability });
      }
      if (!config.canOrder) return json(503, { error: "Delivery orders are currently unavailable." });

      const input = await readOrder(req);
      if (typeof input?.requestId !== "string" || !uuid.test(input.requestId)) {
        throw new RequestError(400, "The order request is invalid.");
      }
      const db = database ?? getDatabase(env);
      const lookup = `SELECT reference, order_details, staff_notified_at
                      FROM delivery_orders WHERE request_id = $1`;
      let { rows: [saved] } = await db.query(lookup, [input.requestId]);
      if (input.action === "recover") {
        if (!saved) return json(200, { found: false });
      } else {
        if (!saved) {
          const order = priceOrder(input, config);
          const { rows } = await db.query(
            `WITH settings AS (
               SELECT paused, sold_out_ids FROM delivery_settings WHERE singleton FOR SHARE
             )
             INSERT INTO delivery_orders (reference, request_id, order_details)
             SELECT $1, $2, $3::jsonb FROM settings WHERE NOT paused AND NOT (sold_out_ids && $4::int[])
             ON CONFLICT (request_id) DO NOTHING
             RETURNING reference, order_details, staff_notified_at`,
            [randomUUID(), input.requestId, JSON.stringify(order), order.items.map(({ id }) => id)],
          );
          [saved] = rows;
          if (!saved) ({ rows: [saved] } = await db.query(lookup, [input.requestId]));
          if (!saved) {
            const availability = await deliveryAvailability(db);
            return json(409, {
              error: availability.paused ? "Delivery is paused. Please try again later." : "Menu availability changed. Check your basket before trying again.",
              code: "DELIVERY_AVAILABILITY_CHANGED",
              availability,
            });
          }
        }
        if (!matchesOrder(input, saved.order_details)) {
          return json(409, {
            code: "ORDER_ALREADY_SAVED",
            error: "This checkout already has a saved order. Check the previous order before placing another.",
          });
        }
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
        items: saved.order_details.items,
        deliveryFee: saved.order_details.area.fee,
      });
    } catch (error) {
      if (error instanceof RequestError) return json(error.status, { error: error.message });
      console.error("Delivery API failed", error.code || error.name);
      return json(500, { error: "Delivery service is unavailable. Please try again." });
    }
  };
}
