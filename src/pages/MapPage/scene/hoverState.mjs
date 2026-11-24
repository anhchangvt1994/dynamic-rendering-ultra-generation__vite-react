/**
 * The target to keep hovered: a new hit wins; a raycast miss keeps the previous
 * one only while the pointer is still on it (it jumps and bobs under the
 * pointer), and clears it once the pointer has left.
 */
export const retainHover = (previous, next, pointerOnPrevious) => next ?? (pointerOnPrevious ? previous : null)
