import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, expect } from "@playwright/test";
import { build, preview } from "vite";

process.chdir(path.resolve(import.meta.dirname, ".."));

const outDir = path.join(
  os.tmpdir(),
  `srvprotiantiweb-duel-side-cardmodal-ui-${process.pid}`,
);
mkdirSync(outDir, { recursive: true });

const base = readFileSync("scripts/client_followup_ui.mjs", "utf8").match(
  /const fixture=`([\s\S]*?)`;\r?\nlet browser/,
)[1];

const fixture =
  base +
  `
import * as TestReact from 'react';
import { createRoot as testCreateRoot } from 'react-dom/client';
import { I18NProvider as TestI18NProvider } from '@/ui/I18N';
import { PracticeBoard } from '@/ui/Practice/Board';
import '@/ui/Practice/style.css';
import { showCardModal } from '@/ui/Duel/Message/CardModal';
import { displaySelectActionsModal } from '@/ui/Duel/Message/SelectActionsModal';
import { displayPositionModal } from '@/ui/Duel/Message/PositionModal';
import { displayYesNoModal } from '@/ui/Duel/Message/YesNoModal';
import { displayOptionModal } from '@/ui/Duel/Message/OptionModal';
import { displayAnnounceModal } from '@/ui/Duel/Message/AnnounceModal';

window.__sideModalTest = {
  card(code, zone, sequence, controller = 0) {
    return {
      uuid: crypto.randomUUID(),
      code,
      meta: api.fetchCard(code),
      location: new api.ygopro.CardLocation({
        controller,
        zone,
        sequence,
        position: 0,
        is_overlay: false,
        overlay_sequence: 0,
      }),
      idleInteractivities: [],
      counters: {},
      isToken: false,
      targeted: false,
      status: 0,
      selectInfo: { selectable: false, selected: false },
    };
  },
  setupDuel() {
    window.__followup.duel();
    const Z = api.ygopro.CardZone;
    const myHand = this.card(26202165, Z.HAND, 0, 0);
    myHand.idleInteractivities = [
      { interactType: stores.InteractType.SUMMON, response: 0, responseSource: 'idle' },
    ];
    const opHand = this.card(46986414, Z.HAND, 0, 1);
    stores.matStore.phase.command = 'idle';
    stores.matStore.currentPlayer = 0;
    stores.cardStore.inner = [
      ...stores.cardStore.inner.filter(
        (c) => c.location.zone !== Z.HAND,
      ),
      myHand,
      opHand,
    ];
    return { myHand, opHand };
  },
  setSpectator(currentPlayer, observerView) {
    stores.matStore.selfType = api.ygopro.StocGameMessage.MsgStart.PlayerType.Observer;
    stores.matStore.currentPlayer = currentPlayer;
    stores.matStore.observerView = observerView;
    stores.roomStore.players = [
      { name: 'SeatA', pos: 0 },
      { name: 'SeatB', pos: 1 },
    ];
  },
  openCardModal() {
    const c = stores.cardStore.inner.find((x) => x.code === 26202165);
    showCardModal(c);
  },
  openSelectActions() {
    void displaySelectActionsModal({
      min: 1,
      max: 1,
      cancelable: true,
      selectables: [],
    });
  },
  openPosition() {
    void displayPositionModal([api.ygopro.CardPosition.FACEUP_ATTACK]);
  },
  openYesNo() {
    void displayYesNoModal('Test YesNo?');
  },
  openOption() {
    void displayOptionModal('Test Option', [{ info: 'Opt 1', response: 0 }], 1);
  },
  openAnnounce() {
    void displayAnnounceModal([]);
  },
  mountPractice() {
    const make = (code, player, location, sequence) => ({
      sceneId: crypto.randomUUID(),
      code,
      player,
      location,
      sequence,
      position: 1,
      type: 1,
      attack: 1000,
      defense: 1000,
      level: 2,
      rank: 0,
      overlay: [],
      counters: [],
    });
    const frame = {
      step: 1,
      consumed: 0,
      total: 0,
      events: [],
      cards: [make(26202165, 0, 2, 0), make(46986414, 1, 2, 0)],
      materials: [],
      chains: [],
      lp: [8000, 7500],
      names: ['A', 'B'],
      turn: 1,
      phase: 4,
      turnPlayer: 0,
    };
    this.host = document.createElement('div');
    Object.assign(this.host.style, {
      position: 'fixed',
      inset: '48px 0 0',
      zIndex: '2000',
    });
    document.body.append(this.host);
    this.root = testCreateRoot(this.host);
    this.root.render(
      TestReact.createElement(
        TestI18NProvider,
        null,
        TestReact.createElement(
          'main',
          { className: 'practice-session' },
          TestReact.createElement(PracticeBoard, {
            frame,
            language: 'cn',
            disabled: false,
            selected: [],
            onToggle: () => {},
            onChoose: () => {},
            onInspect: () => {},
          }),
        ),
      ),
    );
  },
  unmountPractice() {
    this.root?.unmount();
    this.host?.remove();
  },
};
`;

