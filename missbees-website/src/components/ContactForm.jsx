import { useEffect, useId, useRef, useState } from "react";
import { contactFields, validateContact } from "../data/contact";
import { orderApi } from "../order-api";
import { OrderNotice } from "./OrderUI";

const fallbackEndpoint = import.meta.env.VITE_FORM_ENDPOINT;
const initialValues = Object.fromEntries(contactFields.map(({ name }) => [name, ""]));

function ContactForm() {
  const [config, setConfig] = useState(fallbackEndpoint ? { enabled: true } : null);
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [sending, setSending] = useState(false);
  const pending = useRef(null);
  const inFlight = useRef(false);
  const id = useId();

  useEffect(() => {
    if (fallbackEndpoint) return undefined;
    const controller = new AbortController();
    orderApi("contact", { signal: controller.signal }).then(setConfig).catch(() => {
      if (!controller.signal.aborted) setConfig({ enabled: false });
    });
    return () => controller.abort();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    pending.current = null;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((err) => ({ ...err, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!config?.enabled || inFlight.current) return;
    const { errors: nextErrors, values: payload } = validateContact(values);
    setErrors(nextErrors);
    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      event.currentTarget.elements.namedItem(firstError)?.focus();
      return;
    }

    inFlight.current = true;
    setSending(true);
    setStatus(null);
    try {
      if (fallbackEndpoint) {
        const res = await fetch(fallbackEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ ...payload, _subject: "Missbees website enquiry", _template: "table" }),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw new Error("Request failed");
      } else {
        pending.current ??= crypto.randomUUID();
        await orderApi("contact", { data: { ...payload, requestId: pending.current } });
      }
      setStatus("success");
      setValues(initialValues);
      pending.current = null;
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  if (!config) return <OrderNotice role="status">Checking enquiry availability…</OrderNotice>;
  if (!config.enabled) return <OrderNotice>Online enquiries are currently unavailable.</OrderNotice>;

  return (
    <form className="form" onSubmit={handleSubmit} noValidate aria-busy={sending}>
      {config.demo && <OrderNotice><strong>Preview only.</strong> Use sample contact details. Your message goes to the test inbox.</OrderNotice>}
      <div className="form__grid">
        {contactFields.map(({ name, label, min, max, multiline, ...attributes }) => {
          const fieldId = `${id}-${name}`;
          const Control = multiline ? "textarea" : "input";
          return (
            <div key={name} className={multiline ? "form-group form-group--full" : "form-group"}>
              <label className="form-label" htmlFor={fieldId}>
                {label} {min > 0 && <span aria-hidden="true">*</span>}
              </label>
              <Control
                {...attributes}
                id={fieldId}
                name={name}
                className={`form-control${errors[name] ? " has-error" : ""}`}
                value={values[name]}
                rows={multiline ? 5 : undefined}
                maxLength={max}
                required={min > 0}
                disabled={sending}
                onChange={handleChange}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${fieldId}-error` : undefined}
              />
              {errors[name] && <span id={`${fieldId}-error`} className="form-error">{errors[name]}</span>}
            </div>
          );
        })}
      </div>
      {status === "success" && (
        <div className="form-status show form-status--success" role="status">
          {config.demo ? "Test enquiry sent to the staging inbox." : "Thank you. Your enquiry has been sent."}
        </div>
      )}
      {status === "error" && (
        <div className="form-status show form-status--error" role="alert">
          We couldn’t confirm your enquiry was sent. Your message is still here; please try again.
        </div>
      )}
      <div style={{ marginTop: "1.4rem" }}>
        <button type="submit" className="btn btn--primary btn--lg" disabled={sending}>
          {sending ? "Sending…" : "Send Enquiry"}
        </button>
      </div>
    </form>
  );
}

export default ContactForm;
