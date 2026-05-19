// Minimal Telegram Bot API wrapper — just sendPhoto with caption + inline keyboard,
// which is all the alert pipeline needs. No long-polling / no webhook.

import { config } from "./config.js";

const API = `https://api.telegram.org/bot${config.botToken}`;

export type InlineKeyboard = {
  inline_keyboard: { text: string; url: string }[][];
};

/** HTML-escape user-controlled text before interpolating it into a Telegram
 * HTML-parsed caption. Telegram silently drops messages with broken tags. */
export function htmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendPhoto(opts: {
  photo: string; // URL or file_id
  caption: string; // parse_mode=HTML
  replyMarkup?: InlineKeyboard;
  messageThreadId?: number;
}): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  const body: Record<string, unknown> = {
    chat_id: config.chatId,
    photo: opts.photo,
    caption: opts.caption,
    parse_mode: "HTML",
  };
  if (opts.replyMarkup) body.reply_markup = opts.replyMarkup;
  if (opts.messageThreadId && opts.messageThreadId > 0) {
    body.message_thread_id = opts.messageThreadId;
  }
  const res = await fetch(`${API}/sendPhoto`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    ok: boolean; result?: { message_id: number }; description?: string;
  };
  if (!json.ok) return { ok: false, error: json.description ?? "unknown" };
  return { ok: true, messageId: json.result?.message_id };
}

/** Fallback for tokens without an image URL — send a text-only message. */
export async function sendMessage(opts: {
  text: string;
  replyMarkup?: InlineKeyboard;
  messageThreadId?: number;
}): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  const body: Record<string, unknown> = {
    chat_id: config.chatId,
    text: opts.text,
    parse_mode: "HTML",
    disable_web_page_preview: false,
  };
  if (opts.replyMarkup) body.reply_markup = opts.replyMarkup;
  if (opts.messageThreadId && opts.messageThreadId > 0) {
    body.message_thread_id = opts.messageThreadId;
  }
  const res = await fetch(`${API}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    ok: boolean; result?: { message_id: number }; description?: string;
  };
  if (!json.ok) return { ok: false, error: json.description ?? "unknown" };
  return { ok: true, messageId: json.result?.message_id };
}
