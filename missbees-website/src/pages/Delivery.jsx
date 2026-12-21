import { useEffect, useRef, useState } from "react";
import Button from "../components/Button";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import menu from "../data/menu";

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});
const fields = [
  { name: "customerName", label: "Full name", autoComplete: "name", minLength: 2, maxLength: 100 },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", minLength: 7, maxLength: 30 },
  { name: "address", label: "Street address", autoComplete: "street-address", minLength: 5, maxLength: 250 },
];

function Delivery() {
  const [config, setConfig] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [areaId, setAreaId] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const sendingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/delivery", { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(setConfig)
      .catch(() => {
        if (!controller.signal.aborted) setConfig({ enabled: false });
      });
    return () => controller.abort();
  }, []);

  const area = config?.areas?.find((entry) => entry.id === areaId);
  const items = menu.filter((item) => quantities[item.id] > 0);
  const subtotal = items.reduce((total, item) => total + item.price * quantities[item.id], 0);
  const total = subtotal + (area?.fee ?? 0);

  async function sendOrder(order) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError("");
    setPending(order);

    try {
      const response = await fetch("/api/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
        signal: AbortSignal.timeout(25000),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status >= 400 && response.status < 500) setPending(null);
        setError(result.error || "Could not send the order. Please try again.");
        return;
      }
      setReceipt(result);
      if (result.notified) setPending(null);
    } catch {
      setError("We couldn’t check whether the request reached Missbees. Use Retry to send it again without creating a second order.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (pending || receipt || !config?.canOrder) return;
    if (!items.length || !area) {
      setError("Choose at least one dish and a delivery area.");
      return;
    }
    sendOrder({
      ...Object.fromEntries(new FormData(event.currentTarget)),
      requestId: crypto.randomUUID(),
      areaId,
      expectedTotal: total,
      items: items.map(({ id }) => ({ id, quantity: quantities[id] })),
    });
  }

  return (
    <>
      <Seo title="Order Food Delivery" description="Order from Missbees for delivery within Maiduguri and pay in person." />
      <PageHero
        crumb="Delivery"
        eyebrow="Maiduguri Delivery"
        title="Order Food Delivery"
        sub="Choose your dishes and pay in person when your order is delivered."
      />
      <section className="section section--cream">
        <div className="container delivery-checkout">
          {!config && <p role="status">Checking delivery availability…</p>}
          {config && !config.enabled && (
            <div className="notice">
              <p>Online delivery orders are currently unavailable.</p>
              <Button to="/menu">Browse the Menu</Button>
            </div>
          )}
          {config?.demo && (
            <p className="notice">
              Test checkout with sample areas and fees. Orders will not be fulfilled.
            </p>
          )}
          {receipt && (
            <div className="notice" role="status">
              <h2>{receipt.demo ? "Test order saved" : "Order saved"}</h2>
              <p>Reference: <strong className="delivery-reference">{receipt.reference}</strong></p>
              <p>Amount due at delivery: {naira.format(receipt.total)}</p>
              {!receipt.notified && <p>Staff notification is pending. Use Retry below to send it again.</p>}
            </div>
          )}
          {config?.enabled && !receipt && (
            <form className="form" onSubmit={submit}>
              <fieldset className="delivery-fields" disabled={Boolean(pending)}>
                <legend>Choose your dishes</legend>
                <div className="delivery-items">
                  {menu.map((item) => (
                    <div className="delivery-item" key={item.id}>
                      <label htmlFor={`quantity-${item.id}`} className="form-label">
                        {item.name} · {naira.format(item.price)}
                      </label>
                      <input
                        id={`quantity-${item.id}`}
                        className="form-control"
                        type="number"
                        min="0"
                        max="20"
                        value={quantities[item.id] ?? ""}
                        placeholder="0"
                        onChange={(event) => setQuantities({
                          ...quantities,
                          [item.id]: event.target.value === "" ? "" : Number(event.target.value),
                        })}
                      />
                    </div>
                  ))}
                </div>
              </fieldset>
              <fieldset className="delivery-fields" disabled={Boolean(pending)}>
                <legend>Delivery details</legend>
                <div className="form__grid">
                  <div className="form-group">
                    <label className="form-label" htmlFor="delivery-area">Delivery area</label>
                    <select
                      id="delivery-area"
                      className="form-control"
                      required
                      value={areaId}
                      onChange={(event) => setAreaId(event.target.value)}
                    >
                      <option value="">Select an area</option>
                      {config.areas.map(({ id, name, fee }) => (
                        <option key={id} value={id}>{name} · {naira.format(fee)}</option>
                      ))}
                    </select>
                  </div>
                  {fields.map(({ label, name, ...attributes }) => (
                    <div className="form-group" key={name}>
                      <label className="form-label" htmlFor={`delivery-${name}`}>{label}</label>
                      <input id={`delivery-${name}`} name={name} className="form-control" required {...attributes} />
                    </div>
                  ))}
                  <div className="form-group form-group--full">
                    <label className="form-label" htmlFor="delivery-notes">Landmark or instructions (optional)</label>
                    <textarea id="delivery-notes" name="notes" className="form-control" rows="2" maxLength="300" />
                  </div>
                </div>
              </fieldset>
              <div className="notice" aria-live="polite">
                <p>Food subtotal: {naira.format(subtotal)}</p>
                <p>Delivery fee: {area ? naira.format(area.fee) : "Select an area"}</p>
                {area && <p><strong>Total due in person: {naira.format(total)}</strong></p>}
              </div>
              {!pending && (
                <button type="submit" className="btn btn--primary" disabled={!config.canOrder}>
                  {config.demo ? "Place test order" : "Place delivery order"}
                </button>
              )}
              {!config.canOrder && <p className="form-note">Test submission is unavailable until the order service is configured.</p>}
            </form>
          )}
          {error && <p className="notice" role="alert">{error}</p>}
          {pending && (
            <button type="button" className="btn btn--primary" disabled={sending} onClick={() => sendOrder(pending)}>
              {sending ? "Sending…" : "Retry"}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

export default Delivery;
