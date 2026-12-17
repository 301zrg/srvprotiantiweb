import { fetchCard, fetchStrings, Region } from "@/api";
import type { ReplayCard } from "@/replay/messages";
import type { InformationCard } from "@/ui/Shared/CardInformation";
import { fieldMonsterStats } from "@/variant/cardStats";
import { fieldPositionLabel } from "@/variant/fieldSelection";

import {
  concealReplayCard,
  replayCardWords,
  type ReplayReveal,
} from "./cardState";
import type { SceneCard } from "./scene";

export function sceneInformationCards(
  cards: readonly SceneCard[],
  language: string,
  view: number,
  reveal: ReplayReveal,
): InformationCard[] {
  return cards.map((card) => {
    const hidden = !card.code || concealReplayCard(card, reveal);
    const printed = hidden ? undefined : fetchCard(card.code);
    return {
      id: card.sceneId,
      code: hidden ? 0 : card.code,
      name: hidden
        ? replayCardWords(language).facedown
        : printed?.text.name || String(card.code),
      position:
        fieldPositionLabel(card, view, language, (id) =>
          fetchStrings(Region.System, id),
        ) ||
        `${fetchStrings(
          Region.System,
          (
            { 1: 1000, 2: 1001, 16: 1004, 32: 1005, 64: 1006 } as Record<
              number,
              number
            >
          )[card.location] ?? 1007,
        )} #${card.sequence + 1}`,
      hidden,
      counters: card.counters,
      equipTarget: card.equipTarget,
      cardTargets: card.cardTargets,
      stats:
        !hidden &&
        card.location === 4 &&
        !!(card.position & 5) &&
        !!(card.type & 1)
          ? fieldMonsterStats({
              type: card.type,
              attack: card.attack,
              defense: card.defense,
              baseAttack: card.baseAttack,
              baseDefense: card.baseDefense,
              level: card.level,
              rank: card.rank,
              printedType: printed?.data.type,
              printedLevel: printed?.data.level,
            })
          : undefined,
    };
  });
}

export function sceneInformationId(
  cards: readonly SceneCard[],
  card?: ReplayCard,
) {
  return (
    card &&
    cards.find(
      (c) =>
        c.player === card.player &&
        c.location === card.location &&
        c.sequence === card.sequence &&
        c.code === card.code,
    )?.sceneId
  );
}
