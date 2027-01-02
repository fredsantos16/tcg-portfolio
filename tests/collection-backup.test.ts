import assert from "node:assert/strict";
import { test } from "node:test";
import { backupRestoreRequestSchema } from "../src/lib/backup/api-schema";
import { BACKUP_CONFIRM_PHRASE, BACKUP_FORMAT, BACKUP_VERSION } from "../src/lib/backup/limits";
import {
  resolveBackupPrinting,
  resolveBackupWishlistRows,
  type BackupCatalogPrinting,
} from "../src/lib/backup/match";
import { assertSameOrigin } from "../src/lib/backup/request-guard";
import { planCollectionRestore } from "../src/lib/backup/restore";
import { parseBackupJson } from "../src/lib/backup/safe-json";
import {
  backupPreviewHash,
  parseCollectionBackup,
  type CollectionBackup,
} from "../src/lib/backup/schema";

const ORACLE_SETT = "11111111-1111-4111-8111-111111111111";
const ORACLE_RAMPAGE = "22222222-2222-4222-8222-222222222222";

const CATALOG: BackupCatalogPrinting[] = [
  {
    id: "print-sett",
    riftboundId: "ogn-001-298",
    oracleId: ORACLE_SETT,
    name: "Sett, The Boss",
    setCode: "OGN",
    collectorNumber: 1,
    catalogFinishes: ["normal", "foil"],
  },
  {
    id: "print-sett-metal",
    riftboundId: "ogn-001-298",
    oracleId: ORACLE_SETT,
    name: "Sett, The Boss (Metal)",
    setCode: "OGN",
    collectorNumber: 1,
    catalogFinishes: ["foil"],
  },
  {
    id: "print-rampage",
    riftboundId: "ogn-120-298",
    oracleId: ORACLE_RAMPAGE,
    name: "Rampage",
    setCode: "OGN",
    collectorNumber: 120,
    catalogFinishes: ["normal"],
  },
];

const WISHLIST_CATALOG = CATALOG.map((printing) => ({
  id: printing.id,
  oracleId: printing.oracleId,
  name: printing.name,
  cleanName: printing.name.replace(" (Metal)", ""),
}));

function sampleBackup(overrides: Partial<CollectionBackup> = {}): CollectionBackup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: "2026-12-01T12:00:00.000Z",
    game: "riftbound",
    collection: [
      {
        riftboundId: "ogn-001-298",
        oracleId: ORACLE_SETT,
        name: "Sett, The Boss",
        setCode: "OGN",
        collectorNumber: 1,
        finish: "foil",
        quantity: 2,
      },
    ],
    holdingEvents: [
      {
        riftboundId: "ogn-001-298",
        oracleId: ORACLE_SETT,
        name: "Sett, The Boss",
        setCode: "OGN",
        collectorNumber: 1,
        finish: "foil",
        kind: "baseline",
        quantity: 2,
        eurTrend: "4.1400",
        occurredAt: "2026-11-01T12:00:00.000Z",
      },
    ],
    wishlist: [
      {
        oracleId: ORACLE_RAMPAGE,
        name: "Rampage",
        quantity: 3,
      },
    ],
    ...overrides,
  };
}

test("aceita uma cópia válida e o hash do resumo é estável", () => {
  const backup = parseCollectionBackup(sampleBackup());
  assert.equal(backup.collection[0]?.quantity, 2);
  assert.equal(backupPreviewHash(backup), backupPreviewHash(parseCollectionBackup(sampleBackup())));
});

test("recusa campos a mais, quantidade impossível e cartas repetidas", () => {
  assert.throws(() =>
    parseCollectionBackup({
      ...sampleBackup(),
      userId: "should-not-be-here",
    }),
  );
  assert.throws(() =>
    parseCollectionBackup(
      sampleBackup({
        collection: [
          {
            ...sampleBackup().collection[0]!,
            quantity: 10000,
          },
        ],
        holdingEvents: [],
      }),
    ),
  );
  assert.throws(() =>
    parseCollectionBackup(
      sampleBackup({
        collection: [sampleBackup().collection[0]!, sampleBackup().collection[0]!],
        holdingEvents: [],
      }),
    ),
  );
});

test("recusa histórico que não coincide com as quantidades", () => {
  assert.throws(() =>
    parseCollectionBackup(
      sampleBackup({
        holdingEvents: [
          {
            ...sampleBackup().holdingEvents[0]!,
            quantity: 1,
          },
        ],
      }),
    ),
  );
});

test("recusa JSON com chaves perigosas", () => {
  assert.throws(() => parseBackupJson('{"__proto__": {"admin": true}}'));
  assert.throws(() => parseBackupJson('{"constructor": {"prototype": {}}}'));
});

