# MOTION.md: the Adsonly motion presets

One kit for every Adsonly video. It lives in `src/motion/` and is imported with `import { … } from "../motion"`.
BookingFlow (the phone video) uses the original `src/ease.ts` and `src/ui/*`; those stay as they are. `src/motion/` is built on the
same curve and rules, so both videos feel like one family. New videos use `src/motion/` only.

## The rules (these are the style)

1. **One curve.** Apple's decelerate (`iosCurve`, bezier 0.32 0.72 0 1): fast start, long soft landing. No bounce, no overshoot, anywhere.
2. **Arrive by rising and fading in.** Leave by fading. Nothing flies off screen.
3. **Parents first, children after.** Siblings arrive one after another (stagger), 3 frames apart.
4. **A press dips to 0.96 and returns.** A choice fills with the accent tint; it never blinks.
5. **Numbers roll.** They never swap.
6. **The camera leans in slowly toward what is about to happen**, then eases back out between beats. It never shakes or whips.
7. **One page at a time.** Pages hand over with a soft fade and a 1.2% scale; steps inside a page slide 44 px.
8. **Show the real product.** Screens are rebuilt in Adsonly's look with the real data and numbers (no illustrations).

## Tokens (`presets.ts`)

| Name | Value | Use |
|------|-------|-----|
| `EASE.ios` | bezier 0.32 0.72 0 1 | everything |
| `EASE.soft` | bezier 0.45 0 0.15 1 | camera moves, long travels |
| `EASE.out` | bezier 0.16 1 0.3 1 | fades that must not linger |
| `DUR.micro` | 8 f | press, tick, colour change |
| `DUR.quick` | 14 f | chip fill, small fade |
| `DUR.base` | 22 f | an item arriving, a number rolling |
| `DUR.calm` | 34 f | card growing, page hand-over |
| `DUR.camera` | 48 f | camera push-in or out |
| `STAGGER` | tight 2, base 3, loose 5 | frames between siblings |
| `RISE` | text 10, item 14, card 24, section 28, page 36 | px a thing travels while fading in |
| `SLIDE` | 44 px | a step inside a card |

Helpers: `prog(f, start, dur)` eased 0 to 1; `lin(...)` linear; `press(f, at)` button dip; `track(f, keys)` a value moving
between keyframes; `between(f, from, to)` fade in then out; `map(v, a, b, c, d)` clamped linear map; `after(f, at)` 0 or 1.

## Components

| Component | What it does |
|-----------|--------------|
| `<Reveal at i kind>` | The entrance. `kind`: `text`, `item`, `card`, `section`, `page` (sets rise, length and stagger). |
| `<Roll stages format fromZero>` | Rolling number. `format`: `count` or `inr` (Indian grouping). Stages are `{at, value}`. |
| `<Cursor stops outAt>` | The web pointer. Stops `{at, x, y, click}`: it arrives on `at`, glides with a slight arc, dips and rings on click. |
| `<Camera moves w h>` | Slow push-in about a focus point. Moves `{at, s, x, y, dur}` in stage pixels. |
| `<StepStack steps>` | Steps inside one card: current slides out, next slides in. |

## Recipes

- **A tap that is easy to retime:** give it its own entry in the timeline and put the pointer stop and the visual state on the same frame number.
- **A choice chip:** `on = prog(f, tap, DUR.quick)`; pass to the chip. It fills while the pointer rings.
- **A count that follows answers:** `<Roll stages={[{at:0,value:75},{at:tap+2,value:74}]} />`.
- **Scrolling:** one `track` of scroll values for the whole video; pointer stops read `scrollAt(tapFrame)` so the pointer lands where the thing really is.
- **Page hand-over:** old page `opacity 1 → 0`, `scale 1 → 0.988`; new page `0 → 1`, `0.988 → 1`; both over `DUR.calm`.
- **Camera:** push in (about 1.1x) about 40 frames before a beat, back to 1x right after it. Never two pushes in a row.
- **Loop-safe ending:** fade the whole frame into the stage colour for the last second.

## Where each video's timing lives

`src/timeline.ts` (BookingFlow) and `src/campaign/timeline.ts` (CampaignFlow). To retime a beat, change one number there.
