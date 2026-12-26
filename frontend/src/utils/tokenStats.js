/**
 * Calculates outline-relative token reduction strictly from /inspect outline token counts.
 * Note: This is NOT a full-page raw HTML token reduction metric.
 */
export function calculateOutlineTokenStats(outline, selectedSlice) {
  const safeOutline = Array.isArray(outline) ? outline : [];
  const outlineTokens = safeOutline.reduce((sum, slice) => {
    const value = Number(slice?.tokens);
    return sum + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);

  const selectedValue = Number(selectedSlice?.tokens);
  const selectedSliceTokens =
    Number.isFinite(selectedValue) && selectedValue > 0 ? selectedValue : 0;

  const savedTokens = Math.max(0, outlineTokens - selectedSliceTokens);
  const reductionPercent =
    outlineTokens > 0 ? Math.round((savedTokens / outlineTokens) * 100) : 0;

  return {
    outlineTokens,
    selectedSliceTokens,
    savedTokens,
    reductionPercent,
    sliceCount: safeOutline.length
  };
}
