const TOTAL_ROUNDS = 5;
export function computeBowlingScore(frames) {
  const flat = [];
  for (const f of frames) for (const r of f.rolls) flat.push(r);

  const frameTotals = [];
  let running = 0;
  let idx = 0;
  for (let i = 0; i < TOTAL_ROUNDS; i++) {
    const f = frames[i];
    if (!f || f.rolls.length === 0) {
      frameTotals.push(null);
      continue;
    }
    if (i < TOTAL_ROUNDS - 1) {
      const r0 = f.rolls[0];
      if (r0 === 10) {
        if (idx + 2 < flat.length) {
          running += 10 + flat[idx + 1] + flat[idx + 2];
          frameTotals.push(running);
        } else {
          frameTotals.push(null);
        }
        idx += 1;
      } else if (f.rolls.length >= 2) {
        const sum = r0 + f.rolls[1];
        if (sum === 10) {
          if (idx + 2 < flat.length) {
            running += 10 + flat[idx + 2];
            frameTotals.push(running);
          } else {
            frameTotals.push(null);
          }
        } else {
          running += sum;
          frameTotals.push(running);
        }
        idx += 2;
      } else {
        frameTotals.push(null);
        idx += 1;
      }
    } else {
      // Final round (Round 5): 2 rolls normally, or 3 rolls if Strike or Spare!
      const r0 = f.rolls[0] ?? 0;
      const r1 = f.rolls[1] ?? 0;
      const needsThird = r0 === 10 || (f.rolls.length >= 2 && r0 + r1 === 10);
      if ((needsThird && f.rolls.length === 3) || (!needsThird && f.rolls.length === 2)) {
        running += f.rolls.reduce((a, b) => a + b, 0);
        frameTotals.push(running);
      } else {
        frameTotals.push(null);
      }
    }
  }
  const latest = [...frameTotals].reverse().find((v) => v !== null) ?? 0;
  return { frameTotals, total: latest };
}
