import { fetchCard, fetchStrings, Region, ygopro } from "@/api";
import type { CardType } from "@/stores";
import { onlineFieldSpot } from "@/stores/fieldSelectionStore";
import type { InformationCard } from "@/ui/Shared/CardInformation";
import { replayCardWords } from "@/ui/Shared/DuelBoard/cardState";
import { fieldMonsterStats } from "@/variant/cardStats";
import { fieldPositionLabel } from "@/variant/fieldSelection";
import { rememberedCode } from "@/variant/rememberedCard";

type OnlineInformationSource = Pick<
  CardType,
  | "uuid"
  | "code"
  | "counters"
  | "equipTarget"
  | "cardTargets"
  | "baseAttack"
  | "baseDefense"
  | "rank"
> & {
  location: Pick<
    CardType["location"],
    "controller" | "zone" | "sequence" | "position" | "is_overlay"
  >;
  meta: {
    text: { name?: string };
    data?: { type?: number; atk?: number; def?: number; level?: number };
  };
};

export function onlineInformationCards(
  cards: readonly OnlineInformationSource[],
  language: string,
  view: number,
  knowsOwnCards = true,
): InformationCard[] {
  return cards
    .filter((card) => !card.location.is_overlay)
    .map((card) => {
      const hidden =
        !card.code ||
        ((card.location.controller !== view || !knowsOwnCards) &&
          [
            ygopro.CardPosition.FACEDOWN,
            ygopro.CardPosition.FACEDOWN_ATTACK,
            ygopro.CardPosition.FACEDOWN_DEFENSE,
          ].includes(card.location.position));
      const spot = onlineFieldSpot(card.location);
      const words = replayCardWords(language);
      const remembered =
        hidden &&
        rememberedCode(
          card,
          card.location.controller === view && knowsOwnCards,
        );
      return {
        id: card.uuid,
        code: hidden ? 0 : card.code,
        name: remembered
          ? `${words.facedown}（${words.remembered}：${
              card.meta.text.name || card.code
            }）`
          : hidden
          ? words.facedown
          : card.meta.text.name || String(card.code),
        position: spot
          ? fieldPositionLabel(spot, view, language, (id) =>
              fetchStrings(Region.System, id),
            )
          : `${fetchStrings(Region.System, 1000 + card.location.zone)} #${
              card.location.sequence + 1
            }`,
        hidden,
        equipTarget: card.equipTarget,
        cardTargets: card.cardTargets,
        counters: card.counters,
        stats:
          !hidden &&
          card.location.zone === ygopro.CardZone.MZONE &&
          !!((card.meta.data?.type ?? 0) & 1) &&
          // Any face-up position: the protocol also reports FACEUP (0x5) or
          // combined values, which the old exact list dropped.
          ![
            ygopro.CardPosition.FACEDOWN,
            ygopro.CardPosition.FACEDOWN_ATTACK,
            ygopro.CardPosition.FACEDOWN_DEFENSE,
          ].includes(card.location.position)
            ? (() => {
                const printed = fetchCard(card.code).data;
                return fieldMonsterStats({
                  type: card.meta.data?.type,
                  attack: card.meta.data?.atk,
                  defense: card.meta.data?.def,
                  baseAttack: card.baseAttack,
                  baseDefense: card.baseDefense,
                  level: card.meta.data?.level,
                  rank: card.rank,
                  printedType: printed.type,
                  printedLevel: printed.level,
                });
              })()
            : undefined,
      };
    });
}
