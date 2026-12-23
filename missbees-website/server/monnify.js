import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { minimumDepositRate } from "../src/data/catering.js";
import { brandedEmail, emailMoney } from "./email-template.js";
import { getDatabase, orderEndpoint, readOrder, readOrderBody, RequestError, sendOrderEmail, uuid } from "./orders.js";

const sandbox = "https://sandbox.monnify.com";
const transactionId = /^MNFY\|[\w|.-]{1,220}$/;

export function monnifyEnabled(env) {
  return Boolean(env.VERCEL_ENV !== "production" && env.CATERING_MODE === "demo"
    && env.MONNIFY_BASE_URL === sandbox && env.DATABASE_URL
    && env.MONNIFY_API_KEY && env.MONNIFY_SECRET_KEY && env.MONNIFY_CONTRACT_CODE
    && URL.canParse(env.ORDER_SITE_URL));
}

function validateSignature(raw, signature, secret) {
  // Monnify currently omits this header in Sandbox. A supplied signature must still match.
  if (signature === undefined) return;
  const expected = createHmac("sha512", secret).update(raw).digest();
  if (typeof signature !== "string" || !/^[0-9a-f]{128}$/i.test(signature)
      || !timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
    throw new RequestError(401, "Invalid Monnify signature.");
  }
}

async function monnifyRequest(path, options, request) {
  try {
    const response = await request(`${sandbox}${path}`, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) throw new Error("Monnify request failed");
    const result = await response.json();
    if (result.requestSuccessful !== true || !result.responseBody) throw new Error("Invalid Monnify response");
    return result.responseBody;
  } catch {
    throw new RequestError(503, "Monnify Sandbox is temporarily unavailable. Please try again.");
  }
}

async function authenticate(env, request) {
  const credentials = Buffer.from(`${env.MONNIFY_API_KEY}:${env.MONNIFY_SECRET_KEY}`).toString("base64");
  const { accessToken } = await monnifyRequest("/api/v1/auth/login", {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}` },
  }, request);
  if (typeof accessToken !== "string" || !accessToken) {
    throw new RequestError(503, "Could not authenticate with Monnify.");
  }
  return accessToken;
}

function verifyTransaction(accessToken, transactionReference, request) {
  const query = new URLSearchParams({ transactionReference });
  return monnifyRequest(`/api/v2/merchant/transactions/query?${query}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  }, request);
}

function amountInKobo(amount) {
  const parts = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(amount);
  return parts ? Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0")) : null;
}

