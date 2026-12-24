import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Button from "../components/Button";
import FilterBar from "../components/FilterBar";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import Icon from "../components/icons";
import { OrderNotice, OrderReceipt, OrderStep } from "../components/OrderUI";
import { nigeriaToday } from "../data/catering";
import menu, { categories } from "../data/menu";
import { menuPrice } from "../order-api";
import useDeliveryAvailability from "../useDeliveryAvailability";

const fields = [
  { name: "customerName", label: "Full name", autoComplete: "name", minLength: 2, maxLength: 100 },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", minLength: 7, maxLength: 30 },
  { name: "address", label: "Street address", autoComplete: "street-address", minLength: 5, maxLength: 250 },
];
const basketKey = "missbees-delivery-basket";
const requestKey = "missbees-delivery-request";
const receiptKey = "missbees-delivery-last-receipt";

function loadRequestId() {
  try {
    return sessionStorage.getItem(requestKey);
  } catch {
    return null;
  }
}

function loadLastReceipt() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(receiptKey));
    return saved?.requestId && saved.receipt?.reference ? saved : null;
  } catch {
    return null;
  }
}

function loadBasket() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(basketKey));
    if (!saved || saved.expiresAt < Date.now()) return {};
    return Object.fromEntries(menu.flatMap(({ id }) => {
      const quantity = saved.quantities?.[id];
      return Number.isInteger(quantity) && quantity > 0 && quantity <= 20 ? [[id, quantity]] : [];
    }));
  } catch {
    return {};
  }
}

