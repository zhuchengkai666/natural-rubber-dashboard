// Shared display rule. Do not change the domain to make zero visible.
export function isInteriorZero(min, max) {
  return Number.isFinite(min) && Number.isFinite(max) && min < 0 && max > 0;
}

export function zeroLineAttributes(axis = 'left') {
  // Keep the appearance with the SVG when it is copied out of the page.
  return {'data-value-zero':axis, style:'stroke:#747d86;stroke-width:2.2px;stroke-dasharray:none;vector-effect:non-scaling-stroke'};
}

export const zeroTickStyle = 'fill:#59636d;font-weight:700';