async function inTransaction(db, work) {
  const connection = await db.connect();
  try {
    await connection.query("BEGIN");
    const result = await work(connection);
    await connection.query("COMMIT");
    return result;
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

function paidAmount(verified, attempt) {
  const currency = verified.currencyCode ?? verified.currency;
  const paymentMatches = verified.paymentReference === attempt.payment_reference;
  const transactionMatches = verified.transactionReference === attempt.transaction_reference;
  const amountMatches = amountInKobo(verified.amountPaid) === Number(attempt.amount_kobo);
  if (verified.paymentStatus !== "PAID" || currency !== "NGN"
      || !paymentMatches || !transactionMatches || !amountMatches) {
    console.warn("Monnify Sandbox payment did not match", {
      paid: verified.paymentStatus === "PAID",
      currencyPresent: typeof currency === "string",
      currencyMatches: currency === "NGN",
      paymentMatches,
      transactionMatches,
      amountMatches,
    });
    throw new RequestError(409, "Monnify did not confirm the expected payment.");
  }
  return Number(attempt.amount_kobo);
}

async function totalPaid(connection, reference) {
  const { rows: [balance] } = await connection.query(
    "SELECT COALESCE(SUM(amount_kobo), 0) AS paid FROM catering_payments WHERE order_reference = $1",
    [reference],
  );
  return Number(balance.paid);
}

// Call with the quote row locked so checkout creation and payment credits are serialized.
async function creditPayment(connection, order, attempt, verified) {
  if (attempt.verified_transaction_reference) return;
  const amount = paidAmount(verified, attempt);
  if (amount > order.quote.totalKobo - await totalPaid(connection, order.reference)) {
    throw new RequestError(409, "This payment exceeds the remaining quote balance.");
  }
  await connection.query(
    `INSERT INTO catering_payments (provider_reference, order_reference, amount_kobo, verified_at)
     VALUES ($1, $2, $3, clock_timestamp())`,
    [`monnify:${attempt.transaction_reference}`, order.reference, amount],
  );
  await connection.query(
    `UPDATE catering_monnify_attempts SET verified_transaction_reference = transaction_reference, closed_at = now()
     WHERE payment_reference = $1`,
    [attempt.payment_reference],
  );
}

async function notifyStaffOfPayment(db, transactionReference, env, sendEmail) {
  try {
    await inTransaction(db, async (connection) => {
      const { rows: [payment] } = await connection.query(
        `SELECT p.provider_reference, p.order_reference, p.amount_kobo, p.verified_at, p.staff_notified_at,
                c.order_details ->> 'customerName' AS customer_name, c.quote ->> 'totalKobo' AS quote_total,
                (SELECT SUM(previous.amount_kobo) FROM catering_payments previous
                 WHERE previous.order_reference = p.order_reference
                   AND (previous.verified_at, previous.provider_reference) <= (p.verified_at, p.provider_reference)) AS paid_to_date
         FROM catering_payments p JOIN catering_orders c ON c.reference = p.order_reference
         WHERE p.provider_reference = $1 AND c.order_details ->> 'demo' = 'true' FOR UPDATE OF p`,
        [`monnify:${transactionReference}`],
      );
      if (!payment || payment.staff_notified_at) return;
      const from = env.CATERING_FROM_EMAIL || env.DELIVERY_FROM_EMAIL;
      const to = env.CATERING_STAFF_EMAIL || env.DELIVERY_STAFF_EMAIL;
      if (!from || !to || !env.RESEND_API_KEY) throw new Error("Staff payment email is not configured");
      const balance = Math.max(0, Number(payment.quote_total) - Number(payment.paid_to_date));
      const title = balance > 0 ? "Catering deposit received" : "Catering quote paid in full";
      await sendEmail(env, {
        from,
        to,
        subject: `[TEST] ${title} · ${payment.order_reference}`,
        ...brandedEmail({
          demo: true,
          title,
          intro: "Monnify Sandbox verified this catering payment. The quote balance has been updated.",
          details: [
            ["Quote reference", payment.order_reference],
            ["Customer", payment.customer_name || "—"],
            ["Monnify transaction", transactionReference],
            ["Payment received", emailMoney(Number(payment.amount_kobo) / 100)],
            ["Total paid", emailMoney(Number(payment.paid_to_date) / 100)],
            ["Quote total", emailMoney(Number(payment.quote_total) / 100)],
            ["Remaining balance", emailMoney(balance / 100)],
          ],
          action: { label: "Open Staff Dashboard", url: new URL("/staff", env.ORDER_SITE_URL).href },
        }),
        key: `catering/payment/${transactionReference}/staff`,
      });
      await connection.query(
        "UPDATE catering_payments SET staff_notified_at = now() WHERE provider_reference = $1",
        [payment.provider_reference],
      );
    });
    return true;
  } catch {
    console.error("Staff email pending for a verified Monnify Sandbox payment");
    return false;
  }
}

export function createMonnifyCheckout(env = process.env, database, request = fetch, sendEmail = sendOrderEmail) {
  return orderEndpoint(async (req) => {
    if (!monnifyEnabled(env)) throw new RequestError(503, "Monnify Sandbox is not enabled.");
    const token = req.headers["x-catering-quote"];
    if (typeof token !== "string" || !uuid.test(token)) throw new RequestError(404, "This quote could not be found.");
    const { amountKobo, action } = await readOrder(req);
    const checking = action === "check";
    const db = database ?? getDatabase(env);

    const { notify, ...result } = await inTransaction(db, async (connection) => {
      const { rows: [order] } = await connection.query(
        `SELECT reference, quote, order_details FROM catering_orders
         WHERE quote_token = $1 AND status = 'approved' AND order_details ->> 'demo' = 'true' FOR UPDATE`,
        [token],
      );
      if (!order) throw new RequestError(404, "This quote could not be found.");
      const { rows: [active] } = await connection.query(
        `SELECT * FROM catering_monnify_attempts WHERE order_reference = $1 AND closed_at IS NULL
         ORDER BY created_at DESC LIMIT 1`,
        [order.reference],
      );
      if (checking && !active) return { refresh: true };
      const paid = await totalPaid(connection, order.reference);
      if (paid >= order.quote.totalKobo) return { refresh: true };
      const accessToken = await authenticate(env, request);
      if (active) {
        const verified = await verifyTransaction(accessToken, active.transaction_reference, request);
        if (verified.paymentStatus === "PAID") {
          await creditPayment(connection, order, active, verified);
          return { refresh: true, notify: active.transaction_reference };
        }
        if (checking) return { pending: true };
        if (verified.paymentStatus === "PENDING") {
          if (amountKobo !== Number(active.amount_kobo)) {
            throw new RequestError(409, `A checkout for ₦${Number(active.amount_kobo) / 100} is already open. Resume that amount or wait for the checkout to expire.`);
          }
          return { checkoutUrl: active.checkout_url };
        }
        if (!["FAILED", "EXPIRED"].includes(verified.paymentStatus)) {
          throw new RequestError(409, "An earlier payment still needs to be reconciled.");
        }
        await connection.query(
          "UPDATE catering_monnify_attempts SET closed_at = now() WHERE payment_reference = $1",
          [active.payment_reference],
        );
      }
      const balance = order.quote.totalKobo - paid;
      const minimum = Math.max(1, Math.ceil(order.quote.totalKobo * minimumDepositRate / 100) - paid);
      if (!Number.isSafeInteger(amountKobo) || amountKobo < minimum || amountKobo > balance) {
        throw new RequestError(400, "Choose an amount between the minimum payment and the remaining balance.");
      }
      const paymentReference = randomUUID();
      const checkout = await monnifyRequest("/api/v1/merchant/transactions/init-transaction", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentReference,
          amount: amountKobo / 100,
          customerName: order.order_details.customerName,
          customerEmail: order.order_details.email,
          currencyCode: "NGN",
          paymentDescription: "Missbees catering quote (sandbox)",
          contractCode: env.MONNIFY_CONTRACT_CODE,
          redirectUrl: new URL("/pay", env.ORDER_SITE_URL).href,
        }),
      }, request);
      const checkoutUrl = URL.canParse(checkout.checkoutUrl) ? new URL(checkout.checkoutUrl) : null;
      if (checkout.paymentReference !== paymentReference || !transactionId.test(checkout.transactionReference)
          || !checkoutUrl || checkoutUrl.origin !== "https://sandbox.sdk.monnify.com"
          || !checkoutUrl.pathname.startsWith("/checkout/")) {
        throw new RequestError(503, "Monnify returned an invalid sandbox checkout.");
      }
      await connection.query(
        `INSERT INTO catering_monnify_attempts (payment_reference, order_reference, amount_kobo, transaction_reference, checkout_url)
         VALUES ($1, $2, $3, $4, $5)`,
        [paymentReference, order.reference, amountKobo, checkout.transactionReference, checkoutUrl.href],
      );
      return { checkoutUrl: checkoutUrl.href };
    });
    if (notify) await notifyStaffOfPayment(db, notify, env, sendEmail);
    return result;
  }, ["POST"]);
}

