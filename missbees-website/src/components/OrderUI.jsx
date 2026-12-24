import { useEffect, useRef, useState } from "react";
import Icon from "./icons";

export function OrderNotice({ children, tone = "neutral", role }) {
  return <div className={`order-notice order-notice--${tone}`} role={role}>{children}</div>;
}

export function OrderStep({ id, number, title, description, children, disabled }) {
  return (
    <fieldset className="order-card order-step" id={id} disabled={disabled}>
      <legend className="order-step__legend">
        <span className="order-step__number" aria-hidden="true">{number}</span>
        <span>{title}</span>
      </legend>
      <div className="order-step__body">
        {description && <p className="order-muted">{description}</p>}
        {children}
      </div>
    </fieldset>
  );
}

export function CopyOrderValue({ value, label }) {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied to clipboard.");
    } catch {
      setStatus("Couldn’t copy automatically. Select the text and copy it manually.");
    }
  }

  return (
    <div className="order-copy">
      <button type="button" className="btn btn--outline" onClick={copy}>{label}</button>
      <span className="order-muted" role="status">{status}</span>
    </div>
  );
}

export function OrderReceipt({ title, reference, children }) {
  const heading = useRef(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="order-card order-receipt">
      <div className="order-receipt__header">
        <span className="order-emblem" aria-hidden="true"><Icon name="quality" /></span>
        <div>
          <p className="order-kicker">Missbees · Request received</p>
          <h2 ref={heading} tabIndex={-1}>{title}</h2>
        </div>
      </div>
      <div className="order-receipt__reference">
        <span>Reference number</span>
        <strong className="order-reference">{reference}</strong>
        <CopyOrderValue value={reference} label="Copy Reference" />
      </div>
      <div className="order-receipt__details">{children}</div>
    </div>
  );
}
