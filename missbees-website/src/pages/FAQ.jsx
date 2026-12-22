import { useId, useState } from "react";
import faqs from "../data/faq";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import Reveal from "../components/Reveal";

function FaqItem({ faq, isOpen, onToggle }) {
  const panelId = useId();

  return (
    <div className={`acc__item ${isOpen ? "open" : ""}`}>
      <button type="button" className="acc__btn" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId}>
        <span>{faq.q}</span>
        <span className="acc__icon" aria-hidden="true">
          +
        </span>
      </button>
      <div id={panelId} hidden={!isOpen}>
        <p className="acc__panel-inner">{faq.a}</p>
      </div>
    </div>
  );
}

function FAQ() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <>
      <Seo
        title="FAQ"
        description="Common questions about visiting Missbees — location, opening hours, catering, takeaway and delivery."
      />

      <PageHero
        crumb="FAQ"
        eyebrow="Common Questions"
        title="Frequently Asked Questions"
        sub="Everything you might want to know about visiting or booking Missbees."
      />

      <section className="section section--cream">
        <div className="container">
          <div className="acc">
          {faqs.map((faq, i) => (
            <Reveal key={faq.q} delay={i * 60}>
              <FaqItem
                faq={faq}
                isOpen={openIndex === i}
                onToggle={() => setOpenIndex(openIndex === i ? null : i)}
              />
            </Reveal>
          ))}
          </div>
        </div>
        </section>
    </>
  );
}

export default FAQ;
