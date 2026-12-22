export async function orderApi(path, { data, headers, signal } = {}) {
  const response = await fetch(`/api/${path}`, {
    method: data ? "POST" : "GET",
    headers: data ? { ...headers, "Content-Type": "application/json" } : headers,
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(25000),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "The order service is unavailable.");
    error.status = response.status;
    throw error;
  }
  return result;
}

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const wholeNaira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
export const money = (amountKobo) => naira.format(amountKobo / 100);
export const menuPrice = (amountNaira) => wholeNaira.format(amountNaira);
