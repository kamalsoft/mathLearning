import { type CSSProperties, type PointerEvent } from "react";
import { ArithmeticArt } from "@/components/auth/ArithmeticArt";
import KineticText from "@/components/ui/KineticText";
import { tiltFromPointer } from "@/lib/tilt";

// Staggers the load-in animation; under reduced motion the CSS disables it.
const delay = (ms: number) => ({ "--landing-delay": `${ms}ms` } as CSSProperties);

// Mouse-only tilt: sets two CSS variables on the illustration; the CSS turns them into a 3D rotation.
function onTiltMove(e: PointerEvent<HTMLDivElement>) {
  if (e.pointerType !== "mouse") return;
  const r = e.currentTarget.getBoundingClientRect();
  const t = tiltFromPointer(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
  e.currentTarget.style.setProperty("--tilt-x", `${t.x}deg`);
  e.currentTarget.style.setProperty("--tilt-y", `${t.y}deg`);
}
function onTiltLeave(e: PointerEvent<HTMLDivElement>) {
  e.currentTarget.style.removeProperty("--tilt-x");
  e.currentTarget.style.removeProperty("--tilt-y");
}

// Hero with the page's only h1, the three public entry buttons and the decorative 413 → 0413 illustration.
export function LandingHero({ onSignUp, onSignIn, onLevels }: { onSignUp: () => void; onSignIn: () => void; onLevels: () => void }) {
  return (
    <section className="grid min-w-0 items-center gap-10 pt-8 lg:grid-cols-[1.15fr_1fr]">
      <div className="min-w-0 space-y-5">
        <p className="landing-rise text-xs font-medium uppercase tracking-[0.3em] text-amber-200" style={delay(0)}>
          The Trachtenberg system
        </p>
        <h1
          className="landing-rise landing-display landing-gradient-text break-words text-5xl font-semibold sm:text-6xl lg:text-7xl"
          style={delay(80)}
        >
          Mental Math Atelier
        </h1>
        <p className="landing-rise landing-display text-2xl text-sky-200 sm:text-3xl" style={delay(120)}>
          <KineticText text="Calculate in your head, one column at a time." />
        </p>
        <p className="landing-rise max-w-2xl text-lg text-slate-300" style={delay(160)}>
          Learn fast mental arithmetic with the Trachtenberg system, a set of methods developed by Jakow Trachtenberg
          for calculating in your head. You learn one rule at a time and move on when you can apply it reliably.
        </p>
        <div className="landing-rise flex flex-wrap gap-3" style={delay(240)}>
          <button type="button" className="btn btn-primary min-h-10 px-5" onClick={onSignUp}>Sign up</button>
          <button type="button" className="btn min-h-10 px-5" onClick={onSignIn}>Sign in</button>
          <button type="button" className="btn min-h-10 px-5" onClick={onLevels}>See the levels</button>
        </div>
      </div>
      <div className="landing-rise landing-edge mx-auto w-full max-w-sm rounded-2xl" style={delay(300)}>
        <div className="landing-tilt" onPointerMove={onTiltMove} onPointerLeave={onTiltLeave}>
          <div className="landing-panel landing-glass landing-inner p-5">
            <ArithmeticArt />
          </div>
        </div>
      </div>
    </section>
  );
}
