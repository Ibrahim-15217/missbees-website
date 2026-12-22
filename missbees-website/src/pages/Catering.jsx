import { useEffect, useRef, useState } from "react";
import PageHero from "../components/PageHero";
import Button from "../components/Button";
import Seo from "../components/Seo";
import Icon from "../components/icons";
import { OrderNotice, OrderReceipt, OrderStep } from "../components/OrderUI";
import menu from "../data/menu";
import { eventTypes, nigeriaToday, selectionGroups, states } from "../data/catering";
import { orderApi } from "../order-api";

const fields = [
  { name: "customerName", label: "Full name", autoComplete: "name", minLength: 2, maxLength: 100 },
  { name: "email", label: "Email address", type: "email", autoComplete: "email", maxLength: 254 },
  { name: "phone", label: "Phone or WhatsApp number", type: "tel", autoComplete: "tel", minLength: 7, maxLength: 30 },
  { name: "eventType", label: "Event type", options: eventTypes, prompt: "Select an event type" },
  { name: "eventDate", label: "Event date", type: "date" },
  { name: "eventTime", label: "Event start time (Nigeria time)", type: "time" },
  { name: "guests", label: "Number of guests", type: "number", min: 1, max: 100000 },
  { name: "state", label: "State or FCT", options: states, prompt: "Select a state or FCT" },
  { name: "city", label: "City or town", minLength: 2, maxLength: 100 },
  { name: "venue", label: "Venue address", minLength: 5, maxLength: 250 },
];

