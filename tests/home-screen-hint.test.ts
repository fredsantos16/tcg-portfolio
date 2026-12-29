import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HOME_SCREEN_HINT_DISMISSED_KEY,
  isAndroidPhoneUserAgent,
  isIPhoneUserAgent,
  isPhoneUserAgent,
  isRunningAsHomeScreenApp,
  readHomeScreenHintDismissed,
  shouldShowAutomaticHomeScreenHint,
  writeHomeScreenHintDismissed,
  type HomeScreenHintEnvironment,
} from "../src/lib/home-screen-hint";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36";
const ANDROID_TABLET =
  "Mozilla/5.0 (Linux; Android 13; SM-X810) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Safari/537.36";
const IPAD_SAFARI =
  "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Safari/537.36";
const DESKTOP_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

function browserEnv(
  userAgent: string,
  overrides: Partial<HomeScreenHintEnvironment> = {},
): HomeScreenHintEnvironment {
  return {
    userAgent,
    displayModeStandalone: false,
    displayModeFullscreen: false,
    navigatorStandalone: false,
    ...overrides,
  };
}

test("reconhece iPhone e telemóvel Android, e ignora iPad, tablet e computador", () => {
  assert.equal(isIPhoneUserAgent(IPHONE_SAFARI), true);
  assert.equal(isIPhoneUserAgent(IPHONE_CHROME), true);
  assert.equal(isAndroidPhoneUserAgent(ANDROID_CHROME), true);
  assert.equal(isPhoneUserAgent(IPHONE_SAFARI), true);
  assert.equal(isPhoneUserAgent(ANDROID_CHROME), true);
  assert.equal(isPhoneUserAgent(IPAD_SAFARI), false);
  assert.equal(isPhoneUserAgent(ANDROID_TABLET), false);
  assert.equal(isPhoneUserAgent(DESKTOP_CHROME), false);
  assert.equal(isPhoneUserAgent(DESKTOP_SAFARI), false);
});

test("standalone, fullscreen e navigator.standalone contam como app no ecrã principal", () => {
  assert.equal(isRunningAsHomeScreenApp(browserEnv(IPHONE_SAFARI)), false);
  assert.equal(
    isRunningAsHomeScreenApp(
      browserEnv(IPHONE_SAFARI, { displayModeStandalone: true }),
    ),
    true,
  );
  assert.equal(
    isRunningAsHomeScreenApp(
      browserEnv(ANDROID_CHROME, { displayModeFullscreen: true }),
    ),
    true,
  );
  assert.equal(
    isRunningAsHomeScreenApp(
      browserEnv(IPHONE_SAFARI, { navigatorStandalone: true }),
    ),
    true,
  );
});

test("o cartão automático aparece no iPhone e no Android ainda no browser", () => {
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(IPHONE_SAFARI),
      dismissed: false,
    }),
    true,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(IPHONE_CHROME),
      dismissed: false,
    }),
    true,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(ANDROID_CHROME),
      dismissed: false,
    }),
    true,
  );
});

test("o cartão automático não aparece no computador, no iPad, nem já instalado", () => {
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(DESKTOP_CHROME),
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(IPAD_SAFARI),
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(IPHONE_SAFARI, { displayModeStandalone: true }),
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(ANDROID_CHROME, { displayModeFullscreen: true }),
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(IPHONE_SAFARI, { navigatorStandalone: true }),
      dismissed: false,
    }),
    false,
  );
});

test("Percebi esconde o cartão automático mesmo quando o telemóvel ainda qualificaria", () => {
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(IPHONE_SAFARI),
      dismissed: true,
    }),
    false,
  );
  assert.equal(
    shouldShowAutomaticHomeScreenHint({
      environment: browserEnv(ANDROID_CHROME),
      dismissed: true,
    }),
    false,
  );
});

test("a dispensa fica no armazenamento do dispositivo, sem chave de conta", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };

  assert.equal(readHomeScreenHintDismissed(storage), false);
  writeHomeScreenHintDismissed(storage);
  assert.equal(store.get(HOME_SCREEN_HINT_DISMISSED_KEY), "1");
  assert.equal(readHomeScreenHintDismissed(storage), true);
  assert.equal(HOME_SCREEN_HINT_DISMISSED_KEY.includes("user"), false);
});
