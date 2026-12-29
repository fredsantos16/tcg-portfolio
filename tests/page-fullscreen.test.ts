import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canRequestPageFullscreen,
  pageFullscreenElement,
} from "../src/lib/page-fullscreen";

function requestFullscreen() {
  return Promise.resolve();
}

function webkitRequestFullscreen() {
  return undefined;
}

test("pode pedir ecrã inteiro quando a API e fullscreenEnabled estão activos", () => {
  assert.equal(
    canRequestPageFullscreen({
      fullscreenEnabled: true,
      documentElement: { requestFullscreen },
    }),
    true,
  );
});

test("aceita o equivalente webkit quando webkitFullscreenEnabled é verdadeiro", () => {
  assert.equal(
    canRequestPageFullscreen({
      webkitFullscreenEnabled: true,
      documentElement: { webkitRequestFullscreen },
    }),
    true,
  );
});

test("no iPhone, sem pedido de ecrã inteiro no elemento, a página não finge suporte", () => {
  assert.equal(
    canRequestPageFullscreen({
      fullscreenEnabled: false,
      documentElement: {},
    }),
    false,
  );
  assert.equal(
    canRequestPageFullscreen({
      fullscreenEnabled: true,
      documentElement: {},
    }),
    false,
  );
  assert.equal(canRequestPageFullscreen(null), false);
});

test("não trata como disponível se fullscreenEnabled for falso, mesmo com o método presente", () => {
  assert.equal(
    canRequestPageFullscreen({
      fullscreenEnabled: false,
      webkitFullscreenEnabled: false,
      documentElement: { requestFullscreen, webkitRequestFullscreen },
    }),
    false,
  );
});

test("lê o elemento em ecrã inteiro pelo caminho padrão ou pelo webkit", () => {
  const standard = { id: "std" } as unknown as Element;
  const webkit = { id: "wk" } as unknown as Element;
  assert.equal(
    pageFullscreenElement({ fullscreenElement: standard }),
    standard,
  );
  assert.equal(
    pageFullscreenElement({
      fullscreenElement: null,
      webkitFullscreenElement: webkit,
    }),
    webkit,
  );
  assert.equal(pageFullscreenElement({}), null);
});
