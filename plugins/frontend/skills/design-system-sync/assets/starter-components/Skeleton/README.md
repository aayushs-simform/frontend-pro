Skeletons hold the place of content that is loading.

## Spec

Rounded `radius-sm` blocks in `border` color shaped like the content they replace (a line of text, an avatar, a card). They pulse gently; the animation stops under `prefers-reduced-motion`. Mark them `aria-hidden="true"` and announce loading once on the container (`aria-busy="true"`), not on every block.

## What you provide

A width and height per block that match the final layout, so nothing jumps when content arrives.
