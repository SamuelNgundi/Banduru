import type { PointerEvent } from 'react';

type MagneticProductImageProps = {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
};

function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
  if (
    event.pointerType !== 'mouse'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) return;

  const bounds = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - 0.5;
  const y = (event.clientY - bounds.top) / bounds.height - 0.5;
  const image = event.currentTarget.querySelector('img');

  event.currentTarget.style.transform =
    `perspective(900px) rotateX(${-y * 3}deg) rotateY(${x * 3}deg) scale(1.015)`;
  if (image) {
    image.style.transform = `translate3d(${-x * 8}px, ${-y * 8}px, 0) scale(1.12)`;
  }
}

function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.transform = '';
  const image = event.currentTarget.querySelector('img');
  if (image) image.style.transform = '';
}

export function MagneticProductImage({
  src,
  alt,
  className = '',
  imageClassName = '',
}: MagneticProductImageProps) {
  return (
    <div
      className={`cursor-zoom-in will-change-transform transition-transform duration-300 ease-out motion-reduce:transition-none ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <img
        src={src}
        alt={alt}
        className={`h-full w-full object-cover transition-transform duration-300 ease-out motion-reduce:transition-none ${imageClassName}`}
      />
    </div>
  );
}
