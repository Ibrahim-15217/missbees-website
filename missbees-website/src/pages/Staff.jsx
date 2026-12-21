import { useState } from "react";
import { useLocation } from "react-router-dom";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import { money, orderApi } from "../order-api";

const deliveryActions = {
  received: ["dispatch", "Mark dispatched"],
  dispatched: ["deliver", "Mark delivered"],
  delivered: ["collect", "Record payment collected"],
};

function newLine() {
  return { id: crypto.randomUUID(), label: "", amount: "" };
}

function decisionItems(lines) {
  return lines.map(({ label, amount }) => {
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount)) {
      throw new Error("Enter a valid naira amount with at most two decimal places.");
    }
    const [naira, kobo = ""] = amount.split(".");
    return { label, amountKobo: Number(naira) * 100 + Number(kobo.padEnd(2, "0")) };
  });
}

function QuoteEditor({ order, busy, act }) {
  const [lines, setLines] = useState(() => [newLine()]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  function approve(event) {
    event.preventDefault();
    try {
      setError("");
      act("approve", { items: decisionItems(lines) });
    } catch (failure) {
      setError(failure.message);
    }
  }

  function changeLine(id, field, value) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, [field]: value } : line));
  }

  return (
    <div className="staff-actions">
      <form onSubmit={approve} className="delivery-fields" aria-label={`Quote for ${order.reference}`}>
        <h3>Prepare quote</h3>
        {lines.map((line) => (
          <div key={line.id} className="form__grid">
            <label className="form-group">
              <span className="form-label">Item</span>
              <input className="form-control" required minLength="2" maxLength="100" value={line.label} onChange={(event) => changeLine(line.id, "label", event.target.value)} />
            </label>
            <label className="form-group">
              <span className="form-label">Line total (₦)</span>
              <input className="form-control" required inputMode="decimal" maxLength="13" value={line.amount} onChange={(event) => changeLine(line.id, "amount", event.target.value)} />
            </label>
            {lines.length > 1 && <button type="button" className="btn btn--outline" onClick={() => setLines((current) => current.filter(({ id }) => id !== line.id))}>Remove item</button>}
          </div>
        ))}
        <div className="staff-buttons">
          <button className="btn btn--outline" type="button" disabled={busy || lines.length >= 25} onClick={() => setLines((current) => [...current, newLine()])}>Add item</button>
          <button className="btn btn--primary" type="submit" disabled={busy}>Approve and Send Quote</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      <form className="delivery-fields" onSubmit={(event) => { event.preventDefault(); act("reject", { reason }); }}>
        <label className="form-group">
          <span className="form-label">Reason to decline (optional, sent to customer)</span>
          <textarea className="form-control" maxLength="500" rows="2" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <button className="btn btn--outline" type="submit" disabled={busy}>Decline Request</button>
      </form>
    </div>
  );
}

function CateringCard({ order, active, busy, act }) {
  const details = order.order_details;
  const run = (action, data) => act("catering", order.reference, action, data);
  return (
    <details className="form staff-order" open={active ? true : undefined}>
      <summary>{details.demo ? "[Test] " : ""}{details.eventType} · {details.eventDate} · {details.eventTime} WAT · {order.status}</summary>
      <p>{details.kind === "custom" ? "Custom" : "Standard"} catering · {details.guests} guests</p>
      <p>{details.venue}, {details.city}, {details.state}</p>
      <p>{details.customerName} · <a href={`tel:${details.phone}`}>{details.phone}</a> · {details.email}</p>
      <p className="delivery-reference">Reference: {order.reference}</p>
      {Object.entries(details.selections).map(([group, items]) => items.length > 0 && <p key={group}>{group}: {items.join(", ")}</p>)}
      {details.notes && <p>Customer notes: {details.notes}</p>}
      {order.status === "pending" && <QuoteEditor order={order} busy={busy} act={run} />}
      {order.quote && (
        <div>
          <h3>Approved quote · {money(order.quote.totalKobo)}</h3>
          <ul className="order-summary">
            {order.quote.items.map((item, index) => <li key={index}>{item.label}: {money(item.amountKobo)}</li>)}
          </ul>
          <p>Verified payments: {money(Number(order.paid_kobo))}</p>
          <p>Balance: {money(Math.max(0, order.quote.totalKobo - Number(order.paid_kobo)))}</p>
        </div>
      )}
      {order.rejection_reason && <p>Reason: {order.rejection_reason}</p>}
      {(!order.staff_notified_at || !order.acknowledged_at) && (
        <button className="btn btn--outline" type="button" disabled={busy} onClick={() => run("retry-request")}>Retry Request Emails</button>
      )}
      {order.status !== "pending" && !order.decision_notified_at && (
        <button className="btn btn--outline" type="button" disabled={busy} onClick={() => run("retry-decision")}>Retry Decision Email</button>
      )}
    </details>
  );
}

