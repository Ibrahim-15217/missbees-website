const logoUrl = "https://missbees-website.vercel.app/images/logo.jpg";
const brand = "Missbees Restaurant & Catering";
const previewNote = "Preview only. This is a test message; it does not confirm a real order, booking, or payment.";
const htmlCharacters = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const currency = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => htmlCharacters[character]);
}

export function emailMoney(amountNaira) {
  return currency.format(amountNaira);
}

export function brandedEmail({ demo, title, intro, details = [], notes = [], action }) {
  const message = [
    brand,
    demo && previewNote,
    title,
    intro,
    details.map(([label, value]) => `${label}: ${value}`).join("\n"),
    ...notes,
    action && `${action.label}: ${action.url}`,
  ].filter(Boolean).join("\n\n");
  const detailRows = details.map(([label, value]) => `
    <tr>
      <th scope="row" align="left" valign="top" style="width:34%;padding:10px 12px;color:#624332;border-bottom:1px solid #ebdccb;font-size:13px">${escapeHtml(label)}</th>
      <td valign="top" style="padding:10px 12px;border-bottom:1px solid #ebdccb;font-size:14px;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(value).replace(/\r?\n/g, "<br>")}</td>
    </tr>`).join("");
  const paragraphs = notes.map((note) => `<p style="margin:16px 0 0;line-height:1.6;overflow-wrap:anywhere">${escapeHtml(note).replace(/\r?\n/g, "<br>")}</p>`).join("");
  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#fff9f1;color:#251718;font-family:Arial,sans-serif;font-size:15px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff9f1">
      <tr><td align="center" style="padding:24px 12px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #ebdccb;border-radius:14px;border-collapse:separate">
          <tr><td align="center" style="padding:24px 20px;background:#201716;color:#fff7ed;border-top:4px solid #e9a312;border-radius:14px 14px 0 0">
            <img src="${logoUrl}" width="60" height="60" alt="Missbees logo" style="display:block;margin:0 auto 10px;border:2px solid #e9a312;border-radius:50%;background:#ffffff">
            <p style="margin:0;font-family:Georgia,serif;font-size:29px;font-weight:bold">Miss<span style="color:#f6c753">bees</span></p>
            <p style="margin:5px 0 0;font-size:12px;letter-spacing:1px;color:#f8e8d9">RESTAURANT &amp; CATERING</p>
          </td></tr>
          <tr><td style="padding:26px 24px">
            ${demo ? `<p style="margin:0 0 18px;padding:10px 12px;background:#fff2d5;border-left:3px solid #b57515;color:#624013;font-size:13px">${escapeHtml(previewNote)}</p>` : ""}
            <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:25px;line-height:1.2">${escapeHtml(title)}</h1>
            ${intro ? `<p style="margin:0 0 18px;line-height:1.6">${escapeHtml(intro)}</p>` : ""}
            ${detailRows ? `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#fff9f1;color:#251718">${detailRows}</table>` : ""}
            ${paragraphs}
            ${action ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:22px">
              <tr><td bgcolor="#f6c753" style="border-radius:24px">
                <a href="${escapeHtml(action.url)}" style="display:inline-block;padding:12px 20px;border-radius:24px;color:#251718;font-weight:bold;text-decoration:none">${escapeHtml(action.label)}</a>
              </td></tr>
            </table>` : ""}
          </td></tr>
          <tr><td align="center" style="padding:14px 20px;background:#f8efe1;color:#624332;border-radius:0 0 14px 14px;font-size:12px">${escapeHtml(brand)}</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
  return { message, html };
}
