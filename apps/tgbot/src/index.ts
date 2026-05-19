import { config } from "./config.js";
import { log } from "./logger.js";
import { ensureSchema, findUnsentTokens, markSent, type TokenRow } from "./db.js";
import { htmlEscape, sendMessage, sendPhoto, type InlineKeyboard } from "./telegram.js";

const DIR_EMOJI = { long: "📈", short: "📉" } as const;

/** Build the alert caption for a freshly created token. English copy. */
function buildCaption(t: TokenRow): string {
  const dir = t.buyLong ? "Long" : "Short";
  const emoji = t.buyLong ? DIR_EMOJI.long : DIR_EMOJI.short;
  const lines: string[] = [];
  lines.push(`🚀 <b>New token launched on basefun</b>`);
  lines.push("");
  lines.push(`<b>${htmlEscape(t.symbol)}</b> · <i>${htmlEscape(t.name)}</i>`);
  lines.push(`${emoji} ${t.leverage}× ${dir} · pair #${t.pairIndex}`);
  if (t.description && t.description.trim().length > 0) {
    const desc = t.description.trim().slice(0, 400);
    lines.push("");
    lines.push(htmlEscape(desc));
  }
  const socials: string[] = [];
  if (t.socialX) socials.push(`<a href="${htmlEscape(t.socialX)}">X</a>`);
  if (t.socialTelegram) socials.push(`<a href="${htmlEscape(t.socialTelegram)}">Telegram</a>`);
  if (t.socialWebsite) socials.push(`<a href="${htmlEscape(t.socialWebsite)}">Website</a>`);
  if (t.socialGithub) socials.push(`<a href="${htmlEscape(t.socialGithub)}">GitHub</a>`);
  if (t.socialGitbook) socials.push(`<a href="${htmlEscape(t.socialGitbook)}">Docs</a>`);
  if (socials.length > 0) {
    lines.push("");
    lines.push(`🔗 ${socials.join(" · ")}`);
  }
  return lines.join("\n");
}

function buildKeyboard(t: TokenRow): InlineKeyboard {
  return {
    inline_keyboard: [[{ text: `Buy $${t.symbol}`, url: `${config.siteUrl}/t/${t.address}` }]],
  };
}

/** Resolve a token's imageURI to an absolute URL Telegram can fetch.
 * The DB stores `/api/img/<id>` relative paths; we expand them to siteUrl. */
function resolveImageUrl(uri: string | null): string | null {
  if (!uri) return null;
  const s = uri.trim();
  if (!s) return null;
  if (s.startsWith("http://") || s.startsWith("https://")) return s;
  if (s.startsWith("/")) return `${config.siteUrl}${s}`;
  return null; // ignore exotic schemes (data:, javascript:, etc.)
}

async function announce(t: TokenRow): Promise<void> {
  const caption = buildCaption(t);
  const replyMarkup = buildKeyboard(t);
  const photoUrl = resolveImageUrl(t.imageURI);

  let result: { ok: boolean; messageId?: number; error?: string };
  if (photoUrl) {
    result = await sendPhoto({
      photo: photoUrl,
      caption,
      replyMarkup,
      messageThreadId: config.topicId,
    });
    // If the image fetch fails on Telegram's side (404, timeout, bad mime),
    // fall back to a text-only message so the alert still lands.
    if (!result.ok) {
      log.warn({ token: t.address, error: result.error }, "sendPhoto failed, falling back to sendMessage");
      result = await sendMessage({
        text: caption,
        replyMarkup,
        messageThreadId: config.topicId,
      });
    }
  } else {
    result = await sendMessage({
      text: caption,
      replyMarkup,
      messageThreadId: config.topicId,
    });
  }

  // Mark sent regardless of outcome — we don't want a poisoned token to retry
  // forever. If sendMessage itself failed (Telegram outage etc.), we log loudly
  // and skip; the next poll will retry only if we DIDN'T persist.
  if (!result.ok) {
    log.error({ token: t.address, error: result.error }, "alert failed permanently — telegram rejected both attempts");
    // Still mark sent so we don't spam Telegram with retries on a bad row.
    // Operator can manually clear the row from TgBotSent to retry.
    await markSent(t.address, null);
    return;
  }

  await markSent(t.address, result.messageId ?? null);
  log.info({ token: t.address, symbol: t.symbol, messageId: result.messageId }, "alert sent");
}

async function tick(): Promise<void> {
  const tokens = await findUnsentTokens();
  if (tokens.length === 0) return;
  log.info({ count: tokens.length }, "found new tokens to announce");
  for (const t of tokens) {
    try {
      await announce(t);
    } catch (e) {
      log.error({ token: t.address, err: (e as Error).message }, "announce threw");
      // Don't markSent — let next tick retry. Bound the retries via attempt cap if needed.
    }
    // Telegram rate limit: max 30 msgs/sec to the same bot, ~20/min to the same group.
    // We're far below, but adding a tiny pause is courteous.
    await new Promise((r) => setTimeout(r, 500));
  }
}

async function main(): Promise<void> {
  log.info(
    { chat: config.chatId, topic: config.topicId, site: config.siteUrl, interval: config.pollIntervalMs },
    "basefun tgbot booting",
  );
  await ensureSchema();
  while (true) {
    try {
      await tick();
    } catch (e) {
      log.error({ err: (e as Error).message }, "tick failed");
    }
    await new Promise((r) => setTimeout(r, config.pollIntervalMs));
  }
}

main().catch((e) => {
  log.error({ err: e }, "fatal");
  process.exit(1);
});
