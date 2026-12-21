import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import PageHero from "../components/PageHero";
import Seo from "../components/Seo";
import { minimumDepositRate } from "../data/catering";
import { money, orderApi } from "../order-api";

function CateringQuote() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get("quote");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState("full");
  const [depositAmount, setDepositAmount] = useState("");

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

  return (
    <>
      <Seo title="Your Catering Quote" />
      <PageHero crumb="Catering Quote" eyebrow="Missbees Catering" title="Your Catering Quote" />
      <section className="section section--cream">
        <div className="container delivery-checkout">
          {!token && <p className="notice">Open the private quote link sent to your email.</p>}
          {token && !order && !error && <p role="status">Loading your quote…</p>}
          {error && token && <p className="notice" role="alert">{error}</p>}
          {order && (
            <div className="form">
              <p>Reference: <strong className="delivery-reference">{order.reference}</strong></p>
              <p>Event: {order.eventDate} at {order.eventTime} WAT</p>
              <ul className="order-summary">
                {order.quote.items.map((item, index) => <li key={index}>{item.label}: {money(item.amountKobo)}</li>)}
              </ul>
              <div className="notice" aria-live="polite">
                <p>Quote total: <strong>{money(order.quote.totalKobo)}</strong></p>
                <p>Verified payments: {money(order.paidKobo)}</p>
                <p>Remaining balance: <strong>{money(balance)}</strong></p>
                {balance === 0 && <p>Paid in full. Payment confirmed.</p>}
                {balance > 0 && order.paidKobo >= deposit && <p>Deposit paid. Balance remaining.</p>}
              </div>
              {balance > 0 && (
                <>
                  <fieldset className="delivery-fields">
                    <legend>Preview payment options</legend>
                    <label><input type="radio" name="payment" value="full" checked={choice === "full"} onChange={() => setChoice("full")} /> Pay {order.paidKobo ? "remaining balance" : "in full"}: {money(balance)}</label>
                    {canDeposit && (
                      <label><input type="radio" name="payment" value="deposit" checked={choice === "deposit"} onChange={() => setChoice("deposit")} /> Pay a deposit of at least {minimumDepositRate}%</label>
                    )}
                    {choice === "deposit" && canDeposit && (
                      <label className="form-group">
                        <span className="form-label">Deposit payment (₦) · minimum {money(minimumToPay)}</span>
                        <input className="form-control" type="number" step="0.01" min={minimumToPay / 100} max={balance / 100} value={depositAmount} placeholder={(minimumToPay / 100).toFixed(2)} onChange={(event) => setDepositAmount(event.target.value)} />
                        <span>{validAmount ? `Balance after this payment: ${money(balance - previewAmount)}` : "Enter an amount between the minimum and the full balance."}</span>
                      </label>
                    )}
                  </fieldset>
                  <p className="notice">Online catering payments are not available yet. Contact Missbees about this quote before making any payment.</p>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default CateringQuote;
