/** If the URL never changes, the client navigation did not start. */
export const NAV_COMMIT_FALLBACK_MS = 2500;

/**
 * `loading.tsx` commits the URL as soon as the server starts responding.
 * If the destination is still showing that fallback after this wait, the
 * soft navigation did not finish and a document load should replace it.
 */
export const NAV_LOADING_FALLBACK_MS = 6000;

export const APP_ROUTE_LOADING_SELECTOR = "[data-app-route-loading]";

export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/collection") {
    return pathname === "/collection" || pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function routeLoadingVisible(root: ParentNode): boolean {
  return Boolean(root.querySelector(APP_ROUTE_LOADING_SELECTOR));
}

export function destinationReady(
  pathname: string,
  href: string,
  loadingVisible: boolean,
): boolean {
  return isNavActive(pathname, href) && !loadingVisible;
}

export function shouldRecoverNavigation(input: {
  pathname: string;
  href: string;
  loadingVisible: boolean;
  elapsedMs: number;
}): boolean {
  if (destinationReady(input.pathname, input.href, input.loadingVisible)) {
    return false;
  }
  if (!isNavActive(input.pathname, input.href)) {
    return input.elapsedMs >= NAV_COMMIT_FALLBACK_MS;
  }
  return input.loadingVisible && input.elapsedMs >= NAV_LOADING_FALLBACK_MS;
}
