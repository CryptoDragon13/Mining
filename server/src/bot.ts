import { Bot, InlineKeyboard } from 'grammy';
import type { Config } from './config.js';

const TEXT: Record<string, { hi: string; open: string }> = {
  ar: { hi: 'أهلاً بيك! عدّن كل يوم، واحتفظ بالعملة علشان مستواك يعلى.', open: 'افتح التطبيق' },
  en: { hi: 'Welcome! Mine every day and hold the coin to level up.', open: 'Open app' },
  ru: { hi: 'Добро пожаловать! Майни каждый день и держи монету, чтобы расти в уровне.', open: 'Открыть' },
};

/** The chat bot only greets and opens the Mini App; everything else happens in the app. */
export function buildBot(cfg: Config) {
  const bot = new Bot(cfg.BOT_TOKEN);
  bot.command('start', async (c) => {
    const lang = c.from?.language_code?.startsWith('ar') ? 'ar' : c.from?.language_code === 'ru' ? 'ru' : 'en';
    const t = TEXT[lang];
    // /start ref_123 -> carry the referral into the Mini App
    const ref = /^ref_\d+$/.test(c.match ?? '') ? c.match : '';
    const base = cfg.WEBAPP_URL.replace(/\/+$/, '');
    if (!base.startsWith('https://')) {
      // Telegram only opens Mini Apps over https; answer anyway so the bot never looks dead
      console.error(`WEBAPP_URL must start with https:// (got "${cfg.WEBAPP_URL}")`);
      return void (await c.reply(t.hi));
    }
    const url = ref ? `${base}?tgWebAppStartParam=${ref}` : base;
    await c.reply(t.hi, { reply_markup: new InlineKeyboard().webApp(t.open, url) });
  });
  // An error in one update must not make Telegram retry it forever
  bot.catch((e) => console.error('bot error', e.error));
  return bot;
}

export async function isChannelMember(bot: Bot, channel: string, userId: number) {
  try {
    const m = await bot.api.getChatMember(channel, userId);
    return ['member', 'administrator', 'creator'].includes(m.status) || (m.status === 'restricted' && m.is_member);
  } catch {
    return false;
  }
}
