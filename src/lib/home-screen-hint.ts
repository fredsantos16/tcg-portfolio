/** Destino da secção de instalação na página Ajuda. */
export const HOME_SCREEN_HELP_HREF = "/ajuda#ecra-principal";

/** Chave de dispositivo: o aviso automático não está ligado à conta. */
export const HOME_SCREEN_HINT_DISMISSED_KEY =
  "sealedup.play.homeScreenHintDismissed";

export type HomeScreenHintEnvironment = {
  userAgent: string;
  displayModeStandalone: boolean;
  displayModeFullscreen: boolean;
  navigatorStandalone: boolean;
};

export type HomeScreenHintStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/**
 * iPhone (e iPod). O iPad não entra aqui: no iPad o ecrã inteiro da partida
 * já consegue esconder a barra do browser.
 */
export function isIPhoneUserAgent(userAgent: string): boolean {
  return /iPhone|iPod/i.test(userAgent);
}

/**
 * Telemóvel Android. Os tablets Android omitem «Mobile» no user agent.
 */
export function isAndroidPhoneUserAgent(userAgent: string): boolean {
  return /Android/i.test(userAgent) && /Mobile/i.test(userAgent);
}

export function isPhoneUserAgent(userAgent: string): boolean {
  if (/iPad/i.test(userAgent)) {
    return false;
  }
  return isIPhoneUserAgent(userAgent) || isAndroidPhoneUserAgent(userAgent);
}

export function isRunningAsHomeScreenApp(
  environment: Pick<
    HomeScreenHintEnvironment,
    "displayModeStandalone" | "displayModeFullscreen" | "navigatorStandalone"
  >,
): boolean {
  return (
    environment.displayModeStandalone ||
    environment.displayModeFullscreen ||
    environment.navigatorStandalone
  );
}

/**
 * O cartão automático só aparece num telemóvel ainda aberto no browser,
 * e só enquanto este dispositivo não tiver carregado em Percebi.
 */
export function shouldShowAutomaticHomeScreenHint(input: {
  environment: HomeScreenHintEnvironment;
  dismissed: boolean;
}): boolean {
  if (input.dismissed) {
    return false;
  }
  if (isRunningAsHomeScreenApp(input.environment)) {
    return false;
  }
  return isPhoneUserAgent(input.environment.userAgent);
}

export function readHomeScreenHintDismissed(
  storage: HomeScreenHintStorage | null | undefined,
): boolean {
  if (!storage) {
    return false;
  }
  try {
    return storage.getItem(HOME_SCREEN_HINT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeHomeScreenHintDismissed(
  storage: HomeScreenHintStorage | null | undefined,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(HOME_SCREEN_HINT_DISMISSED_KEY, "1");
  } catch {
    /* modo privado ou armazenamento bloqueado: o cartão some nesta visita */
  }
}

export function readBrowserHomeScreenHintEnvironment(
  win: Window,
): HomeScreenHintEnvironment {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    displayModeStandalone: win.matchMedia("(display-mode: standalone)").matches,
    displayModeFullscreen: win.matchMedia("(display-mode: fullscreen)").matches,
    navigatorStandalone: nav.standalone === true,
  };
}
