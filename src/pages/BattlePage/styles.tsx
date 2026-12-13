import styled from 'styled-components'

const INK = '#3b2a52'

// Sticker look shared with /ban-do: thick ink outlines, hard offset shadows, bouncy small motion.
export const BattleStyle = styled.div.attrs({ className: 'bt-root' })`
  --ink: ${INK};
  --red: #ff4d5e;
  --blue: #3b82ff;
  --gold: #ffd24a;
  --paper: #ffffff;
  --sky1: #9fdcff;
  --sky2: #eaffd0;
  --tile-a: #d8f2a8;
  --tile-b: #a8d86a;
  --tile-edge: #5f9a2a;
  --foe-a: #c8ecb8;
  --foe-b: #8fcf7a;
  --foe-edge: #4f8a3a;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  --site-h: 77px;
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr) auto;
  gap: 10px;
  height: 100%;
  min-height: 0;
  padding: 10px 14px 12px;
  color: var(--ink);
  background: linear-gradient(var(--sky1), var(--sky2));
  font-family: inherit;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  box-sizing: border-box;
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  .bt-disp {
    font-weight: 900;
    line-height: 1;
    letter-spacing: -0.01em;
  }
  .bt-sticker {
    border: 3px solid var(--ink);
    background: var(--paper);
    box-shadow: 0 4px 0 var(--ink);
  }
  .bt-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.4;
    white-space: nowrap;
  }
  .bt-chip[data-kind='buff'] {
    background: #d7f8d9;
  }
  .bt-chip[data-kind='debuff'],
  .bt-chip[data-kind='status'] {
    background: #ffe0e0;
  }
  .bt-chip[data-tone='red'] {
    background: var(--red);
    color: #fff;
  }
  .bt-chip[data-tone='gold'] {
    background: #ffe27a;
  }
  .bt-chip[data-tone='mute'] {
    background: #e8e2f3;
  }
  .bt-btn {
    font: inherit;
    font-weight: 900;
    color: var(--ink);
    border: 3px solid var(--ink);
    background: var(--paper);
    border-radius: 999px;
    padding: 10px 22px;
    min-height: 44px;
    box-shadow: 0 4px 0 var(--ink);
    cursor: pointer;
    transition:
      transform 0.12s cubic-bezier(0.3, 1.6, 0.4, 1),
      box-shadow 0.12s,
      background 0.12s;
  }
  .bt-btn:hover:not(:disabled) {
    transform: translateY(-2px) rotate(-1deg);
  }
  .bt-btn:active:not(:disabled) {
    transform: translateY(3px);
    box-shadow: 0 1px 0 var(--ink);
  }
  .bt-btn[data-primary='true'] {
    background: var(--gold);
    font-size: 18px;
  }
  .bt-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .bt-btn:focus-visible,
  .bt-cell:focus-visible,
  .bt-mv:focus-visible,
  .bt-pad:focus-visible {
    outline: 4px solid #7a5cff;
    outline-offset: 2px;
  }

  /* ───────── hud: both teams, compact, one row each ───────── */
  .bt-hudwrap {
    --u: clamp(40px, min(9.5vh, calc((100vw - 56px) / 6.6)), 84px);
    position: relative;
    z-index: 3;
  }
  .bt-hud {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr);
    align-items: stretch;
    gap: 6px;
  }
  .bt-hud-team {
    position: relative;
    min-width: 0;
    overflow-x: auto;
    overflow-y: visible;
    padding: 14px 4px 16px;
    scrollbar-width: none;
    &::-webkit-scrollbar {
      display: none;
    }
  }
  .bt-squad {
    display: flex;
    flex-wrap: nowrap;
    gap: 10px;
    min-width: 0;
    align-items: center;
  }
  .bt-hud-team[data-side='1'] .bt-squad {
    justify-content: flex-end;
  }
  .bt-unit {
    position: relative;
    flex: none;
    display: block;
    width: var(--u);
    height: var(--u);
    padding: 0;
    font: inherit;
    color: inherit;
    border: 0;
    border-radius: 16px;
    background: none;
    cursor: pointer;
    transition: transform 0.15s cubic-bezier(0.3, 1.6, 0.4, 1);
  }
  .bt-unit:hover {
    transform: translateY(-2px);
  }
  .bt-unit[data-sel='true'] .bt-card {
    box-shadow:
      0 0 0 3px var(--gold),
      0 0 14px 3px rgba(255, 210, 74, 0.8);
  }
  .bt-unit[data-down='true'] {
    filter: grayscale(1);
    opacity: 0.6;
  }
  .bt-unit:focus-visible {
    outline: 4px solid #7a5cff;
    outline-offset: 3px;
  }
  .bt-card {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 16px;
    overflow: hidden;
    background: linear-gradient(#ffe7a3, #ffc2d4);
    box-shadow: 0 3px 0 rgba(59, 42, 82, 0.35);
    .bt-fit-img,
    .bt-fit-fb {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
      transform-origin: 50% 50%;
    }
    .bt-fit-img[data-ready='false'] {
      opacity: 0;
    }
    .bt-fit-img {
      transition: opacity 0.2s;
    }
    .bt-fit-fb {
      display: grid;
      place-items: center;
      font-size: 30px;
      font-weight: 900;
      opacity: 0.35;
    }
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background: radial-gradient(
        circle at 45% 50%,
        #fff 0 20%,
        rgba(255, 226, 107, 0.75) 40%,
        transparent 66%
      );
      opacity: 0;
      pointer-events: none;
    }
  }
  .bt-unit[data-side='1'] .bt-card {
    background: linear-gradient(#b9d9ff, #d9c6ff);
  }
  .bt-frame {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    path {
      fill: none;
      stroke-width: 9;
      stroke-linejoin: round;
    }
    .bt-frame-track {
      stroke: var(--ink);
    }
    .bt-frame-hp,
    .bt-frame-pp {
      stroke-width: 6;
      transition:
        stroke-dasharray 0.45s cubic-bezier(0.2, 0.8, 0.2, 1),
        stroke 0.3s;
    }
  }
  .bt-card[data-anim='cast'] {
    animation: bt-lunge 0.55s cubic-bezier(0.3, 1.4, 0.4, 1);
  }
  .bt-card[data-anim='hit'] {
    animation: bt-hit 0.5s ease-out;
    &::after {
      animation: bt-flash 0.5s ease-out;
    }
  }
  .bt-card[data-anim='dodge'] {
    animation: bt-dodge 0.45s ease-out;
  }
  .bt-card[data-anim='faint'],
  .bt-card[data-down='true'] {
    filter: grayscale(1);
    opacity: 0.55;
    transition:
      opacity 0.8s ease,
      filter 0.8s ease;
  }
  .bt-card[data-first='true'] .bt-frame-track {
    stroke: #b4202f;
  }
  .bt-speed {
    position: absolute;
    z-index: 3;
    top: -9px;
    left: 50%;
    transform: translateX(-50%);
    padding: 0 6px;
    font-size: 10px;
    font-weight: 900;
    line-height: 15px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: #ffe27a;
    pointer-events: none;
  }
  .bt-split {
    align-self: stretch;
    min-height: 90px;
    filter: drop-shadow(0 3px 0 var(--ink));
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .bt-split-red {
      fill: var(--red);
      opacity: 0.45;
    }
    .bt-split-blue {
      fill: var(--blue);
      opacity: 0.45;
    }
    .bt-split-cut {
      fill: none;
      stroke: var(--ink);
      stroke-width: 4px;
      stroke-linejoin: miter;
      vector-effect: non-scaling-stroke;
    }
  }

  /* ───────── tug of war: red against blue, split by a zigzag ───────── */
  .bt-tug {
    position: relative;
    z-index: 3;
  }
  .bt-tug-bar {
    position: relative;
    height: 28px;
    border: 3px solid var(--ink);
    border-radius: 16px;
    overflow: hidden;
    background: repeating-linear-gradient(
      115deg,
      #3b82ff 0 16px,
      #5b9bff 16px 32px
    );
    box-shadow: 0 4px 0 var(--ink);
    font-size: 12px;
    font-weight: 900;
    letter-spacing: 0.02em;
    color: #fff;
  }
  .bt-tug-red {
    position: absolute;
    inset: 0 auto 0 0;
    transition: width 0.8s cubic-bezier(0.3, 1.3, 0.4, 1);
    &::before,
    &::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      clip-path: polygon(
        0 0,
        calc(100% - 12px) 0,
        100% 14%,
        calc(100% - 12px) 28%,
        100% 42%,
        calc(100% - 12px) 57%,
        100% 71%,
        calc(100% - 12px) 85%,
        calc(100% - 4px) 100%,
        0 100%
      );
    }
    &::before {
      right: -5px;
      background: var(--ink);
    }
    &::after {
      right: 0;
      background: repeating-linear-gradient(
        115deg,
        #ff4d5e 0 16px,
        #ff7886 16px 32px
      );
    }
    b {
      position: absolute;
      z-index: 1;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      white-space: nowrap;
      text-shadow:
        0 1px 0 var(--ink),
        1px 0 0 var(--ink),
        -1px 0 0 var(--ink),
        0 -1px 0 var(--ink);
    }
  }
  .bt-tug-blue {
    position: absolute;
    z-index: 1;
    right: 12px;
    top: 50%;
    transform: translateY(-50%);
    white-space: nowrap;
    text-shadow:
      0 1px 0 var(--ink),
      1px 0 0 var(--ink),
      -1px 0 0 var(--ink),
      0 -1px 0 var(--ink);
  }
  .bt-tug-mid {
    position: absolute;
    z-index: 2;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    padding: 0 8px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: #ffe27a;
    color: var(--ink);
    font-size: 11px;
    line-height: 16px;
    white-space: nowrap;
  }

  /* ───────── field ───────── */
  .bt-field-wrap {
    position: relative;
    z-index: 4;
    min-height: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    align-content: start;
    gap: 8px;
  }
  .bt-stickers {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    min-height: 30px;
  }
  .bt-stick {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 12px 3px 8px;
    border-radius: 999px;
    font-size: 12px;
    transform: rotate(-2deg);
    animation: bt-pop 0.45s cubic-bezier(0.3, 1.6, 0.4, 1);
    i {
      font-style: normal;
      font-size: 17px;
      line-height: 1;
      animation: bt-bob 2.4s ease-in-out infinite;
    }
    b {
      font-weight: 900;
    }
    small {
      font-size: 10px;
      font-weight: 800;
      opacity: 0.7;
    }
    &[data-kind='weather'] {
      background: #dff3ff;
    }
    &[data-kind='weather'][data-w='sun'] {
      background: #fff0b8;
    }
    &[data-kind='weather'][data-w='sand'] {
      background: #f6e2b4;
    }
    &[data-kind='weather'][data-w='snow'] {
      background: #f2f8ff;
    }
    &[data-kind='terrain'] {
      background: #e4ffe9;
    }
    &[data-kind='arena'] {
      background: #ffe27a;
      transform: rotate(2deg);
    }
  }
  .bt-field {
    position: relative;
    align-self: start;
    justify-self: center;
    width: min(100%, 640px);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr)) 56px repeat(
        3,
        minmax(0, 1fr)
      );
    grid-template-rows: repeat(3, var(--cell));
    gap: 3px;
    padding: 26px 8px 8px;
    border: 3px solid var(--ink);
    border-radius: 18px;
    background: var(--surf, #cfeeb0);
    box-shadow: 0 5px 0 var(--ink);
    isolation: isolate;
  }
  .bt-fx-under,
  .bt-fx-over {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .bt-fx-under { z-index: 8; }
  .bt-cell { z-index: 1; }
  .bt-fx-over { z-index: 22; }
  .bt-net {
    position: absolute;
    left: 50%;
    top: 50%;
    width: clamp(34px, 5vh, 46px);
    aspect-ratio: 1;
    margin: calc(clamp(34px, 5vh, 46px) / -2) 0 0
      calc(clamp(34px, 5vh, 46px) / -2);
    z-index: 3;
    pointer-events: none;
    filter: drop-shadow(0 3px 0 rgba(59, 42, 82, 0.5));
    animation: bt-bob 2.6s ease-in-out infinite;
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  }
  .bt-cell {
    position: relative;
    grid-column: var(--dc);
    grid-row: var(--dr);
    aspect-ratio: 1;
    width: 100%;
    height: var(--cell);
    margin: 0;
    min-height: 0;
    min-width: 0;
    container-type: size;
    border: 2.5px solid var(--ink);
    border-radius: 9px;
    padding: 0;
    font: inherit;
    color: inherit;
    background: var(--tile-a);
    box-shadow: inset 0 -10px 0 var(--tile-b);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    cursor: default;
    transition:
      transform 0.15s cubic-bezier(0.3, 1.6, 0.4, 1),
      box-shadow 0.15s;
    &[data-side='1'] {
      background: var(--foe-a);
      box-shadow: inset 0 -10px 0 var(--foe-b);
    }
    &[data-gap='left'],
    &[data-gap='right'] {
      margin: 0;
    }
    &[data-step='true'] {
      cursor: pointer;
      background: #fff4a8;
      box-shadow:
        inset 0 -10px 0 #ffd24a,
        0 0 0 4px #ffd24a;
      z-index: 1;
      animation: bt-pulse 1.1s ease-in-out infinite;
    }
    &[data-step='true']:hover {
      transform: translateY(-3px);
    }
    &[data-chosen='true'] {
      background: #ffd24a;
      box-shadow:
        inset 0 -10px 0 #e6a800,
        0 0 0 3px var(--ink);
      z-index: 2;
    }
    &[data-target='true'] {
      box-shadow:
        inset 0 -10px 0 var(--foe-b),
        0 0 0 3px var(--red);
      z-index: 2;
    }
    &[data-ok='true']::after {
      content: '✓';
      position: absolute;
      top: -2px;
      left: 3px;
      font-size: 13px;
      font-weight: 900;
      color: #1f9d55;
      z-index: 4;
    }
    &[data-danger='true']::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 2;
      border-radius: 7px;
      background: repeating-linear-gradient(
        135deg,
        rgba(255, 77, 94, 0.55) 0 7px,
        transparent 7px 14px
      );
      pointer-events: none;
    }
    .bt-num {
      position: absolute;
      top: 2px;
      left: 5px;
      font-size: 10px;
      font-weight: 800;
      opacity: 0.5;
    }
  }
  .bt-cell[data-occ='true'] {
    z-index: var(--zd, 10);
  }
  .bt-mon {
    position: absolute;
    z-index: 2;
    left: 50%;
    bottom: 3px;
    height: min(150cqh, 210cqw);
    aspect-ratio: 1;
    pointer-events: none;
    transform: translateX(-50%);
    transform-origin: 50% 100%;
    transform: translate(calc(-50% + var(--step-x, 0px)), var(--step-y, 0px));
    transition:
      transform 0.42s cubic-bezier(0.22, 0.8, 0.24, 1),
      opacity 0.8s ease,
      filter 0.8s ease;
    &[data-stepping='true'] {
      transition-duration: 0.42s;
    }
    .bt-fit-img,
    .bt-fit-fb,
    .bt-fit-body {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
      transform-origin: 50% 50%;
      filter: drop-shadow(0 3px 0 rgba(59, 42, 82, 0.35));
    }
    .bt-fit-img[data-ready='false'],
    .bt-fit-body[data-ready='false'] {
      opacity: 0;
    }
    /* one of the player's own: its palette and marks, drawn over the sprite (which stays as its box) */
    .bt-fit-body {
      display: block;
      .bt-fit-img {
        filter: none;
      }
      .bt-fit-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
        transition: opacity 0.25s ease;
      }
      &[data-canvas='true'] {
        .bt-fit-img {
          opacity: 0;
        }
        .bt-fit-canvas {
          opacity: 1;
        }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bt-fit-body .bt-fit-canvas {
        transition: none;
      }
    }
    .bt-fit-fb {
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: #fff;
      font-weight: 900;
    }
    &[data-down='true'] {
      transform: translateX(-50%);
      opacity: 0;
      filter: grayscale(1);
      transition:
        opacity 0.8s ease,
        filter 0.8s ease;
    }
  }
  .bt-fx,
  .bt-attack-gl,
  .bt-attack-css {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 6;
    pointer-events: none;
  }
  .bt-attack-css i {
    position: absolute;
    width: clamp(26px, 5vw, 60px);
    aspect-ratio: 1;
    margin: calc(clamp(26px, 5vw, 60px) / -2) 0 0
      calc(clamp(26px, 5vw, 60px) / -2);
    border-radius: 50%;
    background: radial-gradient(
      circle,
      #fff 0 14%,
      var(--c) 38%,
      transparent 70%
    );
    filter: drop-shadow(0 0 10px var(--c));
    animation: bt-fb-burst var(--d, 0.6s) cubic-bezier(0.2, 0.75, 0.3, 1) both;
    &[data-phase='cast'] {
      animation-name: bt-fb-gather;
    }
    &[data-phase='travel'] {
      animation-name: bt-fb-travel;
    }
    &[data-phase='travel'][data-path='beam'],
    &[data-phase='travel'][data-path='comet'],
    &[data-phase='travel'][data-path='bolt'],
    &[data-phase='travel'][data-path='rush'] {
      width: clamp(60px, 14vw, 150px);
      border-radius: 999px;
      height: clamp(10px, 2vw, 22px);
      aspect-ratio: auto;
      margin-top: calc(clamp(10px, 2vw, 22px) / -2);
      background: linear-gradient(90deg, transparent, var(--c) 40%, #fff);
    }
    &[data-phase='travel'][data-path='spiral'],
    &[data-phase='travel'][data-path='helix'],
    &[data-phase='travel'][data-path='swarm'] {
      animation-name: bt-fb-spiral;
    }
    &[data-phase='travel'][data-path='arc'],
    &[data-phase='travel'][data-path='ribbon'],
    &[data-phase='travel'][data-path='boomerang'] {
      animation-name: bt-fb-arc;
    }
    &[data-phase='travel'][data-path='rain'] {
      animation-name: bt-fb-rain;
    }
    &[data-phase='impact'][data-impact='xslash'],
    &[data-phase='impact'][data-impact='claw'] {
      border-radius: 8px;
      width: clamp(60px, 9vw, 110px);
      height: 8px;
      aspect-ratio: auto;
      background: linear-gradient(90deg, transparent, #fff, transparent);
      box-shadow: 0 0 14px var(--c);
      animation-name: bt-fb-slash;
    }
    &[data-phase='impact'][data-impact='ring'],
    &[data-phase='impact'][data-impact='ripple'],
    &[data-phase='impact'][data-impact='quake'] {
      background: none;
      border: 4px solid var(--c);
      animation-name: bt-fb-ring;
    }
    &[data-phase='impact'][data-impact='implode'] {
      animation-name: bt-fb-implode;
    }
  }
  @keyframes bt-fb-burst {
    from {
      opacity: 1;
      scale: 0.3;
    }
    to {
      opacity: 0;
      scale: 3;
    }
  }
  @keyframes bt-fb-gather {
    from {
      opacity: 0;
      scale: 3;
    }
    60% {
      opacity: 1;
    }
    to {
      opacity: 0.2;
      scale: 0.4;
    }
  }
  @keyframes bt-fb-travel {
    from {
      opacity: 1;
      translate: 0 0;
      scale: 0.7;
    }
    to {
      opacity: 0.9;
      translate: var(--tx) var(--ty);
      scale: 1.1;
    }
  }
  @keyframes bt-fb-spiral {
    from {
      opacity: 1;
      translate: 0 0;
      rotate: 0deg;
    }
    50% {
      scale: 1.4;
    }
    to {
      opacity: 0.9;
      translate: var(--tx) var(--ty);
      rotate: var(--spin);
    }
  }
  @keyframes bt-fb-arc {
    0% {
      opacity: 1;
      translate: 0 0;
    }
    50% {
      translate: calc(var(--tx) * 0.5) calc(var(--ty) * 0.5 - 14vh);
      scale: 1.3;
    }
    100% {
      opacity: 0.9;
      translate: var(--tx) var(--ty);
    }
  }
  @keyframes bt-fb-rain {
    from {
      opacity: 0;
      translate: var(--tx) calc(var(--ty) - 40vh);
    }
    30% {
      opacity: 1;
    }
    to {
      opacity: 1;
      translate: var(--tx) var(--ty);
    }
  }
  @keyframes bt-fb-slash {
    from {
      opacity: 1;
      scale: 0.2 1;
      rotate: -40deg;
    }
    60% {
      opacity: 1;
      scale: 1 1;
      rotate: -40deg;
    }
    to {
      opacity: 0;
      scale: 1.2 0.4;
      rotate: -40deg;
    }
  }
  @keyframes bt-fb-ring {
    from {
      opacity: 1;
      scale: 0.2;
    }
    to {
      opacity: 0;
      scale: 3.2;
    }
  }
  @keyframes bt-fb-implode {
    from {
      opacity: 0.2;
      scale: 3;
    }
    80% {
      opacity: 1;
      scale: 0.3;
    }
    to {
      opacity: 0;
      scale: 1.8;
    }
  }

  /* ───────── surfaces: each arena draws its own ground ───────── */
  .bt-field[data-surface='grass'] {
    --surf: #b8e07e;
    background:
      radial-gradient(
          circle at 20% 80%,
          rgba(255, 255, 255, 0.35) 0 4px,
          transparent 5px
        )
        0 0 / 46px 46px,
      repeating-linear-gradient(
        100deg,
        rgba(70, 140, 40, 0.18) 0 3px,
        transparent 3px 11px
      ),
      #b8e07e;
  }
  .bt-field[data-surface='grass'] .bt-cell {
    animation: bt-sway 3.6s ease-in-out infinite;
    animation-delay: calc(var(--n, 0) * -0.3s);
  }
  .bt-field[data-surface='water'] {
    --surf: #7fcdf2;
    background:
      repeating-radial-gradient(
        ellipse at 30% 120%,
        transparent 0 14px,
        rgba(255, 255, 255, 0.28) 14px 16px
      ),
      linear-gradient(#9fe0ff, #5fb6ec);
    background-size:
      120px 60px,
      100% 100%;
    animation: bt-drift 7s linear infinite;
  }
  .bt-field[data-surface='water'] .bt-cell {
    background: rgba(207, 238, 255, 0.55);
    backdrop-filter: blur(1px);
  }
  .bt-field[data-surface='lava'] {
    --surf: #ff7a3a;
    background:
      radial-gradient(circle at 25% 40%, #ffd24a 0 10%, transparent 11%) 0 0 /
        90px 70px,
      radial-gradient(circle at 70% 75%, #ffb14a 0 12%, transparent 13%) 0 0 /
        110px 80px,
      linear-gradient(#ff9a4a, #d6361d);
    animation: bt-glow 2.8s ease-in-out infinite;
  }
  .bt-field[data-surface='lava'] .bt-cell {
    background: #7a4a3a;
    box-shadow: inset 0 -8px 0 #4a2a22;
  }
  .bt-field[data-surface='lava'] .bt-cell[data-side='1'] {
    background: #6c4033;
  }
  .bt-field[data-surface='rock'] {
    --surf: #8f86a6;
    background:
      linear-gradient(
          135deg,
          rgba(255, 255, 255, 0.12) 25%,
          transparent 25% 50%,
          rgba(255, 255, 255, 0.12) 50% 75%,
          transparent 75%
        )
        0 0 / 34px 34px,
      #8f86a6;
  }
  .bt-field[data-surface='rock'] .bt-cell {
    background: #b7aecb;
    box-shadow:
      inset 0 -8px 0 #8a7fa6,
      inset 3px 3px 0 rgba(255, 255, 255, 0.3);
    clip-path: polygon(4% 8%, 94% 0, 100% 90%, 6% 100%);
    border: 0;
  }
  .bt-field[data-surface='sand'] {
    --surf: #f1d58f;
    background:
      repeating-linear-gradient(
        172deg,
        rgba(185, 138, 58, 0.2) 0 2px,
        transparent 2px 12px
      ),
      #f1d58f;
  }
  .bt-field[data-surface='snow'] {
    --surf: #e6f2ff;
    background:
      radial-gradient(circle at 70% 30%, #fff 0 8px, transparent 9px) 0 0 / 60px
        50px,
      linear-gradient(#f4fbff, #cfe4f7);
  }
  .bt-field[data-surface='stone'] {
    --surf: #c9cfe3;
    background:
      repeating-linear-gradient(
        0deg,
        rgba(90, 99, 132, 0.18) 0 2px,
        transparent 2px 22px
      ),
      repeating-linear-gradient(
        90deg,
        rgba(90, 99, 132, 0.18) 0 2px,
        transparent 2px 36px
      ),
      #c9cfe3;
  }
  .bt-field[data-surface='floor'] {
    --surf: #f6dc96;
    background: repeating-conic-gradient(#f6dc96 0 25%, #ffecb8 0 50%) 0 0 /
      40px 40px;
  }
  .bt-amb {
    position: absolute;
    inset: 0;
    z-index: 1;
    overflow: hidden;
    border-radius: inherit;
    pointer-events: none;
    i {
      position: absolute;
      left: var(--x);
      bottom: -10px;
      width: var(--s);
      height: var(--s);
      border-radius: 50%;
      opacity: 0;
      animation: bt-rise-amb var(--t) linear var(--d) infinite;
    }
  }
  .bt-amb[data-surface='water'] i {
    border: 1.5px solid rgba(255, 255, 255, 0.85);
    background: rgba(255, 255, 255, 0.25);
  }
  .bt-amb[data-surface='lava'] i {
    background: #ffd24a;
    box-shadow: 0 0 6px 2px rgba(255, 140, 40, 0.8);
  }
  .bt-amb[data-surface='rock'] i,
  .bt-amb[data-surface='sand'] i,
  .bt-amb[data-surface='stone'] i,
  .bt-amb[data-surface='floor'] i {
    background: rgba(90, 74, 122, 0.45);
    border-radius: 2px;
    animation-name: bt-dust;
  }
  .bt-amb[data-surface='grass'] i {
    width: calc(var(--s) * 1.6);
    height: calc(var(--s) * 0.8);
    border-radius: 100% 0;
    background: #5fbf4a;
    animation-name: bt-leaf;
  }
  .bt-amb[data-surface='snow'] i {
    background: #fff;
    animation-name: bt-snowfall;
    bottom: auto;
    top: -10px;
  }
  .bt-flash {
    position: absolute;
    inset: 0;
    z-index: 7;
    pointer-events: none;
    background: #fff;
    opacity: 0;
  }
  .bt-float {
    position: absolute;
    z-index: 8;
    pointer-events: none;
    font-weight: 900;
    font-size: clamp(30px, 6vw, 70px);
    color: #ff4d5e;
    -webkit-text-stroke: 6px var(--ink);
    paint-order: stroke fill;
    text-shadow: 0 6px 0 var(--ink);
    transform: translate(-50%, -50%) rotate(-7deg);
    animation: bt-rise 1.1s cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
    white-space: nowrap;
    &[data-heal='true'] {
      color: #3fd17a;
    }
    small {
      display: block;
      margin: -4px auto 0;
      width: max-content;
      padding: 3px 10px;
      border: 3px solid var(--ink);
      border-radius: 10px;
      background: var(--gold);
      color: var(--ink);
      -webkit-text-stroke: 0;
      text-shadow: none;
      font-size: clamp(12px, 2vw, 20px);
      transform: rotate(5deg);
    }
  }

  /* ───────── dock: orders sit right under the field ───────── */
  .bt-dock {
    position: relative;
    z-index: 4;
    display: grid;
    gap: 6px;
  }
  .bt-hint {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    padding: 8px 12px;
    font-size: 13px;
    font-weight: 800;
    border: 3px dashed var(--ink);
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.6);
  }
  .bt-chipbtn {
    font: inherit;
    font-size: 12px;
    font-weight: 900;
    min-height: 32px;
    padding: 2px 14px;
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    cursor: pointer;
    &[data-ok='true'] {
      background: #d7f8d9;
    }
  }
  .bt-scrim {
    position: fixed;
    inset: 0;
    z-index: 38;
    background: rgba(59, 42, 82, 0.4);
    animation: bt-fade 0.2s ease-out;
  }
  .bt-pop {
    position: fixed;
    z-index: 40;
    left: 50%;
    bottom: 18px;
    width: min(680px, calc(100vw - 20px));
    max-height: calc(100dvh - 36px);
    overflow-y: auto;
    overscroll-behavior: contain;
    display: grid;
    gap: 10px;
    padding: 12px 14px 14px;
    border: 4px solid var(--ink);
    border-radius: 22px;
    background: var(--paper);
    box-shadow: 0 8px 0 var(--ink);
    transform: translateX(-50%);
    animation: bt-sheet 0.3s cubic-bezier(0.3, 1.4, 0.4, 1);
  }
  .bt-build-details {
    max-height: 22vh;
    overflow: auto;
    border: 2px solid var(--ink);
    border-radius: 12px;
    background: #fff9e9;
    padding: 8px 10px;
    color: var(--ink);
    font-size: 12px;
    line-height: 1.35;
    p {
      margin: 4px 0 0;
      overflow-wrap: anywhere;
    }
  }
  .bt-build-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    margin-top: 5px;
  }
  .bt-build-stats span {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0 4px;
    min-width: 0;
  }
  .bt-build-stats small {
    grid-column: 1 / -1;
    font-size: 10px;
    opacity: 0.78;
  }
  .bt-pop-head {
    display: flex;
    gap: 8px;
    align-items: center;
    b {
      flex: 1;
      min-width: 0;
      font-size: 20px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  .bt-pop-x {
    width: 34px;
    height: 34px;
    font: inherit;
    font-size: 20px;
    font-weight: 900;
    line-height: 1;
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 50%;
    background: var(--paper);
    cursor: pointer;
  }
  .bt-pop-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
  }
  .bt-pop-side {
    display: grid;
    justify-items: center;
  }
  .bt-pop-foot {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    .bt-btn {
      margin-left: auto;
      font-size: 17px;
      padding: 8px 22px;
    }
  }
  .bt-deck {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .bt-mv {
    position: relative;
    text-align: left;
    font: inherit;
    color: inherit;
    border: 3px solid var(--ink);
    border-radius: 14px;
    background: var(--paper);
    box-shadow: 0 4px 0 var(--ink);
    padding: 7px 9px 8px 15px;
    min-width: 0;
    min-height: 44px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    transition:
      transform 0.15s cubic-bezier(0.3, 1.6, 0.4, 1),
      box-shadow 0.15s;
    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 8px;
      border-radius: 10px 0 0 10px;
      background: var(--tc);
    }
    .bt-mv-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .bt-mv-name {
      font-size: 15px;
      font-weight: 900;
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bt-mv-type {
      flex: none;
      padding: 0 7px;
      border-radius: 999px;
      background: var(--tc);
      color: #fff;
      font-size: 10px;
      font-weight: 800;
      line-height: 16px;
    }
    .bt-mv-temp {
      flex: none;
      padding: 0 6px;
      border-radius: 999px;
      background: #ffd24a;
      border: 1.5px solid var(--ink);
      color: var(--ink);
      font-size: 9px;
      font-weight: 900;
      line-height: 14px;
    }
    .bt-mv-stats {
      display: flex;
      gap: 8px;
      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
    }
    .bt-mv-note {
      width: fit-content;
      max-width: 100%;
      padding: 0 7px;
      border-radius: 8px;
      font-size: 10px;
      font-weight: 800;
      line-height: 16px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    &[aria-pressed='true'] {
      background: #fff6c9;
      transform: translateY(-3px);
      box-shadow:
        0 7px 0 var(--ink),
        0 0 0 3px var(--gold);
    }
    &[data-off='true'] {
      opacity: 0.55;
      background: #efeaf6;
      cursor: not-allowed;
    }
    &:hover:not([data-off='true']) {
      transform: translateY(-2px);
    }
  }
  .bt-pads {
    display: grid;
    grid-template-columns: repeat(3, 42px);
    grid-template-rows: repeat(3, 42px);
    gap: 4px;
    align-content: center;
  }
  .bt-pad {
    width: 42px;
    height: 42px;
    padding: 0;
    font: inherit;
    font-size: 18px;
    font-weight: 900;
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 12px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    cursor: pointer;
    display: grid;
    place-items: center;
    line-height: 1;
    &[aria-pressed='true'] {
      background: var(--gold);
      transform: translateY(2px);
      box-shadow: 0 1px 0 var(--ink);
    }
    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
  }
  .bt-dialog {
    border: 4px solid var(--ink);
    border-radius: 22px;
    background: var(--paper);
    box-shadow: 0 6px 0 var(--ink);
    padding: 10px 18px;
    display: flex;
    gap: 14px;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    min-height: 84px;
  }
  .bt-lines {
    flex: 1 1 260px;
    min-width: 0;
    h2 {
      margin: 0;
      font-size: clamp(20px, 3.4vw, 32px);
      line-height: 1.15;
    }
    p {
      margin: 6px 0 0;
      font-size: 13px;
      font-weight: 700;
      opacity: 0.7;
    }
  }
  .bt-chips-line {
    display: flex;
    gap: 6px;
    margin-top: 10px;
    flex-wrap: wrap;
  }
  .bt-replace {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    margin-top: 10px;
    width: 100%;
  }
  .bt-result {
    position: absolute;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: max(16px, env(safe-area-inset-top)) 16px
      max(16px, env(safe-area-inset-bottom));
    background: rgba(59, 42, 82, 0.55);
    backdrop-filter: blur(2px);
  }
  .bt-result-card {
    width: min(460px, 100%);
    max-height: 100%;
    overflow-y: auto;
    border: 4px solid var(--ink);
    border-radius: 28px;
    background: var(--paper);
    box-shadow: 0 8px 0 var(--ink);
    padding: 22px 24px;
    text-align: center;
    animation: bt-pop 0.5s cubic-bezier(0.3, 1.6, 0.4, 1);
    h2 {
      margin: 0;
      font-size: clamp(34px, 9vw, 60px);
      color: var(--gold);
      -webkit-text-stroke: 7px var(--ink);
      paint-order: stroke fill;
      text-shadow: 0 6px 0 var(--ink);
      transform: rotate(-3deg);
    }
    &[data-lose='true'] h2 {
      color: #9aa8c9;
    }
  }
  .bt-result-message {
    margin: 10px 0 20px;
    font-weight: 800;
  }
  /* ───────── the loot of a win: badge, titles, items best first, amber shards ───────── */
  .bt-loot {
    margin: 0 0 18px;
    text-align: left;
    h3 {
      margin: 12px 0 8px;
      font-size: 15px;
      font-weight: 900;
    }
  }
  .bt-loot-note {
    margin: 0 0 18px;
    font-weight: 700;
    opacity: 0.75;
    .bt-link {
      min-height: 32px;
      padding: 4px 10px;
      border: 0;
      border-radius: 999px;
      background: var(--ink, #3b2a52);
      color: #fff;
      font: inherit;
      font-weight: 900;
      cursor: pointer;
    }
  }
  .bt-loot-badge,
  .bt-loot-title {
    display: grid;
    gap: 2px;
    margin: 0 0 8px;
    padding: 10px 12px;
    border: 3px solid var(--ink);
    border-radius: 14px;
    background: #fff3c4;
    box-shadow: 0 3px 0 var(--ink);
    b {
      font-weight: 900;
    }
    span {
      font-size: 12px;
      font-weight: 700;
      opacity: 0.7;
    }
  }
  .bt-loot-title {
    background: #e9ddff;
  }
  .bt-loot-items {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr));
    gap: 6px;
    max-height: 240px;
    overflow-y: auto;
    margin: 0;
    padding: 2px;
    list-style: none;
    scrollbar-width: none;

    li {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      padding: 4px 8px 4px 4px;
      border: 2px solid var(--ink);
      border-left: 6px solid var(--tc, #cfd8dc);
      border-radius: 10px;
      background: #fff;
      font-size: 13px;
      font-weight: 800;
    }
    img {
      flex: none;
      image-rendering: pixelated;
    }
    span {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    b {
      flex: none;
      font-weight: 900;
    }
  }
  .bt-loot-shard {
    --tc: #ffb02e;
    background: #fff4dc !important;
    i {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      font-style: normal;
      font-size: 20px;
      color: #e08a00;
    }
  }
  .bt-result-card .bt-btn-row {
    display: flex;
    gap: 12px;
    justify-content: center;
    flex-wrap: wrap;
  }
  .bt-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
    gap: 10px;
    margin: 18px 0 12px;
  }
  .bt-stat {
    border: 3px solid var(--ink);
    border-radius: 16px;
    padding: 10px;
    box-shadow: 0 4px 0 var(--ink);
    b {
      display: block;
      font-size: 30px;
      font-weight: 900;
    }
    span {
      font-size: 12px;
      font-weight: 700;
      opacity: 0.7;
    }
  }
  .bt-veil {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: grid;
    place-items: center;
    background: linear-gradient(#7fd0ff, #ffeaf4);
    text-align: center;
    padding: 20px;
  }
  .bt-ball {
    width: 60px;
    height: 60px;
    margin: 0 auto 14px;
    border-radius: 50%;
    border: 4px solid var(--ink);
    background: linear-gradient(#ff5a6e 50%, #fff 50%);
    animation: bt-spin 0.9s cubic-bezier(0.5, 0, 0.5, 1) infinite;
  }
  .bt-gate {
    max-width: 520px;
    margin: 40px auto;
    padding: 22px;
    border-radius: 24px;
    text-align: center;
    h2 {
      margin: 0 0 8px;
      font-size: 26px;
    }
    p {
      margin: 0 0 16px;
      font-weight: 700;
      line-height: 1.5;
    }
    .bt-gate-row {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    a {
      text-decoration: none;
      display: inline-flex;
      align-items: center;
    }
  }

  @keyframes bt-lunge {
    40% {
      transform: rotate(-4deg) translateX(var(--lunge, 22px)) scale(1.1);
    }
  }
  @keyframes bt-hit {
    10% {
      transform: rotate(4deg) translateX(-12px) scale(1.04);
      filter: brightness(1.8);
    }
    30% {
      transform: rotate(-3deg) translateX(10px);
    }
    55% {
      transform: rotate(3deg) translateX(-6px);
    }
  }
  @keyframes bt-flash {
    0% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  @keyframes bt-dodge {
    35% {
      transform: rotate(-4deg) translateY(-14px) skewX(-8deg);
    }
  }
  @keyframes bt-pulse {
    50% {
      box-shadow:
        inset 0 -10px 0 #ffd24a,
        0 0 0 7px rgba(255, 210, 74, 0.6);
    }
  }
  @keyframes bt-rise {
    0% {
      opacity: 0;
      transform: translate(-50%, -20%) rotate(-7deg) scale(0.4);
    }
    18% {
      opacity: 1;
      transform: translate(-50%, -60%) rotate(-7deg) scale(1.15);
    }
    70% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -150%) rotate(-7deg) scale(1);
    }
  }
  @keyframes bt-pop {
    from {
      opacity: 0;
      transform: scale(0.6);
    }
  }
  @keyframes bt-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes bt-bob {
    50% {
      transform: translateY(-3px) rotate(4deg);
    }
  }
  @keyframes bt-fade {
    from {
      opacity: 0;
    }
  }
  @keyframes bt-sheet {
    from {
      opacity: 0;
      transform: translate(-50%, 30px);
    }
  }
  @keyframes bt-sway {
    50% {
      translate: 0 -1px;
    }
  }
  @keyframes bt-drift {
    to {
      background-position:
        120px 0,
        0 0;
    }
  }
  @keyframes bt-glow {
    50% {
      filter: brightness(1.18) saturate(1.15);
    }
  }
  @keyframes bt-rise-amb {
    0% {
      opacity: 0;
      transform: translateY(0) scale(0.6);
    }
    15% {
      opacity: 0.9;
    }
    100% {
      opacity: 0;
      transform: translateY(-190px) translateX(10px) scale(1.2);
    }
  }
  @keyframes bt-dust {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    20% {
      opacity: 0.7;
    }
    100% {
      opacity: 0;
      transform: translate(80px, -30px) rotate(90deg);
    }
  }
  @keyframes bt-leaf {
    0% {
      opacity: 0;
      transform: translate(0, 0) rotate(0);
    }
    20% {
      opacity: 0.9;
    }
    100% {
      opacity: 0;
      transform: translate(70px, -120px) rotate(300deg);
    }
  }
  @keyframes bt-snowfall {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    15% {
      opacity: 0.95;
    }
    100% {
      opacity: 0;
      transform: translate(-20px, 190px);
    }
  }
  @keyframes bt-spark {
    to {
      stroke-dashoffset: -106;
    }
  }

  /* ───────── narrow screens ───────── */
  @media (max-width: 899px) {
    .bt-hud {
      grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr);
      gap: 3px;
    }
    height: 100%;
    min-height: 0;
    padding: 6px 8px 10px;
    gap: 10px;
    grid-template-rows: auto auto auto minmax(0, 1fr) auto;
    .bt-hud {
      grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr);
      gap: 3px;
    }
    .bt-split {
      min-height: 60px;
    }
    .bt-hud {
      grid-template-columns: minmax(0, 1fr) 10px minmax(0, 1fr);
      gap: 3px;
    }
    .bt-hud-team {
      padding: 14px 2px 16px;
    }
    .bt-squad {
      gap: 7px;
    }
    .bt-speed {
      font-size: 9px;
      line-height: 13px;
      padding: 0 4px;
      top: -8px;
    }
    .bt-pop {
      bottom: 0;
      width: 100vw;
      max-height: 100dvh;
      border-radius: 22px 22px 0 0;
      border-bottom: 0;
      padding-bottom: calc(14px + env(safe-area-inset-bottom));
    }
    .bt-pop-body {
      grid-template-columns: 1fr;
    }
    .bt-pads {
      grid-template-columns: repeat(3, 38px);
      grid-template-rows: repeat(3, 38px);
    }
    .bt-pad {
      width: 38px;
      height: 38px;
    }
    .bt-field {
      padding: 8px 6px 6px;
      grid-template-rows: repeat(3, clamp(34px, 6.4vh, 48px));
      padding-top: 22px;
    }
    .bt-tug-bar {
      height: 24px;
    }
    .bt-tug-mid {
      display: none;
    }
  }
  @media (max-width: 380px) {
    .bt-mv .bt-mv-name {
      font-size: 13px;
    }
  }

  /* ───────── round 3 overrides ───────── */
  min-height: 0;
  height: 100%;
  .bt-hud {
    grid-template-columns: minmax(0, 1fr) 30px minmax(0, 1fr);
  }
  .bt-split {
    position: relative;
    align-self: stretch;
    min-height: 90px;
    border-radius: 15px;
    overflow: hidden;
    border: 3px solid var(--ink);
    background: linear-gradient(90deg, var(--red) 0 50%, var(--blue) 50% 100%);
    box-shadow: 0 4px 0 var(--ink);
    filter: none;
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .bt-seam {
      stroke: #fff;
      stroke-width: 3px;
      vector-effect: non-scaling-stroke;
      filter: drop-shadow(0 0 4px #fff);
      animation: bt-seam 1.2s ease-in-out infinite;
    }
    path {
      fill: none;
      stroke-width: 2.6px;
      stroke-linecap: round;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }
    .bt-chev-r {
      stroke: #fff;
      animation: bt-march-r 1.2s ease-in-out infinite;
    }
    .bt-chev-b {
      stroke: #fff;
      animation: bt-march-b 1.2s ease-in-out infinite;
    }
  }
  .bt-tug-red {
    b {
      display: none;
    }
  }
  .bt-tug-blue {
    display: none;
  }
  .bt-field-wrap {
    position: relative;
  }
  .bt-stickers {
    position: absolute;
    z-index: 12;
    top: 6px;
    left: 10px;
    min-height: 0;
    gap: 8px;
    padding: 0;
  }
  .bt-orb {
    --size: 44px;
    position: relative;
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    border: 3px solid var(--ink);
    background: conic-gradient(var(--gold) var(--ring), #e8e2f3 0);
    box-shadow: 0 4px 0 var(--ink);
    animation: bt-pop 0.45s cubic-bezier(0.3, 1.6, 0.4, 1);
    &::before {
      content: '';
      position: absolute;
      inset: 4px;
      border-radius: 50%;
      border: 2.5px solid var(--ink);
      background: #fff;
    }
    i {
      position: relative;
      font-style: normal;
      font-size: 20px;
      line-height: 1;
      animation: bt-bob 2.4s ease-in-out infinite;
    }
    &[data-kind='weather'][data-w='rain']::before {
      background: #cfeaff;
    }
    &[data-kind='weather'][data-w='sun']::before {
      background: #fff0b8;
    }
    &[data-kind='weather'][data-w='sand']::before {
      background: #f6e2b4;
    }
    &[data-kind='weather'][data-w='snow']::before {
      background: #eef6ff;
    }
    &[data-kind='terrain']::before {
      background: #dcffe6;
    }
    &[data-kind='arena'] i {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 2.5px solid var(--ink);
      background: var(--surf-c, #b8e07e);
    }
    &[data-kind='arena'][data-s='water'] {
      --surf-c: #5fb6ec;
    }
    &[data-kind='arena'][data-s='lava'] {
      --surf-c: #ff7a3a;
    }
    &[data-kind='arena'][data-s='rock'] {
      --surf-c: #8f86a6;
    }
    &[data-kind='arena'][data-s='sand'] {
      --surf-c: #f1d58f;
    }
    &[data-kind='arena'][data-s='snow'] {
      --surf-c: #e6f2ff;
    }
    &[data-kind='arena'][data-s='stone'] {
      --surf-c: #c9cfe3;
    }
    &[data-kind='arena'][data-s='floor'] {
      --surf-c: #f6dc96;
    }
  }
  .bt-move {
    display: grid;
    justify-items: center;
    gap: 6px;
    h3 {
      margin: 0;
      font-size: 14px;
    }
  }
  .bt-tags {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    width: 100%;
  }
  .bt-tag {
    font: inherit;
    font-size: 14px;
    font-weight: 900;
    min-height: 44px;
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    cursor: pointer;
    &[aria-pressed='true'] {
      background: var(--gold);
      transform: translateY(2px);
      box-shadow: 0 1px 0 var(--ink);
    }
    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
      box-shadow: none;
    }
  }
  .bt-mv[data-off='true'] {
    opacity: 0.4;
    filter: grayscale(1);
    box-shadow: none;
    pointer-events: none;
  }
  .bt-pop {
    gap: 24px;
  }
  .bt-pop-foot {
    justify-content: center;
    position: sticky;
    bottom: 0;
    .bt-btn {
      margin: 0 auto;
    }
  }
  .bt-toast {
    position: fixed;
    z-index: 36;
    left: 50%;
    bottom: 18px;
    transform: translateX(-50%);
    display: flex;
    gap: 12px;
    align-items: center;
    max-width: calc(100vw - 20px);
    padding: 10px 16px;
    font-size: 17px;
    font-weight: 900;
    border: 3px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 5px 0 var(--ink);
    animation: bt-sheet 0.25s ease-out;
    .bt-btn {
      min-height: 36px;
      padding: 4px 14px;
    }
  }
  @keyframes bt-seam {
    50% {
      opacity: 0.45;
    }
  }
  @keyframes bt-march-r {
    0%,
    100% {
      transform: translateX(-3px);
      opacity: 0.4;
    }
    50% {
      transform: translateX(1px);
      opacity: 1;
    }
  }
  @keyframes bt-march-b {
    0%,
    100% {
      transform: translateX(3px);
      opacity: 0.4;
    }
    50% {
      transform: translateX(-1px);
      opacity: 1;
    }
  }
  @media (max-width: 899px) {
    .bt-hud {
      grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr);
    }
    .bt-split {
      min-height: 60px;
      border-width: 2.5px;
    }
    .bt-field {
      padding: 26px 6px 6px;
      gap: 2px;
    }
    .bt-orb {
      --size: 30px;
    }
    .bt-stickers {
      top: 4px;
      left: 6px;
    }
    .bt-tags {
      gap: 6px;
    }
    .bt-tag {
      font-size: 13px;
    }
  }

  /* ───────── round 4: 3×3 boards, blade split, stacked on phones ───────── */
  .bt-top {
    grid-template-columns: auto minmax(0, 1fr);
  }
  .bt-hud {
    grid-template-columns: minmax(0, 1fr) 46px minmax(0, 1fr);
    gap: 4px;
  }
  .bt-split {
    position: relative;
    align-self: stretch;
    min-height: 90px;
    overflow: visible;
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    .bt-blade {
      position: absolute;
      left: 50%;
      top: -6px;
      bottom: -6px;
      width: 26px;
      margin-left: -13px;
      background: linear-gradient(
        90deg,
        var(--red) 0 46%,
        #fff 46% 54%,
        var(--blue) 54% 100%
      );
      clip-path: polygon(
        50% 0,
        100% 9%,
        62% 30%,
        100% 52%,
        58% 74%,
        100% 92%,
        50% 100%,
        0 92%,
        42% 74%,
        0 52%,
        38% 30%,
        0 9%
      );
      filter: drop-shadow(0 0 0 var(--ink)) drop-shadow(2px 0 0 var(--ink))
        drop-shadow(-2px 0 0 var(--ink)) drop-shadow(0 3px 0 var(--ink));
      animation: bt-blade 1.6s ease-in-out infinite;
    }
    i {
      position: absolute;
      left: 50%;
      top: calc(8% + var(--i) * 15%);
      width: 7px;
      height: 7px;
      margin-left: -3px;
      border: 2px solid var(--ink);
      background: #fff;
      transform: rotate(45deg);
      opacity: 0;
      animation: bt-sparkle 1.8s ease-out infinite;
      animation-delay: calc(var(--i) * -0.3s);
    }
    i:nth-of-type(odd) {
      --dx: -26px;
      background: #ffb3bb;
    }
    i:nth-of-type(even) {
      --dx: 26px;
      background: #b3d0ff;
    }
  }
  .bt-field {
    --cell: clamp(46px, calc((100dvh - 520px) / 3), 150px);
    width: 100%;
    justify-content: stretch;
    gap: 6px;
    padding: 30px 12px 12px;
  }
  .bt-cell[data-gap] {
    margin: 0;
    width: 100%;
  }
  .bt-net {
    left: 50%;
    top: 50%;
    width: clamp(40px, 5vw, 56px);
    margin: calc(clamp(40px, 5vw, 56px) / -2 + 12px) 0 0
      calc(clamp(40px, 5vw, 56px) / -2);
  }
  .bt-mon {
    height: min(135cqh, 190cqw);
    bottom: 2px;
  }
  @keyframes bt-blade {
    50% {
      transform: scaleX(1.18) skewY(2deg);
      filter: drop-shadow(0 0 6px #fff) drop-shadow(2px 0 0 var(--ink))
        drop-shadow(-2px 0 0 var(--ink)) drop-shadow(0 3px 0 var(--ink));
    }
  }
  @keyframes bt-sparkle {
    0% {
      opacity: 0;
      transform: translateX(0) rotate(45deg) scale(0.5);
    }
    25% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translateX(var(--dx)) rotate(225deg) scale(1);
    }
  }
  @media (max-width: 480px) {
    .bt-field {
      --cell: clamp(
        40px,
        min(calc((100dvw - 68px) / 3), calc((100dvh - 268px) / 7)),
        120px
      );
      grid-template-rows:
        auto repeat(3, var(--cell)) 24px repeat(3, var(--cell))
        auto;
      grid-template-columns: repeat(3, var(--cell)) 24px repeat(3, var(--cell));
      grid-template-rows: repeat(7, var(--cell));
      gap: 4px 6px;
      padding: 18px 10px 10px;
    }
    .bt-cell {
      grid-column: var(--mc);
      grid-row: var(--phone-row);
      width: var(--cell);
      height: var(--cell);
      aspect-ratio: 1;
    }
    .bt-net {
      grid-row: 5;
      align-self: center;
      justify-self: center;
      top: auto;
      left: auto;
      margin: 0;
    }
    .bt-cell[data-occ='true'] {
      z-index: var(--zm, 10);
    }
    .bt-net {
      top: 50%;
      width: 40px;
      margin: -20px 0 0 -20px;
    }
    .bt-net::before,
    .bt-net::after {
      content: none;
    }
    .bt-hud {
      grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr);
    }
    .bt-split {
      min-height: 60px;
      .bt-blade {
        width: 14px;
        margin-left: -7px;
      }
      i {
        display: none;
      }
    }
    .bt-mon {
      height: min(135cqh, 190cqw);
    }
  }

  /* ───────── round 5: straight divider, KO fade ───────── */
  .bt-hud {
    grid-template-columns: minmax(0, 1fr) 4px minmax(0, 1fr);
    gap: 10px;
  }
  .bt-split {
    min-height: 0;
    width: 4px;
    justify-self: center;
    border-radius: 4px;
    background: var(--ink);
    box-shadow: none;
    border: 0;
    &::before,
    &::after {
      content: none;
    }
  }
  .bt-mon[data-down='true'] {
    opacity: 1;
    filter: none;
    animation: bt-ko 0.9s ease-in forwards;
  }
  .bt-card[data-anim='faint'],
  .bt-card[data-down='true'] {
    transform: none;
    filter: grayscale(1);
    opacity: 0.55;
  }
  @keyframes bt-ko {
    0% {
      filter: grayscale(0);
      opacity: 1;
    }
    45% {
      filter: grayscale(1) brightness(1.1);
      opacity: 1;
    }
    100% {
      filter: grayscale(1);
      opacity: 0;
    }
  }
  @media (max-width: 480px) {
    .bt-hud {
      grid-template-columns: minmax(0, 1fr) 3px minmax(0, 1fr);
      gap: 6px;
    }
    .bt-split {
      width: 3px;
    }
  }

  /* ───────── round 6: lock the target inside the order popup ───────── */
  .bt-aim {
    display: grid;
    justify-items: center;
    gap: 6px;
    h3 {
      margin: 0;
      font-size: 14px;
    }
    &[data-off='true'] {
      opacity: 0.45;
    }
  }
  .bt-aim-list {
    display: flex;
    gap: 10px;
    justify-content: center;
    flex-wrap: wrap;
  }
  .bt-aim-card {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 3px;
    width: 96px;
    padding: 6px 6px 7px;
    font: inherit;
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 16px;
    background: linear-gradient(#b9d9ff, #d9c6ff);
    box-shadow: 0 4px 0 var(--ink);
    cursor: pointer;
    transition: transform 0.15s cubic-bezier(0.3, 1.6, 0.4, 1);
    b {
      max-width: 100%;
      font-size: 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bt-aim-lock {
      position: absolute;
      top: -11px;
      right: -10px;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      color: #ed3f79;
      background: #fff;
      border: 2px solid var(--ink);
      border-radius: 50%;
      box-shadow: 0 2px 0 var(--ink);
      svg {
        width: 19px;
        height: 19px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
      }
    }
    &[aria-pressed='true'] {
      background: linear-gradient(#ffe7a3, #ffc2d4);
      transform: translateY(-3px);
      box-shadow:
        0 7px 0 var(--ink),
        0 0 0 3px var(--red);
    }
    &:disabled {
      cursor: not-allowed;
      filter: grayscale(1);
    }
  }
  .bt-deckwrap {
    display: grid;
    gap: 10px;
    transition: opacity 0.2s;
  }
  .bt-deckwrap[data-off='true'] {
    opacity: 0.4;
  }
  .bt-bench {
    display: grid;
    justify-items: center;
    gap: 6px;
    h3 {
      margin: 0;
      font-size: 14px;
      small {
        font-weight: 800;
        opacity: 0.65;
      }
    }
  }
  .bt-bench-card .bt-aim-lock {
    font-style: normal;
    font-weight: 900;
    font-size: 16px;
    color: #2f6dff;
  }
  .bt-aim-pic {
    position: relative;
    width: 56px;
    height: 56px;
    .bt-fit-img,
    .bt-fit-fb {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
  .bt-aim-hp {
    width: 100%;
    height: 7px;
    border: 2px solid var(--ink);
    border-radius: 5px;
    background: #fff;
    overflow: hidden;
    i {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, #3fd17a, #8be36b);
    }
  }

  .bt-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  /* ───────── move banner: slides in from the side of whoever attacks ───────── */
  .bt-banner-move {
    position: absolute;
    z-index: 9;
    top: 0;
    left: -4px;
    right: -4px;
    bottom: 0;
    display: flex;
    align-items: center;
    pointer-events: none;
    isolation: isolate;
    overflow: visible;
    filter: drop-shadow(0 6px 0 var(--ink));
    animation: bt-banner-in-l 1.1s cubic-bezier(0.18, 0.9, 0.22, 1) both;
    &::before {
      content: '';
      position: absolute;
      inset: 4px 0;
      z-index: -3;
      clip-path: polygon(0 0, 100% 0, calc(100% - 26px) 100%, 0 100%);
      background: linear-gradient(
        100deg,
        #ff3b52 0%,
        #ff7a8a 45%,
        #ff3b52 100%
      );
      border-block: 4px solid var(--ink);
    }
    &::after {
      content: '';
      position: absolute;
      inset: 4px 0;
      z-index: -2;
      clip-path: polygon(0 0, 100% 0, calc(100% - 26px) 100%, 0 100%);
      background: repeating-linear-gradient(
        115deg,
        rgba(255, 255, 255, 0.28) 0 12px,
        transparent 12px 30px
      );
      animation: bt-banner-slide 0.55s linear infinite;
    }
    &[data-side='1'] {
      flex-direction: row-reverse;
      animation-name: bt-banner-in-r;
      &::before {
        clip-path: polygon(26px 0, 100% 0, 100% 100%, 0 100%);
        background: linear-gradient(
          260deg,
          #2f6dff 0%,
          #7ac8ff 45%,
          #2f6dff 100%
        );
      }
      &::after {
        clip-path: polygon(26px 0, 100% 0, 100% 100%, 0 100%);
        animation-direction: reverse;
      }
      .bt-banner-text {
        text-align: right;
        align-items: flex-end;
        padding: 0 6px 0 16px;
      }
    }
    .bt-bm-streaks {
      position: absolute;
      inset: 4px 0;
      z-index: -1;
      background: repeating-linear-gradient(
        0deg,
        transparent 0 7px,
        rgba(255, 255, 255, 0.55) 7px 8px,
        transparent 8px 19px
      );
      mask-image: linear-gradient(
        90deg,
        transparent,
        #000 30%,
        #000 70%,
        transparent
      );
      animation: bt-banner-streak 0.28s linear infinite;
    }
    .bt-bm-burst {
      position: absolute;
      left: 6px;
      top: 50%;
      width: clamp(86px, 16vh, 130px);
      aspect-ratio: 1;
      margin-top: calc(clamp(86px, 16vh, 130px) / -2);
      z-index: -1;
      background: conic-gradient(
        from 0deg,
        var(--mc) 0 8%,
        transparent 8% 16%,
        var(--mc) 16% 24%,
        transparent 24% 32%,
        var(--mc) 32% 40%,
        transparent 40% 48%,
        var(--mc) 48% 56%,
        transparent 56% 64%,
        var(--mc) 64% 72%,
        transparent 72% 80%,
        var(--mc) 80% 88%,
        transparent 88%
      );
      mask-image: radial-gradient(circle, #000 28%, transparent 70%);
      opacity: 0.85;
      animation: bt-banner-spin 1.4s linear infinite;
    }
    &[data-side='1'] .bt-bm-burst {
      left: auto;
      right: 6px;
    }
    .bt-banner-pic {
      position: relative;
      flex: none;
      width: clamp(78px, 15vh, 118px);
      height: 100%;
      margin: 0 4px 0 8px;
      animation: bt-banner-pop 0.5s cubic-bezier(0.3, 1.8, 0.4, 1) 0.1s both;
      .bt-fit-img {
        position: absolute;
        inset: -34% -6% -4%;
        width: 112%;
        height: 138%;
        object-fit: contain;
        filter: drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff)
          drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff)
          drop-shadow(0 6px 0 rgba(59, 42, 82, 0.6));
      }
    }
    &[data-side='1'] .bt-banner-pic {
      margin: 0 8px 0 4px;
    }
    .bt-banner-text {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      padding: 0 16px 0 6px;
      color: #fff;
      b {
        max-width: 100%;
        font-size: calc(clamp(22px, 7vw, 40px) * var(--len, 1));
        font-style: italic;
        font-weight: 900;
        letter-spacing: -0.02em;
        line-height: 1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        -webkit-text-stroke: 5px var(--ink);
        paint-order: stroke fill;
        text-shadow:
          0 4px 0 var(--ink),
          0 0 18px var(--mc);
        animation: bt-banner-name 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) 0.18s
          both;
      }
      small {
        padding: 1px 9px;
        font-size: clamp(10px, 2.8vw, 12px);
        font-weight: 900;
        letter-spacing: 0.04em;
        color: var(--ink);
        text-shadow: none;
        background: #fff;
        border: 2px solid var(--ink);
        border-radius: 999px;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .bt-bm-type {
      position: absolute;
      right: 14px;
      bottom: 9px;
      width: 14px;
      height: 14px;
      border: 3px solid var(--ink);
      border-radius: 50%;
      background: var(--mc);
      box-shadow: 0 0 10px var(--mc);
    }
    &[data-side='1'] .bt-bm-type {
      right: auto;
      left: 14px;
    }
  }
  .bt-attack-flash {
    position: fixed;
    inset: 0;
    z-index: 7;
    pointer-events: none;
    background: radial-gradient(
      circle at 50% 55%,
      #fff,
      rgba(255, 255, 255, 0.35) 60%,
      transparent
    );
    opacity: 0;
    mix-blend-mode: screen;
  }
  @keyframes bt-banner-in-l {
    0% {
      transform: translateX(-108%) skewX(-12deg);
    }
    14% {
      transform: translateX(0) skewX(0);
    }
    20% {
      transform: translateX(1.5%);
    }
    26% {
      transform: translateX(0);
    }
    84% {
      transform: translateX(0);
      opacity: 1;
    }
    100% {
      transform: translateX(10%);
      opacity: 0;
    }
  }
  @keyframes bt-banner-in-r {
    0% {
      transform: translateX(108%) skewX(12deg);
    }
    14% {
      transform: translateX(0) skewX(0);
    }
    20% {
      transform: translateX(-1.5%);
    }
    26% {
      transform: translateX(0);
    }
    84% {
      transform: translateX(0);
      opacity: 1;
    }
    100% {
      transform: translateX(-10%);
      opacity: 0;
    }
  }
  @keyframes bt-banner-slide {
    to {
      background-position: 60px 0;
    }
  }
  @keyframes bt-banner-streak {
    to {
      background-position: 0 19px;
    }
  }
  @keyframes bt-banner-spin {
    to {
      rotate: 360deg;
    }
  }
  @keyframes bt-banner-pop {
    from {
      transform: scale(0.2) translateY(30%);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }
  @keyframes bt-banner-name {
    from {
      transform: scale(2.2) rotate(-4deg);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }

  /* ───────── condition icons: no words, so they never wrap ───────── */
  .bt-icons {
    position: absolute;
    z-index: 3;
    bottom: -11px;
    left: 50%;
    top: auto;
    transform: translateX(-50%);
    max-width: calc(100% - 12px);
    display: flex;
    flex-wrap: nowrap;
    gap: 3px;
    padding: 2px 4px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 2px 0 var(--ink);
    pointer-events: none;
  }
  .bt-ic {
    position: relative;
    flex: none;
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--paper);
    font-size: 12px;
    line-height: 1;
    &[data-kind='buff'] {
      background: #d7f8d9;
    }
    &[data-kind='debuff'] {
      background: #dfe6ff;
    }
    &[data-kind='status'] {
      background: #ffe0e0;
    }
    sub {
      position: absolute;
      right: -4px;
      top: -4px;
      min-width: 12px;
      padding: 0 2px;
      font-size: 9px;
      font-weight: 900;
      line-height: 12px;
      text-align: center;
      color: #fff;
      background: var(--ink);
      border-radius: 6px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bt-banner-move {
      animation-duration: 0.4s;
    }
    .bt-banner-move::after,
    .bt-banner-move .bt-bm-burst,
    .bt-banner-move .bt-bm-streaks {
      animation: none;
    }
  }

  /* ───────── fill the arena: the field takes the whole stage below the squads ───────── */
  &&& {
    grid-template-rows: auto minmax(0, 1fr);
    padding-bottom: 6px;
  }
  .bt-field-wrap {
    position: relative;
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
  }
  .bt-fx-canvas,
  .bt-attack-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 2;
    pointer-events: none;
  }
  .bt-field {
    align-self: stretch;
    align-content: center;
    min-height: 0;
    overflow: hidden;
  }
  @media (min-width: 481px) {
    .bt-field {
      --cell: clamp(
        46px,
        min(calc((100dvh - 300px) / 3), calc((100vw - 170px) / 6)),
        150px
      );
    }
  }

  /* ───────── terrain identity: every surface has its own ground, motion and light ───────── */
  .bt-amb {
    z-index: 2;
  }
  .bt-amb b {
    position: absolute;
    inset: -20%;
    pointer-events: none;
  }

  /* grass: wind combing the meadow in gusts, blades along the bottom */
  .bt-field[data-surface='grass'] {
    background:
      radial-gradient(
        ellipse 60% 40% at 15% 100%,
        rgba(52, 140, 40, 0.5),
        transparent 70%
      ),
      radial-gradient(
        ellipse 50% 35% at 85% 100%,
        rgba(52, 140, 40, 0.5),
        transparent 70%
      ),
      repeating-linear-gradient(
        100deg,
        rgba(70, 140, 40, 0.2) 0 3px,
        transparent 3px 11px
      ),
      linear-gradient(#c9ec8a, #9ed15a);
  }
  .bt-amb[data-surface='grass'] b:nth-of-type(1) {
    background: linear-gradient(
      105deg,
      transparent 35%,
      rgba(255, 255, 255, 0.34) 48%,
      transparent 62%
    );
    animation: bt-gust 5.5s ease-in-out infinite;
  }
  .bt-amb[data-surface='grass'] b:nth-of-type(2) {
    inset: auto 0 0 0;
    height: 22%;
    background: repeating-linear-gradient(
      90deg,
      transparent 0 7px,
      #4aa83a 7px 9px,
      transparent 9px 14px
    );
    clip-path: polygon(
      0 100%,
      0 40%,
      3% 10%,
      6% 40%,
      9% 0,
      12% 40%,
      15% 15%,
      18% 40%,
      22% 5%,
      25% 40%,
      29% 12%,
      32% 40%,
      36% 0,
      39% 40%,
      43% 12%,
      46% 40%,
      50% 4%,
      54% 40%,
      58% 14%,
      61% 40%,
      65% 0,
      68% 40%,
      72% 14%,
      75% 40%,
      79% 4%,
      82% 40%,
      86% 12%,
      89% 40%,
      93% 2%,
      96% 40%,
      100% 10%,
      100% 100%
    );
    opacity: 0.55;
    transform-origin: 50% 100%;
    animation: bt-blades 2.6s ease-in-out infinite;
  }

  /* water: rolling swell, glinting caustics, tiles bobbing on the surface */
  .bt-field[data-surface='water'] {
    background:
      radial-gradient(
        ellipse 30% 22% at 20% 30%,
        rgba(255, 255, 255, 0.35),
        transparent 70%
      ),
      radial-gradient(
        ellipse 26% 18% at 75% 65%,
        rgba(255, 255, 255, 0.3),
        transparent 70%
      ),
      repeating-linear-gradient(
        176deg,
        rgba(255, 255, 255, 0.22) 0 3px,
        transparent 3px 26px
      ),
      linear-gradient(#aee8ff, #3f9fe0 70%, #2a7fc4);
    background-size:
      160px 90px,
      200px 110px,
      100% 100%,
      100% 100%;
    animation: bt-swell 6s linear infinite;
  }
  .bt-field[data-surface='water'] .bt-cell {
    background: rgba(214, 242, 255, 0.5);
    box-shadow:
      inset 0 -8px 0 rgba(63, 159, 224, 0.55),
      inset 0 2px 0 rgba(255, 255, 255, 0.7);
    animation: bt-bob-tile 3.2s ease-in-out infinite;
    animation-delay: calc(var(--n, 0) * -0.4s + var(--dr, 0) * -0.7s);
  }
  .bt-amb[data-surface='water'] b:nth-of-type(1) {
    background: repeating-radial-gradient(
      ellipse at 50% 120%,
      transparent 0 18px,
      rgba(255, 255, 255, 0.5) 18px 21px
    );
    animation: bt-crest 4.5s linear infinite;
  }
  .bt-amb[data-surface='water'] b:nth-of-type(2) {
    background: repeating-linear-gradient(
      8deg,
      transparent 0 24px,
      rgba(255, 255, 255, 0.28) 24px 27px,
      transparent 27px 52px
    );
    animation: bt-crest-r 7s linear infinite;
  }

  /* lava: black basalt over a molten river, glowing cracks, heat shimmer */
  .bt-field[data-surface='lava'] {
    background:
      repeating-linear-gradient(
        62deg,
        transparent 0 34px,
        rgba(255, 214, 90, 0.85) 34px 36px,
        transparent 36px 78px
      ),
      repeating-linear-gradient(
        -28deg,
        transparent 0 46px,
        rgba(255, 160, 40, 0.7) 46px 48px,
        transparent 48px 96px
      ),
      radial-gradient(ellipse 50% 40% at 30% 90%, #ffd24a, transparent 70%),
      radial-gradient(ellipse 50% 40% at 78% 80%, #ff8a2a, transparent 70%),
      linear-gradient(#ff7a2a, #b81d12);
    animation: bt-magma 3.2s ease-in-out infinite;
  }
  .bt-field[data-surface='lava'] .bt-cell {
    background: #4a2c2a;
    border-color: #1d1018;
    box-shadow:
      inset 0 -9px 0 #2a1618,
      inset 0 0 14px rgba(255, 120, 40, 0.55);
  }
  .bt-field[data-surface='lava'] .bt-cell[data-side='1'] {
    background: #3f2527;
  }
  .bt-amb[data-surface='lava'] b:nth-of-type(1) {
    background: linear-gradient(
      0deg,
      rgba(255, 120, 30, 0.55),
      transparent 55%
    );
    animation: bt-heat 2.4s ease-in-out infinite;
  }
  .bt-amb[data-surface='lava'] b:nth-of-type(2) {
    background: repeating-linear-gradient(
      0deg,
      transparent 0 16px,
      rgba(255, 220, 140, 0.18) 16px 20px
    );
    mask-image: linear-gradient(0deg, #000, transparent 80%);
    animation: bt-shimmer 1.8s linear infinite;
  }

  /* rock / hills: stacked strata and ridge lines, falling grit, mineral glints */
  .bt-field[data-surface='rock'] {
    background:
      linear-gradient(
        172deg,
        transparent 0 34%,
        rgba(46, 34, 72, 0.4) 34% 36%,
        transparent 36% 62%,
        rgba(46, 34, 72, 0.45) 62% 64%,
        transparent 64%
      ),
      linear-gradient(180deg, #b6abd0 0 34%, #9c90ba 34% 62%, #7f729f 62% 100%);
  }
  .bt-amb[data-surface='rock'] b:nth-of-type(1) {
    background:
      radial-gradient(
        circle at 25% 30%,
        rgba(255, 255, 255, 0.9) 0 2px,
        transparent 3px
      ),
      radial-gradient(
        circle at 70% 60%,
        rgba(190, 240, 255, 0.9) 0 2px,
        transparent 3px
      ),
      radial-gradient(
        circle at 48% 82%,
        rgba(255, 255, 255, 0.9) 0 1.5px,
        transparent 2.5px
      );
    background-size: 160px 120px;
    animation: bt-glint 2.8s ease-in-out infinite;
  }
  .bt-amb[data-surface='rock'] b:nth-of-type(2) {
    background: linear-gradient(0deg, rgba(40, 28, 70, 0.4), transparent 40%);
  }

  /* desert: dunes, a low wind carrying sand sideways, heat haze */
  .bt-field[data-surface='sand'] {
    background:
      radial-gradient(ellipse 70% 30% at 20% 100%, #e3b866, transparent 72%),
      radial-gradient(ellipse 60% 26% at 80% 96%, #dcae58, transparent 72%),
      repeating-linear-gradient(
        172deg,
        rgba(185, 138, 58, 0.22) 0 2px,
        transparent 2px 12px
      ),
      linear-gradient(#ffe7a4, #f0c978);
  }
  .bt-amb[data-surface='sand'] i {
    height: 2px;
    width: calc(var(--s) * 6);
    border-radius: 2px;
    background: rgba(168, 118, 48, 0.55);
    animation: bt-wind var(--t) linear var(--d) infinite;
    bottom: calc(var(--x) * 0.9);
    left: -12%;
  }
  .bt-amb[data-surface='sand'] b:nth-of-type(1) {
    background: repeating-linear-gradient(
      0deg,
      transparent 0 14px,
      rgba(255, 255, 255, 0.22) 14px 18px
    );
    mask-image: linear-gradient(0deg, #000, transparent 70%);
    animation: bt-shimmer 2.2s linear infinite;
  }
  .bt-amb[data-surface='sand'] b:nth-of-type(2) {
    background: linear-gradient(
      100deg,
      transparent 30%,
      rgba(214, 160, 70, 0.35) 50%,
      transparent 70%
    );
    animation: bt-gust 4.6s ease-in-out infinite;
  }

  /* snow: packed white ground, glittering ice, drifting flakes in two depths */
  .bt-field[data-surface='snow'] {
    background:
      radial-gradient(ellipse 60% 30% at 25% 100%, #fff, transparent 72%),
      radial-gradient(ellipse 60% 26% at 80% 98%, #fff, transparent 72%),
      linear-gradient(#e9f5ff, #bcd9f2);
  }
  .bt-field[data-surface='snow'] .bt-cell {
    background: #fbfeff;
    box-shadow:
      inset 0 -9px 0 #cfe3f5,
      inset 0 0 0 2px rgba(255, 255, 255, 0.9);
  }
  .bt-amb[data-surface='snow'] i {
    width: var(--s);
    height: var(--s);
    background: #fff;
    box-shadow: 0 0 5px rgba(180, 220, 255, 0.9);
    animation: bt-flake var(--t) linear var(--d) infinite;
    top: -10px;
    bottom: auto;
  }
  .bt-amb[data-surface='snow'] b:nth-of-type(1) {
    background:
      radial-gradient(circle at 20% 20%, #fff 0 1.5px, transparent 2.5px),
      radial-gradient(circle at 65% 55%, #cfeeff 0 2px, transparent 3px),
      radial-gradient(circle at 85% 85%, #fff 0 1.5px, transparent 2.5px);
    background-size: 140px 100px;
    animation: bt-glint 2.2s ease-in-out infinite;
  }

  /* stone / floor keep a quiet tile motif */
  .bt-amb[data-surface='stone'] b:nth-of-type(1),
  .bt-amb[data-surface='floor'] b:nth-of-type(1) {
    background: linear-gradient(
      120deg,
      transparent 40%,
      rgba(255, 255, 255, 0.28) 50%,
      transparent 60%
    );
    animation: bt-gust 6s ease-in-out infinite;
  }

  /* Weather layer covers the pitch, with companion texture on each playable tile. */
  .bt-weather {
    position: absolute;
    inset: 0;
    z-index: 5;
    border-radius: inherit;
    pointer-events: none;
    opacity: 0;
  }
  &[data-weather] .bt-weather {
    opacity: 1;
  }
  .bt-weather::before,
  .bt-weather::after,
  .bt-field::before,
  .bt-field::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 5;
    pointer-events: none;
    border-radius: 18px;
    opacity: 0;
    transition: opacity 0.6s ease;
  }
  &[data-weather='rain'] .bt-weather::before {
    opacity: 1;
    background:
      repeating-linear-gradient(
        104deg,
        transparent 0 14px,
        rgba(220, 240, 255, 0.5) 14px 15px,
        transparent 15.5px 30px
      ),
      linear-gradient(rgba(34, 66, 120, 0.18), rgba(34, 66, 120, 0.06));
    background-size:
      120px 140px,
      100% 100%;
    animation: bt-rain 0.55s linear infinite;
  }
  &[data-weather='rain'] .bt-weather::after {
    opacity: 1;
    background: repeating-linear-gradient(
      98deg,
      transparent 0 9px,
      rgba(255, 255, 255, 0.28) 9px 10px,
      transparent 10px 21px
    );
    background-size: 80px 90px;
    animation: bt-rain 0.4s linear infinite;
  }
  &[data-weather='sun'] .bt-weather::before {
    opacity: 1;
    background:
      conic-gradient(
        from 200deg at 100% 0%,
        transparent 0 4deg,
        rgba(255, 245, 190, 0.32) 6deg 9deg,
        transparent 11deg 18deg,
        rgba(255, 245, 190, 0.26) 20deg 23deg,
        transparent 25deg 34deg,
        rgba(255, 245, 190, 0.22) 36deg 39deg,
        transparent 41deg
      ),
      radial-gradient(
        circle at 100% 0%,
        rgba(255, 233, 130, 0.5),
        transparent 46%
      );
    mix-blend-mode: screen;
    animation: bt-sunpulse 4s ease-in-out infinite;
  }
  &[data-weather='sun'] .bt-weather::after {
    opacity: 1;
    background: linear-gradient(
      rgba(255, 190, 70, 0.14),
      rgba(255, 120, 40, 0.1)
    );
  }
  &[data-weather='sand'] .bt-weather::before {
    opacity: 1;
    background:
      repeating-linear-gradient(
        8deg,
        transparent 0 12px,
        rgba(214, 160, 70, 0.55) 12px 14px,
        transparent 14px 30px
      ),
      linear-gradient(90deg, rgba(196, 144, 60, 0.38), rgba(196, 144, 60, 0.2));
    background-size:
      220px 60px,
      100% 100%;
    animation: bt-sandstorm 0.9s linear infinite;
  }
  &[data-weather='sand'] .bt-weather::after {
    opacity: 1;
    background: radial-gradient(
      circle at 50% 50%,
      transparent 30%,
      rgba(160, 112, 44, 0.4)
    );
    animation: bt-sunpulse 3s ease-in-out infinite;
  }
  &[data-weather='snow'] .bt-weather::before {
    opacity: 1;
    background:
      radial-gradient(circle, #fff 0 2px, transparent 3px) 0 0 / 46px 52px,
      radial-gradient(
          circle,
          rgba(255, 255, 255, 0.9) 0 1.5px,
          transparent 2.5px
        )
        20px 26px / 31px 38px,
      linear-gradient(rgba(190, 220, 255, 0.28), rgba(190, 220, 255, 0.1));
    animation: bt-snowdrift 4s linear infinite;
  }
  &[data-weather='snow'] .bt-weather::after {
    opacity: 1;
    background: radial-gradient(
      circle at 50% 50%,
      transparent 40%,
      rgba(200, 228, 255, 0.5)
    );
  }

  /* terrains laid by moves */
  &[data-terrain='grassy'] .bt-field {
    box-shadow:
      0 5px 0 var(--ink),
      inset 0 0 0 4px rgba(88, 200, 80, 0.7),
      inset 0 0 40px rgba(88, 200, 80, 0.45);
  }
  &[data-terrain='electric'] .bt-field {
    box-shadow:
      0 5px 0 var(--ink),
      inset 0 0 0 4px rgba(255, 224, 70, 0.85),
      inset 0 0 40px rgba(255, 224, 70, 0.5);
    animation: bt-zap 1.1s steps(2) infinite;
  }
  &[data-terrain='misty'] .bt-field {
    box-shadow:
      0 5px 0 var(--ink),
      inset 0 0 0 4px rgba(255, 170, 220, 0.8),
      inset 0 0 50px rgba(255, 190, 235, 0.65);
  }
  &[data-terrain='psychic'] .bt-field {
    box-shadow:
      0 5px 0 var(--ink),
      inset 0 0 0 4px rgba(190, 110, 255, 0.85),
      inset 0 0 50px rgba(170, 90, 255, 0.55);
    animation: bt-glow 2.4s ease-in-out infinite;
  }

  @keyframes bt-gust {
    0% {
      transform: translateX(-70%);
      opacity: 0;
    }
    25% {
      opacity: 1;
    }
    75% {
      opacity: 1;
    }
    100% {
      transform: translateX(70%);
      opacity: 0;
    }
  }
  @keyframes bt-blades {
    50% {
      transform: skewX(5deg) scaleY(1.06);
    }
  }
  @keyframes bt-swell {
    to {
      background-position:
        160px 0,
        -200px 0,
        0 0,
        0 0;
    }
  }
  @keyframes bt-bob-tile {
    50% {
      transform: translateY(-3px) rotate(0.6deg);
    }
  }
  @keyframes bt-crest {
    from {
      transform: translateX(-4%);
    }
    to {
      transform: translateX(4%) scale(1.06);
    }
  }
  @keyframes bt-crest-r {
    to {
      transform: translateX(-52px);
    }
  }
  @keyframes bt-magma {
    50% {
      filter: brightness(1.22) saturate(1.2);
    }
  }
  @keyframes bt-heat {
    50% {
      opacity: 0.55;
      transform: translateY(-3%);
    }
  }
  @keyframes bt-shimmer {
    to {
      transform: translateY(-20px);
    }
  }
  @keyframes bt-glint {
    0%,
    100% {
      opacity: 0.15;
    }
    50% {
      opacity: 1;
    }
  }
  @keyframes bt-wind {
    0% {
      transform: translateX(0);
      opacity: 0;
    }
    12% {
      opacity: 1;
    }
    100% {
      transform: translateX(1100px);
      opacity: 0;
    }
  }
  @keyframes bt-flake {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    12% {
      opacity: 1;
    }
    50% {
      transform: translate(14px, 40%);
    }
    100% {
      opacity: 0;
      transform: translate(-10px, 110%);
    }
  }
  @keyframes bt-rain {
    to {
      background-position:
        -30px 140px,
        0 0;
    }
  }
  @keyframes bt-sunpulse {
    50% {
      opacity: 0.7;
    }
  }
  @keyframes bt-sandstorm {
    to {
      background-position:
        -220px 24px,
        0 0;
    }
  }
  @keyframes bt-snowdrift {
    to {
      background-position:
        -18px 52px,
        6px 64px,
        0 0;
    }
  }
  @keyframes bt-zap {
    50% {
      filter: brightness(1.12);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bt-amb,
    .bt-amb b,
    .bt-amb i,
    .bt-field,
    .bt-field .bt-cell,
    .bt-weather::before,
    .bt-weather::after,
    .bt-cell::after,
    .bt-field::before,
    .bt-field::after {
      animation: none !important;
    }
    .bt-amb i {
      display: none;
    }
  }

  /* ───────── roster cards live in the free space of the field ───────── */
  &&& {
    grid-template-rows: minmax(0, 1fr);
    padding: 6px 8px 8px;
  }
  .bt-field-wrap {
    z-index: 4;
  }
  .bt-field {
    --cell: clamp(
      46px,
      min(calc((100dvh - 250px) / 3), calc((100vw - 300px) / 6)),
      150px
    );
    grid-template-columns:
      minmax(0, 1fr) repeat(3, var(--cell)) 56px repeat(3, var(--cell))
      minmax(0, 1fr);
    grid-template-rows: repeat(3, var(--cell));
    justify-content: stretch;
    gap: 6px;
    padding: 10px;
  }
  .bt-cell {
    grid-column: calc(var(--dc) + 1);
  }
  .bt-banner-slot {
    position: absolute;
    z-index: 9;
    left: 0;
    right: 0;
    top: 50%;
    height: clamp(64px, 13vh, 100px);
    transform: translateY(-50%);
    pointer-events: none;
  }
  .bt-roster {
    position: relative;
    z-index: 20;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: stretch;
    gap: 16px;
    min-width: 0;
    padding: 0 6px 12px;
    --av: 56px;
  }
  .bt-cell,
  .bt-cell[data-gap] {
    width: 100%;
    height: var(--cell);
    aspect-ratio: auto;
  }
  .bt-roster[data-side='0'] {
    grid-column: 1;
    grid-row: 1 / 4;
    align-items: flex-end;
  }
  .bt-roster[data-side='1'] {
    grid-column: 9;
    grid-row: 1 / 4;
    align-items: flex-start;
  }
  .bt-unit {
    position: relative;
    flex: none;
    display: grid;
    grid-template-columns: var(--av) minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    width: 100%;
    max-width: 240px;
    height: auto;
    padding: 5px 8px 5px 5px;
    text-align: left;
    border: 3px solid var(--ink);
    border-radius: 16px;
    background: var(--paper);
    box-shadow:
      0 3px 0 var(--ink),
      inset 5px 0 0 var(--red);
    transition:
      transform 0.15s cubic-bezier(0.3, 1.6, 0.4, 1),
      box-shadow 0.15s;
  }
  .bt-unit[data-side='1'] {
    box-shadow:
      0 3px 0 var(--ink),
      inset 5px 0 0 var(--blue);
  }
  .bt-unit[data-sel='true'] {
    background: #fff6c9;
    box-shadow:
      0 5px 0 var(--ink),
      0 0 0 3px var(--gold);
  }
  .bt-unit[data-down='true'] {
    filter: grayscale(1);
    opacity: 0.55;
  }
  .bt-card {
    width: var(--av);
    height: var(--av);
    border-radius: 12px;
    margin-left: 4px;
  }
  .bt-info {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .bt-nameline {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  .bt-name {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bt-lv {
    display: none;
  }
  .bt-speed {
    position: static;
    transform: none;
    flex: none;
    padding: 0 5px;
    font-size: 10px;
    line-height: 15px;
  }
  .bt-bar {
    position: relative;
    display: block;
    height: 17px;
    border: 2px solid var(--ink);
    border-radius: 9px;
    background: #e8e2f3;
    overflow: hidden;
    i {
      position: absolute;
      inset: 0 auto 0 0;
      transition:
        width 0.45s cubic-bezier(0.2, 0.8, 0.2, 1),
        background 0.3s;
    }
    em {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-style: normal;
      font-size: 10px;
      font-weight: 900;
      line-height: 1;
      white-space: nowrap;
      color: var(--ink);
      text-shadow:
        0 0 3px #fff,
        0 0 3px #fff;
      font-variant-numeric: tabular-nums;
    }
    s {
      text-decoration: none;
      opacity: 0.6;
    }
  }
  .bt-bar[data-kind='pp'] {
    height: 15px;
  }
  .bt-icons {
    left: auto;
    right: 6px;
    bottom: -11px;
    transform: none;
  }

  @media (max-width: 899px) {
    &&& {
      grid-template-rows: minmax(0, 1fr);
      min-height: 0;
      overflow: hidden;
    }
    .bt-field-wrap {
      grid-row: 1;
      min-height: 0;
      height: 100%;
      grid-template-rows: minmax(0, 1fr);
      overflow: hidden;
    }
    .bt-fx-canvas,
    .bt-attack-canvas {
      grid-row: 1;
    }
    .bt-field {
      --cell: clamp(
        40px,
        min(calc((100dvw - 52px) / 3), calc((100% - 48px) / 7)),
        130px
      );
      grid-template-columns: repeat(3, minmax(0, var(--cell))) 24px repeat(
          3,
          minmax(0, var(--cell))
        );
      grid-template-rows:
        minmax(40px, auto) repeat(3, minmax(0, 1fr))
        24px repeat(3, minmax(0, 1fr)) minmax(40px, auto);
      grid-auto-rows: auto;
      justify-content: center;
      gap: 4px 6px;
      padding: 6px 8px;
    }
    .bt-cell {
      grid-column: var(--mc);
      grid-row: var(--mr);
      width: var(--cell);
      height: var(--cell);
      aspect-ratio: 1;
    }
    .bt-roster {
      flex-direction: row;
      justify-content: center;
      align-items: stretch;
      gap: 8px;
      padding: 0 0 12px;
      --av: 38px;
      grid-column: 1 / -1;
    }
    .bt-roster[data-side='0'],
    .bt-roster[data-side='1'] {
      grid-column: 1 / -1;
      align-items: stretch;
      justify-content: center;
    }
    .bt-roster[data-side='1'] {
      grid-row: 1;
    }
    .bt-roster[data-side='0'] {
      grid-row: 6;
    }
    .bt-unit {
      flex: 1 1 0;
      width: auto;
      min-width: 0;
      max-width: 200px;
      gap: 5px;
      padding: 3px 5px 3px 3px;
      border-width: 2px;
      border-radius: 12px;
    }
    .bt-card {
      margin-left: 3px;
      border-radius: 9px;
    }
    .bt-name {
      font-size: 12px;
    }
    .bt-lv {
      display: none;
    }
    .bt-speed {
      font-size: 9px;
      line-height: 13px;
      padding: 0 4px;
    }
    .bt-bar {
      height: 13px;
      border-width: 1.5px;
    }
    .bt-bar[data-kind='pp'] {
      height: 11px;
    }
    .bt-bar em {
      font-size: 8px;
    }
    .bt-bar em s {
      display: none;
    }
    .bt-icons {
      right: 4px;
      bottom: -10px;
    }
    .bt-banner-slot {
      height: 64px;
    }
  }

  /* ───────── round 8: close button, move traits, one-row picks, terrain scenery ───────── */
  .bt-close {
    position: absolute;
    z-index: 30;
    top: 8px;
    right: 8px;
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    padding: 0;
    color: var(--ink);
    background: #fff;
    border: 2.5px solid var(--ink);
    border-radius: 50%;
    box-shadow: 0 3px 0 var(--ink);
    cursor: pointer;
    transition: transform 0.12s cubic-bezier(0.3, 1.6, 0.4, 1);
    svg {
      display: block;
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 3.4;
      stroke-linecap: round;
    }
    &:hover {
      transform: rotate(90deg) scale(1.08);
    }
    &:active {
      transform: scale(0.92);
      box-shadow: 0 1px 0 var(--ink);
    }
    &:focus-visible {
      outline: 4px solid #7a5cff;
      outline-offset: 2px;
    }
  }
  .bt-mv-traits {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .bt-trait {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 7px 0 5px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 900;
    line-height: 16px;
    color: var(--ink);
    border: 1.5px solid var(--ink);
    background: #fff;
    i {
      width: 8px;
      height: 8px;
      background: currentColor;
    }
    &[data-trait='line'] {
      background: #dbe8ff;
      i {
        clip-path: polygon(
          0 40%,
          70% 40%,
          70% 15%,
          100% 50%,
          70% 85%,
          70% 60%,
          0 60%
        );
        width: 12px;
      }
    }
    &[data-trait='aoe'] {
      background: #ffe0c2;
      i {
        border-radius: 50%;
        background: radial-gradient(
          circle,
          currentColor 0 25%,
          transparent 26% 45%,
          currentColor 46% 62%,
          transparent 63%
        );
        width: 11px;
        height: 11px;
      }
    }
    &[data-trait='sure'] {
      background: #d7f8d9;
      i {
        clip-path: polygon(14% 52%, 0 66%, 38% 100%, 100% 22%, 86% 8%, 38% 70%);
        width: 11px;
        height: 11px;
      }
    }
  }
  .bt-picks {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-start;
    gap: 10px 28px;
  }
  .bt-picks > .bt-bench,
  .bt-picks > .bt-aim {
    flex: 0 1 auto;
    min-width: 0;
  }
  @media (max-width: 899px) {
    .bt-picks {
      flex-direction: column;
      align-items: center;
    }
    .bt-field-wrap {
      align-self: stretch;
      width: 100%;
      height: 100%;
      grid-template-rows: minmax(0, 1fr);
      min-height: 0;
    }
    .bt-field {
      width: 100%;
      height: 100%;
      align-self: stretch;
      grid-template-columns: repeat(3, minmax(0, var(--cell))) 24px repeat(
          3,
          minmax(0, var(--cell))
        );
      grid-template-rows: auto repeat(3, minmax(0, var(--cell))) 24px auto;
      overflow: hidden;
      padding: 6px 8px;
    }
    .bt-cell,
    .bt-cell[data-gap] {
      width: var(--cell);
      height: var(--cell);
      aspect-ratio: 1;
      justify-self: stretch;
    }
    .bt-roster {
      width: 100%;
      align-self: stretch;
      justify-self: stretch;
      padding-left: 0;
      padding-right: 0;
    }
    .bt-close {
      top: -9px;
      right: -9px;
      width: 26px;
      height: 26px;
    }
    .bt-unit {
      max-width: none;
    }
    .bt-name {
      display: none;
    }
    .bt-nameline {
      justify-content: flex-end;
    }
  }

  /* ── Living tiles ───────────────────────────────────────────────────────
     Each .bt-cell holds three decorative layers (Field.tsx):
       .bt-tex  a shaped slab of terrain: ::before is its moving feature, ::after its details
       .bt-wx   the weather passing over that one tile
       .bt-fx   three particles (fireflies, bubbles, embers…) that burst when the tile is struck
     --shape (clip-path) and --spark (particle colour) are set per surface on .bt-field. */
  .bt-tex,
  .bt-wx,
  .bt-fx {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .bt-tex,
  .bt-wx {
    overflow: hidden;
    clip-path: var(--shape, inset(0));
  }
  .bt-tex {
    z-index: 0;
  }
  .bt-wx,
  .bt-fx {
    z-index: 1;
  }
  .bt-tex::before,
  .bt-tex::after,
  .bt-wx::before,
  .bt-wx::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .bt-wx::before,
  .bt-wx::after {
    opacity: 0;
  }
  .bt-field[data-surface] .bt-cell {
    background: transparent;
    border: 0;
    box-shadow: none;
    clip-path: none;
    backdrop-filter: none;
    animation: none;
  }
  /* The global button:disabled fade (0.55) would wash out every empty tile and hide the terrain. */
  .bt-field[data-surface] .bt-cell:disabled {
    opacity: 1;
  }
  .bt-field[data-surface] .bt-cell[data-side='1'] .bt-tex {
    filter: brightness(0.9) saturate(1.1);
  }
  .bt-field[data-surface] .bt-cell[data-occ='true'] .bt-tex {
    filter: brightness(1.14) saturate(1.2);
  }

  /* particles */
  .bt-fx b {
    position: absolute;
    left: var(--x);
    bottom: 14%;
    width: var(--s, 5px);
    height: var(--s, 5px);
    border-radius: 50%;
    opacity: 0;
    background: var(--spark, #fff);
    animation-duration: var(--t, 3.4s);
    animation-iteration-count: infinite;
    animation-timing-function: linear;
    animation-delay: calc(var(--n, 0) * -0.43s + var(--k, 0) * -1.3s);
  }
  .bt-fx b:nth-child(1) {
    --x: 20%;
    --k: 0;
    --bx: -34cqw;
    --by: -38cqh;
  }
  .bt-fx b:nth-child(2) {
    --x: 48%;
    --k: 1;
    --s: 4px;
    --bx: 4cqw;
    --by: -54cqh;
  }
  .bt-fx b:nth-child(3) {
    --x: 74%;
    --k: 2;
    --s: 6px;
    --bx: 36cqw;
    --by: -34cqh;
  }
  /* whoever stands on a tile wakes it: a ring spreads from their feet */
  .bt-cell[data-occ='true'] .bt-fx::before {
    content: '';
    position: absolute;
    left: 14%;
    right: 14%;
    bottom: 5%;
    height: 24%;
    border-radius: 50%;
    border: 2px solid var(--spark, #fff);
    opacity: 0;
    animation: bt-x-ring 2.2s ease-out infinite;
    animation-delay: calc(var(--n, 0) * -0.2s);
  }
  /* a struck tile jolts, flashes and throws its particles outward */
  .bt-field[data-surface] .bt-cell[data-hit='true'] .bt-tex {
    animation: bt-x-hit 0.5s ease-out;
  }
  .bt-field[data-surface] .bt-cell[data-hit='true'] .bt-fx b {
    animation-name: bt-x-burst;
    animation-duration: 0.65s;
    animation-iteration-count: 1;
    animation-timing-function: ease-out;
    animation-delay: 0s;
    animation-fill-mode: both;
  }

  /* ── grass: a sod block with a tufted top, blades that sway, fireflies ── */
  .bt-field[data-surface='grass'] {
    --shape: polygon(
      0 14%,
      7% 3%,
      20% 9%,
      33% 1%,
      47% 8%,
      61% 0,
      75% 8%,
      90% 2%,
      100% 12%,
      100% 100%,
      0 100%
    );
    --spark: #fff38a;
  }
  .bt-field[data-surface='grass'] .bt-tex {
    background:
      linear-gradient(to top, #6b4423 0 15%, #3f7d24 15% 19%, transparent 19%),
      radial-gradient(
        circle at 28% 18%,
        rgba(255, 255, 255, 0.4),
        transparent 46%
      ),
      linear-gradient(170deg, #a4e868, #4aa736);
  }
  .bt-field[data-surface='grass'] .bt-tex::before {
    inset: -4% -10% 15% -10%;
    background:
      repeating-linear-gradient(
        82deg,
        transparent 0 7px,
        rgba(24, 96, 28, 0.5) 7px 9px,
        transparent 9px 14px
      ),
      repeating-linear-gradient(
        98deg,
        transparent 0 11px,
        rgba(214, 255, 140, 0.55) 11px 12px,
        transparent 12px 20px
      );
    transform-origin: 50% 100%;
    animation: bt-x-sway 3.2s ease-in-out infinite alternate;
    animation-delay: calc(var(--n, 0) * -0.37s);
  }
  .bt-field[data-surface='grass'] .bt-tex::after {
    background:
      radial-gradient(
        circle at 24% 66%,
        #fff 0 2px,
        #ffd24a 2.5px 4px,
        transparent 4.5px
      ),
      radial-gradient(
        circle at 80% 42%,
        #fff 0 1.8px,
        #ff8fb4 2.2px 3.6px,
        transparent 4px
      ),
      linear-gradient(to bottom, rgba(255, 255, 255, 0.28), transparent 30%);
  }
  .bt-field[data-surface='grass'] .bt-fx b {
    box-shadow: 0 0 6px 2px #ffe84a;
    --t: 4.2s;
    animation-name: bt-x-fly;
  }

  /* ── water: a pond with drifting caustics, a passing glint and bubbles ── */
  .bt-field[data-surface='water'] {
    --shape: inset(2% 1% round 32% / 40%);
    --spark: #e8fbff;
  }
  .bt-field[data-surface='water'] .bt-tex {
    background:
      linear-gradient(to top, #0d4f8f 0 15%, #2aa3e6 15% 19%, transparent 19%),
      linear-gradient(170deg, #8fe6ff, #1d82d6 82%);
  }
  .bt-field[data-surface='water'] .bt-tex::before {
    inset: -20%;
    background:
      repeating-radial-gradient(
        circle at 30% 40%,
        transparent 0 9px,
        rgba(255, 255, 255, 0.6) 10px 11.5px,
        transparent 13px 22px
      ),
      repeating-radial-gradient(
        circle at 75% 70%,
        transparent 0 11px,
        rgba(255, 255, 255, 0.42) 12px 13px,
        transparent 15px 26px
      );
    animation: bt-x-caustic 5s ease-in-out infinite alternate;
    animation-delay: calc(var(--n, 0) * -0.5s);
  }
  .bt-field[data-surface='water'] .bt-tex::after {
    inset: 0 -100%;
    background: linear-gradient(
      110deg,
      transparent 42%,
      rgba(255, 255, 255, 0.75) 50%,
      transparent 58%
    );
    animation: bt-x-sweep 4.5s linear infinite;
    animation-delay: calc(var(--n, 0) * -0.6s);
  }
  .bt-field[data-surface='water'] .bt-fx b {
    background: rgba(255, 255, 255, 0.28);
    border: 1.5px solid rgba(255, 255, 255, 0.95);
    --t: 3.2s;
    animation-name: bt-x-bubble;
    animation-timing-function: ease-in;
  }

  /* ── lava: cracked basalt whose seams breathe, with rising embers ── */
  .bt-field[data-surface='lava'] {
    --shape: polygon(
      5% 8%,
      22% 0,
      38% 7%,
      58% 0,
      78% 6%,
      96% 0,
      100% 34%,
      94% 62%,
      100% 90%,
      82% 100%,
      60% 94%,
      40% 100%,
      18% 95%,
      0 100%,
      6% 60%,
      0 30%
    );
    --spark: #ffb02e;
  }
  .bt-field[data-surface='lava'] .bt-tex {
    background:
      radial-gradient(ellipse at 50% 112%, #8a2c12, transparent 72%),
      linear-gradient(170deg, #3c2531, #1b1217);
  }
  .bt-field[data-surface='lava'] .bt-tex::before {
    background:
      linear-gradient(
        118deg,
        transparent 0 26%,
        #fff0a0 27% 29%,
        #ff7a1a 30% 37%,
        transparent 38%
      ),
      linear-gradient(
        28deg,
        transparent 0 54%,
        #fff0a0 55% 57%,
        #ff5a14 58% 65%,
        transparent 66%
      ),
      linear-gradient(
        78deg,
        transparent 0 70%,
        #ffb040 71% 73%,
        transparent 74%
      );
    animation: bt-x-lava 2.4s ease-in-out infinite;
    animation-delay: calc(var(--n, 0) * -0.31s);
  }
  .bt-field[data-surface='lava'] .bt-cell[data-occ='true'] .bt-tex::before {
    animation-duration: 1.2s;
  }
  .bt-field[data-surface='lava'] .bt-tex::after {
    background: radial-gradient(
      ellipse at 50% 100%,
      rgba(255, 120, 30, 0.6),
      transparent 62%
    );
    animation: bt-x-breathe 2.4s ease-in-out infinite alternate;
    animation-delay: calc(var(--n, 0) * -0.27s);
  }
  .bt-field[data-surface='lava'] .bt-fx b {
    box-shadow: 0 0 6px 2px #ff6a1a;
    --t: 2.6s;
    animation-name: bt-x-ember;
  }

  /* ── rock: layered strata with twinkling ore and drifting dust ── */
  .bt-field[data-surface='rock'] {
    --shape: polygon(
      0 18%,
      14% 2%,
      38% 8%,
      62% 0,
      88% 6%,
      100% 24%,
      96% 56%,
      100% 82%,
      84% 100%,
      52% 94%,
      24% 100%,
      4% 90%,
      8% 54%
    );
    --spark: #e9d8bb;
  }
  .bt-field[data-surface='rock'] .bt-tex {
    background:
      linear-gradient(to top, #4a3828 0 16%, #8a6c4a 16% 19%, transparent 19%),
      repeating-linear-gradient(
        176deg,
        transparent 0 17px,
        rgba(60, 40, 24, 0.42) 17px 20px,
        rgba(255, 235, 200, 0.24) 20px 22px
      ),
      linear-gradient(160deg, #d3bb98, #8a7152);
  }
  .bt-field[data-surface='rock'] .bt-tex::before {
    background:
      radial-gradient(circle at 22% 30%, #fff 0 1.5px, transparent 3px),
      radial-gradient(circle at 68% 22%, #bfeaff 0 1.5px, transparent 3px),
      radial-gradient(circle at 44% 62%, #fff 0 1.5px, transparent 3px),
      radial-gradient(circle at 80% 70%, #ffe9a0 0 1.5px, transparent 3px);
    animation: bt-x-twinkle 2.6s ease-in-out infinite;
    animation-delay: calc(var(--n, 0) * -0.41s);
  }
  .bt-field[data-surface='rock'] .bt-tex::after {
    background:
      linear-gradient(
        64deg,
        transparent 0 40%,
        rgba(50, 32, 20, 0.55) 41% 43%,
        transparent 44%
      ),
      linear-gradient(
        122deg,
        transparent 0 62%,
        rgba(50, 32, 20, 0.45) 63% 65%,
        transparent 66%
      );
  }
  .bt-field[data-surface='rock'] .bt-fx b {
    background: rgba(255, 240, 210, 0.85);
    --t: 5s;
    animation-name: bt-x-dust;
  }

  /* ── sand: dune crests that the wind pushes, grains blowing across ── */
  .bt-field[data-surface='sand'] {
    --shape: inset(0 round 46% 46% 10% 10% / 40% 40% 10% 10%);
    --spark: #fff0b8;
  }
  .bt-field[data-surface='sand'] .bt-tex {
    background:
      linear-gradient(to top, #a8742e 0 15%, #d9a649 15% 19%, transparent 19%),
      linear-gradient(172deg, #ffeaa9, #e8b85c);
  }
  .bt-field[data-surface='sand'] .bt-tex::before {
    inset: 0 0 0 -30px;
    background: repeating-linear-gradient(
      100deg,
      transparent 0 9px,
      rgba(150, 100, 30, 0.38) 9px 12px,
      rgba(255, 250, 220, 0.55) 12px 14px,
      transparent 14px 24px
    );
    animation: bt-x-wind 3.4s linear infinite;
    animation-delay: calc(var(--n, 0) * -0.3s);
  }
  .bt-field[data-surface='sand'] .bt-tex::after {
    background: radial-gradient(
      ellipse at 30% 0%,
      rgba(255, 255, 255, 0.6),
      transparent 62%
    );
  }
  .bt-field[data-surface='sand'] .bt-fx b {
    background: #fff0b8;
    box-shadow: 0 0 3px #c9953e;
    --t: 1.8s;
    animation-name: bt-x-grain;
  }

  /* ── snow: soft mounds with glinting crystals and falling flakes ── */
  .bt-field[data-surface='snow'] {
    --shape: inset(0 round 44% 44% 12% 12% / 38% 38% 12% 12%);
    --spark: #ffffff;
  }
  .bt-field[data-surface='snow'] .bt-tex {
    background:
      linear-gradient(to top, #86b3da 0 15%, #c4e3f9 15% 19%, transparent 19%),
      linear-gradient(170deg, #ffffff, #d4eafb);
  }
  .bt-field[data-surface='snow'] .bt-tex::before {
    background:
      radial-gradient(
        circle at 20% 26%,
        #fff 0 2px,
        #8fd2ff 2.4px 3.4px,
        transparent 4px
      ),
      radial-gradient(
        circle at 74% 58%,
        #fff 0 2px,
        #8fd2ff 2.4px 3.4px,
        transparent 4px
      ),
      radial-gradient(circle at 46% 34%, #fff 0 1.5px, transparent 3px);
    animation: bt-x-twinkle 2.2s ease-in-out infinite;
    animation-delay: calc(var(--n, 0) * -0.37s);
  }
  .bt-field[data-surface='snow'] .bt-tex::after {
    background:
      radial-gradient(
        ellipse at 28% 96%,
        rgba(122, 170, 214, 0.55) 0 26%,
        transparent 28%
      ),
      radial-gradient(
        ellipse at 84% 100%,
        rgba(122, 170, 214, 0.55) 0 28%,
        transparent 30%
      );
  }
  .bt-field[data-surface='snow'] .bt-fx b {
    top: -8%;
    bottom: auto;
    box-shadow: 0 0 4px 1px #fff;
    --t: 4.8s;
    animation-name: bt-x-flake;
  }

  /* ── stone: charged slabs whose seams crackle with a travelling zap ── */
  .bt-field[data-surface='stone'] {
    --shape: polygon(9% 0, 91% 0, 100% 11%, 100% 100%, 0 100%, 0 11%);
    --spark: #fff27a;
  }
  .bt-field[data-surface='stone'] .bt-tex {
    background:
      linear-gradient(to top, #1f2542 0 15%, #4a5688 15% 19%, transparent 19%),
      linear-gradient(165deg, #5b6698, #2a3157);
  }
  .bt-field[data-surface='stone'] .bt-tex::before {
    background: linear-gradient(
        90deg,
        transparent 0 38%,
        #fffbb0 48% 52%,
        transparent 62%
      )
      0 0 / 300% 100%;
    -webkit-mask:
      linear-gradient(#000 0 0) 50% 50% / 100% 5px no-repeat,
      linear-gradient(#000 0 0) 50% 50% / 5px 100% no-repeat;
    mask:
      linear-gradient(#000 0 0) 50% 50% / 100% 5px no-repeat,
      linear-gradient(#000 0 0) 50% 50% / 5px 100% no-repeat;
    animation: bt-x-zap 2.8s ease-in-out infinite;
    animation-delay: calc(var(--n, 0) * -0.33s);
  }
  .bt-field[data-surface='stone'] .bt-tex::after {
    background:
      linear-gradient(rgba(111, 240, 255, 0.5), rgba(111, 240, 255, 0.5)) 50%
        50% / 100% 3px no-repeat,
      linear-gradient(rgba(111, 240, 255, 0.5), rgba(111, 240, 255, 0.5)) 50%
        50% / 3px 100% no-repeat,
      linear-gradient(#0b1020, #0b1020) 50% 50% / 100% 7px no-repeat,
      linear-gradient(#0b1020, #0b1020) 50% 50% / 7px 100% no-repeat;
  }
  .bt-field[data-surface='stone'] .bt-fx b {
    --s: 3px;
    box-shadow: 0 0 6px 2px #5cf2ff;
    --t: 1.9s;
    animation-name: bt-x-spark;
  }

  /* ── floor: psychic glass with a turning glyph, a shimmer and floating motes ── */
  .bt-field[data-surface='floor'] {
    --spark: #f2c4ff;
    background:
      radial-gradient(
        ellipse at 50% 45%,
        rgba(214, 143, 255, 0.42),
        transparent 56%
      ),
      radial-gradient(
        circle at 14% 20%,
        rgba(255, 220, 150, 0.5) 0 2px,
        transparent 3px
      ),
      radial-gradient(
        circle at 82% 76%,
        rgba(185, 218, 255, 0.55) 0 2px,
        transparent 3px
      ),
      linear-gradient(155deg, #f5ddac, #eecf94 56%, #f8e7bd);
  }
  .bt-field[data-surface='floor'] .bt-cell .bt-tex {
    inset: 3px;
    border: 2px solid rgba(71, 44, 93, 0.62);
    border-radius: 10px;
    background:
      linear-gradient(to top, #26123f 0 15%, #7a3fd0 15% 19%, transparent 19%),
      linear-gradient(165deg, #ad66f4, #461c88);
    box-shadow:
      inset 0 3px 0 rgba(255, 255, 255, 0.55),
      inset 0 -5px 0 rgba(38, 18, 63, 0.72),
      0 2px 0 rgba(71, 44, 93, 0.42);
    transform: none;
  }
  .bt-field[data-surface='floor'] .bt-cell .bt-tex::before,
  .bt-field[data-surface='floor'] .bt-cell .bt-tex::after {
    border-radius: inherit;
  }
  .bt-field[data-surface='floor'] .bt-cell .bt-tex::before {
    clip-path: none;
    transform: none;
  }
  .bt-field[data-surface='floor'] .bt-tex {
    background:
      linear-gradient(to top, #26123f 0 15%, #7a3fd0 15% 19%, transparent 19%),
      linear-gradient(165deg, #ad66f4, #461c88);
  }
  .bt-field[data-surface='floor'] .bt-tex::before {
    inset: -14%;
    background: conic-gradient(
      from 0deg at 50% 54%,
      transparent 0 20%,
      rgba(255, 168, 255, 0.9) 25% 30%,
      transparent 35% 70%,
      rgba(150, 205, 255, 0.85) 75% 80%,
      transparent 85%
    );
    -webkit-mask: radial-gradient(
      circle at 50% 54%,
      transparent 0 26%,
      #000 27% 35%,
      transparent 36%
    );
    mask: radial-gradient(
      circle at 50% 54%,
      transparent 0 26%,
      #000 27% 35%,
      transparent 36%
    );
    transform-origin: 50% 54%;
    animation: bt-x-spin 7s linear infinite;
    animation-delay: calc(var(--n, 0) * -0.5s);
  }
  .bt-field[data-surface='floor'] .bt-tex::after {
    inset: 0 -100%;
    background: linear-gradient(
      115deg,
      transparent 42%,
      rgba(255, 220, 255, 0.55) 50%,
      transparent 58%
    );
    animation: bt-x-sweep 5.5s linear infinite;
    animation-delay: calc(var(--n, 0) * -0.7s);
  }
  .bt-field[data-surface='floor'] .bt-fx b {
    border-radius: 1px;
    box-shadow: 0 0 8px 2px #c46bff;
    --t: 5s;
    animation-name: bt-x-mote;
  }

  /* ── weather passing over each tile ── */
  &[data-weather='rain'] .bt-wx::before {
    opacity: 1;
    background:
      repeating-linear-gradient(
          104deg,
          transparent 0 12px,
          rgba(230, 248, 255, 0.78) 13px 14px,
          transparent 15px 27px
        )
        0 0 / 64px 100%,
      linear-gradient(rgba(30, 60, 110, 0.2), rgba(30, 60, 110, 0.04));
    animation: bt-x-rain 0.5s linear infinite;
  }
  &[data-weather='rain'] .bt-wx::after {
    opacity: 1;
    inset: auto 22% 8% 22%;
    height: 18%;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.85);
    animation: bt-x-ring 1.1s ease-out infinite;
    animation-delay: calc(var(--n, 0) * -0.17s);
  }
  &[data-weather='sun'] .bt-wx::before {
    opacity: 1;
    inset: 0 -100%;
    background: linear-gradient(
      115deg,
      transparent 30%,
      rgba(255, 247, 190, 0.7) 48%,
      transparent 66%
    );
    animation: bt-x-sweep 4s ease-in-out infinite alternate;
    animation-delay: calc(var(--n, 0) * -0.45s);
  }
  &[data-weather='sun'] .bt-wx::after {
    opacity: 1;
    background: radial-gradient(
      circle at 82% 8%,
      rgba(255, 236, 150, 0.85),
      transparent 46%
    );
    animation: bt-x-flare 2.4s ease-in-out infinite alternate;
    animation-delay: calc(var(--n, 0) * -0.3s);
  }
  &[data-weather='sand'] .bt-wx::before {
    opacity: 1;
    background: repeating-linear-gradient(
        6deg,
        transparent 0 9px,
        rgba(190, 135, 50, 0.6) 10px 11px,
        transparent 12px 21px
      )
      0 0 / 90px 100%;
    animation: bt-x-sandw 0.7s linear infinite;
  }
  &[data-weather='sand'] .bt-wx::after {
    opacity: 1;
    background: linear-gradient(
      90deg,
      rgba(222, 176, 96, 0.45),
      rgba(222, 176, 96, 0)
    );
    animation: bt-x-flare 1.6s ease-in-out infinite alternate;
    animation-delay: calc(var(--n, 0) * -0.2s);
  }
  &[data-weather='snow'] .bt-wx::before {
    opacity: 1;
    background:
      radial-gradient(circle, rgba(255, 255, 255, 0.98) 0 2px, transparent 3px)
        0 0 / 23px 27px,
      radial-gradient(
          circle,
          rgba(255, 255, 255, 0.85) 0 1.5px,
          transparent 2.5px
        )
        11px 13px / 31px 35px;
    animation: bt-x-snowfall 2.6s linear infinite;
  }
  &[data-weather='snow'] .bt-wx::after {
    opacity: 1;
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.38),
      transparent 42%
    );
  }

  /* ── tile states: they sit on top of the terrain instead of burying it ── */
  .bt-field[data-surface] .bt-cell[data-step='true'] {
    box-shadow:
      0 0 0 3px #fff,
      0 0 0 6px #ffd24a,
      0 0 20px 8px rgba(255, 210, 74, 0.65);
    animation: bt-pulse 1.1s ease-in-out infinite;
  }
  .bt-field[data-surface] .bt-cell[data-step='true'] .bt-tex {
    filter: brightness(1.28) saturate(1.2);
  }
  .bt-field[data-surface] .bt-cell[data-chosen='true'] {
    box-shadow:
      0 0 0 3px #fff,
      0 0 0 6px var(--ink),
      0 0 18px 6px rgba(255, 210, 74, 0.8);
  }
  .bt-field[data-surface] .bt-cell[data-target='true'] {
    box-shadow:
      0 0 0 3px #fff,
      0 0 0 6px var(--red),
      0 0 18px 6px rgba(255, 77, 94, 0.6);
  }
  .bt-field[data-surface] .bt-cell[data-danger='true'] {
    box-shadow:
      inset 0 0 0 3px rgba(255, 64, 86, 0.92),
      inset 0 0 18px 2px rgba(255, 64, 86, 0.55);
    animation: bt-x-warn 1s ease-in-out infinite alternate;
  }
  .bt-field[data-surface] .bt-cell[data-danger='true']::before {
    content: '!';
    inset: auto;
    top: 3px;
    right: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--red);
    color: #fff;
    font-weight: 900;
    font-size: 12px;
    line-height: 18px;
    text-align: center;
    z-index: 4;
    box-shadow: 0 0 0 2px #fff;
  }

  @keyframes bt-x-sway {
    from {
      transform: skewX(-5deg);
    }
    to {
      transform: skewX(5deg);
    }
  }
  @keyframes bt-x-caustic {
    from {
      transform: translate(-7%, 3%) rotate(2deg);
    }
    to {
      transform: translate(7%, -3%) rotate(-2deg);
    }
  }
  @keyframes bt-x-sweep {
    from {
      transform: translateX(-45%);
    }
    to {
      transform: translateX(45%);
    }
  }
  @keyframes bt-x-lava {
    0%,
    100% {
      opacity: 0.55;
      filter: brightness(0.9);
    }
    50% {
      opacity: 1;
      filter: brightness(1.5);
    }
  }
  @keyframes bt-x-breathe {
    from {
      opacity: 0.4;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes bt-x-flare {
    from {
      opacity: 0.25;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes bt-x-twinkle {
    0%,
    100% {
      opacity: 0.1;
    }
    50% {
      opacity: 1;
    }
  }
  @keyframes bt-x-wind {
    to {
      transform: translateX(24.37px);
    }
  }
  @keyframes bt-x-spin {
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes bt-x-zap {
    from {
      background-position: 0 0;
    }
    to {
      background-position: 100% 0;
    }
  }
  @keyframes bt-x-rain {
    to {
      background-position:
        -28px 100%,
        0 0;
    }
  }
  @keyframes bt-x-sandw {
    to {
      background-position: 90px 0;
    }
  }
  @keyframes bt-x-snowfall {
    to {
      background-position:
        16px 100%,
        -8px 100%;
    }
  }
  @keyframes bt-x-ring {
    0% {
      opacity: 0.9;
      transform: scale(0.4);
    }
    100% {
      opacity: 0;
      transform: scale(1.35);
    }
  }
  @keyframes bt-x-fly {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    20% {
      opacity: 1;
    }
    50% {
      transform: translate(8cqw, -18cqh);
    }
    80% {
      opacity: 1;
      transform: translate(-6cqw, -30cqh);
    }
    100% {
      opacity: 0;
      transform: translate(2cqw, -40cqh);
    }
  }
  @keyframes bt-x-bubble {
    0% {
      opacity: 0;
      transform: translate(0, 0) scale(0.6);
    }
    20% {
      opacity: 1;
    }
    60% {
      transform: translate(3cqw, -34cqh) scale(1);
    }
    100% {
      opacity: 0;
      transform: translate(-2cqw, -58cqh) scale(1.2);
    }
  }
  @keyframes bt-x-ember {
    0% {
      opacity: 0;
      transform: translate(0, 0) scale(1);
    }
    15% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(5cqw, -62cqh) scale(0.3);
    }
  }
  @keyframes bt-x-dust {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    30% {
      opacity: 0.9;
    }
    100% {
      opacity: 0;
      transform: translate(16cqw, -14cqh);
    }
  }
  @keyframes bt-x-grain {
    0% {
      opacity: 0;
      transform: translate(-30cqw, 0);
    }
    15% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(70cqw, -8cqh);
    }
  }
  @keyframes bt-x-flake {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    15% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(6cqw, 112cqh);
    }
  }
  @keyframes bt-x-spark {
    0%,
    66%,
    100% {
      opacity: 0;
      transform: translate(0, 0);
    }
    70% {
      opacity: 1;
    }
    80% {
      opacity: 1;
      transform: translate(6cqw, -10cqh);
    }
    90% {
      opacity: 0;
      transform: translate(-4cqw, -18cqh);
    }
  }
  @keyframes bt-x-mote {
    0% {
      opacity: 0;
      transform: translate(0, 0) rotate(45deg);
    }
    25% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(4cqw, -52cqh) rotate(225deg);
    }
  }
  @keyframes bt-x-burst {
    0% {
      opacity: 1;
      transform: translate(0, 0) scale(1.6);
    }
    100% {
      opacity: 0;
      transform: translate(var(--bx), var(--by)) scale(0.4);
    }
  }
  @keyframes bt-x-hit {
    0% {
      transform: translate(0, 0);
      filter: brightness(2.2);
    }
    20% {
      transform: translate(-3%, 1%);
    }
    40% {
      transform: translate(3%, -1%);
    }
    60% {
      transform: translate(-2%, 0);
    }
    100% {
      transform: translate(0, 0);
      filter: brightness(1);
    }
  }
  @keyframes bt-x-warn {
    from {
      box-shadow:
        inset 0 0 0 3px rgba(255, 64, 86, 0.5),
        inset 0 0 10px 1px rgba(255, 64, 86, 0.25);
    }
    to {
      box-shadow:
        inset 0 0 0 3px rgba(255, 64, 86, 0.95),
        inset 0 0 22px 4px rgba(255, 64, 86, 0.65);
    }
  }

  /* horizon silhouettes sit in the free band under the cells */
  .bt-amb b:nth-of-type(3) {
    inset: auto 0 0 0;
    height: 30%;
    opacity: 0.9;
  }
  .bt-amb[data-surface='water'] b:nth-of-type(3) {
    background: linear-gradient(#3f9fe0, #1f6fb4);
    clip-path: polygon(
      0 40%,
      8% 25%,
      16% 40%,
      25% 25%,
      33% 40%,
      42% 25%,
      50% 40%,
      58% 25%,
      66% 40%,
      75% 25%,
      83% 40%,
      91% 25%,
      100% 40%,
      100% 100%,
      0 100%
    );
    animation: bt-wavebob 3s ease-in-out infinite;
  }
  .bt-amb[data-surface='lava'] b:nth-of-type(3) {
    background: linear-gradient(#ffd24a, #ff6a1a 55%, #a81c10);
    clip-path: polygon(
      0 55%,
      10% 35%,
      20% 55%,
      32% 30%,
      44% 55%,
      58% 35%,
      70% 55%,
      84% 30%,
      100% 55%,
      100% 100%,
      0 100%
    );
    filter: drop-shadow(0 0 14px #ff8a2a);
    animation: bt-magma 2.4s ease-in-out infinite;
  }
  .bt-amb[data-surface='rock'] b:nth-of-type(3) {
    background: linear-gradient(#6a5d8c, #3d3260);
    clip-path: polygon(
      0 100%,
      0 60%,
      12% 20%,
      22% 55%,
      34% 5%,
      48% 60%,
      60% 25%,
      72% 60%,
      86% 15%,
      100% 55%,
      100% 100%
    );
  }
  .bt-amb[data-surface='sand'] b:nth-of-type(3) {
    background: linear-gradient(#e6bd6c, #c99645);
    clip-path: polygon(
      0 70%,
      18% 35%,
      36% 65%,
      56% 25%,
      76% 60%,
      100% 40%,
      100% 100%,
      0 100%
    );
  }
  .bt-amb[data-surface='snow'] b:nth-of-type(3) {
    background: linear-gradient(#fff, #cfe3f5);
    clip-path: polygon(
      0 60%,
      14% 30%,
      30% 55%,
      48% 20%,
      66% 50%,
      84% 25%,
      100% 50%,
      100% 100%,
      0 100%
    );
  }
  .bt-amb[data-surface='grass'] b:nth-of-type(3) {
    background: linear-gradient(#7fcb4a, #4aa83a);
    clip-path: polygon(
      0 55%,
      15% 30%,
      35% 50%,
      55% 25%,
      75% 50%,
      100% 30%,
      100% 100%,
      0 100%
    );
    opacity: 0.5;
  }
  .bt-amb[data-surface='stone'] b:nth-of-type(3),
  .bt-amb[data-surface='floor'] b:nth-of-type(3) {
    display: none;
  }
  @keyframes bt-wavebob {
    50% {
      transform: translateY(5px);
    }
  }

  /* the order popup never outgrows the screen: its body scrolls */
  .bt-pop {
    max-height: calc(100dvh - var(--site-h, 77px) - 12px);
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }
  .bt-pop-head {
    position: sticky;
    top: 0;
    z-index: 2;
    margin: -12px -14px 0;
    padding: 12px 14px 8px;
    background: var(--paper);
  }
  @media (max-width: 899px) {
    .bt-pop {
      max-height: calc(100dvh - 50px);
      border: none;
    }
  }

  /* ───────── desktop court: rosters sit above the foe court and below the player's, never squeezed into the gutters ───────── */
  @media (min-width: 900px) {
    .bt-field {
      --cell: clamp(
        46px,
        min(calc((100dvh - 420px) / 3), calc((100vw - 220px) / 6)),
        150px
      );
      grid-template-rows: auto repeat(3, var(--cell)) auto;
      align-content: center;
    }
    .bt-cell,
    .bt-cell[data-gap] {
      grid-row: calc(var(--dr) + 1);
    }
    .bt-roster,
    .bt-roster[data-side='0'],
    .bt-roster[data-side='1'] {
      flex-direction: row;
      align-items: stretch;
      gap: 10px;
      padding: 0;
    }
    .bt-roster[data-side='1'] {
      grid-row: 1;
      grid-column: 6 / 9;
      justify-content: flex-end;
      padding-bottom: 6px;
    }
    .bt-roster[data-side='0'] {
      grid-row: 5;
      grid-column: 2 / 5;
      justify-content: flex-start;
      padding-top: 6px;
      padding-bottom: 24px;
    }
    .bt-roster[data-side='1'] {
      padding-bottom: 26px;
    }
    .bt-unit {
      flex: 1 1 0;
      min-width: 0;
      max-width: 240px;
    }
    /* the move banner uses the empty strip beside the attacker's own court: above the player's, below the foe's */
    .bt-banner-slot {
      grid-row: 1;
      grid-column: 2 / 5;
      top: auto;
      bottom: 4px;
      height: clamp(56px, 9vh, 80px);
      transform: none;
    }
    .bt-banner-slot[data-side='1'] {
      grid-row: 5;
      grid-column: 6 / 9;
      top: 4px;
      bottom: auto;
    }
  }

  /* move effects draw over the board (.bt-field-wrap is z 4 with an opaque field), under the toast/popup */
  .bt-attack-canvas {
    z-index: 6;
  }

  /* ───────── condition pills: icon + stage number side by side, never overlapping, never wider than the card ───────── */
  .bt-icons {
    left: auto;
    right: 8px;
    bottom: -23px;
    transform: none;
    max-width: calc(100% - 16px);
    gap: 3px;
    padding: 2px 3px;
    overflow: hidden;
  }
  .bt-ic {
    width: auto;
    min-width: 20px;
    height: 20px;
    padding: 0 5px 0 3px;
    gap: 2px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    border: 1.5px solid rgba(59, 42, 82, 0.25);
    &[data-kind='more'] {
      padding: 0 4px;
      background: var(--ink);
      border-color: var(--ink);
    }
  }
  .bt-ic-glyph {
    display: block;
    width: 15px;
    height: 15px;
    flex: none;
    filter: drop-shadow(0 0.5px 0 rgba(59, 42, 82, 0.55));
  }
  .bt-ic-steps {
    display: block;
    width: 8px;
    height: 14px;
    flex: none;
    &[data-dir='up'] {
      color: #1e9e45;
    }
    &[data-dir='down'] {
      color: #e53935;
    }
  }
  .bt-ic[data-dir='up'] {
    background: #e2f8e5;
    border-color: rgba(30, 158, 69, 0.45);
  }
  .bt-ic[data-dir='down'] {
    background: #ffe5e5;
    border-color: rgba(229, 57, 53, 0.45);
  }
  .bt-ic[data-kind='status'] {
    padding: 0 3px;
    background: #fff;
  }
  @media (max-width: 899px) {
    .bt-icons {
      right: 6px;
      bottom: -22px;
      max-width: calc(100% - 12px);
    }
    /* room for the pills that hang under the player's cards */
    .bt-roster[data-side='0'] {
      padding-bottom: 22px;
    }
  }
  @media (max-width: 380px) {
    .bt-icons {
      right: 4px;
      max-width: calc(100% - 8px);
      gap: 2px;
      padding: 2px;
    }
    .bt-ic {
      min-width: 18px;
      height: 18px;
      padding: 0 3px 0 2px;
      gap: 1px;
    }
    .bt-ic-glyph {
      width: 13px;
      height: 13px;
    }
    .bt-ic-steps {
      width: 7px;
      height: 12px;
    }
  }

  /* ───────── phone court: rosters pinned to the top/bottom edges, the 3×3 courts centred, the ball in the middle ───────── */
  @media (max-width: 899px) {
    .bt-field {
      --cell: clamp(
        40px,
        min(calc((100dvw - 60px) / 3), calc((100dvh - 300px) / 6)),
        110px
      );
      --ball: 38px;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows:
        auto 0 repeat(3, minmax(0, 1fr)) var(--ball)
        repeat(3, minmax(0, 1fr)) 0 auto;
      justify-content: stretch;
      align-content: stretch;
      gap: 4px 6px;
      padding: 6px 8px;
    }
    .bt-cell,
    .bt-cell[data-gap] {
      grid-column: var(--mc);
      grid-row: calc(var(--mr) + 1);
      justify-self: stretch;
      align-self: stretch;
      width: 100%;
      height: 100%;
      aspect-ratio: auto;
    }
    .bt-roster,
    .bt-roster[data-side='0'],
    .bt-roster[data-side='1'] {
      grid-column: 1 / -1;
      justify-self: center;
      width: min(calc(100dvw - 48px), 340px);
    }
    .bt-roster[data-side='1'] {
      grid-row: 1;
      align-self: start;
    }
    /* the close button hangs off the board's top-right corner: the wrap leaves room so nothing clips it */
    .bt-field-wrap {
      padding: 8px 0 0;
      overflow: visible;
    }
    .bt-close {
      top: -4px;
      right: -8px;
      width: 30px;
      height: 30px;
    }
    .bt-roster[data-side='0'] {
      grid-row: 11;
      align-self: end;
      padding-bottom: 24px;
    }
    .bt-net {
      position: relative;
      grid-column: 1 / -1;
      grid-row: 6;
      justify-self: center;
      align-self: center;
      top: auto;
      left: auto;
      margin: 0;
      width: var(--ball);
      z-index: 25;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bt-auto-btn { transition: none; animation: none; }
    .bt-fieldfx li[data-last='true'] { animation: none; outline: 2px solid #fbbf24; }
    .bt-cb-deal::after,
    .bt-cb-take::after {
      transition: none;
    }
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
    .bt-tex,
    .bt-tex::before,
    .bt-tex::after,
    .bt-wx::before,
    .bt-wx::after,
    .bt-fx b,
    .bt-fx::before {
      animation: none !important;
    }
  }

  /* S2: per-cell estimate bars (fixed boxes, only widths move) */
  .bt-cb {
    position: absolute;
    inset: 4px 4px auto 4px;
    z-index: 3;
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: 4px 4px;
    column-gap: 4px;
    row-gap: 2px;
    align-items: center;
    padding: 3px 4px;
    border-radius: 6px;
    background: rgba(17, 24, 39, 0.72);
    pointer-events: none;
    font: 700 9px/1 system-ui, sans-serif;
    color: #fff;
  }
  .bt-cb-arrow {
    grid-row: 1 / 3;
    min-width: 12px;
    text-align: center;
    font-size: 10px;
  }
  .bt-cb-deal,
  .bt-cb-take,
  .bt-cb-gap {
    display: block;
    height: 4px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.16);
    position: relative;
    overflow: hidden;
  }
  .bt-cb-deal::after,
  .bt-cb-take::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--pct);
    border-radius: 2px;
    transition: width 0.2s ease;
  }
  .bt-cb-deal::after {
    background: #4ade80;
  }
  .bt-cb-take::after {
    background: #f87171;
  }
  .bt-cb-fx {
    height: 4px;
    display: flex;
    align-items: center;
    font-size: 8px;
    color: #86efac;
    white-space: nowrap;
    overflow: visible;
  }
  .bt-cb-badges {
    position: absolute;
    top: calc(100% + 2px);
    right: 0;
    display: flex;
    gap: 2px;
  }
  .bt-cb-lock {
    padding: 1px 4px;
    border-radius: 6px;
    background: #111827;
    font-size: 8px;
    white-space: nowrap;
  }
  .bt-cb[data-off='true'] {
    opacity: 0.45;
  }
  .bt-cell[data-pv='true'][data-picked='true'] {
    box-shadow:
      inset 0 -10px 0 #ffd24a,
      0 0 0 4px #f2c94c;
    animation: none;
  }
  .bt-cell[data-pv='true'][data-occ='true'][data-picked='true'] {
    outline: 3px solid #f2c94c;
    outline-offset: 2px;
  }
  /* S2: the picked cell's estimate, three fixed lines */
  .bt-cd {
    display: grid;
    grid-template-rows: repeat(3, 1.4em) auto;
    gap: 2px;
    padding: 8px 10px;
    border: 2.5px solid var(--ink);
    border-radius: 12px;
    background: #fffbe6;
    font-size: 12px;
    line-height: 1.4;
    min-width: 0;
  }
  .bt-cd-line {
    display: block;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bt-cd-head {
    font-weight: 800;
  }
  .bt-cd-line[data-tone='deal'] {
    color: #166534;
  }
  .bt-cd-line[data-tone='take'] {
    color: #991b1b;
  }

  /* S2: destination picker inside the command panel (the court itself sits under the panel) */
  .bt-dest {
    display: grid;
    gap: 6px;
    justify-items: center;
  }
  .bt-dest-grid {
    --pc: clamp(52px, 17vw, 76px);
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, var(--pc)) 10px;
    grid-template-rows: repeat(3, var(--pc));
    gap: 5px;
    /* the sticky confirm button sits at the panel's bottom: scrolling to the grid keeps it clear */
    scroll-margin-bottom: 84px;
  }
  .bt-dest-grid[data-stacked='true'] {
    grid-template-columns: repeat(3, var(--pc));
    grid-template-rows: 10px repeat(3, var(--pc));
  }
  .bt-dest-grid[data-stacked='true'] .bt-dest-cell {
    grid-row-start: auto;
  }
  .bt-dest-net {
    grid-column: 4;
    grid-row: 1 / 4;
    border-radius: 5px;
    background: repeating-linear-gradient(0deg, var(--ink) 0 4px, transparent 4px 8px);
    opacity: 0.55;
  }
  .bt-dest-grid[data-stacked='true'] .bt-dest-net {
    grid-column: 1 / 4;
    grid-row: 1;
    background: repeating-linear-gradient(90deg, var(--ink) 0 4px, transparent 4px 8px);
  }
  .bt-dest-cell {
    position: relative;
    border: 2.5px solid var(--ink);
    border-radius: 10px;
    background: var(--tile-a, #d9f99d);
    padding: 0;
    cursor: pointer;
    min-width: 0;
  }
  .bt-dest-cell:disabled {
    cursor: default;
    opacity: 0.35;
    background: rgba(0, 0, 0, 0.06);
  }
  .bt-dest-cell[data-picked='true'] {
    box-shadow: 0 0 0 3px #f2c94c;
    background: #fff4a8;
  }
  .bt-dest-cell .bt-cb {
    inset: 4px 4px auto 4px;
  }
  .bt-dest-me {
    position: absolute;
    left: 50%;
    bottom: 6px;
    transform: translateX(-50%);
    font-size: 14px;
    color: var(--ink);
  }

  /* S2: battle log (chat bubbles, avatar on the left, ours blue, theirs red) */
  .bt-log-fab {
    position: absolute;
    z-index: 30;
    top: 50px;
    right: 8px;
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    padding: 0;
    font-size: 18px;
    background: #fff;
    border: 2.5px solid var(--ink);
    border-radius: 50%;
    box-shadow: 0 3px 0 var(--ink);
    cursor: pointer;
  }
  .bt-log-fab b {
    position: absolute;
    top: -6px;
    right: -6px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 9px;
    background: #ef4444;
    color: #fff;
    font: 800 10px/18px system-ui, sans-serif;
    text-align: center;
  }
  .bt-log-scrim {
    position: fixed;
    inset: 0;
    z-index: 44;
    background: rgba(15, 23, 42, 0.35);
  }
  .bt-log {
    position: fixed;
    z-index: 45;
    left: 0;
    right: 0;
    bottom: 0;
    height: 78dvh;
    display: flex;
    flex-direction: column;
    background: var(--paper);
    border: 4px solid var(--ink);
    border-bottom: 0;
    border-radius: 22px 22px 0 0;
    padding-bottom: env(safe-area-inset-bottom);
  }
  @media (min-width: 900px) {
    .bt-log {
      left: auto;
      top: calc(var(--site-h, 77px) + 8px);
      right: 8px;
      bottom: 8px;
      width: 340px;
      height: auto;
      border-bottom: 4px solid var(--ink);
      border-radius: 22px;
    }
    .bt-log-scrim {
      background: transparent;
    }
  }
  .bt-log-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 2px solid rgba(0, 0, 0, 0.08);
  }
  .bt-log-head strong {
    flex: 1;
    font-size: 15px;
  }
  .bt-log-x {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 2.5px solid var(--ink);
    background: #fff;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
  }
  .bt-log-filters {
    display: flex;
    gap: 6px;
    padding: 8px 12px;
  }
  .bt-log-chip {
    padding: 5px 10px;
    border-radius: 999px;
    border: 2px solid var(--ink);
    background: #fff;
    font: 700 12px/1 inherit;
    cursor: pointer;
  }
  .bt-log-chip[aria-pressed='true'] {
    background: var(--gold, #f2c94c);
  }
  .bt-log-list {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bt-log-empty {
    margin: 24px auto;
    opacity: 0.6;
    font-size: 13px;
  }
  .bt-log-turn {
    align-self: center;
    margin: 6px 0 2px;
    font-size: 10px;
    letter-spacing: 1px;
    opacity: 0.6;
  }
  .bt-log-msg {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    min-width: 0;
  }
  .bt-log-av {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 9px;
    background: rgba(0, 0, 0, 0.06);
    object-fit: contain;
    image-rendering: pixelated;
  }
  .bt-log-bub {
    flex: 1;
    min-width: 0;
    padding: 7px 10px;
    border-radius: 4px 14px 14px 14px;
    border-left: 4px solid rgb(79, 140, 255);
    background: rgba(79, 140, 255, 0.14);
    font-size: 12px;
  }
  .bt-log-msg[data-side='1'] .bt-log-bub {
    border-left-color: rgb(239, 83, 80);
    background: rgba(239, 83, 80, 0.13);
  }
  .bt-log-hd {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font-weight: 800;
    min-width: 0;
  }
  .bt-log-hd span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bt-log-hd small {
    flex: none;
    font-weight: 600;
    opacity: 0.6;
  }
  .bt-log-bub ul {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 2px;
  }
  .bt-log-bub li {
    display: flex;
    gap: 6px;
    align-items: baseline;
    min-width: 0;
  }
  .bt-log-txt {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .bt-log-src {
    display: inline-block;
    margin-left: 6px;
    padding: 0 6px;
    border-radius: 8px;
    background: rgba(0, 0, 0, 0.08);
    font-style: normal;
    font-size: 10px;
  }
  .bt-log-bub b {
    flex: none;
    white-space: nowrap;
  }
  .bt-log-bub b[data-tone='dmg'] {
    color: #b91c1c;
  }
  .bt-log-bub b[data-tone='heal'],
  .bt-log-bub b[data-tone='up'] {
    color: #15803d;
  }
  .bt-log-bub b[data-tone='down'] {
    color: #b45309;
  }

  /* S2: field-wide effects beside the Poké Ball */
  .bt-fieldfx {
    position: absolute;
    z-index: 6;
    left: 50%;
    top: 6px;
    transform: translateX(-50%);
    display: flex;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    max-width: calc(100% - 96px);
    flex-wrap: wrap;
    justify-content: center;
    pointer-events: auto;
  }
  .bt-fieldfx li {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px 6px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: #fff;
    font: 800 11px/1 system-ui, sans-serif;
  }
  .bt-fieldfx li[data-side='0'] {
    border-color: rgb(79, 140, 255);
  }
  .bt-fieldfx li[data-side='1'] {
    border-color: rgb(239, 83, 80);
  }

  .bt-cd-others {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 1px;
    font-size: 11px;
    color: #374151;
  }
  .bt-cd-others li {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* S3: floating numbers overlay */
  .bt-fieldfx li { position: relative; }
  .bt-fieldfx .bt-fx-ring { position: absolute; inset: -3px; width: calc(100% + 6px); height: calc(100% + 6px); transform: rotate(-90deg); pointer-events: none; }
  .bt-fieldfx .bt-fx-ring circle { fill: none; stroke: #fbbf24; stroke-width: 3; stroke-linecap: round; stroke-dasharray: 100.5; stroke-dashoffset: calc(100.5 * (1 - var(--turns, 1))); }
  .bt-fieldfx li:not([style*='--turns']) .bt-fx-ring { display: none; }
  .bt-fieldfx li[data-last='true'] { animation: bt-fx-last 0.9s ease-in-out infinite; }
  @keyframes bt-fx-last { 50% { transform: scale(1.14); filter: drop-shadow(0 0 6px #fbbf24); } }
  .bt-fx-css { position: absolute; inset: 0; z-index: 22; pointer-events: none; opacity: 0; }
  .bt-auto-bar {
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 32;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    border-radius: 999px;
    background: rgba(255, 253, 245, 0.94);
    border: 2.5px solid var(--ink);
    box-shadow: 0 3px 0 var(--ink);
  }
  .bt-auto-btn {
    height: 28px;
    min-width: 32px;
    padding: 0 8px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--ink);
    font-size: 12px;
    font-weight: 900;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .bt-auto-btn[data-on='true'] {
    background: #22c55e;
    color: #14251b;
  }
  .bt-auto-btn[data-speed='true'] {
    background: #fde047;
    color: var(--ink);
  }
  .bt-auto-notice {
    position: absolute;
    top: 44px;
    left: 8px;
    z-index: 32;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(31, 23, 48, 0.9);
    color: #fff;
    font-size: 11px;
    font-weight: 800;
    pointer-events: none;
  }
  @media (max-width: 640px) {
    .bt-auto-bar { top: 50%; left: 6px; transform: translateY(-50%); gap: 2px; padding: 2px; }
    .bt-auto-btn { height: 26px; min-width: 26px; padding: 0 6px; font-size: 11px; }
    .bt-auto-notice { top: calc(50% + 20px); left: 6px; }
  }
  .bt-growth {
    margin: 10px 0;
    padding: 10px;
    border-radius: 12px;
    background: rgba(59, 130, 246, 0.1);
    border: 2px solid rgba(43, 29, 69, 0.2);
    text-align: left;
  }
  .bt-growth h3 {
    margin: 0 0 6px;
    font-size: 13px;
    font-weight: 900;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
  }
  .bt-growth h3 small {
    font-size: 11px;
    font-weight: 700;
    opacity: 0.78;
  }
  .bt-growth ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .bt-growth li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
  .bt-gr-name { font-weight: 800; margin-right: auto; }
  .bt-gr-exp { color: #1d4ed8; font-weight: 900; }
  .bt-gr-tp {
    padding: 1px 6px;
    border-radius: 999px;
    background: #fef08a;
    color: #2b1d45;
    font-weight: 900;
  }
  .bt-gr-ev {
    padding: 1px 6px;
    border-radius: 999px;
    background: #c7d2fe;
    color: #1e1b4b;
    font-weight: 900;
  }
  .bt-gr-lv {
    font-style: normal;
    padding: 1px 6px;
    border-radius: 999px;
    background: #4ade80;
    color: #14532d;
    font-weight: 900;
  }
  .bt-fnums {
    position: absolute;
    inset: 0;
    z-index: 26;
    pointer-events: none;
    overflow: hidden;
  }
  .bt-fnum {
    position: absolute;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    white-space: nowrap;
    font-weight: 900;
    text-shadow: 0 2px 0 #111827, 0 0 6px rgba(0, 0, 0, 0.55);
    color: #fff;
  }
  .bt-fnum[data-size='sm'] b { font-size: 16px; }
  .bt-fnum[data-size='md'] b { font-size: 22px; }
  .bt-fnum[data-size='lg'] b { font-size: 30px; }
  .bt-fnum[data-tone='crit'] b { color: #fde047; }
  .bt-fnum[data-tone='super'] b { color: #fb923c; }
  .bt-fnum[data-tone='dmg'] b { color: #f87171; }
  .bt-fnum[data-tone='indirect'] b { color: #fca5a5; }
  .bt-fnum[data-tone='heal'] b, .bt-fnum[data-tone='up'] b { color: #4ade80; }
  .bt-fnum[data-tone='down'] b { color: #fbbf24; }
  .bt-fnum[data-tone='miss'] b { color: #e2e8f0; }
  .bt-fnum small {
    font-size: 10px;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.78);
    color: #f8fafc;
    text-shadow: none;
  }
`
