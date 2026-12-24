import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import Icon from "../components/icons";
import { CopyOrderValue, OrderNotice } from "../components/OrderUI";
import { quoteItemDescriptionLimit } from "../data/catering";
import menu from "../data/menu";
import { money, orderApi } from "../order-api";

const deliveryActions = {
  received: ["accept", "Accept delivery"],
  accepted: ["dispatch", "Mark dispatched"],
  dispatched: ["deliver", "Mark delivered"],
  delivered: ["collect", "Record payment collected"],
  ready: ["pickup", "Mark picked up"],
  picked_up: ["collect", "Record payment collected"],
};

const statuses = {
  pending: ["Awaiting review", "gold"],
  approved: ["Approved", "success"],
  rejected: ["Declined", "neutral"],
  received: ["New order", "gold"],
  accepted: ["Accepted", "success"],
  declined: ["Declined", "neutral"],
  cancelled: ["Cancelled", "neutral"],
  dispatched: ["Dispatched", "gold"],
  ready: ["Ready for pickup", "gold"],
  picked_up: ["Picked up", "success"],
  delivered: ["Delivered", "success"],
  collected: ["Payment collected", "success"],
  unpaid: ["Unpaid", "neutral"],
  partial: ["Partially paid", "gold"],
  paidInFull: ["Paid in full", "success"],
};

const initialFilters = { search: "", date: "", cateringStatus: "", deliveryStatus: "", fulfillment: "", cateringPage: 1, deliveryPage: 1 };
const dateTime = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
});
const decisions = {
  approve: ["Review the quote", "Send Quote"],
  reject: ["Decline this request?", "Decline Request"],
  collect: ["Record payment for this order", "Record Payment"],
  accept: ["Accept this delivery?", "Accept Delivery"],
  decline: ["Decline this delivery?", "Decline Delivery"],
  cancel: ["Cancel this delivery?", "Cancel Delivery"],
};

function newLine() {
  return { id: crypto.randomUUID(), label: "", amount: "" };
}

function decisionItems(lines) {
  return lines.map(({ label, amount }) => {
    const description = label.trim();
    if (description.length < 2 || description.length > quoteItemDescriptionLimit) {
      throw new Error(`Each item description must be 2–${quoteItemDescriptionLimit} characters.`);
    }
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount)) {
      throw new Error("Enter a valid naira amount with at most two decimal places.");
    }
    const [naira, kobo = ""] = amount.split(".");
    const amountKobo = Number(naira) * 100 + Number(kobo.padEnd(2, "0"));
    if (amountKobo < 1 || amountKobo > 100_000_000_000) throw new Error("Enter an amount between ₦0.01 and ₦1,000,000,000.");
    return { label: description, amountKobo };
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
    <div className="staff-editors">
      <form onSubmit={approve} className="staff-editor" aria-label={`Quote for ${order.reference}`}>
        <div>
          <h3>Prepare quote</h3>
          <p className="order-muted">Add the amounts you want the customer to see on their quote.</p>
        </div>
        {lines.map((line) => (
          <div key={line.id} className="staff-quote-line">
            <div className="form-group staff-quote-description">
              <label className="form-label" htmlFor={`quote-item-${line.id}`}>Item</label>
              <textarea
                id={`quote-item-${line.id}`}
                className="form-control"
                required
                rows="3"
                minLength="2"
                maxLength={quoteItemDescriptionLimit}
                value={line.label}
                onChange={(event) => changeLine(line.id, "label", event.target.value)}
                aria-describedby={`quote-item-count-${line.id}`}
              />
              <small className="order-muted" id={`quote-item-count-${line.id}`}>{line.label.length} / {quoteItemDescriptionLimit} characters</small>
            </div>
            <label className="form-group">
              <span className="form-label">Line total (₦)</span>
              <input className="form-control" required inputMode="decimal" maxLength="13" value={line.amount} onChange={(event) => changeLine(line.id, "amount", event.target.value)} />
            </label>
            {lines.length > 1 && <button type="button" className="btn btn--outline" disabled={busy} onClick={() => setLines((current) => current.filter(({ id }) => id !== line.id))}>Remove item</button>}
          </div>
        ))}
        <div className="staff-buttons">
          <button className="btn btn--outline" type="button" disabled={busy || lines.length >= 25} onClick={() => setLines((current) => [...current, newLine()])}>Add item</button>
          <button className="btn btn--primary" type="submit" disabled={busy}>Approve and Send Quote</button>
        </div>
        {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
      </form>
      <form className="staff-editor" onSubmit={(event) => { event.preventDefault(); act("reject", { reason }); }}>
        <h3>Decline this request</h3>
        <label className="form-group">
          <span className="form-label">Reason to decline (optional, sent to customer)</span>
          <textarea className="form-control" maxLength="500" rows="2" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <button className="btn btn--outline order-self-start" type="submit" disabled={busy}>Decline Request</button>
      </form>
    </div>
  );
}

