import nodemailer from 'nodemailer';

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

function smtpConfiguration() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT ?? 465);
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim();
  const secureValue = process.env.SMTP_SECURE?.trim().toLowerCase();

  if (!host || !user || !password || !from) {
    throw new EmailDeliveryError(
      'SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM in the server environment.',
    );
  }
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new EmailDeliveryError('SMTP_PORT must be a valid TCP port.');
  }
  if (secureValue && secureValue !== 'true' && secureValue !== 'false') {
    throw new EmailDeliveryError('SMTP_SECURE must be either true or false.');
  }

  const secure = secureValue ? secureValue === 'true' : port === 465;
  return { host, port, user, password, from, secure };
}

export async function sendEmail(to: string, subject: string, body: string) {
  const config = smtpConfiguration();
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  try {
    await transporter.sendMail({
      from: config.from,
      to,
      subject,
      text: body,
    });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error
      ? String(error.code)
      : 'UNKNOWN';
    console.error(`SMTP delivery failed (${code}).`);
    throw new EmailDeliveryError(
      'SMTP could not send that email. Check the SMTP settings and account app password.',
    );
  } finally {
    transporter.close();
  }
}
