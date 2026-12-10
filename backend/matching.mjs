import { comparePhotos } from './visual.mjs';

const STOP_WORDS = new Set([
  'the',
  'and',
  'with',
  'near',
  'from',
  'that',
  'this',
  'for',
  'was',
  'were',
  'have',
  'left',
  'found',
  'lost',
  'item',
  'unspecified',
]);

function tokenize(text) {
  if (typeof text !== 'string') return new Set();
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function jaccardPercent(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  if (union === 0) return 0;
  return Math.round((intersection / union) * 100);
}

export function computeDeterministicMatch(lostReport, foundReport) {
  const categoryScore =
    lostReport.category.trim().toLowerCase() ===
    foundReport.category.trim().toLowerCase()
      ? 100
      : 30;

  const lostTextTokens = tokenize(
    `${lostReport.title} ${lostReport.brand_model} ${lostReport.color} ${lostReport.distinguishing_marks}`
  );
  const foundTextTokens = tokenize(
    `${foundReport.title} ${foundReport.brand_model} ${foundReport.color} ${foundReport.distinguishing_marks}`
  );
  const textScore = jaccardPercent(lostTextTokens, foundTextTokens);

  const lostLocTokens = tokenize(lostReport.location);
  const foundLocTokens = tokenize(foundReport.location);
  let locationScore = jaccardPercent(lostLocTokens, foundLocTokens);
  if (
    locationScore < 70 &&
    lostReport.location &&
    foundReport.location &&
    (lostReport.location.toLowerCase().includes(foundReport.location.toLowerCase()) ||
      foundReport.location.toLowerCase().includes(lostReport.location.toLowerCase()))
  ) {
    locationScore = Math.max(locationScore, 75);
  }

  const lostTime = Date.parse(lostReport.date_time);
  const foundTime = Date.parse(foundReport.date_time);
  const hasIncidentTimes = Number.isFinite(lostTime) && Number.isFinite(foundTime);
  const diffHours = hasIncidentTimes ? Math.abs(foundTime - lostTime) / 3_600_000 : 0;
  const timeScore = !hasIncidentTimes ? 30 : Math.max(
    10,
    Math.round(100 - Math.min(diffHours / (24 * 14), 1) * 90)
  );

  const imageScore = comparePhotos(
    lostReport.image_features ? JSON.parse(lostReport.image_features) : null,
    foundReport.image_features ? JSON.parse(foundReport.image_features) : null
  );
  const modelTokens = (value) => [...tokenize(value)].filter((token) => /[a-z]/.test(token) && /[0-9]/.test(token));
  const lostModels = modelTokens(lostReport.brand_model);
  const foundModels = modelTokens(foundReport.brand_model);
  const modelConflict = lostModels.length > 0 && foundModels.length > 0 &&
    !lostModels.some((model) => foundModels.includes(model));
  const modelAgreement = lostModels.some((model) => foundModels.includes(model));
  const overallScore = Math.round(imageScore === null
    ? categoryScore * 0.25 + textScore * 0.45 + locationScore * 0.20 + timeScore * 0.10
    : categoryScore * 0.15 + textScore * 0.35 + locationScore * 0.12 + timeScore * 0.08 + imageScore * 0.30);
  const eligible = categoryScore === 100 && !modelConflict &&
    (textScore >= 28 || modelAgreement || (imageScore !== null && imageScore >= 93)) &&
    (imageScore === null || imageScore >= 65 || modelAgreement) &&
    (!hasIncidentTimes || (foundTime >= lostTime - 2 * 3_600_000 && diffHours <= 24 * 30));

  const sharedKeywords = [];
  for (const t of lostTextTokens) {
    if (foundTextTokens.has(t)) sharedKeywords.push(t);
  }

  const highlights = [];
  if (imageScore !== null) highlights.push(`Photo similarity: ${imageScore}%`);
  if (hasIncidentTimes) highlights.push('Compared the reported incident times');
  if (categoryScore === 100) {
    highlights.push(`Same category: ${lostReport.category}`);
  }
  if (sharedKeywords.length > 0) {
    highlights.push(
      `Shared descriptors: ${sharedKeywords.slice(0, 5).join(', ')}`
    );
  }
  if (locationScore >= 40) {
    highlights.push(
      `Location overlap between "${lostReport.location}" and "${foundReport.location}"`
    );
  }
  if (highlights.length === 0) {
    highlights.push('Submitted within active matching window');
  }

  const distanceLabel =
    locationScore >= 75
      ? 'Same area / venue'
      : locationScore >= 35
        ? 'Nearby location tokens'
        : 'Regional match';

  const timeDeltaLabel =
    !hasIncidentTimes ? 'Incident time unavailable' : diffHours < 1
      ? '< 1 hr apart'
      : diffHours < 24
        ? `${Math.round(diffHours)} hrs apart`
        : `${Math.round(diffHours / 24)} days apart`;

  return {
    overallScore,
    imageScore,
    eligible,
    categoryScore,
    textScore,
    locationScore,
    timeScore,
    distanceLabel,
    timeDeltaLabel,
    highlights,
  };
}
