// One plain mutable store that both the autonomous simulation and the
// scrubbed scroll timeline write to; the 3D loop eases toward it.
export const hero = {
  scroll: 0, // 0 = hero (autonomous sim), 1 = end of the pinned story
  chapter: -1, // -1 = sim, 0..3 = story chapters
  simPhase: 0,
  simLine: 0,
  listeners: new Set<() => void>(),
  emit() { this.listeners.forEach((f) => f()); },
};

// One fake call, used by the simulation and the story.
export const SIM_CALL = {
  caller: "+966 55 123 4567",
  name: "Ahmed",
  lines: [
    { who: "agent", text: "Hi Ahmed. Same chicken shawarma meal with extra garlic as last time?" },
    { who: "caller", text: "Make it two meals, and a water instead of the Pepsi." },
    { who: "agent", text: "Two meals with extra garlic and a water: 52 riyals with VAT. Shall I place it?" },
    { who: "caller", text: "Yes, please." },
    { who: "agent", text: "Done. Order 1042 is on the Olaya cashier screen now." },
  ],
  ticket: {
    lines: [["2x Chicken shawarma meal", "50.00"], ["   + Extra garlic x2", ""], ["1x Water", "2.00"]] as [string, string][],
    vat: "6.78",
    total: "52.00",
    ref: "1042",
  },
};
