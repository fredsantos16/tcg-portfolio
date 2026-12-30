"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  cardArtFrameSizeVars,
  rotatedCardArtImageStyle,
  shouldRotateCardArt,
} from "@/lib/card-art";

type CardArtImageProps = {
  src: string;
  alt: string;
  cardType?: string | null;
  className?: string;
  width?: number;
  height?: number;
  fill?: boolean;
  sizes?: string;
};

/**
 * Imagem de catálogo numa moldura portrait. Battlefields (tipo ou imagem
 * landscape) rodam 90° para a carta inteira ficar visível, sem mudar a moldura.
 */
export function CardArtImage({
  src,
  alt,
  cardType,
  className = "",
  width,
  fill = false,
  sizes,
}: CardArtImageProps) {
  const frameRef = useRef<HTMLSpanElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const rotate = shouldRotateCardArt({
    cardType,
    width: natural?.width,
    height: natural?.height,
  });

  useLayoutEffect(() => {
    setNatural(null);
    const img = imageRef.current;
    if (img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNatural({ width: img.naturalWidth, height: img.naturalHeight });
    }
  }, [src]);

  useLayoutEffect(() => {
    const node = frameRef.current;
    if (!node) {
      return;
    }

    const measure = () => {
      setFrame({ width: node.clientWidth, height: node.clientHeight });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const frameClass = fill
    ? `card-art-frame card-art-frame-fill ${className}`.trim()
    : `card-art-frame ${className}`.trim();

  const frameStyle = rotate
    ? (cardArtFrameSizeVars(frame.width, frame.height) as CSSProperties | undefined)
    : undefined;

  const imageStyle = rotate
    ? (rotatedCardArtImageStyle(frame.width, frame.height) as CSSProperties)
    : undefined;

  return (
    <span ref={frameRef} className={frameClass} style={frameStyle}>
      <Image
        ref={imageRef}
        src={src}
        alt={alt}
        fill
        sizes={sizes ?? (width ? `${width}px` : "180px")}
        unoptimized
        className={rotate ? "card-art-image-rotated" : "object-cover"}
        style={imageStyle}
        onLoad={(event) => {
          const img = event.currentTarget;
          setNatural({ width: img.naturalWidth, height: img.naturalHeight });
        }}
      />
    </span>
  );
}
