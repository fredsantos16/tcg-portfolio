export type PageFullscreenRoot = {
  requestFullscreen?: unknown;
  webkitRequestFullscreen?: unknown;
};

export type PageFullscreenDocument = {
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  documentElement?: PageFullscreenRoot | null;
  exitFullscreen?: unknown;
  webkitExitFullscreen?: unknown;
};

/**
 * Verdadeiro só quando o browser declara ecrã inteiro e o elemento raiz
 * tem o pedido correspondente. No iPhone isto é falso: um site não consegue
 * esconder a barra do browser com a Fullscreen API.
 */
export function canRequestPageFullscreen(
  doc: PageFullscreenDocument | null | undefined,
): boolean {
  const root = doc?.documentElement;
  if (!doc || !root) {
    return false;
  }
  const enabled =
    doc.fullscreenEnabled === true || doc.webkitFullscreenEnabled === true;
  const hasRequest =
    typeof root.requestFullscreen === "function" ||
    typeof root.webkitRequestFullscreen === "function";
  return enabled && hasRequest;
}

export function pageFullscreenElement(
  doc: PageFullscreenDocument | null | undefined,
): Element | null {
  if (!doc) {
    return null;
  }
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export async function requestPageFullscreen(doc: Document): Promise<void> {
  const root = doc.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  if (typeof root.requestFullscreen === "function") {
    await root.requestFullscreen();
    return;
  }
  if (typeof root.webkitRequestFullscreen === "function") {
    await root.webkitRequestFullscreen();
    return;
  }
  throw new Error("fullscreen-unavailable");
}

export async function exitPageFullscreen(doc: Document): Promise<void> {
  const webkitDoc = doc as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  if (typeof doc.exitFullscreen === "function") {
    await doc.exitFullscreen();
    return;
  }
  if (typeof webkitDoc.webkitExitFullscreen === "function") {
    await webkitDoc.webkitExitFullscreen();
    return;
  }
  throw new Error("fullscreen-unavailable");
}
