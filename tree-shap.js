"use strict";

function treeShap(values, model) {
  const contributions = Array(model.features.length).fill(0);
  let baseValue = xgboostBaseMargin(model);

  model.trees.forEach((tree, treeIndex) => {
    const covers = model.covers[treeIndex];
    const features = [...new Set(tree.filter(Array.isArray).map(node => node[0]))];
    const bits = new Map(features.map((feature, index) => [feature, 1 << index]));
    const coalitionCount = 1 << features.length;

    // For an unknown split feature, average both paths by their training cover.
    function expectedValue(index, known) {
      const node = tree[index];
      if (!Array.isArray(node)) return Math.fround(node);

      const [feature, threshold, left, right] = node;
      if (known & bits.get(feature)) {
        return expectedValue(values[feature] < Math.fround(threshold) ? left : right, known);
      }
      return (covers[left] * expectedValue(left, known) + covers[right] * expectedValue(right, known)) / covers[index];
    }

    const expectations = Array.from({ length: coalitionCount }, (_, known) => expectedValue(0, known));
    baseValue += expectations[0];
    features.forEach((feature, index) => {
      const bit = 1 << index;
      for (let known = 0; known < coalitionCount; known++) {
        if (known & bit) continue;
        let count = 0;
        for (let bitsLeft = known; bitsLeft; bitsLeft &= bitsLeft - 1) count++;

        // SHAP weight: |S|! (n - |S| - 1)! / n!, for n distinct split features.
        let combinations = 1;
        for (let i = 1; i <= count; i++) combinations *= (features.length - i) / i;
        const weight = 1 / (features.length * combinations);
        contributions[feature] += weight * (expectations[known | bit] - expectations[known]);
      }
    });
  });

  return { baseValue, contributions };
}
