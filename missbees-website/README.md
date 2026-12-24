# Missbees Restaurant & Catering — Website

A single-page-application website for Missbees Restaurant & Catering, built with React + Vite and deployed on Vercel.

## Tech Stack

- **React 19** + **Vite** (Oxc-powered builds)
- **react-router-dom** for client-side routing
- Plain CSS design system in `src/index.css` (no UI framework)

## Run Locally

Use Node.js 24. The handover archive contains the source and lockfile. Build it with the commands below; the static `dist` output alone does not run the order APIs.

```bash
npm ci
npm run dev      # start dev server at http://localhost:5173
```

Other scripts:

```bash
npm run lint     # Oxlint
npm run build    # production build to dist/
npm run preview  # preview the production build
```

## Project Structure

```
src/
  components/   UI pieces: Navbar, Footer, Button, FoodCard, ContactForm, Seo, JsonLd, ...
  pages/        Home, About, Menu, Delivery, Catering, CateringQuote, Staff, Gallery, FAQ, Contact, NotFound
  data/         All site content (edit these, not the components):
                  restaurant.js  — name, contact, hours, socials, services, catering packages
                   menu.js        — menu items, categories, prices, images
                   delivery.js    — the shared Maiduguri delivery area and fee
                  gallery.js     — gallery photos
                  faq.js         — FAQ entries
                  testimonials.js— customer quotes
                  events.js      — upcoming events + news updates
```

**Tip:** almost all visible text and prices live in `src/data/*`. Update those files to keep content in one place.

## Custom Domain & SEO

- `public/sitemap.xml` and `public/robots.txt` use `https://missbees-website.vercel.app`. Replace with your final domain before launch.
- Page titles/descriptions are set per-page via the `Seo` component (`src/components/Seo.jsx`).
- Structured data (Restaurant schema) is injected by `src/components/JsonLd.jsx` in `src/App.jsx`.

## Contact Form

The staging contact form uses the same Resend sender and test inbox as delivery when `CATERING_MODE=demo`. It only confirms an enquiry after the mail service accepts it. Without an enquiry service, it displays an unavailable message.

For live enquiries, set `CONTACT_MODE=live`, `CONTACT_INBOX` to an inbox the restaurant monitors, and `CONTACT_FROM_EMAIL` to a verified Resend sender (or reuse `DELIVERY_FROM_EMAIL`). An existing `VITE_FORM_ENDPOINT` configuration still takes precedence.

## Food Delivery

Visit `/delivery` or choose **Order Food** on the Menu page. Delivery covers Maiduguri, and payment is due in person. Preview also offers test pickup with no delivery fee: customers request a future date and time in WAT, and staff confirm arrangements separately. The pickup address and hours are placeholders; live pickup stays disabled until those details are approved.

1. Apply `server/delivery-schema.sql` to a PostgreSQL database and set its connection string as `DATABASE_URL`. Use a separate database for staging.
2. Set `DELIVERY_MODE=demo`. Delivery has a flat ₦1,500 fee across Maiduguri. Set `RESEND_API_KEY`, `DELIVERY_FROM_EMAIL` (a verified Resend sender), and `DELIVERY_STAFF_EMAIL` (a test inbox for staging) to submit test orders and receive staff emails. Without those settings, the demo shows the checkout but cannot submit an order.
3. For launch, set `DELIVERY_MODE=live`. Confirm menu prices, use the production database and staff inbox, and rate-limit `POST /api/delivery` at the hosting edge before enabling live orders.

Vite serves the API locally, and `api/delivery.js` serves it on Vercel. Set the server variables in `.env` locally or in the appropriate Vercel environment. Orders are saved before staff email is sent. When the email fails, the same checkout can retry without placing another order. In the database, orders with a null `staff_notified_at` still need staff follow-up.

## Catering and Staff Dashboard

1. Apply `server/catering-schema.sql` after `server/delivery-schema.sql` to the same PostgreSQL database. It adds the catering records and the delivery dispatch and collection fields.
2. Set `CATERING_MODE=demo` in staging and `ORDER_SITE_URL` to that environment's base URL. Set `STAFF_ACCESS_KEY` to a randomly generated secret of at least 24 characters; use a different secret for each environment. Set `CATERING_FROM_EMAIL` and `CATERING_STAFF_EMAIL` for Resend, or reuse the delivery sender and inbox. Demo routes customer emails to the staff test inbox by default.
3. At `/staff`, find orders by reference, phone, status or event date. Under **Delivery & pickup**, accept orders, then dispatch deliveries or mark pickup orders ready and picked up. Record payment separately after handover. **Order availability** can pause new food orders and mark dishes sold out. Use the **Email pending** filter to find food or catering emails that need attention.
4. Test standard and custom requests at `/catering`. Approve and email an itemized quote or decline. Staff email review links expire after seven days. The private `/pay` link shows the total, verified payments, and balance; online checkout is available only in Monnify Sandbox.

Keep the staff key and Resend credentials server-side. Rate-limit public order submissions and staff sign-in requests at the hosting edge for a live rollout.

### Client demo

1. Use Vercel Preview with sample customer details. Send a general enquiry and confirm it appears in the test inbox.
2. Place a pay-in-person order, then find it by reference in the Delivery staff view. Accept it before dispatch, mark it delivered, and confirm collection for the test order.
3. Submit standard and custom catering requests. Review their date and location, send one itemized quote, and open the customer's private link to demonstrate a deposit and the remaining balance. No funds are collected in this demo.
4. Before going live, confirm the trading name, contact details, opening hours, menu and fees, and replace example images, testimonials, and content with owner-approved material. Agree on order acceptance, booking and cancellation rules before enabling live services.

To let a client receive their own **test catering emails**, verify a domain in Resend and set `CATERING_FROM_EMAIL` to an address on that domain. Add the client's address to `CATERING_DEMO_RECIPIENTS` (comma-separated), with both variables scoped to the Preview branch. Use a sending API key that can send from that domain. After redeploying, submit a fresh request using the approved address. Catering messages still carry `[TEST]`; staff notifications stay in the staff inbox, and customer emails for other addresses go there too. The Resend test sender does not enable direct customer delivery. Invite the client to the protected Preview so they can open their quote link without access to your Vercel team.

### Monnify Sandbox for approved catering quotes

Apply the current `server/catering-schema.sql` to the demo database, then set the four `MONNIFY_*` variables from `.env.example` on the Preview branch and redeploy. Use the sandbox API key, secret key, and contract code together, with `MONNIFY_BASE_URL=https://sandbox.monnify.com`. The integration only enables checkout for approved demo quotes and is disabled in production.

In Monnify Sandbox, set **Developers → Webhook URLs → Transaction Completion** to the Preview URL ending in `/api/monnify-webhook`. If Preview uses Vercel Authentication, use Vercel's automation bypass query parameter and keep the complete URL private. Monnify Sandbox can send unsigned events; the webhook verifies those transactions directly with Monnify before recording a payment. On the quote page, **Check payment** can also reconcile an approved payment after the customer returns from checkout.

## Images

Current images are curated stock placeholders from Unsplash (`images.unsplash.com` URLs in `src/data/*`). Replace them with real Missbees photos when available by swapping the `image` fields in the data files.

## Deploy

Connected to Vercel via GitHub. Push to `master` to auto-deploy, or use the Vercel dashboard (Root Directory: `missbees-website`).
