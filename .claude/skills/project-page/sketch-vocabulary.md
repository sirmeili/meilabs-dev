# The Sketch's vocabulary

How a Sketch is drawn, taken from RollCall's (`projects/rollcall/sketch.svg`): read it beside this file, and match its look. Every Sketch uses these marks and nothing else, so the Sketches on the site look like one hand drew them all.

## The frame

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 520" fill="none">
  <!-- <Name>'s Surfaces, drawn by hand: <what each one shows>. -->
  <g fill="none" stroke="var(--loop-ink)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    ...the Surfaces...
  </g>
  ...labels, margin notes...
</svg>
```

- The `viewBox` is always `0 0 1000 520`: the screenshots' boxes are placed on that frame. No `width` or `height`.
- `fill="none"` on the root and the main group, so no shape is ever filled black. A shape that's filled says so itself.
- No `<style>`, no fonts but Caveat, no images, no links. The site adds the wobble, the draw-in and the wipe; draw none of them.

## Colours

Only these, as attribute values:

| Value              | For                                                   |
| ------------------ | ----------------------------------------------------- |
| `var(--loop-ink)`  | every line, and the labels                            |
| `var(--bg-card)`   | the fill of each Surface's outer frame                |
| `var(--accent)`    | margin notes and their arrows                         |
| `none`             | everything else's fill                                |

`currentColor` and the site's other colour variables (`--text-primary`, `--text-muted`, `--border-strong`, … in `src/styles/global.css`) pass the build's rule too, but RollCall needs none of them. No hex, no `rgb()`, no `light-dark()`, no `var()` with a fallback: the build fails the Sketch (`sketch-fixed-colour`). Shades come from `opacity`, never from another colour.

## A Surface

Each Surface is a group of marks under a comment naming it as the Stub's Surface does, then the screen it shows:

```svg
<!-- Web app: Requests -->
<rect x="20" y="40" width="620" height="414" rx="10" fill="var(--bg-card)" />
<g opacity=".45" transform="translate(1.4 1)"><rect x="20" y="40" width="620" height="414" rx="10" /></g>
```

- **The outer frame**: a rounded `rect` filled `var(--bg-card)`, so a Surface drawn later covers the one under it. Its corner by kind: `rx="10"` a browser window, `rx="26"` a phone, `rx="14"` a piece of hardware.
- **The ghost stroke**: the same rect again, unfilled, in a group at `opacity=".45"`, nudged `translate(1.2–1.4 1–1.2)`. Only on the outer frame.
- **Its box**: the outer frame's `x`, `y`, `width` and `height` are the box its screenshot sits in, in the Stub. Draw the frame at the screenshot's own proportions (width ÷ height within 2%). A render with space around the object is the exception: its box is a little bigger than the frame, so the object, not the image's edge, lines up with it (RollCall's scanner: frame 830, 230, 150 × 250; box 820, 224, 170 × 265).

The Surfaces overlap and run off one another, as RollCall's three do: the widest at the left, a phone over its right edge, hardware at the far right, lower down. Draw the one at the back first.

## Inside a Surface

Trace the screenshot's layout, not its detail: one mark per thing a reader would point at.

| What the screen has          | Mark                                                                 | RollCall                                   |
| ---------------------------- | -------------------------------------------------------------------- | ------------------------------------------ |
| a browser's title bar        | a line across under it, three `r="3"` circles, a URL pill `rx="6"`   | `M20 66 L640 66`, circles at 36/48/60, 53  |
| a phone's screen             | a second rounded rect 8 in from the frame, `rx` 7 less               | `rect x="598" y="68" … rx="19"`            |
| a line of text               | a wavy path, one wave per word or so                                 | `M75 90 q4 -1.6 8 0 t8 0 t8 0`             |
| a heading                    | a wider, deeper wave                                                 | `q4.5 -2 9 0 t9 0 …`                       |
| secondary text               | a smaller wave, in `<g opacity=".6">`                                | `q3.5 -1.2 7 0 t7 0 …`                     |
| a row separator              | a straight line at `opacity=".5"` (`.35` inside a phone)             | `M60 242 L600 242`                         |
| a table or card              | a rect `rx="8"` with a line under its header                         | `rect x="60" y="180" … rx="8"`             |
| a button                     | a rect `rx="3"`–`"6"`                                                | `rect … width="56" height="14" rx="3"`     |
| a pill or tag                | a rect with `rx` half its height                                     | `rect … height="14" rx="7"`                |
| a dot, swatch or icon        | a circle, `r="2"`–`"9"`; a ring is two circles                       | `r="6.5"` and `r="2"` at the same centre   |
| a checkmark                  | a short path                                                         | `M48 90 l3 3 l5 -6`                        |
| a progress bar               | a line at `opacity=".5"`, the filled part over it `stroke-width="3.2"` | `M640 381 L708 381`, `M640 381 L676 381` |
| hardware: a screen, a reader | rects for screens, concentric circles for a reader or a dial         | `r="21"` and `r="17"` at the same centre   |

Words come from the screenshot: a wave's length roughly matches the word it stands for. Leave space as the screenshot does; a Sketch that fills every gap stops reading as a sketch.

## Labels and notes

After the Surfaces' group:

```svg
<!-- Hand-written labels -->
<g fill="var(--loop-ink)" stroke="none">
  <text x="56" y="148" style="font: 700 30px Caveat, cursive">Requests</text>
</g>

<!-- Margin notes in the accent colour -->
<g fill="var(--accent)" stroke="none" style="font: 700 19px Caveat, cursive">
  <text x="438" y="132">spool swatches</text>
  <text x="896" y="34" style="font-size: 21px">fig. 2</text>
</g>
<g fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round">
  <path d="M470 140 C 455 160, 432 180, 420 214" />
  <path d="M414 205 l6 9 l4 -10" />
</g>
```

- **Labels**: the only real words in a Surface, its page's title, in Caveat 700, `26px`–`30px` (`17px` for a button's text). Ink filled, no stroke. Small solid dots (a speaker grille) go in this group too.
- **Margin notes**: two or three, in Caveat 700 `19px`, each a few words on what makes that Surface worth a look, taken from the Stub's Surface text. Each has a curved arrow (`C`) to the thing it means, ending in a two-stroke arrowhead (`l6 9 l4 -10`).
- **`fig. 2`** at the top right, `21px`, with a small hook under it, as RollCall's.

Keep every mark inside the frame. Put notes in an empty part of a Surface or in the margin around the Surfaces, never across a label or a mark.
