import { loadDuelResources } from "../replay/engine";
import profile from "../replay/profile.json";
import { PracticeEngine } from "./engine";

let engine: PracticeEngine | undefined;
let busy = false;
self.onmessage = async ({ data }) => {
  if (busy) return;
  busy = true;
  try {
    if (data.type === "open") {
      const status = () => self.postMessage({ type: "status" });
      const { core, cards, scripts } = await loadDuelResources(
        data.base,
        profile,
        status,
        data.environment,
      );
      engine = new PracticeEngine(core);
      engine.install(cards, scripts);
      engine.setChainMode(data.chainMode);
      self.postMessage({ type: "frame", frame: engine.open(data.config) });
    } else if (data.type === "next" && engine) {
      engine.setChainMode(data.chainMode);
      self.postMessage({ type: "frame", frame: engine.next() });
    } else if (data.type === "respond" && engine) {
      engine.setChainMode(data.chainMode);
      if (engine.respond(data.id, data.player, data.answer))
        self.postMessage({ type: "frame", frame: engine.next() });
      else self.postMessage({ type: "rejected", id: data.id });
    } else if (data.type === "close") {
      engine?.close();
      self.close();
    }
  } catch (error) {
    engine?.close();
    self.postMessage({
      type: "error",
      text: error instanceof Error ? error.message : String(error),
    });
  } finally {
    busy = false;
  }
};