export function createMonnifyWebhook(env = process.env, database, request = fetch, sendEmail = sendOrderEmail) {
  return orderEndpoint(async (req) => {
    if (!monnifyEnabled(env)) {
      throw new RequestError(503, "Monnify Sandbox is not enabled.");
    }

    const raw = await readOrderBody(req, 32 * 1024);
    validateSignature(raw, req.headers["monnify-signature"], env.MONNIFY_SECRET_KEY);
    let event;
    try {
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      throw new RequestError(400, "Invalid Monnify payload.");
    }
    if (typeof event?.eventType !== "string") throw new RequestError(400, "Invalid Monnify event.");
    if (event.eventType !== "SUCCESSFUL_TRANSACTION") return { received: true };

    const { paymentReference, transactionReference } = event.eventData ?? {};
    if (typeof transactionReference !== "string" || !transactionId.test(transactionReference)) {
      throw new RequestError(400, "Invalid Monnify transaction reference.");
    }
    // The merchant account can receive events for unrelated checkouts.
    if (typeof paymentReference !== "string" || !uuid.test(paymentReference)) return { received: true };
    const db = database ?? getDatabase(env);
    const { rows: [attempt] } = await db.query(
      "SELECT * FROM catering_monnify_attempts WHERE payment_reference = $1",
      [paymentReference],
    );
    if (!attempt || attempt.transaction_reference !== transactionReference) return { received: true };
    if (!attempt.verified_transaction_reference) {
      const accessToken = await authenticate(env, request);
      const verified = await verifyTransaction(accessToken, transactionReference, request);
      if (verified.paymentStatus === "PENDING") throw new RequestError(503, "Monnify has not confirmed the payment yet.");
      await inTransaction(db, async (connection) => {
        const { rows: [order] } = await connection.query(
          `SELECT reference, quote FROM catering_orders
           WHERE reference = $1 AND status = 'approved' AND order_details ->> 'demo' = 'true' FOR UPDATE`,
          [attempt.order_reference],
        );
        if (!order) throw new RequestError(409, "No approved sandbox quote matches this payment.");
        const { rows: [current] } = await connection.query(
          "SELECT * FROM catering_monnify_attempts WHERE payment_reference = $1", [paymentReference],
        );
        await creditPayment(connection, order, current, verified);
      });
    }
    if (!await notifyStaffOfPayment(db, transactionReference, env, sendEmail)) {
      throw new RequestError(503, "Payment recorded. Staff email is still pending.");
    }
    return { received: true };
  }, ["POST"]);
}
