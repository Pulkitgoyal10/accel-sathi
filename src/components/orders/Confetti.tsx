import React from "react";

const COLOURS = ["#E4002B", "#12805C", "#B7791F", "#0F1A2E"];
const PIECES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 7) * 0.08,
  duration: 1.4 + (i % 5) * 0.2,
  colour: COLOURS[i % COLOURS.length],
}));

/** CSS only, once. Hidden entirely for visitors who asked for less motion (see globals.css). */
export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {PIECES.map((p, i) => (
        <span key={i} style={{ left: `${p.left}%`, background: p.colour, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s` }} />
      ))}
    </div>
  );
}