function StaffOrderSummary({ title, description, status, paymentStatus, emailPending, demo }) {
  const [label, tone] = statuses[status];
  const paymentBadge = statuses[paymentStatus];
  return (
    <summary className="staff-order__summary">
      <span className="staff-order__name"><strong>{title}</strong><small>{description}</small></span>
      <span className="staff-order__badges">
        {demo && <span className="order-badge order-badge--neutral">Test</span>}
        <span className={`order-badge order-badge--${tone}`}>{label}</span>
        {emailPending && <span className="order-badge order-badge--gold">Email pending</span>}
        {paymentBadge && <span className={`order-badge order-badge--${paymentBadge[1]}`}>{paymentBadge[0]}</span>}
      </span>
      <span className="staff-order__chevron" aria-hidden="true" />
    </summary>
  );
}

function StaffConfirmation({ decision, onCancel, onConfirm }) {
  const ref = useRef(null);
  const { order, action, values } = decision;
  const details = order.order_details;
  const [reason, setReason] = useState("");
  const [deliveryTitle, deliveryLabel] = decisions[action];
  const pickup = details.fulfillment === "pickup";
  const title = pickup ? deliveryTitle.replace("delivery", "pickup") : deliveryTitle;
  const confirmLabel = pickup ? deliveryLabel.replace("Delivery", "Pickup") : deliveryLabel;
  const closingDelivery = action === "decline" || action === "cancel";
  const isDecline = closingDelivery || action === "reject";
  const quoteTotal = (values?.items || []).reduce((sum, item) => sum + item.amountKobo, 0);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className={`staff-confirmation${isDecline ? " staff-confirmation--warning" : ""}`} aria-labelledby="staff-confirmation-title" onCancel={(event) => {
      event.preventDefault();
      onCancel();
    }}>
      <header className="staff-confirmation__header">
        <span className="order-emblem" aria-hidden="true"><Icon name="briefcase" /></span>
        <div><p className="order-kicker">Confirm staff action</p><h2 id="staff-confirmation-title">{title}</h2></div>
      </header>
      <p className="staff-confirmation__customer"><strong>Customer:</strong> {details.customerName}{details.eventDate ? ` · Event on ${details.eventDate} at ${details.eventTime} WAT` : ""}</p>
      {action === "approve" && (
        <>
          <ul className="order-lines order-lines--light">
            {values.items.map((item, index) => <li key={index}><span className="quote-item-description">{item.label}</span><strong>{money(item.amountKobo)}</strong></li>)}
          </ul>
          <p><strong>Total: {money(quoteTotal)}</strong>. {details.demo ? "The quote email follows the staging recipient settings." : "The customer will receive this quote by email."}</p>
        </>
      )}
      {action === "reject" && <p>The customer will be notified by email.{values?.reason ? ` Reason: ${values.reason}` : ""}</p>}
      {action === "accept" && <p>{pickup
        ? `Confirm the pickup location and requested time (${details.pickupDate} at ${details.pickupTime} WAT) with the customer before preparing the order.`
        : "Confirm availability, the address, and a delivery estimate with the customer before preparing the order."}</p>}
      {action === "collect" && (
        <>
          <p className="order-reference"><strong>Order reference:</strong> {order.reference}</p>
          <p><strong>Amount to record:</strong> {money(details.total * 100)}</p>
          <p>{pickup
            ? "Has the cashier confirmed that this amount was paid on pickup? If not, go back and leave the order marked as unpaid."
            : "Has the rider or cashier confirmed that this amount was collected in person? If not, go back and leave the order marked as unpaid."}</p>
        </>
      )}
      <form className="order-stack" onSubmit={(event) => {
        event.preventDefault();
        onConfirm(closingDelivery ? { reason: reason.trim() } : values);
      }}>
        {closingDelivery && (
          <label className="form-group">
            <span className="form-label">Reason</span>
            <textarea className="form-control" required minLength="2" maxLength="250" rows="2" value={reason} onChange={(event) => setReason(event.target.value)} />
            <span className="order-muted">Record the reason and contact the customer to let them know.</span>
          </label>
        )}
        <div className="staff-buttons staff-confirmation__actions">
          <button type="button" className="btn btn--outline" onClick={onCancel}>Go Back</button>
          <button type="submit" className="btn btn--primary" disabled={closingDelivery && reason.trim().length < 2}>{confirmLabel}</button>
        </div>
      </form>
    </dialog>
  );
}

