export function required(value, label) {
  return value?.trim()
    ? { valid: true, error: null }
    : { valid: false, error: `${label} is required.` };
}

export function coordinates(lat, lon) {
  return Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
    ? { valid: true, error: null }
    : {
        valid: false,
        error: "Coordinates must be valid latitude/longitude values.",
      };
}

export function stopSequence(stopIds, { allowEmpty = true } = {}) {
  const ids = stopIds.map((id) => id.trim());
  if (!allowEmpty && ids.length === 0)
    return { valid: false, error: "At least one stop is required." };
  if (ids.some((id) => !id))
    return {
      valid: false,
      error: "Every sequence row must contain a Stop ID.",
    };
  if (new Set(ids).size !== ids.length)
    return {
      valid: false,
      error: "A stop may only appear once in a sequence.",
    };
  return { valid: true, error: null };
}

export function tripIds(ids) {
  if (!Array.isArray(ids) || ids.length < 2)
    return { valid: false, error: "At least two trip IDs are required." };
  if (
    ids.some((id) => !id?.trim()) ||
    new Set(ids.map((id) => id.trim())).size !== ids.length
  )
    return { valid: false, error: "Trip IDs must be non-empty and unique." };
  return { valid: true, error: null };
}
