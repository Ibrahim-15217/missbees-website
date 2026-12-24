import { useState, useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import Button from "./Button";

const links = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/menu", label: "Menu" },
  { to: "/catering", label: "Catering" },
  { to: "/gallery", label: "Gallery" },
  { to: "/faq", label: "FAQ" },
  { to: "/contact", label: "Contact" },
];

function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toggle = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const mobile = window.matchMedia("(max-width: 940px)");
    const previousOverflow = document.body.style.overflow;
    const handleResize = (event) => {
      if (!event.matches) setOpen(false);
    };
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    mobile.addEventListener("change", handleResize);
    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";
    return () => {
      mobile.removeEventListener("change", handleResize);
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header className={`nav ${scrolled ? "nav--scrolled" : ""}`} onBlur={(event) => {
      if (open && !event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <div className="container nav__inner">
        <NavLink to="/" className="nav__brand" onClick={close} aria-label="Missbees home">
          <img className="nav__logo" src="/images/logo.jpg" alt="Missbees logo" />
          <span className="nav__name">
            Miss<span>bees</span>
          </span>
        </NavLink>

        <button
          type="button"
          ref={toggle}
          className={`nav__toggle ${open ? "open" : ""}`}
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          aria-expanded={open}
          aria-controls="site-navigation"
        >
          <span />
          <span />
          <span />
        </button>

        <nav id="site-navigation" className={`nav__links ${open ? "open" : ""}`} aria-label="Main navigation">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                `nav__link ${isActive ? "active" : ""}`
              }
              onClick={close}
            >
              {link.label}
            </NavLink>
          ))}
          <div className="nav__cta">
            <Button to="/delivery" variant="gold" size="sm" onClick={close}>
              Order Delivery
            </Button>
          </div>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
