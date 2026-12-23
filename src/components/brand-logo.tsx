import Image from "next/image";

type BrandLogoVariant = "full" | "mark";

const SIZES: Record<
  BrandLogoVariant,
  { src: string; width: number; height: number }
> = {
  full: { src: "/brand/logo-white.svg", width: 156, height: 32 },
  mark: { src: "/brand/logo-mark-white.svg", width: 180, height: 28 },
};

export function BrandLogo({
  variant = "full",
  className,
  priority,
}: {
  variant?: BrandLogoVariant;
  className?: string;
  priority?: boolean;
}) {
  const { src, width, height } = SIZES[variant];

  return (
    <Image
      src={src}
      alt="SealedUp"
      width={width}
      height={height}
      className={className}
      priority={priority}
      unoptimized
    />
  );
}