import { Link } from "react-router-dom";
import restaurant from "../data/restaurant";
import menuItems from "../data/menu";
import galleryItems from "../data/gallery";
import { deliveryArea } from "../data/delivery";
import { menuPrice } from "../order-api";
import useDeliveryAvailability from "../useDeliveryAvailability";
import Button from "../components/Button";
import SectionTitle from "../components/SectionTitle";
import FoodCard from "../components/FoodCard";
import GalleryCard from "../components/GalleryCard";
import OpeningHours from "../components/OpeningHours";
import Reveal from "../components/Reveal";
import Icon from "../components/icons";
import Seo from "../components/Seo";

const heroBg =
  "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1800&q=80";
function Home() {
  const [delivery] = useDeliveryAvailability();
  const featured = menuItems.filter((m) => m.featured).slice(0, 3);
  const preview = galleryItems.slice(0, 6);

  return (
    <>
      <Seo
        title="Authentic Nigerian Cuisine & Catering"
        description="Freshly prepared Nigerian meals, restaurant dining and catering for weddings, birthdays, corporate and private events."
      />

      {/* HERO */}
      <section className="hero">
        <div className="hero__bg" style={{ backgroundImage: `url(${heroBg})` }} aria-hidden="true" />
        <div className="hero__overlay" aria-hidden="true" />
        <div className="container hero__inner">
          <Reveal>
            <span className="hero__badge">100% Nigerian Flavours &amp; Catering</span>
            <h1 className="hero__title">
              <em>Nigerian meals.</em>
              <br />
              Catering for your celebration.
            </h1>
            <p className="hero__sub">Food delivery in {deliveryArea.name} for {menuPrice(deliveryArea.fee)} per order. Pay on delivery, or request a catering quote for your event.</p>
            {delivery?.paused && <p className="hero__sub">Delivery is paused. You can still browse the menu.</p>}
            <div className="hero__cta">
              <Button to="/delivery" variant="gold" size="lg">
                Order Food
              </Button>
              <Button to="/catering" variant="outline" size="lg">
                Request Catering
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* FEATURED DISHES */}
      <section className="section section--white">
        <div className="container">
          <Reveal>
            <SectionTitle
              eyebrow="From Our Kitchen"
              title="Featured Dishes"
              sub="Browse prices and add a dish straight to your delivery basket."
              center
            />
          </Reveal>
          <div className="grid grid--3">
            {featured.map((item, i) => (
              <Reveal key={item.id} delay={(i % 3) * 100}>
                <FoodCard item={item} orderable paused={delivery?.paused} soldOut={delivery?.soldOutIds?.includes(item.id)} />
              </Reveal>
            ))}
          </div>
          <Reveal delay={150}>
            <div style={{ textAlign: "center", marginTop: "3rem" }}>
              <Button to="/menu" variant="dark" size="lg">
                View Full Menu
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* WHY CHOOSE US */}
      <section className="section section--dark">
        <div className="container">
          <Reveal>
            <SectionTitle
              eyebrow="The Missbees Difference"
              title="Why Choose Us"
              sub="Everything we do is built on one promise: food worth remembering."
              center
            />
          </Reveal>
          <div className="grid grid--3">
            {restaurant.whyChooseUs.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 100}>
                <div className="feature-card" style={{ background: "var(--color-panel)", borderColor: "var(--color-border-dark)" }}>
                  <div className="feature-card__icon">
                    <Icon name={f.icon} />
                  </div>
                  <h3 className="feature-card__title" style={{ color: "var(--color-warm-white)" }}>
                    {f.title}
                  </h3>
                  <p className="feature-card__text" style={{ color: "var(--color-muted-dark)" }}>
                    {f.text}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section className="section section--cream">
        <div className="container">
          <Reveal>
            <SectionTitle
              eyebrow="Catering Services"
              title="We Cater Every Occasion"
              sub="From intimate gatherings to weddings with hundreds of guests, we bring the feast to you."
              center
            />
          </Reveal>
          <div className="grid grid--4">
            {restaurant.services.map((s, i) => (
              <Reveal key={s.title} delay={(i % 4) * 100}>
                <div className="service-card">
                  <div className="service-card__icon">
                    <Icon name={s.icon} />
                  </div>
                  <h3 className="service-card__title">{s.title}</h3>
                  <p className="service-card__text">{s.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={120}>
            <div style={{ textAlign: "center", marginTop: "3rem" }}>
              <Button to="/catering" variant="primary" size="lg">
                Request a Quote
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* GALLERY PREVIEW */}
      <section className="section section--white">
        <div className="container">
          <Reveal>
            <SectionTitle
              eyebrow="Our Gallery"
              title="A Glimpse of Missbees"
              sub="Food, atmosphere and the moments we have been honoured to be part of."
              center
            />
          </Reveal>
          <div className="grid grid--3">
            {preview.map((item, i) => (
              <Reveal key={item.id} delay={(i % 3) * 100}>
                <Link to="/gallery" aria-label={`View gallery: ${item.title}`}>
                  <GalleryCard item={item} />
                </Link>
              </Reveal>
            ))}
          </div>
          <Reveal delay={120}>
            <div style={{ textAlign: "center", marginTop: "3rem" }}>
              <Button to="/gallery" variant="dark" size="lg">
                View Gallery
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* OPENING HOURS + LOCATION */}
      <section className="section section--cream">
        <div className="container">
          <div className="split">
            {restaurant.openingHoursConfirmed && <Reveal>
              <SectionTitle
                eyebrow="Visit Us"
                title="Opening Hours"
              />
              <div className="hours" style={{ maxWidth: "none", background: "var(--color-bg-dark)", borderRadius: "var(--radius)", padding: "1.6rem 1.8rem" }}>
                <OpeningHours compact />
              </div>
            </Reveal>}
            <Reveal delay={120}>
              <SectionTitle
                eyebrow="Find Us"
                title="Where We Serve"
                sub={restaurant.address || "Food delivery in Maiduguri and event catering across Nigeria."}
              />
              <div className="info-line">
                <span className="info-line__icon"><Icon name="pin" /></span>
                <div>
                  <div className="info-line__label">{restaurant.address ? "Address" : "Delivery area"}</div>
                  <div className="info-line__value">{restaurant.address || restaurant.deliveryCity}</div>
                </div>
              </div>
              {restaurant.phone && <div className="info-line">
                <span className="info-line__icon"><Icon name="phone" /></span>
                <div>
                  <div className="info-line__label">Call Us</div>
                  <div className="info-line__value">
                    <a href={`tel:${restaurant.phone}`}>{restaurant.phone}</a>
                  </div>
                </div>
              </div>}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.8rem" }}>
                {restaurant.mapDirections && <Button href={restaurant.mapDirections} variant="primary">
                  Get Directions
                </Button>}
                <Button to="/contact" variant="dark">
                  Contact Page
                </Button>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="section" style={{ background: "var(--color-bg-dark)", paddingTop: "3.5rem", paddingBottom: "6rem" }}>
        <div className="container">
          <Reveal>
            <div className="cta">
              <div className="cta__glow" aria-hidden="true" />
              <h3 className="cta__title">Ready for a Great Meal?</h3>
              <p className="cta__sub">Explore our menu or get in touch with us today. Let us make your next meal — or your next event — unforgettable.</p>
              <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap", position: "relative" }}>
                <Button to="/menu" variant="gold" size="lg">
                  View Menu
                </Button>
                <Button to="/contact" variant="outline" size="lg">
                  Contact Us
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}

export default Home;
