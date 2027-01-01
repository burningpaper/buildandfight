/** Run on the computer the game is on, by tools/online/release.ts: `node /app/server/howManyPlaying.ts`. Says a number. */
const answer = await fetch(`http://127.0.0.1:${process.env.PORT ?? 8080}/playing`);
if (!answer.ok) throw new Error(`the game answered ${answer.status}`);
console.log(await answer.text());

export {};
