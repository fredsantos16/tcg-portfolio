"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  destinationReady,
  isNavActive,
  routeLoadingVisible,
  shouldRecoverNavigation,
} from "@/lib/navigation-recovery";

function appHrefFromClick(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) {
    return null;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return null;
  }
  const target = event.target;
  if (!(target instanceof Element)) {
    return null;
  }
  const anchor = target.closest("a");
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) {
    return null;
  }
  const href = anchor.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("//")) {
    return null;
  }
  return href;
}

export function NavigationRecovery() {
  const pathname = usePathname();
  const pendingHref = useRef<string | null>(null);
  const startedAt = useRef(0);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const href = appHrefFromClick(event);
      if (!href) {
        return;
      }
      const loadingVisible = routeLoadingVisible(document);
      if (isNavActive(window.location.pathname, href) && !loadingVisible) {
        return;
      }
      pendingHref.current = href;
      startedAt.current = Date.now();
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const href = pendingHref.current;
      if (!href) {
        return;
      }
      const currentPath = pathnameRef.current;
      const loadingVisible = routeLoadingVisible(document);
      if (destinationReady(currentPath, href, loadingVisible)) {
        pendingHref.current = null;
        return;
      }
      if (
        shouldRecoverNavigation({
          pathname: currentPath,
          href,
          loadingVisible,
          elapsedMs: Date.now() - startedAt.current,
        })
      ) {
        pendingHref.current = null;
        window.location.assign(href);
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, []);

  return null;
}
