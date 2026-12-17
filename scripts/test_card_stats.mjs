import assert from "node:assert/strict";
import { createServer } from "vite";
const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { disabled: true },
  logLevel: "error",
});
try {
  const { parseQuery } = await vite.ssrLoadModule("/src/replay/messages.ts");
  const values = [28, 0xf00, 2500, 1600, 1800, 2000];
  values[0] = values.length * 4;
  const bytes = new Uint8Array(values.length * 4),
    view = new DataView(bytes.buffer);
  values.forEach((n, i) => view.setInt32(i * 4, n, true));
  const parsed = parseQuery(bytes, 0, 4)[0];
  assert.equal(
    parsed.baseAttack,
    1800,
    "Core query must preserve original ATK separately",
  );
  assert.equal(parsed.baseDefense, 2000);
  const identityWords = [32, 0xfc, 46986414, 33, 4, 0, 32, 2];
  const identityBytes = new Uint8Array(32),
    identityView = new DataView(identityBytes.buffer);
  identityWords.forEach((n, i) => identityView.setInt32(i * 4, n, true));
  const identity = parseQuery(identityBytes, 0, 4)[0];
  assert.equal(
    identity.currentCode,
    46986414,
    "Current name query is separate from printed code",
  );
  assert.equal(identity.attribute, 32);
  assert.equal(identity.race, 2);
  const { updateOnlineIdentity } = await vite.ssrLoadModule(
    "/src/variant/cardIdentity.ts",
  );
  const changed = {
    meta: { data: { type: 17, level: 8, race: 8192, attribute: 16 } },
  };
  updateOnlineIdentity(changed, {
    queryFlags: 0xfc,
    alias: 46986414,
    type_: 33,
    level: 4,
    rank: 0,
    attribute: 32,
    race: 2,
  });
  assert.deepEqual(changed, {
    meta: { data: { type: 33, level: 4, race: 2, attribute: 32 } },
    currentCode: 46986414,
    rank: 0,
  });
  updateOnlineIdentity(changed, {
    queryFlags: 0x10,
    level: 0,
    type_: 0,
    alias: 0,
  });
  assert.equal(changed.meta.data.level, 0);
  assert.equal(changed.meta.data.type, 33);
  assert.equal(changed.currentCode, 46986414);
  updateOnlineIdentity(changed, { queryFlags: 4, alias: 89631139 });
  assert.equal(
    changed.currentCode,
    89631139,
    "Core can restore the printed name",
  );
  updateOnlineIdentity(changed, { queryFlags: 8, type_: 17 });
  assert.equal(changed.meta.data.type, 17, "Effect type can return to normal");
  const {
    statTrend,
    statText,
    fieldMonsterStats,
    compactStatsText,
    showPrintedStats,
    updateOnlineStats,
    placeFieldStats,
  } = await vite.ssrLoadModule("/src/variant/cardStats.ts");
  assert.equal(statTrend(2500, 1800), "higher");
  assert.equal(statTrend(1600, 2000), "lower");
  assert.equal(statTrend(0, 0), "equal");
  assert.equal(
    statTrend(3000, 3000),
    "equal",
    "Printed ATK is not the comparison baseline",
  );
  for (const unknown of [undefined, -1, -2, NaN, Infinity]) {
    assert.equal(statText(unknown), "?");
    assert.equal(statTrend(2500, unknown), "unknown");
  }
  assert.equal(statText(0), "0");
  assert.equal(
    showPrintedStats({
      attack: 3000,
      baseAttack: 3000,
      printedAttack: 1800,
      defense: 0,
      baseDefense: 0,
      printedDefense: 0,
    }),
    true,
  );
  assert.equal(
    showPrintedStats({ attack: 2500, baseAttack: 1800, printedAttack: 1800 }),
    false,
  );
  assert.equal(showPrintedStats({ attack: 2500, printedAttack: 1800 }), true);
  const card = { meta: { data: { atk: 1800, def: 2000 } } };
  updateOnlineStats(card, {
    queryFlags: 0xf00,
    attack: 2500,
    defense: 1600,
    base_attack: 1800,
    base_defense: 2000,
  });
  assert.equal(card.baseAttack, 1800);
  assert.equal(card.baseDefense, 2000);
  assert.equal(card.meta.data.atk, 2500);
  updateOnlineStats(card, {
    queryFlags: 0x100,
    attack: 0,
    base_attack: 52428,
    base_defense: 52428,
  });
  assert.equal(
    card.baseAttack,
    1800,
    "Missing base flags preserve the previous original value",
  );
  assert.equal(card.meta.data.atk, 0);
  updateOnlineStats(card, { queryFlags: 0x400, base_attack: -2 });
  assert.equal(statText(card.baseAttack), "?");
  const other = { meta: { data: { atk: 1800 } } };
  updateOnlineStats(other, { attack: 2000, base_attack: 0 });
  assert.equal(
    other.baseAttack,
    undefined,
    "Legacy default zero is not an authoritative base value",
  );
  const rect = { x: 100, y: 100, width: 70, height: 100 },
    clip = { x: 0, y: 0, width: 600, height: 600 };
  assert.ok(placeFieldStats(rect, [], clip, 60));
  assert.ok(
    placeFieldStats(rect, [], clip, 90, 130),
    "A wider empty monster column can accommodate the complete label",
  );
  assert.equal(
    placeFieldStats(
      rect,
      [{ x: 100, y: 210, width: 70, height: 100 }],
      clip,
      60,
    )?.y,
    81,
    "Insufficient space below moves the label above the card",
  );
  assert.equal(
    placeFieldStats(
      rect,
      [
        { x: 100, y: 210, width: 70, height: 100 },
        { x: 100, y: -10, width: 70, height: 100 },
      ],
      clip,
      60,
    ),
    undefined,
    "No room above or below hides the entire label",
  );
  assert.ok(
    placeFieldStats(
      rect,
      [
        rect,
        { x: 110, y: 102, width: 70, height: 100 },
      ],
      clip,
      60,
    ),
    "The monster itself and its stacked materials do not block the label",
  );
  assert.equal(
    placeFieldStats(
      rect,
      // Online cards sit in a larger animated box around the card.
      [{ x: 90, y: 90, width: 90, height: 130 }],
      clip,
      60,
    )?.y,
    201,
    "A card's own larger wrapper does not hide its label",
  );
  assert.equal(
    placeFieldStats(rect, [], clip, 90),
    undefined,
    "Text cannot spill out of its monster column",
  );
  assert.equal(
    placeFieldStats(rect, [], { ...clip, y: 90, height: 120 }, 65),
    undefined,
    "Do not clip or overlap controls outside the board",
  );
  assert.equal(
    showPrintedStats({ attack: 3000, baseAttack: 3000, printedAttack: -2 }),
    true,
    "A printed question mark is still a different printed value",
  );
  const regular = fieldMonsterStats({
    type: 33,
    attack: 1800,
    defense: 1200,
    baseAttack: 1800,
    baseDefense: 1200,
    level: 4,
    printedType: 33,
    printedLevel: 4,
  });
  assert.equal(compactStatsText(regular), "★4 1800/1200");
  assert.equal(statTrend(regular.level, regular.baseLevel), "equal");
  const lowered = fieldMonsterStats({
    type: 33,
    attack: 2500,
    defense: 2500,
    baseAttack: 3000,
    baseDefense: 2500,
    level: 4,
    printedType: 17,
    printedLevel: 8,
  });
  assert.equal(compactStatsText(lowered), "★4 2500/2500");
  assert.equal(statTrend(lowered.level, lowered.baseLevel), "lower");
  const xyz = fieldMonsterStats({
    type: 0x800021,
    attack: 2500,
    defense: 2000,
    baseAttack: 2500,
    baseDefense: 2000,
    level: 4,
    rank: 5,
    printedType: 0x800021,
    printedLevel: 4,
  });
  assert.equal(compactStatsText(xyz), "☆5 2500/2000");
  assert.equal(statTrend(xyz.level, xyz.baseLevel), "higher");
  const xyzFallback = fieldMonsterStats({
    type: 0x800021,
    attack: 2500,
    defense: 2000,
    level: 4,
    printedType: 0x800021,
    printedLevel: 4,
  });
  assert.equal(compactStatsText(xyzFallback), "☆4 2500/2000");
  assert.equal(statTrend(xyzFallback.level, xyzFallback.baseLevel), "equal");
  const trapMonster = fieldMonsterStats({
    type: 0x20025,
    attack: 0,
    defense: 3000,
    baseAttack: 0,
    baseDefense: 3000,
    level: 10,
    printedType: 0x20004,
    printedLevel: 0,
  });
  assert.equal(compactStatsText(trapMonster), "★10 0/3000");
  assert.equal(
    statTrend(trapMonster.level, trapMonster.baseLevel),
    "unknown",
    "Trap monsters without a printed monster level do not show a false trend",
  );
  const link = fieldMonsterStats({
    type: 0x4000021,
    attack: 2400,
    defense: 0,
    baseAttack: 2400,
    level: 3,
    printedType: 0x4000021,
    printedLevel: 3,
  });
  assert.equal(compactStatsText(link), "2400");
  assert.equal(link.level, undefined);
  console.log(
    "PASS card stats: original query, current/base/printed, unknown and zero, partial updates, measured label space, field level/rank",
  );
} finally {
  await vite.close();
}
