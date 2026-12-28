/**
 * Zero-Allocation Largest-Triangle-Three-Buckets (LTTB) Downsampler
 *
 * Compresses high-frequency rolling telemetry (e.g., 60,000+ samples) down to
 * display bucket density (e.g., 512 points) directly into pre-allocated typed
 * arrays while preserving narrow transient spikes and threshold breaches.
 */

export function downsampleLttb(timestampsNs, values, length, threshold, outTimestampsNs, outValues) {
  if (!timestampsNs || !values || !outTimestampsNs || !outValues) return 0;
  const safeLength = Math.min(Number(length) || 0, timestampsNs.length, values.length);
  const outCap = Math.min(outTimestampsNs.length, outValues.length);
  const safeThreshold = Math.floor(Number(threshold) || 0);
  if (safeLength <= 0 || safeThreshold <= 0 || outCap <= 0) return 0;

  if (safeThreshold >= safeLength || safeThreshold < 3 || outCap < 3) {
    const count = Math.min(safeLength, safeThreshold, outCap);
    for (let i = 0; i < count; i += 1) {
      outTimestampsNs[i] = timestampsNs[i];
      outValues[i] = values[i];
    }
    return count;
  }

  const outCount = Math.min(safeThreshold, outCap);
  const every = (safeLength - 2) / (outCount - 2);
  const originX = timestampsNs[0];

  // Always preserve first point
  let a = 0;
  outTimestampsNs[0] = timestampsNs[0];
  outValues[0] = values[0];
  let outIdx = 1;

  for (let i = 0; i < outCount - 2; i += 1) {
    // Average point for next bucket
    let avgRangeStart = Math.floor((i + 1) * every) + 1;
    let avgRangeEnd = Math.floor((i + 2) * every) + 1;
    if (avgRangeEnd >= safeLength) avgRangeEnd = safeLength;
    const avgRangeLength = Math.max(1, avgRangeEnd - avgRangeStart);

    let avgX = 0;
    let avgY = 0;
    for (let j = avgRangeStart; j < avgRangeEnd; j += 1) {
      avgX += Number(timestampsNs[j] - originX);
      avgY += values[j];
    }
    avgX /= avgRangeLength;
    avgY /= avgRangeLength;

    // Range for current bucket
    const rangeOffs = Math.floor(i * every) + 1;
    const rangeTo = Math.min(safeLength - 1, Math.floor((i + 1) * every) + 1);

    const pointAX = Number(timestampsNs[a] - originX);
    const pointAY = values[a];

    let maxArea = -1;
    let nextA = rangeOffs;

    for (let j = rangeOffs; j < rangeTo; j += 1) {
      const pointBX = Number(timestampsNs[j] - originX);
      const pointBY = values[j];
      const area = Math.abs(
        (pointAX - avgX) * (pointBY - pointAY) - (pointAX - pointBX) * (avgY - pointAY)
      );
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }

    outTimestampsNs[outIdx] = timestampsNs[nextA];
    outValues[outIdx] = values[nextA];
    outIdx += 1;
    a = nextA;
  }

  // Always preserve last point
  outTimestampsNs[outIdx] = timestampsNs[safeLength - 1];
  outValues[outIdx] = values[safeLength - 1];
  return outIdx + 1;
}

export function verifySpikePreservation(rawValues, rawLength, downsampledValues, downsampledLength, spikeThreshold) {
  let rawSpikes = 0;
  let rawPeak = -Infinity;
  for (let i = 0; i < rawLength; i += 1) {
    const v = rawValues[i];
    if (v > rawPeak) rawPeak = v;
    if (v >= spikeThreshold) rawSpikes += 1;
  }

  let preservedSpikes = 0;
  let downPeak = -Infinity;
  for (let i = 0; i < downsampledLength; i += 1) {
    const v = downsampledValues[i];
    if (v > downPeak) downPeak = v;
    if (v >= spikeThreshold) preservedSpikes += 1;
  }

  return {
    rawSpikes,
    preservedSpikes,
    rawPeak,
    downPeak,
    compressionRatioPct: rawLength > 0 ? Number((((rawLength - downsampledLength) / rawLength) * 100).toFixed(2)) : 0,
    spikePreserved: rawSpikes === 0 || preservedSpikes > 0,
  };
}
