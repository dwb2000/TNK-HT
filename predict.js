"use strict";

function xgboostBaseMargin(model) {
  return Math.fround(Math.log(model.baseScore / (1 - model.baseScore)));
}

function predictHemorrhagicTransformation(rawValues, model) {
  const values = model.features.map(({ code, mean, scale }) => {
    if (!Number.isFinite(rawValues[code])) {
      throw new RangeError(`${code} 需要有效数值`);
    }
    const standardized = Math.fround((rawValues[code] - mean) / scale);
    if (!Number.isFinite(standardized)) {
      throw new RangeError(`${code} 的数值超出计算范围`);
    }
    return standardized;
  });

  // XGBoost numeric splits use a strict < comparison on float32 values.
  let margin = xgboostBaseMargin(model);
  for (const tree of model.trees) {
    let node = tree[0];
    while (Array.isArray(node)) {
      const [feature, split, left, right] = node;
      node = tree[values[feature] < Math.fround(split) ? left : right];
    }
    margin = Math.fround(margin + Math.fround(node));
  }
  return { probability: Math.fround(1 / (1 + Math.exp(-margin))), margin, values };
}