function Delivery() {
  const location = useLocation();
  const navigate = useNavigate();
  const selectedDish = menu.find((item) => item.id === location.state?.dishId);
  const [config, setConfig] = useDeliveryAvailability();
  const [category, setCategory] = useState(selectedDish?.category || "All");
  const [fulfillment, setFulfillment] = useState("delivery");
  const [quantities, setQuantities] = useState(() => {
    const basket = loadBasket();
    if (selectedDish) basket[selectedDish.id] ||= 1;
    return basket;
  });
  const [requestId, setRequestId] = useState(loadRequestId);
  const [recovering, setRecovering] = useState(Boolean(requestId));
  const [receipt, setReceipt] = useState(null);
  const [lastReceipt, setLastReceipt] = useState(loadLastReceipt);
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const sendingRef = useRef(false);
  const pickedDuringRecovery = useRef(recovering ? selectedDish?.id : null);

  useEffect(() => {
    if (selectedDish) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    }
  }, [selectedDish, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (receipt) return;
    try {
      sessionStorage.setItem(basketKey, JSON.stringify({ quantities, expiresAt: Date.now() + 2 * 60 * 60 * 1000 }));
    } catch {
      // Checkout works without browser storage.
    }
  }, [quantities, receipt]);

  const area = config?.areas?.[0];
  const pickup = fulfillment === "pickup";
  const receiptIsPickup = receipt?.fulfillment === "pickup";
  const items = menu.filter((item) => quantities[item.id] > 0);
  const soldOutIds = config?.soldOutIds ?? [];
  const hasSoldOutItems = items.some(({ id }) => soldOutIds.includes(id));
  const visibleItems = category === "All" ? menu : menu.filter((item) => item.category === category);
  const portions = items.reduce((count, item) => count + quantities[item.id], 0);
  const subtotal = items.reduce((total, item) => total + item.price * quantities[item.id], 0);
  const total = subtotal + (pickup ? 0 : area?.fee ?? 0);

  function updateQuantity(id, value) {
    const quantity = value === "" ? "" : Math.max(0, Math.min(20, Math.trunc(Number(value))));
    setQuantities((current) => ({ ...current, [id]: quantity }));
  }

  async function sendOrder(order) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError("");
    setNotice("");
    const checking = order.action === "recover";
    if (!checking) setPending(order);

    try {
      const response = await fetch("/api/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
        signal: AbortSignal.timeout(25000),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status >= 400 && response.status < 500) {
          setPending(null);
          if (result.code === "ORDER_ALREADY_SAVED") setRecovering(true);
          if (result.code === "DELIVERY_AVAILABILITY_CHANGED") {
            setConfig((previous) => ({ ...previous, ...result.availability }));
          }
        }
        setError(result.error || "Could not send the order. Please try again.");
        return;
      }
      if (result.found === false) {
        pickedDuringRecovery.current = null;
        setRecovering(false);
        setNotice("No saved order was found. Re-enter your order details to try again safely.");
        return;
      }
      const savedReceipt = { requestId: order.requestId, receipt: result };
      setLastReceipt(savedReceipt);
      try {
        const storedRequest = sessionStorage.getItem(requestKey);
        if (storedRequest === order.requestId) {
          sessionStorage.setItem(receiptKey, JSON.stringify(savedReceipt));
          sessionStorage.removeItem(requestKey);
          sessionStorage.removeItem(basketKey);
        } else if (receipt && !storedRequest && loadLastReceipt()?.requestId === order.requestId) {
          sessionStorage.setItem(receiptKey, JSON.stringify(savedReceipt));
        }
      } catch {
        // The receipt remains available on this screen when storage is unavailable.
      }
      if (!receipt) {
        const nextDish = pickedDuringRecovery.current;
        setQuantities(nextDish ? { [nextDish]: 1 } : {});
        pickedDuringRecovery.current = null;
        setRequestId(null);
      }
      setReceipt(result);
      setRecovering(false);
      setPending(null);
    } catch {
      setError(checking
        ? "We couldn’t check your previous order. Please try again."
        : "We couldn’t check whether the request reached Missbees. Use Retry to send it again without creating a second order.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (sendingRef.current || pending || recovering || receipt || !config?.canOrder || config.paused || hasSoldOutItems) return;
    if (!items.length || (!pickup && !area) || (pickup && !config.pickup)) {
      setError("Choose at least one dish and an available order option.");
      return;
    }
    const id = requestId || crypto.randomUUID();
    setRequestId(id);
    try {
      sessionStorage.setItem(requestKey, id);
    } catch {
      // Retry still works on this screen when browser storage is unavailable.
    }
    sendOrder({
      ...Object.fromEntries(new FormData(event.currentTarget)),
      requestId: id,
      fulfillment,
      ...(!pickup && { areaId: area.id }),
      expectedTotal: total,
      items: items.map(({ id }) => ({ id, quantity: quantities[id] })),
    });
  }

  function checkOrder() {
    sendOrder({ action: "recover", requestId: receipt ? lastReceipt.requestId : requestId });
  }

  function startNewOrder() {
    setReceipt(null);
    setError("");
  }

  return (
    <>
      <Seo title="Order Food" description="Order from Missbees in Maiduguri and pay in person." />
      <PageHero
        crumb="Order Food"
        eyebrow="Missbees Kitchen"
        title="Order Food"
        sub={config?.pickup ? "Choose delivery or request a pickup time. Pay in person." : "Choose your dishes and pay in person when your order is delivered."}
        compact
      />
      <section className="section section--cream order-section">
        <div className={`container order-shell${config?.enabled && !receipt && !recovering ? "" : " order-shell--narrow"}`}>
          {!config && <OrderNotice role="status">Checking order availability…</OrderNotice>}
          {config && !config.enabled && (
            <div className="order-card order-empty">
              <span className="order-emblem"><Icon name="chef" /></span>
              <h2>Online food orders are currently unavailable</h2>
              <p className="order-muted">You can still explore the menu or ask a question about delivery.</p>
              <Button to="/menu">Browse the Menu</Button>
              <Button to="/contact" variant="outline">Ask About Delivery</Button>
            </div>
          )}
          {config?.demo && (
            <OrderNotice><strong>Preview only.</strong> Test orders will not be fulfilled.</OrderNotice>
          )}
          {config?.paused && !receipt && <OrderNotice role="status">Food orders are paused. You can browse the menu or check a previous order.</OrderNotice>}
          {recovering && (
            <div className="order-card order-empty">
              <h2>Check your previous order</h2>
              <p className="order-muted">Check whether your last request was saved before placing another one.</p>
              {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
              <button type="button" className="btn btn--primary" disabled={sending} onClick={checkOrder}>{sending ? "Checking…" : "Check order"}</button>
            </div>
          )}
          {receipt && (
            <OrderReceipt title={receiptIsPickup ? (receipt.demo ? "Test pickup order saved" : "Pickup request received") : (receipt.demo ? "Test order saved" : "Delivery request received")} reference={receipt.reference}>
              <p>{receipt.demo ? "This is a test order and won’t be fulfilled." : receiptIsPickup
                ? "Wait for staff to confirm your pickup time and location before setting out."
                : "Your request is awaiting review. Staff will contact you to confirm availability, your address, and a delivery estimate. Keep this reference for follow-up."}</p>
              {receiptIsPickup && (
                <dl className="order-facts">
                  <div><dt>Requested pickup</dt><dd>{receipt.pickupDate} at {receipt.pickupTime} WAT</dd></div>
                  <div><dt>Pickup location</dt><dd>{receipt.pickupLocation}</dd></div>
                </dl>
              )}
              <ul className="order-lines order-lines--light">
                {receipt.items.map((item) => <li key={item.id}><span>{item.quantity} × {item.name}</span><strong>{menuPrice(item.unitPrice * item.quantity)}</strong></li>)}
              </ul>
              {receiptIsPickup ? <p>No delivery fee for pickup.</p> : <p>Delivery fee: {menuPrice(receipt.deliveryFee)}</p>}
              <p className="order-receipt__total">Amount due in person at {receiptIsPickup ? "pickup" : "delivery"}: <strong>{menuPrice(receipt.total)}</strong></p>
              {!receipt.notified && <OrderNotice>Staff notification is pending. Use Retry below to send it again.</OrderNotice>}
            </OrderReceipt>
          )}
          {config?.enabled && !receipt && !recovering && (
            <form className="order-layout" onSubmit={submit} aria-busy={sending}>
              <div className="order-mobile-basket">
                <p aria-live="polite"><strong>{portions} {portions === 1 ? "portion" : "portions"}</strong><span>{portions ? `${menuPrice(total)} ${pickup ? "for pickup" : "incl. delivery"}` : menuPrice(0)}</span></p>
                <a href="#delivery-details">Order details <span aria-hidden="true">↓</span></a>
              </div>
              <div className="order-stack">
                <OrderStep number="01" title="Choose your dishes" description="Use + and − to set the number of portions." disabled={Boolean(pending)}>
                  <FilterBar label="Filter delivery menu" categories={categories} active={category} onChange={setCategory} />
                  <div className="order-menu">
                    {visibleItems.map((item) => {
                      const quantity = quantities[item.id] || 0;
                      const soldOut = soldOutIds.includes(item.id);
                      return (
                        <div className={`order-dish${quantity ? " order-dish--selected" : ""}`} key={item.id}>
                          <img src={item.image} alt="" width="52" height="52" loading="lazy" decoding="async" />
                          <div className="order-dish__info">
                              <label htmlFor={`quantity-${item.id}`}>{item.name}</label>
                              <span>{menuPrice(item.price)}</span>
                              {soldOut && <span className="order-badge order-badge--neutral">Sold out</span>}
                          </div>
                          <div className="order-quantity">
                            <button type="button" aria-label={`Remove one ${item.name}`} disabled={!quantity} onClick={() => updateQuantity(item.id, quantity - 1)}>−</button>
                            <input id={`quantity-${item.id}`} type="number" min="0" max="20" value={quantities[item.id] ?? ""} placeholder="0" disabled={soldOut} onChange={(event) => updateQuantity(item.id, event.target.value)} />
                            <button type="button" aria-label={`Add one ${item.name}`} disabled={soldOut || quantity >= 20} onClick={() => updateQuantity(item.id, quantity + 1)}>+</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </OrderStep>
                <OrderStep id="delivery-details" number="02" title="Order details" description="Leave a phone number staff can use to confirm your order." disabled={Boolean(pending)}>
                  {config.pickup && (
                    <fieldset className="order-choice-group">
                      <legend>How would you like to get your order?</legend>
                      <div className="order-choices">
                        <label className="order-choice">
                          <input type="radio" name="fulfillment" value="delivery" checked={!pickup} onChange={(event) => setFulfillment(event.target.value)} />
                          <span><strong>Delivery</strong><small>{menuPrice(area?.fee ?? 0)} across Maiduguri</small></span>
                        </label>
                        <label className="order-choice">
                          <input type="radio" name="fulfillment" value="pickup" checked={pickup} onChange={(event) => setFulfillment(event.target.value)} />
                          <span><strong>Pickup</strong><small>No delivery fee. Pay on collection.</small></span>
                        </label>
                      </div>
                    </fieldset>
                  )}
                  <div className="form__grid">
                    {fields.filter(({ name }) => !pickup || name !== "address").map(({ label, name, ...attributes }) => (
                      <div className="form-group" key={name}>
                        <label className="form-label" htmlFor={`delivery-${name}`}>{label}</label>
                        <input id={`delivery-${name}`} name={name} className="form-control" required {...attributes} />
                      </div>
                    ))}
                    {pickup && (
                      <>
                        <label className="form-group">
                          <span className="form-label">Preferred pickup date</span>
                          <input className="form-control" type="date" name="pickupDate" min={nigeriaToday()} required />
                        </label>
                        <label className="form-group">
                          <span className="form-label">Preferred pickup time (WAT)</span>
                          <input className="form-control" type="time" name="pickupTime" required />
                        </label>
                        <div className="form-group--full">
                          <OrderNotice><strong>{config.pickup.location}.</strong> Pickup hours will be confirmed. The requested time is not a confirmed collection slot.</OrderNotice>
                        </div>
                      </>
                    )}
                    <div className="form-group form-group--full">
                      <label className="form-label" htmlFor="delivery-notes">{pickup ? "Pickup instructions" : "Landmark or instructions"} <span className="order-muted">(optional)</span></label>
                      <textarea id="delivery-notes" name="notes" className="form-control" rows="2" maxLength="300" />
                    </div>
                  </div>
                </OrderStep>
              </div>
              <aside className="order-panel order-panel--sticky" aria-label="Order summary">
                <p className="order-kicker"><Icon name="chef" /> Your basket</p>
                <h2>Order summary</h2>
                {items.length ? (
                  <ul className="order-lines">
                    {items.map((item) => (
                      <li key={item.id}>
                        <span>
                          {quantities[item.id]} × {item.name}
                          {soldOutIds.includes(item.id) && (
                            <button type="button" className="btn btn--outline order-basket-remove" disabled={Boolean(pending)} onClick={() => updateQuantity(item.id, 0)}>
                              Remove {item.name}
                            </button>
                          )}
                        </span>
                        <strong>{menuPrice(item.price * quantities[item.id])}</strong>
                      </li>
                    ))}
                  </ul>
                ) : <p className="order-panel__muted">Your basket is empty. Add a dish to get started.</p>}
                <dl className="order-totals" aria-live="polite">
                  <div><dt>Food subtotal</dt><dd>{menuPrice(subtotal)}</dd></div>
                  {pickup ? <div><dt>Delivery fee</dt><dd>None for pickup</dd></div> : <div><dt>Flat Maiduguri delivery fee</dt><dd>{area ? menuPrice(area.fee) : "—"}</dd></div>}
                  <div className="order-totals__total"><dt>Total due in person</dt><dd>{items.length ? menuPrice(total) : "—"}</dd></div>
                </dl>
                <p className="order-panel__muted">{pickup ? "Pay when you collect your order. Staff will confirm your requested time." : "Pay when your order is delivered."}</p>
                {notice && <OrderNotice role="status">{notice}</OrderNotice>}
                {error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
                {hasSoldOutItems && <OrderNotice role="status">Remove sold-out dishes from your basket to continue.</OrderNotice>}
                <div className="order-panel__action">
                  {pending ? (
                    <button type="button" className="btn btn--gold" disabled={sending} onClick={() => sendOrder(pending)}>{sending ? "Sending…" : "Retry Order"}</button>
                  ) : (
                    <button type="submit" className="btn btn--gold" disabled={!config.canOrder || config.paused || hasSoldOutItems}>{pickup ? "Request pickup" : config.demo ? "Place test order" : "Place delivery order"}</button>
                  )}
                  {!config.canOrder && <p className="order-panel__muted">Test submission is unavailable until the order service is configured.</p>}
                </div>
              </aside>
            </form>
          )}
          {receipt && error && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
          {receipt && !receipt.notified && <button type="button" className="btn btn--primary order-self-start" disabled={sending} onClick={checkOrder}>{sending ? "Sending…" : "Retry notification"}</button>}
          {receipt && <button type="button" className="btn btn--outline order-self-start" disabled={sending} onClick={startNewOrder}>{items.length ? "Back to basket" : "Start new order"}</button>}
          {!receipt && !recovering && !pending && lastReceipt && (
            <button type="button" className="btn btn--outline order-self-start" onClick={() => setReceipt(lastReceipt.receipt)}>View last receipt</button>
          )}
        </div>
      </section>
    </>
  );
}

export default Delivery;
