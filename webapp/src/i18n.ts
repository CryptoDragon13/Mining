import { createContext, useContext } from 'react';

const ar = {
  home: 'الرئيسية', friends: 'الأصدقاء', more: 'المزيد', profile: 'البروفايل',
  level: 'المستوى', perDay: 'في اليوم', perHour: 'في الساعة', walletBalance: 'الرصيد في المحفظة',
  mined: 'المُعدَّن', claimable: 'قابل للسحب', claim: 'جمع وبدء تعدين جديد', start: 'ابدأ التعدين',
  sessionFull: 'الجلسة امتلأت، اجمع وابدأ من جديد', sessionEnds: 'تنتهي الجلسة', nextLevel: 'المستوى التالي عند',
  levels: 'جدول المستويات', freeLevel: 'المستوى الأول مجاني', close: 'إغلاق',
  dailyConversion: 'كل يوم يتحوّل {rate} من المُعدَّن لرصيد قابل للسحب لو محتفظ بـ {min} في محفظتك',
  wheel: 'عجلة الحظ', spin: 'لف بـ {price} TON', odds: 'الاحتمالات', expected: 'متوسط الجائزة',
  youWon: 'كسبت {n}!', waitingPayment: 'في انتظار تأكيد الدفع…',
  inviteFriends: 'ادعُ أصدقاءك', copy: 'نسخ', copied: 'اتنسخ', share: 'مشاركة',
  referralRule: 'تاخد {reward} لما صاحبك يربط محفظته ويحتفظ بـ {min} لمدة {days} أيام',
  successful: 'ناجحة', total: 'الكل', milestones: 'مكافآت الأعداد', friendsList: 'أصدقاؤك',
  walletLinked: 'ربط محفظته', qualified: 'ناجحة', pending: 'قيد الانتظار', ranking: 'الترتيب', yourPlace: 'ترتيبك',
  score: 'النقاط', refsShort: 'إحالات', tasks: 'المهام', nft: 'NFT', contest: 'المسابقة الأسبوعية',
  joinChannel: 'انضم للقناة', dailyLogin: 'تسجيل الدخول اليومي', streak: 'سلسلة {n} يوم', go: 'ابدأ', check: 'تحقق', done: 'تم',
  contestRule: 'اعمل {n} إحالات ناجحة الأسبوع ده وادخل السحب على {pool} لـ {winners} فايز',
  enter: 'اشترك بـ {price} TON', entered: 'أنت مشترك', entrants: 'المشتركين', endsIn: 'تنتهي',
  fairDraw: 'السحب عادل: بصمة البذرة منشورة دلوقتي، والبذرة نفسها هتتنشر بعد السحب', lastWinners: 'فائزين المسابقة اللي فاتت',
  nftTitle: 'NFT التعزيز', nftDesc: 'مع الـ NFT يتحوّل {rate} من المُعدَّن كل يوم بدل {base}', buy: 'اشترِ بـ {price} TON', owned: 'معاك',
  minting: 'جاري الإصدار…', soon: 'قريباً',
  wallet: 'المحفظة', connect: 'اربط محفظتك', verified: 'تم التحقق', withdraw: 'سحب', amount: 'الكمية', max: 'الكل',
  minWithdraw: 'أقل سحب {n}', priority: 'أولوية السحب لمن يحتفظ بـ {min}', queued: 'اتسجل طلبك، ترتيبك في الطابور {n}',
  swap: 'سواب', swapFee: 'رسوم البوت {fee} TON', receive: 'هتستلم تقريباً', confirm: 'تأكيد',
  history: 'سجل المحفظة', withdrawals: 'السحوبات', language: 'اللغة',
  k_mining: 'تعدين', k_referral: 'إحالة', k_milestone: 'مكافأة أعداد', k_task: 'مهمة', k_wheel: 'عجلة', k_contest: 'مسابقة',
  k_payout: 'تحويل يومي', k_withdraw: 'سحب', k_withdraw_refund: 'استرجاع', k_welcome: 'ترحيب',
  s_pending: 'في الطابور', s_sending: 'جاري الإرسال', s_sent: 'تم', s_review: 'قيد المراجعة', s_refunded: 'مسترجع',
  openInTelegram: 'افتح التطبيق من تليجرام', error: 'حصل خطأ', retry: 'حاول تاني',
};
type Dict = typeof ar;

const en: Dict = {
  home: 'Home', friends: 'Friends', more: 'More', profile: 'Profile',
  level: 'Level', perDay: 'per day', perHour: 'per hour', walletBalance: 'Wallet balance',
  mined: 'Mined', claimable: 'Withdrawable', claim: 'Claim & restart', start: 'Start mining',
  sessionFull: 'Session full. Claim to start again', sessionEnds: 'Session ends', nextLevel: 'Next level at',
  levels: 'Level table', freeLevel: 'Level 1 is free', close: 'Close',
  dailyConversion: 'Each day {rate} of your mined coins become withdrawable if you hold {min} in your wallet',
  wheel: 'Lucky wheel', spin: 'Spin for {price} TON', odds: 'Odds', expected: 'Average prize',
  youWon: 'You won {n}!', waitingPayment: 'Waiting for payment…',
  inviteFriends: 'Invite friends', copy: 'Copy', copied: 'Copied', share: 'Share',
  referralRule: 'Get {reward} when a friend links a wallet and holds {min} for {days} days',
  successful: 'Successful', total: 'Total', milestones: 'Milestones', friendsList: 'Your friends',
  walletLinked: 'Wallet linked', qualified: 'Successful', pending: 'Pending', ranking: 'Ranking', yourPlace: 'Your place',
  score: 'Score', refsShort: 'refs', tasks: 'Tasks', nft: 'NFT', contest: 'Weekly contest',
  joinChannel: 'Join the channel', dailyLogin: 'Daily check-in', streak: '{n}-day streak', go: 'Go', check: 'Check', done: 'Done',
  contestRule: 'Make {n} successful referrals this week to enter the draw for {pool} among {winners} winners',
  enter: 'Enter for {price} TON', entered: "You're in", entrants: 'Entrants', endsIn: 'Ends',
  fairDraw: 'Fair draw: the seed hash is published now, the seed after the draw', lastWinners: 'Last winners',
  nftTitle: 'Boost NFT', nftDesc: 'With the NFT, {rate} of mined coins convert daily instead of {base}', buy: 'Buy for {price} TON', owned: 'Owned',
  minting: 'Minting…', soon: 'Soon',
  wallet: 'Wallet', connect: 'Connect wallet', verified: 'Verified', withdraw: 'Withdraw', amount: 'Amount', max: 'Max',
  minWithdraw: 'Minimum {n}', priority: 'Holders of {min} withdraw first', queued: 'Request queued, position {n}',
  swap: 'Swap', swapFee: 'Bot fee {fee} TON', receive: 'You receive about', confirm: 'Confirm',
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