function CustomerQuoteLink({ getLink, busy }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function showLink() {
    setLoading(true);
    setError("");
    try {
      const result = await getLink();
      setUrl(result.quoteUrl);
    } catch (failure) {
      setError(failure.message || "Couldn’t open this quote link.");
    } finally {
      setLoading(false);
    }
  }

  return url ? (
    <div className="staff-editor">
      <label className="form-group">
        <span className="form-label">Private customer quote link</span>
        <input className="form-control" value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
      </label>
      <p className="order-muted">Share only with the intended recipient. For a protected Preview, they also need access to the demo deployment.</p>
      <div className="staff-buttons">
        <CopyOrderValue value={url} label="Copy Quote Link" />
        <a className="btn btn--outline" href={url} target="_blank" rel="noopener noreferrer">Open Customer Quote</a>
      </div>
    </div>
  ) : (
    <>
      <button type="button" className="btn btn--outline order-self-start" onClick={showLink} disabled={busy || loading}>
        {loading ? "Opening Quote Link…" : "Show Customer Quote Link"}
      </button>
      {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
    </>
  );
}

function CateringCard({ order, active, busy, act, getQuoteLink }) {
  const details = order.order_details;
  const paid = Number(order.paid_kobo);
  const balance = Math.max(0, (order.quote?.totalKobo ?? 0) - paid);
  const paymentStatus = order.quote && (balance === 0 ? "paidInFull" : paid > 0 ? "partial" : "unpaid");
  const payments = order.payment_history ?? [];
  const emailPending = !order.staff_notified_at || !order.acknowledged_at || (order.status !== "pending" && !order.decision_notified_at);
  const run = (action, data) => act("catering", order.reference, action, data);
  return (
    <details className="order-card staff-order" open={active ? true : undefined}>
      <StaffOrderSummary title={details.eventType} description={`${details.eventDate} · ${details.eventTime} WAT · ${details.city}, ${details.state}`} status={order.status} paymentStatus={paymentStatus} emailPending={emailPending} demo={details.demo} />
      <div className="staff-order__body">
        <dl className="order-facts">
          <div><dt>Booking</dt><dd>{details.kind === "custom" ? "Custom" : "Standard"} catering · {details.guests} guests</dd></div>
          <div><dt>Venue</dt><dd>{details.venue}, {details.city}, {details.state}</dd></div>
          <div><dt>Customer</dt><dd>{details.customerName} · <a href={`tel:${details.phone}`}>{details.phone}</a><br />{details.email}</dd></div>
          <div><dt>Reference</dt><dd className="order-reference">{order.reference}</dd></div>
          <div><dt>Request received</dt><dd>{dateTime.format(new Date(order.created_at))} WAT</dd></div>
        </dl>
        {Object.entries(details.selections ?? {}).map(([group, items]) => items.length > 0 && <p key={group}><strong className="staff-field-name">{group}:</strong> {items.join(", ")}</p>)}
        {details.notes && <p><strong>Customer notes:</strong> {details.notes}</p>}
        {order.status === "pending" && <QuoteEditor order={order} busy={busy} act={run} />}
        {order.quote && (
          <div className="staff-editor">
            <h3>Approved quote · {money(order.quote.totalKobo)}</h3>
            <ul className="order-lines order-lines--light">
              {order.quote.items.map((item, index) => <li key={index}><span className="quote-item-description">{item.label}</span><strong>{money(item.amountKobo)}</strong></li>)}
            </ul>
            <p>Verified payments: {money(paid)}</p>
            <p>Balance: {money(balance)}</p>
            <h4>Payment history</h4>
            {payments.length > 0 ? (
              <ul className="order-lines order-lines--light">
                {payments.map(({ reference, amountKobo, verifiedAt }) => (
                  <li key={reference}>
                    <span className="staff-order__name">
                      <span>Transaction: {reference.replace(/^monnify:/, "")}</span>
                      <small>Verified <time dateTime={verifiedAt}>{dateTime.format(new Date(verifiedAt))} WAT</time></small>
                    </span>
                    <strong>{money(amountKobo)}</strong>
                  </li>
                ))}
              </ul>
            ) : <p className="order-muted">No verified payments yet.</p>}
            <CustomerQuoteLink getLink={() => getQuoteLink(order.reference)} busy={busy} />
          </div>
        )}
        {order.rejection_reason && <p><strong>Reason:</strong> {order.rejection_reason}</p>}
        {(!order.staff_notified_at || !order.acknowledged_at) && (
          <button className="btn btn--outline order-self-start" type="button" disabled={busy} onClick={() => run("retry-request")}>Retry Request Emails</button>
        )}
        {order.status !== "pending" && !order.decision_notified_at && (
          <button className="btn btn--outline order-self-start" type="button" disabled={busy} onClick={() => run("retry-decision")}>Retry Decision Email</button>
        )}
      </div>
    </details>
  );
}

function DeliveryCard({ order, busy, act }) {
  const details = order.order_details;
  const pickup = details.fulfillment === "pickup";
  const status = order.delivery_status;
  const [action, label] = pickup && status === "accepted" ? ["ready", "Mark ready for pickup"] : deliveryActions[status] ?? [];
  const closed = status === "declined" || status === "cancelled";
  const canCancel = status === "accepted" || status === "dispatched" || status === "ready";
  return (
    <details className="order-card staff-order">
      <StaffOrderSummary
        title={details.customerName}
        description={pickup ? `Pickup · ${details.pickupDate} at ${details.pickupTime} WAT` : `Delivery · ${details.area.name}`}
        status={!pickup && order.paid_at ? "collected" : status}
        paymentStatus={pickup && order.paid_at ? "collected" : undefined}
        emailPending={!closed && !order.staff_notified_at} demo={details.demo}
      />
      <div className="staff-order__body">
        <dl className="order-facts">
          <div><dt>Reference</dt><dd className="order-reference">{order.reference}</dd></div>
          {pickup ? (
            <>
              <div><dt>Requested pickup</dt><dd>{details.pickupDate} at {details.pickupTime} WAT</dd></div>
              <div><dt>Pickup location</dt><dd>{details.pickupLocation}</dd></div>
              <div><dt>Customer phone</dt><dd><a href={`tel:${details.phone}`}>{details.phone}</a></dd></div>
            </>
          ) : <div><dt>Address and phone</dt><dd>{details.address} · <a href={`tel:${details.phone}`}>{details.phone}</a></dd></div>}
          <div><dt>Order received</dt><dd>{dateTime.format(new Date(order.created_at))} WAT</dd></div>
          {order.accepted_at && <div><dt>Accepted</dt><dd>{dateTime.format(new Date(order.accepted_at))} WAT</dd></div>}
          {closed && <div><dt>{statuses[status][0]}</dt><dd>{dateTime.format(new Date(order.delivery_status_changed_at))} WAT · {order.delivery_status_reason}</dd></div>}
        </dl>
        {details.notes && <p><strong>Instructions:</strong> {details.notes}</p>}
        {status === "ready" && <p className="order-muted">Contact the customer to let them know the order is ready.</p>}
        <ul className="order-lines order-lines--light">
          {details.items.map((item) => <li key={item.id}>{item.quantity} × {item.name}</li>)}
        </ul>
        {closed
          ? <p>No payment due.</p>
          : <p><strong>{order.paid_at ? "Collected" : "Collect in person"}:</strong> {money(details.total * 100)}</p>}
        <div className="staff-buttons">
          {action && !order.paid_at && <button className="btn btn--primary" type="button" disabled={busy} onClick={() => act("delivery", order.reference, action)}>{pickup ? label.replace("delivery", "pickup") : label}</button>}
          {status === "received" && <button className="btn btn--outline" type="button" disabled={busy} onClick={() => act("delivery", order.reference, "decline")}>Decline {pickup ? "pickup" : "delivery"}</button>}
          {canCancel && <button className="btn btn--outline" type="button" disabled={busy} onClick={() => act("delivery", order.reference, "cancel")}>Cancel {pickup ? "pickup" : "delivery"}</button>}
          {!closed && !order.staff_notified_at && <button className="btn btn--outline" type="button" disabled={busy} onClick={() => act("delivery", order.reference, "retry-email")}>Retry Staff Email</button>}
        </div>
      </div>
    </details>
  );
}

function DeliveryControls({ settings, busy, save }) {
  return (
    <details className="order-card order-card--padded staff-delivery-controls">
      <summary><strong>Order availability</strong> <span className={`order-badge order-badge--${settings.paused ? "gold" : "success"}`}>{settings.paused ? "Paused" : "Open for orders"}</span></summary>
      <div className="order-stack">
        <p className="order-muted">Pausing blocks new delivery and pickup orders. Staff can still manage existing orders.</p>
        <button type="button" className="btn btn--outline order-self-start" disabled={busy} onClick={() => save({ action: "set-paused", paused: !settings.paused })}>
          {settings.paused ? "Resume orders" : "Pause orders"}
        </button>
        <fieldset className="staff-availability" disabled={busy}>
          <legend>Sold-out dishes</legend>
          <p className="order-muted">Check a dish to stop accepting it for delivery or pickup.</p>
          {menu.map(({ id, name }) => (
            <label key={id} className="order-choice order-choice--small">
              <input type="checkbox" checked={settings.soldOutIds.includes(id)} onChange={(event) => save({ action: "set-sold-out", id, soldOut: event.target.checked })} />
              {name}
            </label>
          ))}
        </fieldset>
      </div>
    </details>
  );
}

function Staff() {
  const { hash } = useLocation();
  const [review, setReview] = useState(() => new URLSearchParams(hash.slice(1)).get("review"));
  const [key, setKey] = useState("");
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [refreshed, setRefreshed] = useState(null);
  const [decision, setDecision] = useState(null);
  const [view, setView] = useState("catering");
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
    const query = new URLSearchParams(filter);
    const result = await orderApi(`staff?${query}`, { headers: headers(access, reviewToken) });
    setKey(access);
    setData(result);
    setApplied(filter);
    setRefreshed(new Date());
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

  function performAction(kind, reference, action, values) {
    run(async () => {
      const result = await orderApi("staff", {
        headers: headers(key, data.reviewedOrder === reference ? review : null),
        data: { kind, reference, action, ...values },
      });
      setMessage(result.notified === false || result.staffNotified === false || result.acknowledged === false
        ? "Saved. One or more emails still need to be sent."
        : "Saved.");
      await load(key, applied, review);
    });
  }

  function saveDeliverySettings(values) {
    run(async () => {
      await orderApi("staff", { headers: headers(key), data: { kind: "delivery-settings", ...values } });
      await load(key, applied, review);
      setMessage("Order availability updated.");
    });
  }

  function getQuoteLink(reference) {
    return orderApi("staff", {
      headers: headers(key, data.reviewedOrder === reference ? review : null),
      data: { kind: "catering", reference, action: "quote-link" },
    });
  }

  function act(kind, reference, action, values) {
    if (Object.hasOwn(decisions, action)) {
      const order = data[kind].find((entry) => entry.reference === reference);
      if (order) setDecision({ kind, order, action, values });
      return;
    }
    performAction(kind, reference, action, values);
  }

  function clearReview() {
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setReview(null);
    setError("");
    if (key) run(() => load(key, applied, null));
  }

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  const currentPage = applied[`${view}Page`];
  const matches = Number(data?.[view][0]?.result_count || 0);
  const scheduleDate = applied.date || data?.catering.find((order) => order.reference === data.reviewedOrder)?.order_details.eventDate;

  function changePage(page) {
    run(() => load(key, { ...applied, [`${view}Page`]: page }, review));
  }

  return (
    <>
      <Seo title="Staff Orders" />
      <PageHero crumb="Staff" eyebrow="Missbees Staff" title="Orders and Catering" sub="Review event requests, send quotes, and manage food deliveries." compact />
      <section className="section section--cream order-section">
        <div className={`container order-shell${data ? "" : " order-shell--login"}`}>
          {!data && (
            <form className="order-card order-card--padded staff-login" aria-busy={busy} onSubmit={(event) => {
              event.preventDefault();
              const access = new FormData(event.currentTarget).get("key");
              run(() => load(access, initialFilters, review));
            }}>
              <div className="staff-login__intro">
                <span className="order-emblem"><Icon name="briefcase" /></span>
                <p className="order-kicker">Staff access only</p>
                <h2>Sign in to your dashboard</h2>
                <p className="order-muted">{review ? "Sign in to open the catering request from your email." : "Enter the staff access key to manage Missbees orders."}</p>
              </div>
              <label className="form-group">
                <span className="form-label">Staff access key</span>
                <input className="form-control" name="key" type="password" autoComplete="current-password" required />
              </label>
              {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
              <button className="btn btn--primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign In"}</button>
              {review && <button className="btn btn--outline" type="button" disabled={busy} onClick={clearReview}>Close Email Review Link</button>}
            </form>
          )}
          {data && (
            <>
              <div className="staff-toolbar">
                <div>
                  <p className="order-kicker">Staff workspace</p>
                  <h2>Order overview</h2>
                </div>
                <div className="staff-buttons">
                  <button className="btn btn--outline" type="button" disabled={busy} onClick={() => run(() => load(key, applied, review))}>Refresh Orders</button>
                  <button className="btn btn--dark" type="button" disabled={busy} onClick={() => { setKey(""); setData(null); setFilters(initialFilters); setMessage(""); setError(""); setView("catering"); }}>Sign Out</button>
                </div>
              </div>
              {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
              {message && <OrderNotice tone="success" role="status">{message}</OrderNotice>}
              {review && <OrderNotice><div className="staff-toolbar"><span>Opened from a catering review email.</span><button className="btn btn--outline" type="button" disabled={busy} onClick={clearReview}>Close Email Review Link</button></div></OrderNotice>}
              <dl className="staff-stats" aria-live="polite">
                <div className="order-card"><dt>Catering awaiting review</dt><dd>{data.totals.pending_catering}</dd></div>
                <div className="order-card"><dt>Food orders awaiting acceptance</dt><dd>{data.totals.received_delivery}</dd></div>
                <div className="order-card"><dt>Orders with emails pending</dt><dd>{Number(data.totals.email_pending_delivery ?? 0) + Number(data.totals.email_pending_catering ?? 0)}</dd></div>
              </dl>
              <p className="order-muted">Last updated: {dateTime.format(refreshed)} WAT</p>
              <div className="staff-switch" role="group" aria-label="Dashboard view">
                <button type="button" aria-pressed={view === "catering"} aria-controls="staff-catering" onClick={() => setView("catering")}>Catering</button>
                <button type="button" aria-pressed={view === "delivery"} aria-controls="staff-delivery" onClick={() => setView("delivery")}>Delivery &amp; pickup</button>
              </div>
              <form className="order-card order-card--padded staff-buttons" onSubmit={(event) => {
                event.preventDefault();
                run(() => load(key, { ...filters, cateringPage: 1, deliveryPage: 1 }, review));
              }}>
                <label className="form-group staff-search">
                  <span className="form-label">Reference, name, or phone</span>
                  <input className="form-control" type="search" value={filters.search} maxLength={100} onChange={(event) => updateFilter("search", event.target.value)} />
                </label>
                <div className="form-group">
                  <label className="form-label" htmlFor="staff-order-status">Status</label>
                  {view === "catering" ? (
                    <select id="staff-order-status" className="form-control" value={filters.cateringStatus} onChange={(event) => updateFilter("cateringStatus", event.target.value)}>
                      <option value="">All catering statuses</option>
                      <option value="pending">Awaiting review</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Declined</option>
                      <option value="email-pending">Email pending</option>
                    </select>
                  ) : (
                    <select id="staff-order-status" className="form-control" value={filters.deliveryStatus} onChange={(event) => updateFilter("deliveryStatus", event.target.value)}>
                      <option value="">All food order statuses</option>
                      <option value="active">Active orders</option>
                      <option value="received">Awaiting acceptance</option>
                      <option value="accepted">Accepted</option>
                      <option value="dispatched">Dispatched</option>
                      <option value="ready">Ready for pickup</option>
                      <option value="picked_up">Picked up</option>
                      <option value="unpaid">Handed over, unpaid</option>
                      <option value="collected">Payment collected</option>
                      <option value="declined">Declined</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="email-pending">Email pending</option>
                    </select>
                  )}
                </div>
                {view === "delivery" && <div className="form-group">
                  <label className="form-label" htmlFor="staff-fulfillment">Order type</label>
                  <select id="staff-fulfillment" className="form-control" value={filters.fulfillment} onChange={(event) => updateFilter("fulfillment", event.target.value)}>
                    <option value="">Delivery and pickup</option>
                    <option value="delivery">Delivery</option>
                    <option value="pickup">Pickup</option>
                  </select>
                </div>}
                {view === "catering" && <label className="form-group">
                  <span className="form-label">Event date</span>
                  <input className="form-control" type="date" value={filters.date} onChange={(event) => updateFilter("date", event.target.value)} />
                </label>}
                <button className="btn btn--primary" type="submit" disabled={busy}>Apply Filters</button>
                <button className="btn btn--outline" type="button" disabled={busy} onClick={() => { setFilters(initialFilters); run(() => load(key, initialFilters, review)); }}>Clear Filters</button>
              </form>
              <section id="staff-catering" className="staff-workspace" hidden={view !== "catering"} aria-busy={busy}>
                <div className="order-card order-card--padded">
                  <h2>Catering schedule</h2>
                  <p className="order-muted">Plan for around five events per day. Check travel, timing, and staffing before approving.</p>
                </div>
                {scheduleDate && <p className="order-muted">Approved on {scheduleDate}: {data.totals.approved_date}</p>}
                {!data.catering.length && <OrderNotice>No catering requests to show.</OrderNotice>}
                {data.catering.map((order) => (
                  <CateringCard key={order.reference} order={order} active={data.reviewedOrder === order.reference} busy={busy} act={act} getQuoteLink={getQuoteLink} />
                ))}
              </section>
              {(matches > data.pageSize || currentPage > 1) && (
                <div className="staff-buttons" role="group" aria-label="Order pages">
                  <button className="btn btn--outline" type="button" disabled={busy || currentPage === 1} onClick={() => changePage(currentPage - 1)}>Previous Page</button>
                  <span className="order-muted">Page {currentPage}{matches > 0 ? ` of ${Math.ceil(matches / data.pageSize)}` : ""}</span>
                  <button className="btn btn--outline" type="button" disabled={busy || currentPage * data.pageSize >= matches} onClick={() => changePage(currentPage + 1)}>Next Page</button>
                </div>
              )}
              {decision && <StaffConfirmation decision={decision} onCancel={() => setDecision(null)} onConfirm={(values) => {
                setDecision(null);
                performAction(decision.kind, decision.order.reference, decision.action, values);
              }} />}
              <section id="staff-delivery" className="staff-workspace" hidden={view !== "delivery"} aria-busy={busy}>
                {data.deliveryAvailability && <DeliveryControls settings={data.deliveryAvailability} busy={busy} save={saveDeliverySettings} />}
                <div className="order-card order-card--padded">
                  <h2>Food orders</h2>
                  <p className="order-muted">Track deliveries, pickups, and payments collected in person.</p>
                  <p className="order-muted">{data.totals.active_delivery} active · {data.totals.unpaid_delivery} handed over and unpaid</p>
                </div>
                {!data.delivery.length && <OrderNotice>No food orders to show.</OrderNotice>}
                {data.delivery.map((order) => <DeliveryCard key={order.reference} order={order} busy={busy} act={act} />)}
              </section>
            </>
          )}
        </div>
      </section>
    </>
  );
}

export default Staff;