function DeliveryCard({ order, busy, act }) {
  const details = order.order_details;
  const [action, label] = deliveryActions[order.delivery_status];
  return (
    <details className="form staff-order">
      <summary>{details.demo ? "[Test] " : ""}{details.customerName} · {details.area.name} · {order.delivery_status}</summary>
      <p className="delivery-reference">Reference: {order.reference}</p>
      <p>{details.address} · <a href={`tel:${details.phone}`}>{details.phone}</a></p>
      {details.notes && <p>Instructions: {details.notes}</p>}
      <ul className="order-summary">
        {details.items.map((item) => <li key={item.id}>{item.quantity} × {item.name}</li>)}
      </ul>
      <p>{order.paid_at ? "Collected" : "Collect in person"}: {money(details.total * 100)}</p>
      <div className="staff-buttons">
        {!order.paid_at && <button className="btn btn--primary" type="button" disabled={busy} onClick={() => act("delivery", order.reference, action)}>{label}</button>}
        {!order.staff_notified_at && <button className="btn btn--outline" type="button" disabled={busy} onClick={() => act("delivery", order.reference, "retry-email")}>Retry Staff Email</button>}
      </div>
    </details>
  );
}

function Staff() {
  const { hash } = useLocation();
  const [review, setReview] = useState(() => new URLSearchParams(hash.slice(1)).get("review"));
  const [key, setKey] = useState("");
  const [data, setData] = useState(null);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function headers(access, reviewToken) {
    return {
      Authorization: `Bearer ${access}`,
      ...(reviewToken ? { "X-Catering-Review": reviewToken } : {}),
    };
  }

  async function load(access, filter, reviewToken) {
    const result = await orderApi(`staff?date=${encodeURIComponent(filter)}`, { headers: headers(access, reviewToken) });
    setKey(access);
    setData(result);
  }

  async function run(work) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (failure) {
      setError(failure.message || "Please retry.");
      if (failure.status === 401) {
        setKey("");
        setData(null);
      }
    } finally {
      setBusy(false);
    }
  }

  function act(kind, reference, action, values) {
    run(async () => {
      const result = await orderApi("staff", {
        headers: headers(key, data.reviewedOrder === reference ? review : null),
        data: { kind, reference, action, ...values },
      });
      setMessage(result.notified === false || result.staffNotified === false || result.acknowledged === false
        ? "Saved. One or more emails still need to be sent."
        : "Saved.");
      await load(key, date, review);
    });
  }

  function clearReview() {
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setReview(null);
    setError("");
    if (key) run(() => load(key, date, null));
  }

  const approved = data?.catering.filter((order) => order.status === "approved" && order.order_details.eventDate === date).length;
  const selectedDate = data?.catering.find((order) => order.reference === data.reviewedOrder)?.order_details.eventDate;
  const approvedReviewDate = data?.catering.filter((order) => order.status === "approved" && order.order_details.eventDate === selectedDate).length;
  return (
    <>
      <Seo title="Staff Orders" />
      <PageHero crumb="Staff" eyebrow="Missbees Staff" title="Orders and Catering" />
      <section className="section section--cream">
        <div className="container delivery-checkout">
          {!data && (
            <form className="form" onSubmit={(event) => {
              event.preventDefault();
              const access = new FormData(event.currentTarget).get("key");
              run(() => load(access, date, review));
            }}>
              <label className="form-group">
                <span className="form-label">Staff access key</span>
                <input className="form-control" name="key" type="password" autoComplete="current-password" required />
              </label>
              <button className="btn btn--primary" type="submit" disabled={busy}>Sign In</button>
            </form>
          )}
          {review && <button className="btn btn--outline" type="button" disabled={busy} onClick={clearReview}>Close Email Review Link</button>}
          {error && <p className="notice" role="alert">{error}</p>}
          {message && <p className="notice" role="status">{message}</p>}
          {data && (
            <>
              <div className="staff-buttons">
                <button className="btn btn--outline" type="button" disabled={busy} onClick={() => run(() => load(key, date, review))}>Refresh Orders</button>
                <button className="btn btn--outline" type="button" disabled={busy} onClick={() => { setKey(""); setData(null); setMessage(""); setError(""); }}>Sign Out</button>
              </div>
              <h2>Catering Schedule</h2>
              <form className="staff-buttons" onSubmit={(event) => {
                event.preventDefault();
                run(() => load(key, date, review));
              }}>
                <label className="form-group">
                  <span className="form-label">Filter by event date</span>
                  <input className="form-control" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                </label>
                <button className="btn btn--primary" type="submit" disabled={busy}>Show Schedule</button>
              </form>
              <p>Plan for around five events per day. Check guest counts, times, travel and staffing before approving.</p>
              {date && <p>Approved on {date}: {approved}</p>}
              {selectedDate && date !== selectedDate && <p>Approved on {selectedDate} (email review): {approvedReviewDate}</p>}
              {!data.catering.length && <p>No catering requests to show.</p>}
              {data.catering.map((order) => (
                <CateringCard key={order.reference} order={order} active={data.reviewedOrder === order.reference} busy={busy} act={act} />
              ))}
              <h2>Latest Delivery Orders</h2>
              {!data.delivery.length && <p>No delivery orders yet.</p>}
              {data.delivery.map((order) => <DeliveryCard key={order.reference} order={order} busy={busy} act={act} />)}
            </>
          )}
        </div>
      </section>
    </>
  );
}

export default Staff;
