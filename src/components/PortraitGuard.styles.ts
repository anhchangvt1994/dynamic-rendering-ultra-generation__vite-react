import styled from 'styled-components'

export const GuardStyle = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 20px;
  padding: max(24px, env(safe-area-inset-top)) 28px max(24px, env(safe-area-inset-bottom));
  background: #3b2a52;
  color: #fff;
  text-align: center;
  touch-action: none;
  user-select: none;
  .device {
    display: grid;
    width: 76px;
    height: 104px;
    place-items: center;
    border: 5px solid #ffd24a;
    border-radius: 16px;
    color: #ffd24a;
    font-size: 68px;
    line-height: 1;
    transform: rotate(90deg);
    animation: portrait-rotate-hint 1.8s ease-in-out infinite;
  }
  strong {
    max-width: 22ch;
    font-size: clamp(20px, 5vw, 28px);
    line-height: 1.2;
  }
  @keyframes portrait-rotate-hint {
    50% { transform: rotate(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .device { animation: none; }
  }
`
