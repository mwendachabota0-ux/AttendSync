/**
 * Face Matcher - KnoMiFACE-style face recognition
 * Uses cosine similarity for comparing face descriptors
 */

// Thresholds from KnoMiFACE
export const THRESHOLD_MATCH = 0.45;      // Score ≥ 0.45 → Confident match (GREEN)
export const THRESHOLD_UNCERTAIN = 0.33;   // Score 0.33–0.45 → Maybe? (YELLOW)

export interface MatchResult {
  match: boolean;
  uncertain: boolean;
  name: string | null;
  confidence: number;
  confidencePct: number;
  allScores: Array<{
    name: string;
    score: number;
    sampleCount: number;
  }>;
}

export interface Identity {
  name: string;
  centroid: number[];
  sampleCount: number;
}

/**
 * Calculate cosine similarity between two vectors
 * Formula: (A · B) / (|A| × |B|)
 * Result: 0.0 to 1.0 (1.0 = identical)
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] * a[i];
    magnitudeB += b[i] * b[i];
  }

  magnitudeA = Math.sqrt(magnitudeA);
  magnitudeB = Math.sqrt(magnitudeB);

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (magnitudeA * magnitudeB);
}

/**
 * Calculate Euclidean distance between two vectors
 * Used as alternative to cosine similarity
 */
export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }

  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }

  return Math.sqrt(sum);
}

/**
 * Match a single face embedding against all enrolled identities
 */
export function matchFace(
  embedding: number[],
  identities: Identity[],
  options?: { occluded?: boolean }
): MatchResult {
  if (identities.length === 0) {
    return {
      match: false,
      uncertain: false,
      name: null,
      confidence: 0,
      confidencePct: 0,
      allScores: [],
    };
  }

  // Calculate similarity to each identity
  const scores = identities.map((identity) => {
    const score = cosineSimilarity(embedding, identity.centroid);
    return {
      name: identity.name,
      score,
      sampleCount: identity.sampleCount,
    };
  });

  // Sort by score descending
  scores.sort((a, b) => b.score - a.score);

  const bestMatch = scores[0];
  let adjustedThreshold = THRESHOLD_MATCH;

  // Apply occlusion penalty (0.05) if part of face is hidden
  if (options?.occluded) {
    adjustedThreshold -= 0.05;
  }

  // Determine match status
  const isMatch = bestMatch.score >= adjustedThreshold;
  const isUncertain = !isMatch && bestMatch.score >= THRESHOLD_UNCERTAIN;

  return {
    match: isMatch,
    uncertain: isUncertain,
    name: isMatch || isUncertain ? bestMatch.name : null,
    confidence: bestMatch.score,
    confidencePct: Math.round(bestMatch.score * 100),
    allScores: scores,
  };
}

/**
 * Match multiple faces against all enrolled identities
 */
export function matchMultipleFaces(
  embeddings: number[][],
  identities: Identity[],
  options?: { occludedFlags?: boolean[] }
): { results: MatchResult[]; faceCount: number } {
  const results = embeddings.map((embedding, index) => {
    const occluded = options?.occludedFlags?.[index] ?? false;
    return matchFace(embedding, identities, { occluded });
  });

  return {
    results,
    faceCount: embeddings.length,
  };
}

/**
 * Calculate centroid (average) of multiple embeddings
 * This creates the "identity fingerprint" from multiple photos
 */
export function calculateCentroid(embeddings: number[][]): number[] {
  if (embeddings.length === 0) {
    throw new Error("Cannot calculate centroid of empty embeddings array");
  }

  if (embeddings.length === 1) {
    return [...embeddings[0]];
  }

  const dimension = embeddings[0].length;
  const centroid: number[] = new Array(dimension).fill(0);

  // Sum all embeddings
  for (const embedding of embeddings) {
    for (let i = 0; i < dimension; i++) {
      centroid[i] += embedding[i];
    }
  }

  // Divide by count to get average
  for (let i = 0; i < dimension; i++) {
    centroid[i] /= embeddings.length;
  }

  return centroid;
}

/**
 * Temporal smoothing to prevent flickering
 * Keeps last N results and uses majority vote
 */
export function smoothResults(
  history: (string | null)[],
  currentResult: string | null,
  windowSize: number = 5
): string | null {
  // Add current result to history
  const updatedHistory = [...history, currentResult].slice(-windowSize);

  // Count occurrences
  const counts = new Map<string, number>();
  for (const name of updatedHistory) {
    if (name) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }

  // Find majority
  let bestName: string | null = null;
  let bestCount = 0;

  for (const [name, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      bestName = name;
    }
  }

  // Require at least 3 out of 5 to be confident
  return bestCount >= 3 ? bestName : null;
}
