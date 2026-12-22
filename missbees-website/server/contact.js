import { validateContact } from "../src/data/contact.js";
import { brandedEmail } from "./email-template.js";
import { orderEndpoint, readOrder, RequestError, sendOrderEmail, uuid } from "./orders.js";

export function createContactHandler(env = process.env, sendEmail = sendOrderEmail) {
  return orderEndpoint(async (req) => {
    const demo = env.VERCEL_ENV !== "production" && (env.CONTACT_MODE || env.CATERING_MODE) === "demo";
    const from = env.CONTACT_FROM_EMAIL || env.DELIVERY_FROM_EMAIL;
    const inbox = env.CONTACT_INBOX || (demo ? env.DELIVERY_STAFF_EMAIL : "");
    const enabled = Boolean((demo || env.CONTACT_MODE === "live") && env.RESEND_API_KEY && from && inbox);
    if (req.method === "GET") return { enabled, demo };
    if (!enabled) throw new RequestError(503, "Online enquiries are currently unavailable.");

    const input = await readOrder(req);
    if (typeof input.requestId !== "string" || !uuid.test(input.requestId)) {
      throw new RequestError(400, "The enquiry reference is invalid.");
    }
    const { errors, values } = validateContact(input);
    const message = Object.values(errors)[0];
    if (message) throw new RequestError(400, message);

    await sendEmail(env, {
      from,
      to: inbox,
      subject: `${demo ? "[TEST] " : ""}Missbees contact enquiry`,
      ...brandedEmail({
        demo,
        title: "New website enquiry",
        details: [
          ["Reference", input.requestId],
          ["Name", values.fullName],
          ["Email", values.email],
          ["Phone", values.phone || "Not provided"],
          ["Subject", values.subject],
        ],
        notes: [values.message],
      }),
      replyTo: demo ? undefined : values.email,
      key: `contact/${input.requestId}`,
    });
    return { reference: input.requestId };
  });
}
