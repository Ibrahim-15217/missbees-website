import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import menu from "../src/data/menu.js";
import { eventTypes, quoteItemDescriptionLimit, selectionGroups, states } from "../src/data/catering.js";
import { deliveryAvailability, notifyDeliveryStaff, updateDeliveryAvailability } from "./delivery.js";
import { monnifyEnabled } from "./monnify.js";
import { brandedEmail, emailMoney } from "./email-template.js";
import { calendarDateIsValid, getDatabase, orderEndpoint, phoneNumber, readOrder, RequestError, sendOrderEmail, text, uuid } from "./orders.js";

function cateringConfig(env) {
  const demo = env.CATERING_MODE === "demo" && env.VERCEL_ENV !== "production";
  const from = env.CATERING_FROM_EMAIL || env.DELIVERY_FROM_EMAIL;
  const inbox = env.CATERING_STAFF_EMAIL || env.DELIVERY_STAFF_EMAIL;
  const senderAddress = env.CATERING_FROM_EMAIL?.match(/<([^<>]+)>\s*$/)?.[1] || env.CATERING_FROM_EMAIL || "";
  const senderDomain = senderAddress.trim().toLowerCase().split("@")[1];
  const demoRecipients = demo && senderDomain && !/(^|\.)resend\.dev$/.test(senderDomain)
    ? (env.CATERING_DEMO_RECIPIENTS || "").split(",").map((email) => email.trim()).filter(Boolean)
    : [];
  const site = URL.canParse(env.ORDER_SITE_URL) ? new URL(env.ORDER_SITE_URL) : null;
  const validSite = site?.protocol === "https:" ||
    (demo && site?.protocol === "http:" && ["localhost", "127.0.0.1"].includes(site.hostname));
  const enabled = Boolean(
    (demo || env.CATERING_MODE === "live") && env.DATABASE_URL && from && inbox &&
    env.RESEND_API_KEY && validSite && env.STAFF_ACCESS_KEY?.length >= 24
  );
  return { demo, enabled, from, inbox, site, demoRecipients };
}