function Catering() {
  const [config, setConfig] = useState(null);
  const [kind, setKind] = useState("standard");
  const [receipt, setReceipt] = useState(null);
  const [pending, setPending] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const sendingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    orderApi("catering", { signal: controller.signal })
      .then(setConfig)
      .catch(() => {
        if (!controller.signal.aborted) setConfig({ enabled: false });
      });
    return () => controller.abort();
  }, []);

  async function send(request) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setPending(request);
    setError("");
    try {
      const saved = await orderApi("catering", { data: request });
      setReceipt(saved);
      setPending(saved.staffNotified && saved.acknowledged ? null : request);
    } catch (failure) {
      if (failure.status >= 400 && failure.status < 500) setPending(null);
      setError(failure.status ? failure.message : "We couldn’t check if your request was received. Use Retry to send it without creating a duplicate.");
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }

  function submit(event) {
    event.preventDefault();
    if (receipt || pending || !config?.enabled) return;
    const form = new FormData(event.currentTarget);
    const request = Object.fromEntries(form);
    if (kind === "standard") {
      request.selections = Object.fromEntries(
        selectionGroups.map(({ name }) => [name, form.getAll(name).map(Number)]),
      );
      if (!request.selections.food.length) {
        setError("Select at least one food option, or choose a custom request.");
        return;
      }
    }
    send({ ...request, kind, guests: Number(request.guests), requestId: crypto.randomUUID() });
  }

  return (
    <>
      <Seo title="Catering Across Nigeria" description="Request standard or custom Missbees catering for an event anywhere in Nigeria." />
      <PageHero crumb="Catering" eyebrow="Available Nationwide" title="Plan Your Event" sub="Tell us what you’re planning. We’ll check availability and prepare a quote for your event." compact />
      <section className="section section--cream order-section">
        <div className={`container order-shell${config?.enabled && !receipt ? "" : " order-shell--narrow"}`}>
          {config?.demo && <OrderNotice><strong>Preview only.</strong> Test requests do not book an event. Customer emails go to the staging inbox unless the address is approved for this demo.</OrderNotice>}
          {!config && <OrderNotice role="status">Checking catering availability…</OrderNotice>}
          {config && !config.enabled && (
            <div className="order-card order-empty">
              <span className="order-emblem"><Icon name="party" /></span>
              <h2>Online catering requests are currently unavailable</h2>
              <Button to="/contact">Ask About Catering</Button>
            </div>
          )}
          {receipt && (
            <OrderReceipt title={receipt.demo ? "Test request saved" : "Catering request received"} reference={receipt.reference}>
              <p>Our team will review your request. Your event is not booked yet.</p>
              {pending && <OrderNotice>One or more emails are still pending. You can retry below.</OrderNotice>}
            </OrderReceipt>
          )}
          {config?.enabled && !receipt && (
            <div className="order-layout">
              <form className="order-stack" onSubmit={submit} aria-busy={sending}>
                <OrderStep number="01" title="Choose your catering style" disabled={Boolean(pending)}>
                  <div className="order-choices">
                    <label className="order-choice">
                      <input type="radio" name="kind" value="standard" checked={kind === "standard"} onChange={() => setKind("standard")} />
                      <span><strong>Standard catering</strong><small>Build your event menu from our dishes, proteins, and drinks.</small></span>
                    </label>
                    <label className="order-choice">
                      <input type="radio" name="kind" value="custom" checked={kind === "custom"} onChange={() => setKind("custom")} />
                      <span><strong>Custom catering</strong><small>Tell us what you have in mind, including any off-menu dishes.</small></span>
                    </label>
                  </div>
                </OrderStep>
                <OrderStep number="02" title="Contact and event details" description="We cater across Nigeria. Include the venue address so the team can plan for your location." disabled={Boolean(pending)}>
                  <div className="form__grid">
                    {fields.map(({ label, name, options, prompt, ...attributes }) => (
                      <div className={`form-group${name === "venue" ? " form-group--full" : ""}`} key={name}>
                        <label className="form-label" htmlFor={`catering-${name}`}>{label}</label>
                        {options ? (
                          <select className="form-control" id={`catering-${name}`} name={name} required defaultValue="">
                            <option value="">{prompt}</option>
                            {options.map((option) => <option key={option}>{option}</option>)}
                          </select>
                        ) : (
                          <input className="form-control" id={`catering-${name}`} name={name} required {...attributes} {...(name === "eventDate" ? { min: nigeriaToday() } : {})} />
                        )}
                      </div>
                    ))}
                  </div>
                </OrderStep>
                <OrderStep number="03" title={kind === "standard" ? "Build your menu" : "Tell us what you need"} disabled={Boolean(pending)}>
                  {kind === "standard" && selectionGroups.map(({ name, label, categories }) => (
                    <fieldset className="order-choice-group" key={name}>
                      <legend>{label} <small>{name === "food" ? "Select at least one" : "Optional"}</small></legend>
                      <div className="order-choices">
                        {menu.filter(({ category }) => categories.includes(category)).map((item) => (
                          <label className="order-choice order-choice--small" key={item.id}><input type="checkbox" name={name} value={item.id} /> {item.name}</label>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                  <label className="form-group">
                    <span className="form-label">{kind === "custom" ? "Describe the catering you want" : "Other information (optional)"}</span>
                    <textarea className="form-control" name="notes" rows="4" placeholder="Dietary needs, serving preferences, or anything else we should know" required={kind === "custom"} minLength={kind === "custom" ? 10 : 0} maxLength="1600" />
                  </label>
                </OrderStep>
                <div className="order-card order-submit">
                  {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
                  <p className="order-muted">Sending a request does not confirm your booking. The team will review it first.</p>
                  {pending
                    ? <button className="btn btn--primary" type="button" disabled={sending} onClick={() => send(pending)}>{sending ? "Sending…" : "Retry Request"}</button>
                    : <button className="btn btn--primary" type="submit">Send Catering Request</button>}
                </div>
              </form>
              <aside className="order-panel order-panel--sticky" aria-labelledby="catering-next">
                <p className="order-kicker"><Icon name="party" /> The booking process</p>
                <h2 id="catering-next">What happens next?</h2>
                <ol className="order-timeline">
                  <li><strong>Send your event details</strong><span>We’ll email you a request reference.</span></li>
                  <li><strong>Our team reviews it</strong><span>We check the date, location, and menu. For custom requests, we may call or WhatsApp you.</span></li>
                  <li><strong>Receive your quote</strong><span>If we can take on the event, we’ll email you an itemized quote.</span></li>
                </ol>
                <p className="order-panel__muted">No payment is required to submit a request.</p>
              </aside>
            </div>
          )}
          {receipt && error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
          {receipt && pending && <button className="btn btn--primary order-self-start" type="button" disabled={sending} onClick={() => send(pending)}>{sending ? "Sending…" : "Retry notification"}</button>}
        </div>
      </section>
    </>
  );
}

export default Catering;
