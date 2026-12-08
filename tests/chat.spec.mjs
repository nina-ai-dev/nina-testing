// Her conversation on her card: the person's words as they are heard, her reply as she says it, and what is not drawn.
import { test, expect } from "./nina.mjs";

test("a spoken turn and her reply", async ({ nina, panel }) => {
  await nina.open();
  await nina.connected();
  panel.status({ awake: true, mind: true, hearing: true });
  panel.emit({ ev: "interim", seq: 7, text: "what time" });
  await expect(nina.card.locator(".chat .b.user")).toHaveText(["what time"]);
  panel.emit({ ev: "heard", seq: 7, text: "what time is it" });
  panel.emit({ ev: "turn", seq: 7, text: "what time is it" });
  panel.status({ hearing: false, replying: true });
  panel.emit({ ev: "said", text: "It's nine " });
  panel.emit({ ev: "said", text: "in the morning." });
  panel.emit({ ev: "reply_done", said: "It's nine in the morning." });
  await expect(nina.card.locator(".chat .b.user")).toHaveText(["what time is it"]);
  await expect(nina.card.locator(".chat .b.nina")).toHaveText(["It's nine in the morning."]);
});

// The user, 2026-12-08: asleep, a dictation with her name in it was drawn on her screen; her words not for her are dropped.
test("words she ignores asleep are not drawn", async ({ nina, panel }) => {
  await nina.open();
  await nina.connected();
  panel.emit({ ev: "interim", seq: 3, text: "Nina is a name in this letter" });
  await expect(nina.card.locator(".chat .b.user")).toHaveCount(1);
  panel.emit({ ev: "asleep_ignored", seq: 3 });
  await expect(nina.card.locator(".chat .b.user")).toHaveCount(0);
});

test("echo of her own voice is dropped", async ({ nina, panel }) => {
  await nina.open();
  await nina.connected();
  panel.emit({ ev: "interim", seq: 4, text: "nine in the morning" });
  await expect(nina.card.locator(".chat .b.user")).toHaveCount(1);
  panel.emit({ ev: "echo", seq: 4 });
  await expect(nina.card.locator(".chat .b.user")).toHaveCount(0);
});

test("her explanation joins the conversation", async ({ nina, panel }) => {
  await nina.open();
  await nina.connected();
  panel.emit({ ev: "explanation", text: "The night scene turned the light off." });
  await expect(nina.card.locator(".chat .b.nina")).toHaveText(["The night scene turned the light off."]);
});
