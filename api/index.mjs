// Vercel serverless function: the API and the Telegram webhook (see server/src/vercel.ts).
export { default } from '../server/dist/vercel.js';

export const config = { maxDuration: 60 };
