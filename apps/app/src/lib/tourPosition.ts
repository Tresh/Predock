export interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TooltipLayout {
  boxLeft: number;
  boxTop: number;
  boxWidth: number;
  arrowPlacement: 'top' | 'bottom';
  arrowLeftOffset: number;
}

export function calculateTooltipPosition(
  target: TargetRect,
  viewportWidth: number,
  viewportHeight: number,
  estimatedBoxHeight = 148,
): TooltipLayout {
  const margin = 12;
  const maxBoxWidth = Math.min(340, Math.max(240, viewportWidth - margin * 2));
  const targetCenterX = target.left + target.width / 2;

  let boxLeft = targetCenterX - maxBoxWidth / 2;
  boxLeft = Math.max(margin, Math.min(boxLeft, viewportWidth - maxBoxWidth - margin));

  const spaceBelow = viewportHeight - (target.top + target.height);
  const spaceAbove = target.top;
  const gapWithArrow = 18;
  const needed = estimatedBoxHeight + gapWithArrow + margin;

  let arrowPlacement: 'top' | 'bottom' = 'top';
  let boxTop = target.top + target.height + gapWithArrow;

  if (
    (spaceBelow < needed && spaceAbove > spaceBelow) ||
    (spaceAbove >= needed && spaceAbove > spaceBelow * 1.35)
  ) {
    arrowPlacement = 'bottom';
    boxTop = Math.max(margin, target.top - estimatedBoxHeight - gapWithArrow);
  } else {
    boxTop = Math.min(
      viewportHeight - estimatedBoxHeight - margin,
      Math.max(margin, boxTop),
    );
  }

  const rawArrowOffset = targetCenterX - boxLeft;
  const arrowLeftOffset = Math.max(24, Math.min(maxBoxWidth - 24, rawArrowOffset));

  return {
    boxLeft,
    boxTop,
    boxWidth: maxBoxWidth,
    arrowPlacement,
    arrowLeftOffset,
  };
}