let browser;
let server;
try {
  await build({
    logLevel: "error",
    build: { outDir },
    plugins: [
      {
        name: "side-modal-test-only",
        transform(code, id) {
          if (id.replaceAll("\\", "/").endsWith("/src/main.tsx"))
            return code + fixture;
        },
      },
    ],
  });
  execFileSync(process.execPath, ["scripts/copy_assets.mjs", outDir], {
    stdio: "inherit",
  });
  server = await preview({
    build: { outDir },
    preview: { host: "127.0.0.1", port: 0 },
  });
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  });

  for (const [width, height, touch] of [
    [1440, 900, false],
    [844, 390, true],
    [568, 320, true],
    [390, 844, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    });
    const errors = [];
    page.on("pageerror", (e) => {
      console.error("PAGEERROR:", e);
      errors.push(e.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") console.error("CONSOLE_ERROR:", msg.text());
    });
    await page.addInitScript(() => localStorage.setItem("language", "cn"));

    try {
      await page.goto(origin, { waitUntil: "domcontentloaded" });
      await expect(page.locator('main[data-ready="true"]')).toBeVisible({
        timeout: 60000,
      });

      // 1. Setup online duel and verify LifeBar visual anchors & turn highlight
      await page.evaluate(() => window.__sideModalTest.setupDuel());
      const farLife = page.locator(
        '[data-testid="duel-player-life"][data-side="far"]',
      );
      const nearLife = page.locator(
        '[data-testid="duel-player-life"][data-side="near"]',
      );
      await expect(farLife.getByTestId("duel-player-side")).toHaveText(
        "▲ 上方",
      );
      await expect(nearLife.getByTestId("duel-player-side")).toHaveText(
        "▼ 下方",
      );
      await expect(nearLife).toHaveAttribute("data-active", "true");
      await expect(farLife).toHaveAttribute("data-active", "false");
      await expect(nearLife.locator(".life-bar-activated")).toHaveCount(1);
      await expect(farLife.locator(".life-bar-activated")).toHaveCount(0);

      // In docked landscape sidebar, far is strictly above near
      if (width > height) {
        const farBox = await farLife.boundingBox();
        const nearBox = await nearLife.boundingBox();
        assert.ok(
          farBox.y + farBox.height <= nearBox.y + 1,
          `Docked sidebar (${width}x${height}) should stack far above near`,
        );
      }

      // 2. Card click actionFirst behavior
      await page.waitForTimeout(800);
      const myHand = page.locator(
        '[data-testid="duel-card"][data-card-zone="HAND"][data-card-controller="0"] [data-testid="duel-card-trigger"]',
      );
      const opHand = page.locator(
        '[data-testid="duel-card"][data-card-zone="HAND"][data-card-controller="1"] [data-testid="duel-card-trigger"]',
      );

      if (touch) {
        // Touch (both portrait AND landscape) uses actionFirst
        await myHand.click();
        await expect(
          page.locator('[data-testid="duel-action-summon"]:visible'),
        ).toBeVisible();
        await expect(page.getByTestId("duel-card-panel")).not.toBeVisible();
        // Clicking Card details inside dropdown opens CardModal
        await page
          .locator(".ant-dropdown:visible")
          .getByText("卡片详情", { exact: true })
          .click();
        await expect(page.getByTestId("duel-card-panel")).toBeVisible();
        await page.getByTestId("duel-card-panel-close").click();
        await expect(page.getByTestId("duel-card-panel")).not.toBeVisible();
        // Non-actionable card still opens CardModal directly
        await opHand.click();
        await expect(page.getByTestId("duel-card-panel")).toBeVisible();
        await page.getByTestId("duel-card-panel-close").click();
      } else {
        // Desktop default: auto-opens CardModal alongside dropdown
        await myHand.click();
        await expect(
          page.locator('[data-testid="duel-action-summon"]:visible'),
        ).toBeVisible();
        await expect(page.getByTestId("duel-card-panel")).toBeVisible();
        // Executing an action closes CardModal
        await page
          .locator('[data-testid="duel-action-summon"]:visible')
          .click();
        await expect(page.getByTestId("duel-card-panel")).not.toBeVisible();

        // Enable desktop actionFirstCardMenu in Settings
        await page.evaluate(() =>
          window.dispatchEvent(
            new CustomEvent("neos:open-settings", {
              detail: { defaultKey: "operations" },
            }),
          ),
        );
        await page.getByTestId("action-first-card-menu-setting").check();
        await page.getByTestId("settings-close").click();

        // Re-grant summon interactivity and click hand card: no auto CardModal
        await page.evaluate(() => window.__sideModalTest.setupDuel());
        await page.waitForTimeout(400);
        await myHand.click();
        await expect(
          page.locator('[data-testid="duel-action-summon"]:visible'),
        ).toBeVisible();
        await expect(page.getByTestId("duel-card-panel")).not.toBeVisible();
        await page
          .locator(".ant-dropdown:visible")
          .getByText("卡片详情", { exact: true })
          .click();
        await expect(page.getByTestId("duel-card-panel")).toBeVisible();
        await page.getByTestId("duel-card-panel-close").click();
      }

      // 3. Required modals auto-close CardModal
      for (const opener of [
        "openPosition",
        "openYesNo",
        "openOption",
        "openAnnounce",
        "openSelectActions",
      ]) {
        await page.evaluate(() => window.__sideModalTest.openCardModal());
        await expect(page.getByTestId("duel-card-panel")).toBeVisible();
        await page.evaluate((fn) => window.__sideModalTest[fn](), opener);
        await expect(page.getByTestId("duel-card-panel")).not.toBeVisible();
      }

      // 4. Spectator PhaseBar turnOwner & status line
      await page.evaluate(() => window.__sideModalTest.setSpectator(0, 0));
      await expect(page.getByTestId("duel-phase-bar")).toHaveAttribute(
        "data-turn-owner",
        "self",
      );
      if (width > height) {
        await expect(page.getByTestId("duel-turn-owner")).toHaveAttribute(
          "data-side",
          "near",
        );
      }
      await page.evaluate(() => window.__sideModalTest.setSpectator(0, 1));
      await expect(page.getByTestId("duel-phase-bar")).toHaveAttribute(
        "data-turn-owner",
        "opponent",
      );
      if (width > height) {
        await expect(page.getByTestId("duel-turn-owner")).toHaveAttribute(
          "data-side",
          "far",
        );
      }

      // 5. PracticeBoard life bar order & side anchors
      await page.evaluate(() => window.__sideModalTest.mountPractice());
      const practiceBars = page.locator(".practice-life-bars > span");
      await expect(practiceBars).toHaveCount(2);
      await expect(practiceBars.nth(0)).toHaveAttribute("data-side", "far");
      await expect(practiceBars.nth(0)).toHaveAttribute("data-player", "1");
      await expect(practiceBars.nth(0)).toContainText("▲ 上方");
      await expect(practiceBars.nth(1)).toHaveAttribute("data-side", "near");
      await expect(practiceBars.nth(1)).toHaveAttribute("data-player", "0");
      await expect(practiceBars.nth(1)).toContainText("▼ 下方");
      await expect(practiceBars.nth(1)).toHaveAttribute("data-turn", "true");
      await page.evaluate(() => window.__sideModalTest.unmountPractice());

      assert.deepEqual(errors, [], `No page errors on ${width}x${height}`);
      console.log(`PASS duel side anchors & CardModal UI (${width}x${height}, touch=${touch})`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server?.httpServer?.close();
  rmSync(outDir, { recursive: true, force: true });
}
