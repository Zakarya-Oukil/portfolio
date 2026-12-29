/**
 * The choreography of putting a mask on and taking it off. Pure timing, no drawing: `step` says how far the
 * plates have gone, how bright the lamps and the set are, and when something hits.
 */
export interface Pose {
  /** Plates: 0 worn, 1 gone. */ apart: number; /** Unlocked and lifted off their seat. */ pop: number; /** Light leaking from the seams. */ seam: number;
  /** Lamps on the mask, their start-up from first to last, and its eyes. */ power: number; boot: number; eyes: number;
  /** The set: all lights, the sign, a surge from the lamp behind, a flash over everything. */ lights: number; sign: number; pulse: number; flash: number;
  /** The camera: closer, and shaken. */ dolly: number; shake: number; /** Steam at the ears, and how old it is. */ steam: number; steamAge: number; /** Light kept on the face. */ show: number; /** How fast the ear turbines run. */ spin: number;
}
type Event = 'seam' | 'ears';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** A lamp with a tired starter: off, on, off, on. */
const strike = (t: number) => (t < 0 ? 0 : t < .06 ? 1.5 : t < .13 ? .08 : t < .19 ? 1.2 : t < .3 ? .2 : 1 + 1.4 * Math.exp(-(t - .3) * 5));
const decay = (t: number, rate: number) => (t < 0 ? 0 : Math.exp(-t * rate));

/** Seconds from the start of each move. */
export const CLOSE = { run: .15, slam: 1.12, boot: 1.3, eyes: 1.98, up: 1.9, end: 4.2 };
export const OPEN = { unlock: .3, run: .5, gone: 1.95, end: 3.2 };

export function createShow() {
  let state: 'bare' | 'closing' | 'worn' | 'opening' = 'bare', since = 0, from = 1, fired = 0, calm = false, was = { sign: 1, lights: 1 };
  const pose: Pose = { apart: 1, pop: 0, seam: 0, power: 0, boot: 0, eyes: 0, lights: 1, sign: 1, pulse: 0, flash: 0, dolly: 0, shake: 0, steam: 0, steamAge: 0, show: 1, spin: 1 };
  const go = (next: typeof state) => { state = next; since = 0; fired = 0; from = pose.apart; was = { sign: pose.sign, lights: pose.lights }; };
  return {
    pose, get state() { return state; },
    /** Without movement, for people who asked for less of it: everything simply is where it ends. */
    still(value: boolean) { calm = value; },
    /** Already on, with no ceremony: for the first picture, which takes over from the still one. */
    put() { go('worn'); pose.apart = 0; },
    wear() { if (state === 'bare' || state === 'opening') go(calm ? 'worn' : 'closing'); },
    bare() { if (state === 'worn' || state === 'closing') go(calm ? 'bare' : 'opening'); },
    /** Straight to nothing on, for a change of mask. */
    drop() { go('bare'); pose.apart = 1; },
    step(dt: number, time: number, fire: (event: Event) => void) {
      const t = since += dt, p = pose, hum = calm ? 1 : 1 + Math.sin(time * 1.9) * .025 + Math.sin(time * 4.7) * .015;
      p.pop = p.seam = p.pulse = p.flash = p.shake = p.steam = p.dolly = 0; p.power = p.eyes = p.spin = 1; p.boot = 2; p.lights = p.sign = hum;
      if (state === 'worn') { p.apart = 0; p.show = 0; }
      else if (state === 'bare') { p.apart = 1; p.power = 0; p.boot = 0; p.eyes = 0; p.show = 1; p.sign = .72 * hum; p.lights = .96 * hum; p.dolly = .5 * decay(t, .55) + .12; }
      else if (state === 'closing') {
        const c = CLOSE, late = t - c.slam, run = clamp((t - c.run) / (c.slam - c.run));
        // The plates gather speed, hit, and give a little.
        p.apart = late < 0 ? from * (1 - Math.pow(run, 2.1)) : .045 * decay(late, 11) * Math.abs(Math.sin(late * 19));
        p.pop = late < 0 ? 1 : 1 - ease(0, .16, late); p.seam = late < 0 ? .5 * run : 1.7 * decay(late, 3.2);
        p.spin = 1 + 7 * (late < 0 ? run : decay(late, 2)); p.shake = decay(late, 6.5); p.pulse = 1.5 * decay(late, 5); p.flash = .5 * decay(late, 9);
        const dark = ease(0, .4, t) * (1 - ease(c.up, c.up + 1.1, t)), eye = t - c.eyes;
        p.lights = lerp(lerp(was.lights, 1, ease(0, .4, t)), .34, dark) * hum; p.sign = (t < c.eyes + .1 ? lerp(was.sign, .06, ease(0, .3, t)) : strike(t - c.eyes - .1)) * hum;
        p.power = ease(c.boot - .1, c.boot + .1, t); p.boot = clamp((t - c.boot) / .72) * (t > c.boot + .74 ? 2 : 1); p.eyes = strike(eye); p.pulse += .9 * decay(eye - .3, 4);
        p.show = 1 - ease(.2, c.slam, t); p.dolly = lerp(.5, 1, ease(0, c.slam, t)) * (1 - ease(c.eyes + .2, c.end, t));
        p.steam = .55 * decay(late, 2.4); p.steamAge = Math.max(0, late) * .7;
        if (late >= 0 && fired < 1) { fired = 1; fire('seam'); }
        if (t > c.end) go('worn');
      } else {
        const o = OPEN, run = clamp((t - o.run) / (o.gone - o.run)), un = t - o.unlock;
        // Lamps surge and die, light spills from the seams, the locks let go, then the plates run.
        p.apart = lerp(from, 1, run < .5 ? 2 * run * run : 1 - Math.pow(1 - run, 2) * 2); p.pop = ease(o.unlock, o.unlock + .12, t);
        p.eyes = t < .12 ? 1.9 : t < .18 ? .3 : t < .24 ? 1.1 : .9 * (1 - ease(.24, .5, t)); p.power = 1 - ease(o.run, o.gone - .4, t); p.boot = t < .24 ? 2 : lerp(1.05, 0, ease(.3, 1.3, t));
        p.seam = 1.5 * ease(.1, o.unlock, t) * (1 - ease(o.run + .5, o.gone, t)); p.spin = 1 + 9 * ease(.2, o.run, t) * (1 - ease(o.gone - .4, o.gone, t));
        p.shake = .4 * decay(un, 8); p.steam = 1 * decay(un, 1.7); p.steamAge = Math.max(0, un); p.pulse = .8 * decay(un, 4);
        p.show = ease(o.run + .3, o.gone, t); p.lights = lerp(1, .55, ease(0, .3, t) * (1 - ease(o.run + .5, o.gone + .3, t))) * hum; p.sign = lerp(1, .72, ease(0, o.gone, t)) * hum; p.dolly = ease(.2, o.gone, t) * (1 - .38 * ease(o.gone, o.end, t));
        if (run > .72 && fired < 1) { fired = 1; fire('ears'); }
        if (t > o.end) go('bare');
      }
    }
  };
}
export type Show = ReturnType<typeof createShow>;
