"use client";

import Image from "next/image";
import { useState } from "react";
import { shouldRotateCardArt } from "@/lib/card-art";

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
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const rotate = shouldRotateCardArt({
    cardType,
    width: natural?.width,
    height: natural?.height,
  });

  const frameClass = fill
    ? `card-art-frame card-art-frame-fill ${className}`.trim()
    : `card-art-frame ${className}`.trim();

  return (
    <span className={frameClass}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes ?? (width ? `${width}px` : "180px")}
        unoptimized
        className={rotate ? "card-art-image-rotated" : "object-cover"}
        onLoad={(event) => {
          const img = event.currentTarget;
          setNatural({ width: img.naturalWidth, height: img.naturalHeight });
        }}
      />
    </span>
  );
}
