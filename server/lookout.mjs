// Seat IDs 0 to 5 are the bonfire logs. These four anchors belong to Machi's bench.
export const lookoutSeats = [-3.95, -2.89, -1.81, -0.75].map((x, i) => ({
  id: 6 + i,
  x,
  z: 34.46,
}));
export const showSeconds = 26;

export function lookoutShow() {
  let show;
  function current(now) {
    if (show && now - show.startedAt >= showSeconds * 1000) show = undefined;
    return show;
  }
  return {
    current,
    sit(state, previousSeat, wishes, now) {
      if (state.seat === previousSeat || state.inside || state.room || current(now)) return;
      const seat = lookoutSeats.find((s) => s.id === state.seat);
      if (!seat || !(Math.hypot(state.x - seat.x, state.z - seat.z) <= 2)) return;
      // Snapshot only the colors used in the choreography. No wish text or player IDs.
      show = {
        startedAt: now,
        colors: wishes
          .slice(-6)
          .map((w) => w.color)
          .filter(Boolean),
      };
      return show;
    },
  };
}
