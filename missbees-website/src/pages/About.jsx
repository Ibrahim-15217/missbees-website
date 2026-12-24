import restaurant from "../data/restaurant";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import SectionTitle from "../components/SectionTitle";
import Reveal from "../components/Reveal";

const values = [
  { title: "Quality", text: "The best ingredients, prepared with care in every single dish." },
  { title: "Hospitality", text: "You are a guest, not a customer. That is how we treat you." },
  { title: "Freshness", text: "Everything is prepared fresh, daily — never frozen shortcuts." },
  { title: "Satisfaction", text: "We are not happy until you are. Every plate, every time." },
];

function About() {
  return (
    <>
      <Seo
        title="About Us"
        description="The story of Missbees Restaurant & Catering — fresh ingredients, authentic Nigerian recipes and warm hospitality."
      />

      <PageHero
        crumb="About"
        eyebrow="About Us"
        title="The Story of Missbees"
        sub="Nigerian food in Maiduguri and catering for celebrations across Nigeria."
      />

      <section className="section section--cream">
        <div className="container">
          <div className="story-grid">
            <Reveal className="story-grid__media">
              <img
                src="https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1000&q=80"
                alt="Sample restaurant interior"
                loading="lazy"
              />
            </Reveal>
            <Reveal delay={120}>
              <span className="section-eyebrow">Our Story</span>
              <h2 className="section-title">How Missbees Began</h2>
              <p className="section-sub">{restaurant.about}</p>
            </Reveal>
          </div>

          <div style={{ marginTop: "5rem" }}>
            <Reveal>
              <SectionTitle
                eyebrow="Our Mission"
                title="To feed every celebration"
                sub="From everyday meals to celebrations, we focus on Nigerian flavours and warm hospitality."
                center
              />
            </Reveal>
            <div className="grid grid--4">
              {values.map((v, i) => (
                <Reveal key={v.title} delay={(i % 4) * 100}>
                  <div className="value-card">
                    <h3 className="value-card__title">{v.title}</h3>
                    <p className="value-card__text">{v.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {restaurant.team.length > 0 && <section className="section section--dark">
        <div className="container">
          <Reveal>
            <SectionTitle
              eyebrow="Our Team"
              title="The People Behind the Taste"
              center
            />
          </Reveal>
          <div className="grid grid--3">
            {restaurant.team.map((member, i) => (
              <Reveal key={member.name} delay={(i % 3) * 100}>
                <article className="team-card">
                  <div className="team-card__media">
                     <img src={member.image} alt="" loading="lazy" />
                  </div>
                  <div className="team-card__body">
                    <h3 className="team-card__name">{member.name}</h3>
                    <p className="team-card__role">{member.role}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>}

    </>
  );
}

export default About;
