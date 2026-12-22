export const contactFields = [
  { name: "fullName", label: "Full name", min: 2, max: 100, autoComplete: "name" },
  { name: "email", label: "Email address", min: 5, max: 254, type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone number (optional)", min: 0, max: 30, type: "tel", autoComplete: "tel" },
  { name: "subject", label: "Subject", min: 2, max: 120 },
  { name: "message", label: "Message", min: 10, max: 2000, multiline: true },
];

export function validateContact(input) {
  const errors = {};
  const values = {};
  for (const { name, min, max, type } of contactFields) {
    const value = typeof input[name] === "string" ? input[name].trim() : "";
    values[name] = value;
    if (value.length < min) {
      errors[name] = value ? `Enter at least ${min} characters.` : "This field is required.";
    } else if (value.length > max) {
      errors[name] = `Enter no more than ${max} characters.`;
    } else if (type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors[name] = "Enter a valid email address.";
    } else if (type === "tel" && value && (!/^\+?[\d ()-]+$/.test(value) || !/^\d{7,15}$/.test(value.replace(/\D/g, "")))) {
      errors[name] = "Enter a valid phone number.";
    }
  }
  return { errors, values };
}
