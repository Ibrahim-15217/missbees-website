import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import Icon from "../components/icons";
import { OrderNotice } from "../components/OrderUI";
import { minimumDepositRate } from "../data/catering";
import { money, orderApi } from "../order-api";

const returnQuoteKey = "missbees-monnify-return-quote";

function CateringQuote() {
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(hash.slice(1)).get("quote");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState("full");
  const [depositAmount, setDepositAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [checking, setChecking] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (token || !new URLSearchParams(search).has("paymentReference")) return;
    try {
      const previous = sessionStorage.getItem(returnQuoteKey);
      if (!previous) return;
      sessionStorage.removeItem(returnQuoteKey);
      navigate({ pathname: "/pay", search: "?returned=1", hash: `quote=${encodeURIComponent(previous)}` }, { replace: true });
    } catch {
      // The customer can reopen the original quote link if storage is unavailable.
    }
  }, [token, search, navigate]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    const refresh = () => orderApi("catering", { headers: { "X-Catering-Quote": token }, signal: controller.signal })
      .then((quote) => {
        setResult({ token, quote });
        setError("");
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [token]);

  const order = result?.token === token ? result.quote : null;
  const balance = order ? Math.max(0, order.quote.totalKobo - order.paidKobo) : 0;
  const deposit = order ? Math.ceil(order.quote.totalKobo * minimumDepositRate / 100) : 0;
  const minimumToPay = order ? Math.max(0, deposit - order.paidKobo) : 0;
  const canDeposit = minimumToPay > 0 && minimumToPay < balance;
  const previewAmount = depositAmount === "" ? minimumToPay : Math.round(Number(depositAmount) * 100);
  const validAmount = Number.isSafeInteger(previewAmount) && previewAmount >= minimumToPay && previewAmount <= balance;
  const useDeposit = choice === "deposit" && canDeposit;
  const displayedPaymentNotice = paymentNotice ?? (search === "?returned=1"
    ? "Back from Monnify. Your balance updates after the payment is verified." : "");

  async function paymentRequest(data) {
    return orderApi("monnify-checkout", { headers: { "X-Catering-Quote": token }, data });
  }

  async function refreshQuote() {
    const quote = await orderApi("catering", { headers: { "X-Catering-Quote": token } });
    setResult({ token, quote });
  }

  async function startCheckout() {
    setRedirecting(true);
    setPaymentError("");
    setPaymentNotice("");
    try {
      const payment = await paymentRequest({ amountKobo: useDeposit ? previewAmount : balance });
      if (payment.refresh) {
        await refreshQuote();
        setPaymentNotice("Your verified balance has been updated.");
        return;
      }
      try {
        sessionStorage.setItem(returnQuoteKey, token);
      } catch {
        // The private quote link still works if storage is unavailable.
      }
      window.location.assign(payment.checkoutUrl);
    } catch (failure) {
      setPaymentError(failure.message);
    } finally {
      setRedirecting(false);
    }
  }

  async function checkPayment() {
    setChecking(true);
    setPaymentError("");
    setPaymentNotice("");
    try {
      const payment = await paymentRequest({ action: "check" });
      await refreshQuote();
      setPaymentNotice(payment.pending
        ? "Monnify hasn’t confirmed a payment for this checkout yet."
        : "The quote shows the latest verified balance.");
    } catch (failure) {
      setPaymentError(failure.message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <Seo title="Your Catering Quote" />
      <PageHero crumb="Catering Quote" eyebrow="Missbees Catering" title="Your Catering Quote" sub="Review your event details, itemized quote, and remaining balance." compact />
      <section className="section section--cream order-section">
        <div className={`container order-shell${order ? "" : " order-shell--narrow"}`}>
          {!token && (
            <div className="order-card order-empty">
              <span className="order-emblem"><Icon name="mail" /></span>
              <h2>Open your private quote link</h2>
              <p className="order-muted">Use the link in your Missbees approval email to see your quote.</p>
            </div>
          )}
          {token && !order && !error && <OrderNotice role="status">Loading your quote…</OrderNotice>}
          {error && token && <OrderNotice tone="error" role="alert">{error}</OrderNotice>}
          {order && (
            <div className="order-layout">
              <div className="order-stack">
                {order.demo && <OrderNotice><strong>Sandbox only.</strong> {order.paidKobo > 0 ? "Test payment recorded." : "No real funds will be collected."} No event reserved.</OrderNotice>}
                <section className="order-card order-card--padded order-stack" aria-labelledby="quote-details">
                  <div className="order-card__heading">
                    <div><p className="order-kicker">Catering · Approved estimate</p><h2 id="quote-details">Quote breakdown</h2></div>
                    <span className="order-badge order-badge--success">Approved</span>
                  </div>
                  <dl className="order-facts">
                    <div><dt>Event</dt><dd>{order.eventDate} at {order.eventTime} WAT</dd></div>
                    <div><dt>Reference</dt><dd className="order-reference">{order.reference}</dd></div>
                  </dl>
                  <ul className="order-lines order-lines--light">
                    {order.quote.items.map((item, index) => <li key={index}><span className="quote-item-description">{item.label}</span><strong>{money(item.amountKobo)}</strong></li>)}
                  </ul>
                </section>
                {balance > 0 && (
                  <fieldset className="order-card order-step">
                   <legend className="order-step__legend">{order.paymentsAvailable ? "Sandbox payment options" : "Preview payment options"}</legend>
                    <div className="order-step__body">
                      <div className="order-choices">
                        <label className="order-choice">
                          <input type="radio" name="payment" value="full" checked={choice === "full" || !canDeposit} onChange={() => setChoice("full")} />
                          <span><strong>Pay {order.paidKobo ? "remaining balance" : "in full"}</strong><small>{money(balance)}</small></span>
                        </label>
                        {canDeposit && (
                          <label className="order-choice">
                            <input type="radio" name="payment" value="deposit" checked={choice === "deposit"} onChange={() => setChoice("deposit")} />
                            <span><strong>Pay a deposit</strong><small>At least {minimumDepositRate}% of the quote</small></span>
                          </label>
                        )}
                      </div>
                      {choice === "deposit" && canDeposit && (
                        <label className="form-group">
                          <span className="form-label">Deposit payment (₦) · minimum {money(minimumToPay)}</span>
                          <input className="form-control" type="number" step="0.01" min={minimumToPay / 100} max={balance / 100} value={depositAmount} placeholder={(minimumToPay / 100).toFixed(2)} onChange={(event) => setDepositAmount(event.target.value)} />
                          <span className="order-muted">{validAmount ? `Balance after this payment: ${money(balance - previewAmount)}` : "Enter an amount between the minimum and the full balance."}</span>
                        </label>
                      )}
                       {order.paymentsAvailable ? (
                         <>
                            <div className="order-panel__action">
                             <button type="button" className="btn btn--gold" disabled={checking || redirecting || (useDeposit && !validAmount)} onClick={startCheckout}>
                               {redirecting ? "Opening Monnify…" : "Continue to Monnify Sandbox"}
                             </button>
                             <button type="button" className="btn btn--outline" disabled={checking || redirecting} onClick={checkPayment}>
                               {checking ? "Checking payment…" : "Check payment"}
                             </button>
                           </div>
                         </>
                       ) : (
                         <OrderNotice><strong>Payment preview only.</strong> Online catering payments are not available yet. A quote does not reserve your event date. Contact Missbees to confirm the next step.</OrderNotice>
                       )}
                    </div>
                  </fieldset>
                 )}
                 {paymentError && <OrderNotice tone="error" role="alert">{paymentError}</OrderNotice>}
                 {displayedPaymentNotice && <OrderNotice role="status">{displayedPaymentNotice}</OrderNotice>}
              </div>
              <aside className="order-panel order-panel--sticky" aria-labelledby="quote-balance">
                <p className="order-kicker"><Icon name="quality" /> Missbees Catering</p>
                <h2 id="quote-balance">Payment summary</h2>
                <dl className="order-totals" aria-live="polite">
                  <div><dt>Quote total</dt><dd>{money(order.quote.totalKobo)}</dd></div>
                  <div><dt>Verified payments</dt><dd>{money(order.paidKobo)}</dd></div>
                  <div className="order-totals__total"><dt>Remaining balance</dt><dd>{money(balance)}</dd></div>
                </dl>
                {balance === 0 && <p className="order-panel__muted">{order.demo ? "Test payment recorded in full." : "Paid in full. Payment confirmed."}</p>}
                {balance > 0 && order.paidKobo >= deposit && <p className="order-panel__muted">{order.demo ? "Test deposit recorded. Balance remaining." : "Deposit paid. Balance remaining."}</p>}
              </aside>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default CateringQuote;
