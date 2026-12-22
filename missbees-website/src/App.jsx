import { useEffect, useRef } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import restaurant from "./data/restaurant";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import WhatsAppFloat from "./components/WhatsAppFloat";
import ScrollTop from "./components/ScrollTop";
import JsonLd from "./components/JsonLd";
import Home from "./pages/Home";
import About from "./pages/About";
import Menu from "./pages/Menu";
import Delivery from "./pages/Delivery";
import Catering from "./pages/Catering";
import CateringQuote from "./pages/CateringQuote";
import Staff from "./pages/Staff";
import Gallery from "./pages/Gallery";
import FAQ from "./pages/FAQ";
import Contact from "./pages/Contact";
import NotFound from "./pages/NotFound";
import "./orders.css";

function to24h(time) {
  const [clock, mer] = time.split(" ");
  let [h, m] = clock.split(":").map(Number);
  if (mer === "PM" && h !== 12) h += 12;
  if (mer === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const restaurantSchema = {
  "@context": "https://schema.org",
  "@type": "Restaurant",
  name: restaurant.name,
  image: "/images/logo.jpg",
  telephone: restaurant.phone || undefined,
  email: restaurant.email || undefined,
  servesCuisine: "Nigerian",
  priceRange: "NGN",
  address: restaurant.address ? {
    "@type": "PostalAddress",
    streetAddress: restaurant.address,
    addressCountry: "NG",
  } : undefined,
  openingHoursSpecification: restaurant.openingHoursConfirmed ? restaurant.openingHours.map((row) => {
    const [opens, closes] = row.hours.split("–").map((s) => s.trim());
    return {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: row.day,
      opens: to24h(opens),
      closes: to24h(closes || opens),
    };
  }) : undefined,
  sameAs: Object.values(restaurant.socialMedia),
};

const orderRoutes = new Set(["/delivery", "/catering", "/pay", "/staff"]);

function App() {
  const { pathname } = useLocation();
  const main = useRef(null);
  const previousPath = useRef(pathname);
  const transaction = orderRoutes.has(pathname.toLowerCase().replace(/\/+$/, ""));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    if (previousPath.current !== pathname) main.current?.focus({ preventScroll: true });
    previousPath.current = pathname;
  }, [pathname]);

  return (
    <>
      <JsonLd data={restaurantSchema} />
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        main.current?.focus({ preventScroll: true });
        main.current?.scrollIntoView({ behavior: "instant" });
      }}>Skip to content</a>
      <Navbar />
      <main id="main-content" ref={main} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/delivery" element={<Delivery />} />
          <Route path="/catering" element={<Catering />} />
          <Route path="/pay" element={<CateringQuote />} />
          <Route path="/staff" element={<Staff />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      {!transaction && <WhatsAppFloat />}
      {!transaction && <ScrollTop />}
    </>
  );
}

export default App;
