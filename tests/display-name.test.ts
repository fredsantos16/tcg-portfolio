import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  PERSON_NAME_MAX_LENGTH,
  friendVisibleName,
  ownVisibleName,
  parseDisplayName,
  parseFriendNickname,
  resolveSignupDisplayName,
} from "../src/lib/display-name";

test("o nome de perfil é aparado, rejeita vazio e respeita o limite", () => {
  assert.deepEqual(parseDisplayName("  Ana Silva  "), {
    ok: true,
    value: "Ana Silva",
  });
  assert.equal(parseDisplayName("").ok, false);
  assert.equal(parseDisplayName("   ").ok, false);
  assert.equal(parseDisplayName(null).ok, false);
  assert.equal(parseDisplayName("a".repeat(PERSON_NAME_MAX_LENGTH)).ok, true);
  assert.equal(parseDisplayName("a".repeat(PERSON_NAME_MAX_LENGTH + 1)).ok, false);
});

test("o registo usa o nome escrito e nunca o prefixo do email", () => {
  const typed = resolveSignupDisplayName({
    metadataName: "  Marta  ",
    cookieName: "Outro",
  });
  assert.deepEqual(typed, { ok: true, value: "Marta" });

  const fromCookie = resolveSignupDisplayName({
    metadataName: undefined,
    cookieName: "João",
  });
  assert.deepEqual(fromCookie, { ok: true, value: "João" });

  const missing = resolveSignupDisplayName({
    metadataName: "   ",
    cookieName: "",
  });
  assert.equal(missing.ok, false);

  const callback = readFileSync(
    new URL("../src/app/auth/callback/route.ts", import.meta.url),
    "utf8",
  );
  const magic = readFileSync(
    new URL("../src/app/api/auth/magic-link/route.ts", import.meta.url),
    "utf8",
  );
  const oauth = readFileSync(
    new URL("../src/app/api/auth/oauth/route.ts", import.meta.url),
    "utf8",
  );
  const form = readFileSync(
    new URL("../src/components/auth-form.tsx", import.meta.url),
    "utf8",
  );

  assert.match(callback, /resolveSignupDisplayName/);
  assert.doesNotMatch(callback, /email\?\.split\("@"\)/);
  assert.match(magic, /display_name: parsedName\.value/);
  assert.match(oauth, /PENDING_DISPLAY_NAME_COOKIE/);
  assert.match(form, /Como os amigos te vão ver/);
});

test("a alcunha vazia limpa e o nome visível prefere a alcunha", () => {
  assert.deepEqual(parseFriendNickname("  Chefe  "), {
    ok: true,
    value: "Chefe",
  });
  assert.deepEqual(parseFriendNickname("   "), { ok: true, value: null });
  assert.deepEqual(parseFriendNickname(null), { ok: true, value: null });
  assert.equal(parseFriendNickname("a".repeat(PERSON_NAME_MAX_LENGTH + 1)).ok, false);

  assert.equal(
    friendVisibleName({
      nickname: "Chefe",
      displayName: "Ana Silva",
      fallback: "Jogador",
    }),
    "Chefe",
  );
  assert.equal(
    friendVisibleName({
      nickname: "  ",
      displayName: "Ana Silva",
      fallback: "Jogador",
    }),
    "Ana Silva",
  );
  assert.equal(
    friendVisibleName({
      nickname: null,
      displayName: "  ",
      fallback: "Jogador",
    }),
    "Jogador",
  );
  assert.equal(
    friendVisibleName({
      nickname: null,
      displayName: null,
      fallback: "amigo",
    }),
    "amigo",
  );
  assert.equal(ownVisibleName(null), "Jogador");
  assert.equal(ownVisibleName("  Rui  "), "Rui");
});

test("a alcunha fica na linha do viewer e não no perfil do amigo", () => {
  const schema = readFileSync(
    new URL("../src/db/schema.ts", import.meta.url),
    "utf8",
  );
  const migration = readFileSync(
    new URL("../drizzle/0007_friendship_nickname.sql", import.meta.url),
    "utf8",
  );
  const friendsApi = readFileSync(
    new URL("../src/app/api/friends/route.ts", import.meta.url),
    "utf8",
  );
  const nicknameApi = readFileSync(
    new URL("../src/app/api/friends/[friendId]/route.ts", import.meta.url),
    "utf8",
  );
  const collectionPage = readFileSync(
    new URL("../src/app/(app)/friends/[friendId]/page.tsx", import.meta.url),
    "utf8",
  );
  const panel = readFileSync(
    new URL("../src/components/friends-panel.tsx", import.meta.url),
    "utf8",
  );
  const account = readFileSync(
    new URL("../src/components/app-navigation.tsx", import.meta.url),
    "utf8",
  );
  const layout = readFileSync(
    new URL("../src/app/(app)/layout.tsx", import.meta.url),
    "utf8",
  );
  const profileApi = readFileSync(
    new URL("../src/app/api/profile/route.ts", import.meta.url),
    "utf8",
  );

  assert.match(schema, /nickname: text\("nickname"\)/);
  assert.match(migration, /ADD COLUMN "nickname" text/);
  assert.match(friendsApi, /nickname: friendships\.nickname/);
  assert.match(friendsApi, /eq\(friendships\.userId, profile\.id\)/);
  assert.match(nicknameApi, /setFriendNickname/);
  assert.match(collectionPage, /friendVisibleName/);
  assert.match(collectionPage, /fallback: "amigo"/);
  assert.match(panel, /Alcunha só para ti/);
  assert.match(panel, /fallback: "Jogador"/);
  assert.match(account, /Alterar nome/);
  assert.match(account, /\/api\/profile/);
  assert.match(account, /fetch\("\/api\/profile"\)/);
  assert.doesNotMatch(layout, /lookupProfile/);
  assert.match(profileApi, /export async function GET/);
});
