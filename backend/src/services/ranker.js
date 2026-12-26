const stopWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how", "in",
  "is", "it", "of", "on", "or", "that", "the", "this", "to", "was", "what",
  "when", "where", "which", "who", "why", "with"
]);

export function tokenize(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter((term) => !stopWords.has(term));
}

export function rankDocuments(query, documents) {
  const queryTerms = [...new Set(tokenize(query))];
  const tokenizedDocuments = documents.map((document) => tokenize(document));
  const lengths = tokenizedDocuments.map((tokens) => tokens.length);
  const averageLength = lengths.reduce((sum, length) => sum + length, 0) / (lengths.length || 1);
  const k1 = 1.2;
  const b = 0.75;

  return tokenizedDocuments.map((tokens, index) => {
    const frequencies = new Map();
    for (const token of tokens) frequencies.set(token, (frequencies.get(token) || 0) + 1);
    const matchedTerms = queryTerms.filter((term) => frequencies.has(term));
    let score = 0;

    for (const term of queryTerms) {
      const termFrequency = frequencies.get(term) || 0;
      if (!termFrequency) continue;
      const documentFrequency = tokenizedDocuments.reduce(
        (count, document) => count + Number(document.includes(term)),
        0
      );
      const inverseDocumentFrequency = Math.log(
        1 + (documents.length - documentFrequency + 0.5) / (documentFrequency + 0.5)
      );
      const lengthFactor = termFrequency + k1 * (1 - b + b * lengths[index] / (averageLength || 1));
      score += inverseDocumentFrequency * termFrequency * (k1 + 1) / lengthFactor;
    }

    return { index, score, matchedTerms };
  }).sort((left, right) => right.score - left.score);
}
