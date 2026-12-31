"use client";

import { useLayoutEffect } from "react";

/**
 * Grava a altura real do cabeçalho em `--app-header-height`.
 * A faixa presa por baixo usa essa medida, sem voltar a somar a safe area:
 * o cabeçalho já inclui `safe-area-top`.
 */
export function HeaderHeightSync() {
  useLayoutEffect(() => {
    const header = document.querySelector<HTMLElement>(".app-header");
    if (!header) {
      return;
    }

    const update = () => {
      const height = Math.round(header.getBoundingClientRect().height);
      if (height > 0) {
        document.documentElement.style.setProperty(
          "--app-header-height",
          `${height}px`,
        );
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    window.visualViewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return null;
}
