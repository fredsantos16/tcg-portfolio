import localFont from "next/font/local";

/** Fontes locais (OFL em docs/branding) — evita falhas de next/font/google com Turbopack em dev. */
export const manrope = localFont({
  src: [
    {
      path: "../../public/fonts/manrope/Manrope-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/manrope/Manrope-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/fonts/manrope/Manrope-SemiBold.ttf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/fonts/manrope/Manrope-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-manrope",
  display: "swap",
});

export const sofiaSans = localFont({
  src: [
    {
      path: "../../public/fonts/sofia/SofiaSans-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/sofia/SofiaSans-SemiBold.ttf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/fonts/sofia/SofiaSans-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-sofia",
  display: "swap",
});

export const tondu = localFont({
  src: "../../public/fonts/tondu.woff2",
  variable: "--font-tondu",
  weight: "400",
  display: "swap",
});