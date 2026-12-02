const nodemailer = require("nodemailer");

function createTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

async function sendAuthEmail({ to, subject, text, html }) {
  const transport = createTransport();
  if (!transport) {
    if (process.env.NODE_ENV === "production") {
      throw Object.assign(new Error("Email delivery is not configured."), { statusCode: 503 });
    }
    console.info(`[auth email preview] To: ${to}\nSubject: ${subject}\n${text}`);
    return;
  }

  await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendAuthEmail };
