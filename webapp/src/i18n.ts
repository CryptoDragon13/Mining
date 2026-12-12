import { createContext, useContext } from 'react';

const ar = {
  home: 'التعدين', friends: 'الأصدقاء', more: 'المزيد', profile: 'البروفايل',
  level: 'المستوى', perDay: 'في اليوم', perHour: 'في الساعة', walletBalance: 'الرصيد في المحفظة',
  mined: 'المُعدَّن', claimable: 'قابل للسحب', claim: 'اجمع الإنتاج', start: 'شغّل الجهاز',
  sessionFull: 'الجلسة امتلأت، اجمع الإنتاج علشان الجهاز يكمّل', sessionEnds: 'تنتهي الجلسة', nextLevel: 'المستوى التالي عند',
  levels: 'جدول المستويات', freeLevel: 'المستوى الأول مجاني، وكل مستوى بعده محتاج رصيد أكبر في محفظتك', close: 'إغلاق',
  rigRunning: 'الجهاز شغال', rigFull: 'الجهاز وقف، اجمع الإنتاج', rigOff: 'الجهاز مطفي', rigLevel: 'جهاز المستوى {n}',
  power: 'قوة التعدين', perHourShort: '/س', dailyOutput: 'الإنتاج اليومي', upgradeTo: 'رقّي جهازك للمستوى {n}',
  upgradeHow: 'ضيف {need} {coin} لمحفظتك', balances: 'الأرصدة', opsLog: 'سجل التشغيل',
  notMining: 'دوس على تشغيل الجهاز علشان يبدأ يعدّن', timeLeft: 'الجلسة بتمتلي بعد {h} س {m} د', levelN: 'المستوى {n}',
  minesPerDay: 'بتعدّن {n} {coin} في اليوم', nextAt: 'التالي عند {n}', wheelTeaser: 'الاحتمالات معروضة قبل ما تلف',
  needInWallet: 'الرصيد المطلوب', perDayCoin: '{coin} في اليوم', perHourN: '{n} في الساعة',
  dailyConversion: 'كل يوم يتحوّل {rate} من المُعدَّن لرصيد قابل للسحب لو محتفظ بـ {min} في محفظتك',
  wheel: 'عجلة الحظ', spin: 'لف بـ {price} TON', odds: 'الاحتمالات', expected: 'متوسط الجائزة',
  youWon: 'كسبت {n}!', waitingPayment: 'في انتظار تأكيد الدفع…',
  inviteFriends: 'ادعُ أصدقاءك', copy: 'نسخ', copied: 'اتنسخ', share: 'مشاركة',
  referralRule: 'تاخد {reward} لما صاحبك يربط محفظته ويحتفظ بـ {min} لمدة {days} أيام',
  successful: 'ناجحة', total: 'الكل', milestones: 'مكافآت الأعداد', friendsList: 'أصدقاؤك',
  walletLinked: 'ربط محفظته', qualified: 'ناجحة', pending: 'قيد الانتظار', ranking: 'الترتيب', yourPlace: 'ترتيبك',
  score: 'النقاط', refsShort: 'إحالات', tasksSub: 'القناة والدخول اليومي', contests: 'المسابقات', perWinner: 'لكل فايز', prizePool: 'مجمع الجوائز', forWinners: 'يتقسم على {n} فايز، {each} لكل واحد', howToEnter: 'إزاي تشترك', step1: 'اعمل {n} إحالات ناجحة الأسبوع ده', step2: 'ادفع {price} TON رسوم الدخول', step3: 'استنى السحب لما المسابقة تخلص', dd: 'يوم', hh: 'ساعة', mm: 'دقيقة', endsAfter: 'تنتهي بعد', contestOver: 'السحب جاري، المسابقة الجديدة هتبدأ حالًا', inviteMore: 'ادعُ أصحابك', nftSub: 'زوّد التحويل اليومي لـ 2.5%', tasks: 'المهام', nft: 'NFT', new: 'جديد', contest: 'المسابقة الأسبوعية',
  joinChannel: 'انضم للقناة', dailyLogin: 'تسجيل الدخول اليومي', streak: 'سلسلة {n} يوم', go: 'ابدأ', check: 'تحقق', done: 'تم',
  contestRule: 'اعمل {n} إحالات ناجحة الأسبوع ده وادخل السحب على {pool} لـ {winners} فايز',
  enter: 'اشترك بـ {price} TON', entered: 'أنت مشترك', entrants: 'المشتركين', endsIn: 'تنتهي',
  fairDraw: 'السحب عادل: بصمة البذرة منشورة دلوقتي، والبذرة نفسها هتتنشر بعد السحب', lastWinners: 'فائزين المسابقة اللي فاتت',
  nftTitle: 'NFT التعزيز', nftDesc: 'مع الـ NFT يتحوّل {rate} من المُعدَّن كل يوم بدل {base}', buy: 'اشترِ بـ {price} TON', owned: 'معاك',
  minting: 'جاري الإصدار…', soon: 'قريباً',
  wallet: 'المحفظة', connect: 'اربط محفظتك', verified: 'تم التحقق', withdraw: 'سحب', amount: 'الكمية', max: 'الكل',
  minWithdraw: 'أقل سحب {n}', priority: 'أولوية السحب لمن يحتفظ بـ {min}', queued: 'اتسجل طلبك، ترتيبك في الطابور {n}',
  history: 'سجل المحفظة', withdrawals: 'السحوبات', language: 'اللغة',
  k_mining: 'تعدين', k_referral: 'إحالة', k_milestone: 'مكافأة أعداد', k_task: 'مهمة', k_wheel: 'عجلة', k_contest: 'مسابقة',
  k_payout: 'تحويل يومي', k_withdraw: 'سحب', k_withdraw_refund: 'استرجاع', k_welcome: 'ترحيب',
  s_pending: 'في الطابور', s_sending: 'جاري الإرسال', s_sent: 'تم', s_review: 'قيد المراجعة', s_refunded: 'مسترجع',
  openInTelegram: 'افتح التطبيق من تليجرام', error: 'حصل خطأ', retry: 'حاول تاني',
};
type Dict = typeof ar;

const en: Dict = {
  home: 'Mining', friends: 'Friends', more: 'More', profile: 'Profile',
  level: 'Level', perDay: 'per day', perHour: 'per hour', walletBalance: 'Wallet balance',
  mined: 'Mined', claimable: 'Withdrawable', claim: 'Collect output', start: 'Turn on rig',
  sessionFull: 'Session full. Claim to start again', sessionEnds: 'Session ends', nextLevel: 'Next level at',
  levels: 'Level table', freeLevel: 'Level 1 is free. Each level after it needs a bigger wallet balance', close: 'Close',
  rigRunning: 'Rig running', rigFull: 'Rig stopped, collect the output', rigOff: 'Rig off', rigLevel: 'Level {n} rig',
  power: 'Mining power', perHourShort: '/h', dailyOutput: 'Daily output', upgradeTo: 'Upgrade your rig to level {n}',
  upgradeHow: 'Add {need} {coin} to your wallet', balances: 'Balances', opsLog: 'Operations log',
  notMining: 'Turn the rig on to start mining', timeLeft: '{h}h {m}m until the session is full', levelN: 'Level {n}',
  minesPerDay: 'Mines {n} {coin} a day', nextAt: 'Next at {n}', wheelTeaser: 'Odds are shown before you spin',
  needInWallet: 'Balance needed', perDayCoin: '{coin} a day', perHourN: '{n} an hour',
  dailyConversion: 'Each day {rate} of your mined coins become withdrawable if you hold {min} in your wallet',
  wheel: 'Lucky wheel', spin: 'Spin for {price} TON', odds: 'Odds', expected: 'Average prize',
  youWon: 'You won {n}!', waitingPayment: 'Waiting for payment…',
  inviteFriends: 'Invite friends', copy: 'Copy', copied: 'Copied', share: 'Share',
  referralRule: 'Get {reward} when a friend links a wallet and holds {min} for {days} days',
  successful: 'Successful', total: 'Total', milestones: 'Milestones', friendsList: 'Your friends',
  walletLinked: 'Wallet linked', qualified: 'Successful', pending: 'Pending', ranking: 'Ranking', yourPlace: 'Your place',
  score: 'Score', refsShort: 'refs', tasksSub: 'Channel and daily check-in', contests: 'Contests', perWinner: 'Per winner', prizePool: 'Prize pool', forWinners: 'Split among {n} winners, {each} each', howToEnter: 'How to enter', step1: 'Make {n} successful referrals this week', step2: 'Pay the {price} TON entry fee', step3: 'Wait for the draw when the contest ends', dd: 'days', hh: 'hours', mm: 'min', endsAfter: 'Ends in', contestOver: 'Drawing now, the next contest starts shortly', inviteMore: 'Invite friends', nftSub: 'Raise the daily conversion to 2.5%', tasks: 'Tasks', nft: 'NFT', new: 'NEW', contest: 'Weekly contest',
  joinChannel: 'Join the channel', dailyLogin: 'Daily check-in', streak: '{n}-day streak', go: 'Go', check: 'Check', done: 'Done',
  contestRule: 'Make {n} successful referrals this week to enter the draw for {pool} among {winners} winners',
  enter: 'Enter for {price} TON', entered: "You're in", entrants: 'Entrants', endsIn: 'Ends',
  fairDraw: 'Fair draw: the seed hash is published now, the seed after the draw', lastWinners: 'Last winners',
  nftTitle: 'Boost NFT', nftDesc: 'With the NFT, {rate} of mined coins convert daily instead of {base}', buy: 'Buy for {price} TON', owned: 'Owned',
  minting: 'Minting…', soon: 'Soon',
  wallet: 'Wallet', connect: 'Connect wallet', verified: 'Verified', withdraw: 'Withdraw', amount: 'Amount', max: 'Max',
  minWithdraw: 'Minimum {n}', priority: 'Holders of {min} withdraw first', queued: 'Request queued, position {n}',
  history: 'Wallet history', withdrawals: 'Withdrawals', language: 'Language',
  k_mining: 'Mining', k_referral: 'Referral', k_milestone: 'Milestone', k_task: 'Task', k_wheel: 'Wheel', k_contest: 'Contest',
  k_payout: 'Daily conversion', k_withdraw: 'Withdraw', k_withdraw_refund: 'Refund', k_welcome: 'Welcome',
  s_pending: 'Queued', s_sending: 'Sending', s_sent: 'Sent', s_review: 'In review', s_refunded: 'Refunded',
  openInTelegram: 'Open the app from Telegram', error: 'Something went wrong', retry: 'Retry',
};

export const dicts = { ar, en, ru: en } as const;
export type Lang = keyof typeof dicts;
export type Key = keyof Dict;

export function translator(lang: Lang) {
  const d = dicts[lang] ?? en;
  return (k: Key, vars: Record<string, string | number> = {}) =>
    d[k].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ''));
}

export const I18n = createContext({ t: translator('ar'), lang: 'ar' as Lang, setLang: (_: Lang) => {} });
export const useT = () => useContext(I18n);
