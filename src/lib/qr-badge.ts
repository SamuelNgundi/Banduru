import QRCode from 'qrcode';
import type { IssuedTicket } from '@/types';
import { slugify, triggerDownload } from '@/lib/download';

const BADGE_WIDTH = 760;
const BADGE_HEIGHT = 980;
const QR_SIZE = 560;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('QR image could not be loaded.'));
    image.src = src;
  });
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/**
 * Renders a print-ready QR badge (QR + code + event details) to a PNG and
 * downloads it. Everything happens in the browser; nothing is uploaded.
 */
export async function downloadQrBadge(ticket: IssuedTicket): Promise<void> {
  const qrDataUrl = await QRCode.toDataURL(ticket.code, {
    width: 640,
    margin: 1,
    color: { dark: '#0B0B0B', light: '#FFFFFF' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = BADGE_WIDTH;
  canvas.height = BADGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  ctx.fillStyle = '#FFFDF3';
  ctx.fillRect(0, 0, BADGE_WIDTH, BADGE_HEIGHT);

  ctx.strokeStyle = '#0B0B0B';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, BADGE_WIDTH - 12, BADGE_HEIGHT - 12);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B0B0B';
  ctx.font = 'bold 36px "Archivo Black", Impact, sans-serif';
  ctx.fillText('BANDURU', BADGE_WIDTH / 2, 82);

  ctx.font = '600 18px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('SCAN AT THE DOOR', BADGE_WIDTH / 2, 116);

  const image = await loadImage(qrDataUrl);
  ctx.drawImage(image, (BADGE_WIDTH - QR_SIZE) / 2, 150, QR_SIZE, QR_SIZE);

  ctx.font = 'bold 30px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(ticket.code, BADGE_WIDTH / 2, 772);

  ctx.font = '600 22px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(truncate(ticket.tierName, 34), BADGE_WIDTH / 2, 814);

  ctx.font = '18px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(truncate(ticket.eventTitle, 42), BADGE_WIDTH / 2, 848);

  ctx.font = '16px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(truncate(ticket.attendeeName, 42), BADGE_WIDTH / 2, 882);

  ctx.font = '14px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('One code per seat · non-transferable', BADGE_WIDTH / 2, 930);

  triggerDownload(
    canvas.toDataURL('image/png'),
    `${slugify(ticket.eventTitle)}-${ticket.code}-qr.png`,
  );
}
