import { useEffect, useRef } from "react";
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

export function OrderReceipt({ title, reference, children }) {
  const heading = useRef(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="order-card order-receipt">
      <span className="order-emblem"><Icon name="quality" /></span>
      <p className="order-kicker">Missbees · Confirmation</p>
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
      <div className="order-receipt__reference">
        <span>Reference number</span>
        <strong className="order-reference">{reference}</strong>
      </div>
      {children}
    </div>
  );
}
