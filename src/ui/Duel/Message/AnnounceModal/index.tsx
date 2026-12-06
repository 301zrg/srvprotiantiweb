import { SearchOutlined } from "@ant-design/icons";
import { Avatar, Button, Checkbox, Input, List } from "antd";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { proxy, useSnapshot } from "valtio";

import {
  CardMeta,
  getCardImgUrl,
  searchCards,
  sendSelectOptionResponse,
} from "@/api";
import { isDeclarable, isToken } from "@/common";
import { getUIContainer } from "@/container/compat";
import { emptySearchConditions } from "@/middleware/sqlite/fts";
import { useI18N } from "@/ui/I18N";
import { duelInteractionMessages } from "@/variant/duelInteraction";

import { closeCardModal } from "../CardModal";
import { NeosModal } from "../NeosModal";
import styles from "./index.module.scss";

const MAX_DESC_LEN = 20;
const PAGE_SIZE = 5;

interface Props {
  isOpen: boolean;
  opcodes: number[];
}

const defaultProps = {
  isOpen: false,
  opcodes: [],
};

const store = proxy<Props>(defaultProps);

export const AnnounceModal: React.FC = () => {
  const { t } = useTranslation("ClientUI");
  const { language } = useI18N();
  const { isOpen } = useSnapshot(store);
  const [searchWord, setSearchWord] = useState("");
  const [cardList, setCardList] = useState<CardMeta[]>([]);
  const [selected, setSelected] = useState<number | undefined>(undefined);
  const container = getUIContainer();
  useEffect(() => {
    if (isOpen) setSelected(undefined);
  }, [isOpen]);

  const handleSearch = () => {
    const result = searchCards({
      query: searchWord,
      conditions: emptySearchConditions,
    }).filter(
      (card) =>
        isDeclarable(card, store.opcodes) && !isToken(card.data.type ?? 0),
    );

    // 清掉之前选中的记录
    setSelected(undefined);
    setCardList(result);
  };
  const onSummit = () => {
    if (selected !== undefined) {
      sendSelectOptionResponse(container.conn, selected);
      rs(selected);
      setSearchWord("");
      setCardList([]);
    }
  };

  return (
    <NeosModal
      title={t("AnnounceTitle")}
      open={isOpen}
      zIndex={1300}
      footer={
        <>
          <Button
            data-testid="duel-announce-reset"
            onClick={() => setSelected(undefined)}
          >
            {duelInteractionMessages(language).reset}
          </Button>
          <Button
            data-testid="duel-announce-submit"
            disabled={selected === undefined}
            onClick={onSummit}
          >
            {t("Confirm")}
          </Button>
        </>
      }
    >
      <div className={styles.container} data-testid="duel-announce-modal">
        <Input
          className={styles.input}
          data-testid="duel-announce-search"
          placeholder={t("AnnouncePlaceholder")}
          variant="borderless"
          value={searchWord}
          onChange={(e) => setSearchWord(e.target.value)}
          suffix={
            <Button
              data-testid="duel-announce-search-submit"
              type="text"
              icon={<SearchOutlined />}
              onClick={() => handleSearch()}
            />
          }
          onKeyUp={(e) => e.key === "Enter" && handleSearch()}
          allowClear
        />
        <List
          pagination={{
            position: "bottom",
            align: "center",
            pageSize: PAGE_SIZE,
          }}
          dataSource={cardList}
          renderItem={(item, index) => (
            <List.Item
              key={index}
              data-testid="duel-announce-card-option"
              data-card-code={item.id}
              actions={[
                <Checkbox
                  checked={item.id === selected}
                  onClick={() => {
                    if (item.id === selected) {
                      // 之前选的就是这个，则取消选中
                      setSelected(undefined);
                    } else {
                      // 选中
                      setSelected(item.id);
                    }
                  }}
                />,
              ]}
            >
              <List.Item.Meta
                avatar={<Avatar src={getCardImgUrl(item.id)} />}
                title={<a>{item.text.name}</a>}
                description={item.text.desc?.substring(0, MAX_DESC_LEN) + "..."}
              />
            </List.Item>
          )}
        />
      </div>
    </NeosModal>
  );
};

let rs: (response: number) => void = () => {};

export const displayAnnounceModal = async (opcodes: number[]) => {
  closeCardModal();
  store.opcodes = opcodes;
  store.isOpen = true;
  const response = await new Promise<number>((resolve) => (rs = resolve));
  store.isOpen = false;
  store.opcodes = [];
  return response;
};
