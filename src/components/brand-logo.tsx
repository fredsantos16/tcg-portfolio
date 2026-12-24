import Image from "next/image";

type BrandLogoVariant = "full" | "mark";
type BrandLogoColor = "light" | "dark";

const SIZES: Record<
  BrandLogoVariant,
  Record<BrandLogoColor, { src: string; width: number; height: number }>
> = {
  full: {
    light: { src: "/brand/logo-white.svg", width: 156, height: 32 },
    dark: { src: "/brand/logo-dark-teal.svg", width: 156, height: 32 },
  },
  mark: {
    light: { src: "/brand/logo-mark-white.svg", width: 180, height: 28 },
    dark: { src: "/brand/logo-mark-dark-teal.svg", width: 180, height: 28 },
  },
};

export function BrandLogo({
  variant = "full",
  color = "dark",
  className,
  priority,
}: {
  variant?: BrandLogoVariant;
  color?: BrandLogoColor;
  className?: string;
  priority?: boolean;
}) {
  const { src, width, height } = SIZES[variant][color];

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