// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createTransport, sendMail, closeTransport } = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
  closeTransport: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  default: { createTransport },
}));

import { EmailDeliveryError, sendEmail } from '../../server/email.js';

describe('SMTP email delivery', () => {
  beforeEach(() => {
    vi.stubEnv('SMTP_HOST', 'smtp.gmail.com');
    vi.stubEnv('SMTP_PORT', '465');
    vi.stubEnv('SMTP_SECURE', 'true');
    vi.stubEnv('SMTP_USER', 'banduru@example.com');
    vi.stubEnv('SMTP_PASSWORD', 'test-app-password');
    vi.stubEnv('SMTP_FROM', 'Banduru <banduru@example.com>');
    createTransport.mockReset().mockReturnValue({ sendMail, close: closeTransport });
    sendMail.mockReset().mockResolvedValue({});
    closeTransport.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends email using authenticated implicit TLS SMTP', async () => {
    await sendEmail('customer@example.com', 'Verify account', 'Click the link.');

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: 'banduru@example.com', pass: 'test-app-password' },
    }));
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Banduru <banduru@example.com>',
      to: 'customer@example.com',
      subject: 'Verify account',
      text: 'Click the link.',
    });
    expect(closeTransport).toHaveBeenCalledOnce();
  });

  it('requires STARTTLS for port 587 unless implicit TLS is selected', async () => {
    vi.stubEnv('SMTP_PORT', '587');
    vi.stubEnv('SMTP_SECURE', 'false');

    await sendEmail('customer@example.com', 'Verify account', 'Click the link.');

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      port: 587,
      secure: false,
      requireTLS: true,
    }));
  });

  it('reports missing SMTP configuration without attempting delivery', async () => {
    vi.stubEnv('SMTP_PASSWORD', '');

    await expect(sendEmail('customer@example.com', 'Subject', 'Body'))
      .rejects.toThrow(EmailDeliveryError);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('surfaces SMTP send failures and closes the transport', async () => {
    const error = Object.assign(new Error('provider response'), { code: 'EAUTH' });
    sendMail.mockRejectedValue(error);
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(sendEmail('customer@example.com', 'Subject', 'Body'))
      .rejects.toThrow('SMTP could not send that email.');
    expect(logError).toHaveBeenCalledWith('SMTP delivery failed (EAUTH).');
    expect(closeTransport).toHaveBeenCalledOnce();
  });
});
