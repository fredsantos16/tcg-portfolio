"use client";

import { useEffect } from "react";

/** O App Router nem sempre salta para o # da Ajuda depois de vir do Play. */
export function HelpHashScroll() {
  useEffect(() => {
    const id = window.location.hash.replace(/^#/, "");
    if (!id) {
      return;
    }
    document.getElementById(id)?.scrollIntoView();
  }, []);

  return null;
}
