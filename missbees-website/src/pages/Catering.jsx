import { useEffect, useRef, useState } from "react";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import menu from "../data/menu";
import { eventTypes, nigeriaToday, selectionGroups, states } from "../data/catering";
import { orderApi } from "../order-api";

const fields = [
  { name: "customerName", label: "Full name", autoComplete: "name", minLength: 2, maxLength: 100 },
  { name: "email", label: "Email address", type: "email", autoComplete: "email", maxLength: 254 },
  { name: "phone", label: "Phone or WhatsApp number", type: "tel", autoComplete: "tel", minLength: 7, maxLength: 30 },
  { name: "eventDate", label: "Event date", type: "date" },
  { name: "eventTime", label: "Event start time (Nigeria time)", type: "time" },
  { name: "guests", label: "Number of guests", type: "number", min: 1, max: 100000 },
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
      <PageHero crumb="Catering" eyebrow="Available Nationwide" title="Plan Your Event" sub="Send us your event details. Our team will check availability and prepare a quote." />
      <section className="section section--cream">
        <div className="container delivery-checkout">
          {config?.demo && <p className="notice">Test catering form. Requests are for testing and do not book an event.</p>}
          {!config && <p role="status">Checking catering availability…</p>}
          {config && !config.enabled && <p className="notice">Online catering requests are currently unavailable.</p>}
          {receipt && (
            <div className="notice" role="status">
              <h2>{receipt.demo ? "Test request saved" : "Catering request received"}</h2>
              <p>Reference: <strong className="delivery-reference">{receipt.reference}</strong></p>
              <p>Our team will review your request. Your event is not booked yet.</p>
              {pending && <p>One or more emails are still pending. You can retry below.</p>}
            </div>
          )}
          {config?.enabled && !receipt && (
            <form className="form" onSubmit={submit}>
              <fieldset className="delivery-fields" disabled={Boolean(pending)}>
                <legend>Request type</legend>
                <label><input type="radio" name="kind" value="standard" checked={kind === "standard"} onChange={() => setKind("standard")} /> Standard catering — select from our menu</label>
                <label><input type="radio" name="kind" value="custom" checked={kind === "custom"} onChange={() => setKind("custom")} /> Custom catering — tell us what you need</label>
              </fieldset>
              <fieldset className="delivery-fields" disabled={Boolean(pending)}>
                <legend>Contact and event details</legend>
                <div className="form__grid">
                  {fields.map(({ label, name, ...attributes }) => (
                    <label className="form-group" key={name}>
                      <span className="form-label">{label}</span>
                      <input className="form-control" name={name} required {...attributes} {...(name === "eventDate" ? { min: nigeriaToday() } : {})} />
                    </label>
                  ))}
                  <div className="form-group">
                    <label className="form-label" htmlFor="catering-event-type">Event type</label>
                    <select className="form-control" id="catering-event-type" name="eventType" required defaultValue="">
                      <option value="">Select an event type</option>
                      {eventTypes.map((type) => <option key={type}>{type}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="catering-state">State or FCT</label>
                    <select className="form-control" id="catering-state" name="state" required defaultValue="">
                      <option value="">Select a state or FCT</option>
                      {states.map((state) => <option key={state}>{state}</option>)}
                    </select>
                  </div>
                </div>
              </fieldset>
              {kind === "standard" && selectionGroups.map(({ name, label, categories }) => (
                <fieldset className="delivery-fields" key={name} disabled={Boolean(pending)}>
                  <legend>{label}{name === "food" ? " (select at least one)" : " (optional)"}</legend>
                  <div className="form__grid">
                    {menu.filter(({ category }) => categories.includes(category)).map((item) => (
                      <label key={item.id}><input type="checkbox" name={name} value={item.id} /> {item.name}</label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <label className="form-group">
                <span className="form-label">{kind === "custom" ? "Describe the catering you want" : "Other information (optional)"}</span>
                <textarea className="form-control" name="notes" rows="4" required={kind === "custom"} minLength={kind === "custom" ? 10 : 0} maxLength="1600" disabled={Boolean(pending)} />
              </label>
              {!pending && <button className="btn btn--primary" type="submit">Send Catering Request</button>}
            </form>
          )}
          {error && <p className="notice" role="alert">{error}</p>}
          {pending && <button className="btn btn--primary" type="button" disabled={sending} onClick={() => send(pending)}>{sending ? "Sending…" : "Retry"}</button>}
        </div>
      </section>
    </>
  );
}

export default Catering;