function matchSecret(left, right) {
  const digest = (secret) => createHash("sha256").update(secret).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function staffAuth(req, env) {
  if (!env.DATABASE_URL || !(env.STAFF_ACCESS_KEY?.length >= 24)) {
    throw new RequestError(503, "Staff access has not been configured.");
  }
  const authorization = req.headers.authorization || "";
  if (!matchSecret(authorization, `Bearer ${env.STAFF_ACCESS_KEY}`)) {
    throw new RequestError(401, "Enter the staff access key.");
  }
}

function requestDetails(input, demo) {
  const { kind, eventDate, eventTime, state, eventType, guests } = input;
  if (kind !== "standard" && kind !== "custom") throw new RequestError(400, "Choose a catering request type.");
  if (!calendarDateIsValid(eventDate) || typeof eventTime !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(eventTime) || Date.parse(`${eventDate}T${eventTime}:00+01:00`) <= Date.now()) {
    throw new RequestError(400, "Enter an event date and time in the future (Nigeria time).");
  }
  if (!states.includes(state) || !eventTypes.includes(eventType) ||
      !Number.isInteger(guests) || guests < 1 || guests > 100000) {
    throw new RequestError(400, "Check the event type, state and guest count.");
  }
  const email = text(input, "email", "email address", 5, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError(400, "Enter a valid email address.");

  const selections = {};
  if (kind === "standard") {
    for (const { name, label, categories } of selectionGroups) {
      const ids = input.selections?.[name];
      const options = menu.filter((item) => categories.includes(item.category));
      if (!Array.isArray(ids) || ids.length > options.length || (name === "food" && !ids.length) ||
          new Set(ids).size !== ids.length || ids.some((id) => !options.some((option) => option.id === id))) {
        throw new RequestError(400, `Check your ${label.toLowerCase()} choices.`);
      }
      selections[name] = options.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
    }
  }

  return {
    kind, eventDate, eventTime, state, eventType, guests, email, selections, demo,
    customerName: text(input, "customerName", "name", 2, 100),
    phone: phoneNumber(input),
    city: text(input, "city", "city or town", 2, 100),
    venue: text(input, "venue", "venue address", 5, 250),
    notes: text(input, "notes", kind === "custom" ? "custom request" : "notes", kind === "custom" ? 10 : 0, 1600),
  };
}

function signReview(reference, expires, env) {
  const data = `${reference}.${expires}`;
  const signature = createHmac("sha256", env.STAFF_ACCESS_KEY).update(`catering-review:${data}`).digest("base64url");
  return `${data}.${signature}`;
}

function reviewReference(token, env) {
  const [reference, expires] = token.split(".");
  if (!uuid.test(reference) || !/^\d{13}$/.test(expires || "") || Number(expires) <= Date.now() ||
      !matchSecret(token, signReview(reference, expires, env))) {
    throw new RequestError(400, "This review link is invalid or expired. Open the staff dashboard to find the request.");
  }
  return reference;
}

function quoteItems(lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 25) {
    throw new RequestError(400, "Enter between 1 and 25 quote items.");
  }
  const items = lines.map((line) => {
    const label = text(line ?? {}, "label", "quote item description", 2, quoteItemDescriptionLimit);
    const amountKobo = line.amountKobo;
    if (!Number.isSafeInteger(amountKobo) || amountKobo < 1 || amountKobo > 100_000_000_000) {
      throw new RequestError(400, "Each quote item needs a valid amount.");
    }
    return { label, amountKobo };
  });
  return { items, totalKobo: items.reduce((total, item) => total + item.amountKobo, 0) };
}

function customerQuoteUrl(token, site) {
  return new URL(`/pay#quote=${token}`, site).href;
}

async function cateringEmails(order, mode, db, env, sendEmail) {
  const { reference, order_details: details } = order;
  const { from, inbox, site, demoRecipients } = cateringConfig(env);
  const allowedAddress = demoRecipients.find((email) => email.toLowerCase() === details.email.toLowerCase());
  const customerEmail = details.demo ? allowedAddress || inbox : details.email;
  const prefix = details.demo ? "[TEST] " : "";
  const bookingDetails = [
    ["Request reference", reference],
    ["Event", `${details.eventType} · ${details.eventDate} at ${details.eventTime} WAT`],
    ["Venue", `${details.venue}, ${details.city}, ${details.state}`],
  ];

  async function deliver({ sent, to, subject, content, key, record }) {
    if (sent) return true;
    try {
      await sendEmail(env, { from, to, subject: prefix + subject, ...brandedEmail({ demo: details.demo, ...content }), key: `catering/${reference}/${key}` });
      await db.query(record, [reference]);
      return true;
    } catch {
      console.error(`Catering email pending: ${reference}/${key}`);
      return false;
    }
  }

  if (mode === "decision") {
    const approved = order.status === "approved";
    return deliver({
      sent: order.decision_notified_at,
      to: customerEmail,
      subject: `Your Missbees catering request was ${order.status}`,
      content: approved ? {
        title: "Your catering quote is ready",
        intro: "Our team has reviewed your request. Open your private link to see the itemized quote and available payment options.",
        details: [...bookingDetails, ["Quote total", emailMoney(order.quote.totalKobo / 100)]],
        notes: ["An approved quote does not reserve the date. Contact Missbees to confirm the next step."],
        action: { label: "View Your Catering Quote", url: customerQuoteUrl(order.quote_token, site) },
      } : {
        title: "Update on your catering request",
        intro: "We can’t take on this request. Thank you for considering Missbees.",
        details: bookingDetails,
        notes: order.rejection_reason ? [order.rejection_reason] : [],
      },
      key: order.status,
      record: "UPDATE catering_orders SET decision_notified_at = now() WHERE reference = $1",
    });
  }

  const expires = new Date(order.created_at).getTime() + 7 * 86400000;
  const review = signReview(reference, expires, env);
  const dashboard = new URL(`/staff#review=${review}`, site);
  const [staffNotified, acknowledged] = await Promise.all([
    deliver({
      sent: order.staff_notified_at,
      to: inbox,
      subject: `New ${details.kind} catering request ${reference}`,
      content: {
        title: `New ${details.kind} catering request`,
        intro: "Sign in to the staff dashboard to review the request, check availability and prepare a quote.",
        details: [
          ...bookingDetails,
          ["Customer", details.customerName],
          ["Phone", details.phone],
          ["Email", details.email],
          ["Guests", details.guests],
        ],
        action: { label: "Review Catering Request", url: dashboard },
      },
      key: "staff",
      record: "UPDATE catering_orders SET staff_notified_at = now() WHERE reference = $1",
    }),
    deliver({
      sent: order.acknowledged_at,
      to: customerEmail,
      subject: "Missbees received your catering request",
      content: {
        title: "We received your catering request",
        intro: details.kind === "custom"
          ? "Our team will review your request and contact you by phone or WhatsApp. Your event is not booked yet."
          : "Our team will check availability and get back to you. Your event is not booked yet.",
        details: bookingDetails,
      },
      key: "acknowledgement",
      record: "UPDATE catering_orders SET acknowledged_at = now() WHERE reference = $1",
    }),
  ]);
  return { staffNotified, acknowledged };
}

export function createCateringHandler(env = process.env, database, sendEmail = sendOrderEmail) {
  return orderEndpoint(async (req) => {
    const config = cateringConfig(env);
    const token = req.headers["x-catering-quote"];
    if (req.method === "GET" && !token) return { enabled: config.enabled, demo: config.demo };
    if (!config.enabled) throw new RequestError(503, "Catering requests are currently unavailable.");
    const db = database ?? getDatabase(env);

    if (req.method === "GET") {
      if (typeof token !== "string" || !uuid.test(token)) throw new RequestError(404, "This quote could not be found.");
      const { rows: [order] } = await db.query(
        `SELECT c.reference, c.quote, c.order_details,
                COALESCE((SELECT SUM(amount_kobo) FROM catering_payments WHERE order_reference = c.reference), 0) AS paid
         FROM catering_orders c WHERE c.quote_token = $1 AND c.status = 'approved'`,
        [token],
      );
      if (!order) throw new RequestError(404, "This quote could not be found.");
      return {
        reference: order.reference,
        eventDate: order.order_details.eventDate,
        eventTime: order.order_details.eventTime,
        quote: order.quote,
        paidKobo: Number(order.paid),
        demo: order.order_details.demo === true,
        paymentsAvailable: order.order_details.demo === true && monnifyEnabled(env),
      };
    }

    const input = await readOrder(req);
    if (typeof input.requestId !== "string" || !uuid.test(input.requestId)) {
      throw new RequestError(400, "The request reference is invalid.");
    }
    const lookup = "SELECT * FROM catering_orders WHERE request_id = $1";
    let { rows: [saved] } = await db.query(lookup, [input.requestId]);
    if (!saved) {
      const details = requestDetails(input, config.demo);
      const { rows } = await db.query(
        `INSERT INTO catering_orders (reference, request_id, event_date, order_details)
         VALUES ($1, $2, $3, $4) ON CONFLICT (request_id) DO NOTHING RETURNING *`,
        [randomUUID(), input.requestId, details.eventDate, JSON.stringify(details)],
      );
      [saved] = rows;
      if (!saved) ({ rows: [saved] } = await db.query(lookup, [input.requestId]));
    }
    const emails = await cateringEmails(saved, "request", db, env, sendEmail);
    return { reference: saved.reference, demo: saved.order_details.demo, ...emails };
  });
}

const cateringColumns = `c.reference, c.created_at, c.order_details, c.status, c.quote, c.rejection_reason,
  c.staff_notified_at, c.acknowledged_at, c.decision_notified_at,
  COALESCE((SELECT SUM(amount_kobo) FROM catering_payments WHERE order_reference = c.reference), 0) AS paid_kobo,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'reference', provider_reference, 'amountKobo', amount_kobo, 'verifiedAt', verified_at
  ) ORDER BY verified_at DESC, provider_reference)
  FROM catering_payments WHERE order_reference = c.reference), '[]'::jsonb) AS payment_history`;
const pageSize = 20;
const cateringStatuses = ["", "pending", "approved", "rejected", "email-pending"];
const deliveryStatuses = ["", "active", "received", "accepted", "dispatched", "ready", "picked_up", "unpaid", "collected", "declined", "cancelled", "email-pending"];
const activeDeliveryStatuses = ["received", "accepted", "dispatched", "ready"];
const cateringEmailPending = `(staff_notified_at IS NULL OR acknowledged_at IS NULL
  OR (status <> 'pending' AND decision_notified_at IS NULL))`;
const deliveryEmailPending = "(staff_notified_at IS NULL AND delivery_status NOT IN ('declined', 'cancelled'))";
const deliveryTransitions = {
  accept: [["received"], "accepted"],
  decline: [["received"], "declined"],
  dispatch: [["accepted"], "dispatched", "delivery"],
  deliver: [["dispatched"], "delivered", "delivery"],
  ready: [["accepted"], "ready", "pickup"],
  pickup: [["ready"], "picked_up", "pickup"],
  cancel: [["accepted", "dispatched", "ready"], "cancelled"],
};

async function staffOrders(db, params, reviewedOrder) {
  const date = params.get("date") || null;
  const search = (params.get("search") || "").trim().toLowerCase();
  const cateringStatus = params.get("cateringStatus") || "";
  const deliveryStatus = params.get("deliveryStatus") || "";
  const fulfillment = params.get("fulfillment") || "";
  const cateringPage = Number(params.get("cateringPage") || 1);
  const deliveryPage = Number(params.get("deliveryPage") || 1);
  if (date && !calendarDateIsValid(date)) throw new RequestError(400, "Choose a valid schedule date.");
  if (search.length > 100 || !cateringStatuses.includes(cateringStatus) || !deliveryStatuses.includes(deliveryStatus) ||
      !["", "delivery", "pickup"].includes(fulfillment) ||
      [cateringPage, deliveryPage].some((page) => !Number.isInteger(page) || page < 1 || page > 10000)) {
    throw new RequestError(400, "Check your order filters and try again.");
  }
  const phone = /^[+\d ()-]+$/.test(search) ? search.replace(/\D/g, "") : "";
  const [catering, delivery, totals, availability] = await Promise.all([
    db.query(
      `SELECT ${cateringColumns}, COUNT(*) OVER() AS result_count
       FROM catering_orders c
       WHERE reference = $2 OR (
          ($1::date IS NULL OR event_date = $1::date)
          AND ($3 = '' OR status = $3 OR ($3 = 'email-pending' AND ${cateringEmailPending}))
         AND ($4 = '' OR strpos(reference::text, $4) > 0 OR strpos(lower(order_details->>'customerName'), $4) > 0
              OR ($5 <> '' AND strpos(regexp_replace(order_details->>'phone', '[^0-9]', '', 'g'), $5) > 0))
       )
       ORDER BY (reference = $2) DESC NULLS LAST, (status = 'pending') DESC,
                (event_date >= (now() AT TIME ZONE 'Africa/Lagos')::date) DESC,
                CASE WHEN event_date >= (now() AT TIME ZONE 'Africa/Lagos')::date THEN event_date END,
                event_date DESC, order_details->>'eventTime', reference
       LIMIT $6 OFFSET $7`,
      [date, reviewedOrder, cateringStatus, search, phone, pageSize, (cateringPage - 1) * pageSize],
    ),
    db.query(
      `SELECT reference, created_at, order_details, delivery_status, paid_at, staff_notified_at,
              accepted_at, delivery_status_changed_at, delivery_status_reason,
              COUNT(*) OVER() AS result_count
       FROM delivery_orders
        WHERE ($1 = '' OR delivery_status = $1
               OR ($1 = 'active' AND delivery_status = ANY($6::text[]))
               OR ($1 = 'email-pending' AND ${deliveryEmailPending})
               OR ($1 = 'unpaid' AND delivery_status IN ('delivered', 'picked_up') AND paid_at IS NULL)
               OR ($1 = 'collected' AND paid_at IS NOT NULL))
          AND ($7 = '' OR COALESCE(order_details->>'fulfillment', 'delivery') = $7)
         AND ($2 = '' OR strpos(reference::text, $2) > 0 OR strpos(lower(order_details->>'customerName'), $2) > 0
              OR ($3 <> '' AND strpos(regexp_replace(order_details->>'phone', '[^0-9]', '', 'g'), $3) > 0))
       ORDER BY (delivery_status = ANY($6::text[])) DESC, (paid_at IS NULL) DESC, created_at DESC, reference
       LIMIT $4 OFFSET $5`,
      [deliveryStatus, search, phone, pageSize, (deliveryPage - 1) * pageSize, activeDeliveryStatuses, fulfillment],
    ),
    db.query(
      `SELECT
          (SELECT COUNT(*) FROM catering_orders WHERE status = 'pending') AS pending_catering,
          (SELECT COUNT(*) FROM catering_orders WHERE ${cateringEmailPending}) AS email_pending_catering,
          (SELECT COUNT(*) FROM delivery_orders WHERE delivery_status = 'received') AS received_delivery,
          (SELECT COUNT(*) FROM delivery_orders WHERE ${deliveryEmailPending}) AS email_pending_delivery,
         (SELECT COUNT(*) FROM delivery_orders WHERE delivery_status = ANY($3::text[])) AS active_delivery,
          (SELECT COUNT(*) FROM delivery_orders WHERE delivery_status IN ('delivered', 'picked_up') AND paid_at IS NULL) AS unpaid_delivery,
         (SELECT COUNT(*) FROM catering_orders WHERE status = 'approved' AND
          event_date = COALESCE($1::date, (SELECT event_date FROM catering_orders WHERE reference = $2))) AS approved_date`,
      [date, reviewedOrder, activeDeliveryStatuses],
    ),
    deliveryAvailability(db),
  ]);
  return {
    catering: catering.rows,
    delivery: delivery.rows,
    reviewedOrder,
    pageSize,
    totals: totals.rows[0],
    deliveryAvailability: availability,
  };
}

async function deliveryAction(db, input, env) {
  const { action, reference } = input;
  if (action === "retry-email") {
    const { rows: [order] } = await db.query("SELECT * FROM delivery_orders WHERE reference = $1", [reference]);
    if (!order) throw new RequestError(404, "Delivery order not found.");
    if (!order.staff_notified_at) {
      await notifyDeliveryStaff(env, reference, order.order_details);
      await db.query("UPDATE delivery_orders SET staff_notified_at = now() WHERE reference = $1", [reference]);
    }
    return;
  }
  const transition = Object.hasOwn(deliveryTransitions, action) && deliveryTransitions[action];
  if (!transition && action !== "collect") throw new RequestError(400, "Choose a valid delivery action.");
  const reason = action === "decline" || action === "cancel"
    ? text(input, "reason", "reason for closing this order", 2, 250)
    : null;
  const result = transition
    ? await db.query(
      `UPDATE delivery_orders
       SET delivery_status = $3, delivery_status_changed_at = now(), delivery_status_reason = $4,
           accepted_at = CASE WHEN $3 = 'accepted' THEN now() ELSE accepted_at END
       WHERE reference = $1 AND delivery_status = ANY($2::text[]) AND paid_at IS NULL
         AND ($5::text IS NULL OR COALESCE(order_details->>'fulfillment', 'delivery') = $5)`,
      [reference, transition[0], transition[1], reason, transition[2] ?? null],
    )
    : await db.query("UPDATE delivery_orders SET paid_at = now() WHERE reference = $1 AND delivery_status IN ('delivered', 'picked_up') AND paid_at IS NULL", [reference]);
  if (!result.rowCount) throw new RequestError(409, "The order has changed. Refresh the dashboard.");
}

export function createStaffHandler(env = process.env, database, sendEmail = sendOrderEmail) {
  return orderEndpoint(async (req) => {
    staffAuth(req, env);
    const db = database ?? getDatabase(env);
    const review = req.headers["x-catering-review"];
    const reviewedOrder = review ? reviewReference(review, env) : null;

    if (req.method === "GET") {
      return staffOrders(db, new URL(req.url, "http://localhost").searchParams, reviewedOrder);
    }

    // A full quote can contain 25 descriptions with multibyte or JSON-escaped characters.
    const input = await readOrder(req, 48 * 1024);
    if (input.kind === "delivery-settings" && !reviewedOrder) {
      await updateDeliveryAvailability(db, input);
      return { saved: true };
    }
    const { reference, action } = input;
    if (typeof reference !== "string" || !uuid.test(reference) || (reviewedOrder && reviewedOrder !== reference)) {
      throw new RequestError(400, "The order reference is invalid.");
    }
    if (input.kind === "delivery" && !reviewedOrder) {
      await deliveryAction(db, input, env);
      return { saved: true };
    }
    if (input.kind !== "catering") throw new RequestError(400, "Choose an order type.");
    const config = cateringConfig(env);
    if (!config.enabled) throw new RequestError(503, "Catering is not configured.");

    if (action === "quote-link") {
      const { rows: [order] } = await db.query(
        "SELECT quote_token FROM catering_orders WHERE reference = $1 AND status = 'approved' AND quote_token IS NOT NULL",
        [reference],
      );
      if (!order) throw new RequestError(404, "No approved quote was found for this request.");
      return { quoteUrl: customerQuoteUrl(order.quote_token, config.site) };
    }

    if (action === "retry-request" || action === "retry-decision") {
      const { rows: [order] } = await db.query("SELECT * FROM catering_orders WHERE reference = $1", [reference]);
      if (!order) throw new RequestError(404, "Catering request not found.");
      if (action === "retry-request") {
        return { saved: true, ...await cateringEmails(order, "request", db, env, sendEmail) };
      }
      if (order.status === "pending") throw new RequestError(409, "No decision has been recorded.");
      return { saved: true, notified: await cateringEmails(order, "decision", db, env, sendEmail) };
    }

    if (action !== "approve" && action !== "reject") throw new RequestError(400, "Choose a valid catering action.");
    const approved = action === "approve";
    const quote = approved ? quoteItems(input.items) : null;
    const reason = approved ? null : text(input, "reason", "reason for declining", 0, 500);
    const { rows: [order] } = await db.query(
      `UPDATE catering_orders SET status = $2, quote = $3, quote_token = $4, rejection_reason = $5
       WHERE reference = $1 AND status = 'pending' RETURNING *`,
      [reference, approved ? "approved" : "rejected", quote && JSON.stringify(quote), approved ? randomUUID() : null, reason],
    );
    if (!order) throw new RequestError(409, "This request has already been reviewed. Refresh the dashboard.");
    return { saved: true, notified: await cateringEmails(order, "decision", db, env, sendEmail) };
  });
}