test("distingue a versão Metal mesmo com o mesmo riftboundId", () => {
  const metal = resolveBackupPrinting(CATALOG, {
    riftboundId: "ogn-001-298",
    oracleId: ORACLE_SETT,
    name: "Sett, The Boss (Metal)",
    setCode: "OGN",
    collectorNumber: 1,
    finish: "foil",
  });
  assert.equal(metal?.id, "print-sett-metal");

  const wrongFinish = resolveBackupPrinting(CATALOG, {
    riftboundId: "ogn-120-298",
    oracleId: ORACLE_RAMPAGE,
    name: "Rampage",
    setCode: "OGN",
    collectorNumber: 120,
    finish: "foil",
  });
  assert.equal(wrongFinish, null);
});

test("cartas desconhecidas ficam de fora e a Wishlist cruza pelo oracleId", () => {
  const backup = parseCollectionBackup(
    sampleBackup({
      collection: [
        sampleBackup().collection[0]!,
        {
          riftboundId: "missing-card",
          oracleId: null,
          name: "Carta inventada",
          setCode: "OGN",
          collectorNumber: 999,
          finish: "normal",
          quantity: 1,
        },
      ],
      holdingEvents: [],
      wishlist: [
        { oracleId: ORACLE_RAMPAGE, name: "Rampage", quantity: 2 },
        { oracleId: null, name: "Nome inventado", quantity: 1 },
      ],
    }),
  );
  const plan = planCollectionRestore(backup, CATALOG, WISHLIST_CATALOG, {
    collectionLines: 4,
    collectionCopies: 9,
    wishlistLines: 1,
  });
  assert.equal(plan.collection.length, 1);
  assert.equal(plan.preview.skippedCollection[0]?.name, "Carta inventada");
  assert.equal(plan.wishlist[0]?.quantity, 2);
  assert.equal(plan.preview.skippedWishlist[0]?.name, "Nome inventado");
  assert.equal(plan.preview.willBaseline, true);
});

test("recusa restaurar quando nenhuma carta da coleção existe no catálogo", () => {
  const backup = parseCollectionBackup(
    sampleBackup({
      collection: [
        {
          riftboundId: "missing-card",
          oracleId: null,
          name: "Carta inventada",
          setCode: "OGN",
          collectorNumber: 999,
          finish: "normal",
          quantity: 1,
        },
      ],
      holdingEvents: [],
    }),
  );
  assert.throws(() =>
    planCollectionRestore(backup, CATALOG, WISHLIST_CATALOG, {
      collectionLines: 1,
      collectionCopies: 1,
      wishlistLines: 0,
    }),
  );
});

test("soma Wishlist repetida até ao limite", () => {
  const resolved = resolveBackupWishlistRows(WISHLIST_CATALOG, [
    { oracleId: ORACLE_RAMPAGE, name: "Rampage", quantity: 2 },
    { oracleId: ORACLE_RAMPAGE, name: "Rampage", quantity: 4 },
  ]);
  assert.equal(resolved.resolved.length, 1);
  assert.equal(resolved.resolved[0]?.quantity, 6);
});

test("o restauro exige confirmação, frase e hash", () => {
  const hash = "a".repeat(64);
  assert.equal(
    backupRestoreRequestSchema.safeParse({
      backup: sampleBackup(),
      confirmReplace: true,
      confirmPhrase: BACKUP_CONFIRM_PHRASE,
      previewHash: hash,
    }).success,
    true,
  );
  assert.equal(
    backupRestoreRequestSchema.safeParse({
      backup: sampleBackup(),
      confirmReplace: true,
      confirmPhrase: "substituir",
      previewHash: hash,
    }).success,
    false,
  );
  assert.equal(
    backupRestoreRequestSchema.safeParse({
      backup: sampleBackup(),
      confirmReplace: false,
      confirmPhrase: BACKUP_CONFIRM_PHRASE,
      previewHash: hash,
    }).success,
    false,
  );
});

test("recusa pedidos de outra origem", () => {
  const foreign = new Request("https://tcg-portfolio.example/api/backup/restore", {
    method: "POST",
    headers: {
      host: "tcg-portfolio.example",
      origin: "https://evil.example",
    },
  });
  assert.equal(assertSameOrigin(foreign)?.status, 403);

  const same = new Request("https://tcg-portfolio.example/api/backup/restore", {
    method: "POST",
    headers: {
      host: "tcg-portfolio.example",
      origin: "https://tcg-portfolio.example",
    },
  });
  assert.equal(assertSameOrigin(same), null);
});
