# Missbees Restaurant & Catering — Website

A single-page-application website for Missbees Restaurant & Catering, built with React + Vite and deployed on Vercel.

## Tech Stack

- **React 19** + **Vite** (Oxc-powered builds)
- **react-router-dom** for client-side routing
- Plain CSS design system in `src/index.css` (no UI framework)

## Run Locally

```bash
npm install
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
  pages/        Home, About, Menu, Gallery, FAQ, Contact, NotFound
  data/         All site content (edit these, not the components):
                  restaurant.js  — name, contact, hours, socials, services, catering packages
                  menu.js        — menu items, categories, prices, images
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

## Contact & Catering Forms

Forms run in **demo mode** (responses are only logged to the console) until a form endpoint is added:

1. Create `.env` in this folder (see `.env.example`).
2. Set `VITE_FORM_ENDPOINT=<your Formspree/Web3Forms/webhook URL>`.
3. Restart the dev server. The `ContactForm` component posts submissions there.

## Food Delivery

Visit `/delivery` or choose **Order for Delivery** on the Menu page. The checkout is available only within Maiduguri and records payment as due in person.

1. Apply `server/delivery-schema.sql` to a PostgreSQL database and set its connection string as `DATABASE_URL`. Use a separate database for staging.
2. Set `DELIVERY_MODE=demo` for the sample areas and fees. Set `RESEND_API_KEY`, `DELIVERY_FROM_EMAIL` (a verified Resend sender), and `DELIVERY_STAFF_EMAIL` (a test inbox for staging) to submit test orders and receive staff emails. Without those settings, the demo shows the checkout but cannot submit an order.
3. For launch, set `DELIVERY_MODE=live` and supply client-approved areas and whole-naira fees in `DELIVERY_AREAS_JSON`, for example `[{"id":"approved-area","name":"Approved Area","fee":1000}]` with the real values substituted. Confirm menu prices, use the production database and staff inbox, and rate-limit `POST /api/delivery` at the hosting edge before enabling live orders.

Vite serves the API locally, and `api/delivery.js` serves it on Vercel. Set the server variables in `.env` locally or in the appropriate Vercel environment. Orders are saved before staff email is sent. When the email fails, the same checkout can retry without placing another order. In the database, orders with a null `staff_notified_at` still need staff follow-up.

## Images

Current images are curated stock placeholders from Unsplash (`images.unsplash.com` URLs in `src/data/*`). Replace them with real Missbees photos when available by swapping the `image` fields in the data files.

## Deploy

Connected to Vercel via GitHub. Push to `master` to auto-deploy, or use the Vercel dashboard (Root Directory: `missbees-website`).
