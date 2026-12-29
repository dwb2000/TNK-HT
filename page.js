"use strict";

const form = document.getElementById("predict-form");
const calculate = document.getElementById("calculate");
const probability = document.getElementById("probability");
const resultState = document.getElementById("result-state");
const fill = document.getElementById("probability-fill");
const message = document.getElementById("form-message");
const shapPanel = document.getElementById("shap-panel");

const languageGroup = document.querySelector(".languages");
const languageButtons = languageGroup.querySelectorAll("button");
const translations = Array.from(document.querySelectorAll("[data-en], [data-en-label]"), element => {
  const property = element.hasAttribute("data-en-label") ? "ariaLabel"
    : element.tagName === "META" ? "content" : "textContent";
  return { element, property, zh: element[property], en: element.dataset.enLabel || element.dataset.en };
});

const states = {
  pending: ["正在计算…", "Calculating…"],
  offline: ["预测服务尚未接入", "Prediction service not connected"],
  waiting: ["等待输入", "Waiting for input"],
  invalid: ["等待有效输入", "Waiting for valid input"],
  changed: ["输入已修改，请重新计算", "Inputs changed. Calculate again."],
  ready: ["XGBoost 模型估计值", "XGBoost estimate"],
};
const errors = {
  none: ["", ""],
  offline: ["当前仅展示界面，预测服务尚未接入。请勿输入真实患者数据。", "Interface preview only. The prediction service is not connected. Do not enter patient data."],
  network: ["无法连接预测服务，请稍后重试。", "Unable to reach the prediction service. Try again later."],
  limit: ["请求过于频繁，请稍后再试。", "Too many requests. Please try again in a minute."],
  required: ["请按标注单位完整填写 11 项。", "Enter all 11 values in the units shown."],
  nihss: ["NIHSS 评分须为 0 至 42 的整数。", "The NIHSS score must be a whole number from 0 to 42."],
  number: ["请输入有效的非负数值。", "Enter a valid nonnegative number."],
  range: ["输入值超出计算范围。", "The input is outside the supported numeric range."],
  failed: ["计算失败，请检查输入。", "Calculation failed. Check your inputs."],
};
let language = "zh-CN";
let state = "waiting";
let errorKey = "none";
let explanation = null;
let activeRequest = null;
const endpoint = document.querySelector('meta[name="prediction-api"]').content;

function updateStatus() {
  const index = language === "en" ? 1 : 0;
  resultState.textContent = states[state][index];
  message.textContent = errors[errorKey][index];
}

function setLanguage(lang) {
  language = lang;
  document.documentElement.lang = lang;
  for (const button of languageButtons) button.setAttribute("aria-pressed", String(button.lang === lang));
  for (const item of translations) item.element[item.property] = lang === "en" ? item.en : item.zh;
  updateStatus();
  if (explanation) showExplanation(explanation);
}

languageGroup.hidden = false;
for (const button of languageButtons) {
  button.addEventListener("click", () => setLanguage(button.lang));
}

function clearResult(nextState, error = "none") {
  activeRequest?.abort();
  activeRequest = null;
  calculate.disabled = !endpoint;
  probability.value = "—";
  fill.style.width = "0%";
  explanation = null;
  shapPanel.hidden = true;
  document.getElementById("shap-rows").replaceChildren();
  document.querySelector("#shap-force > g")?.remove();
  for (const id of ["shap-base", "shap-prediction"]) document.getElementById(id).textContent = "";
  state = nextState;
  errorKey = error;
  updateStatus();
}

function showExplanation({ fields, margin, baseValue, contributions }) {
  const entries = fields.map(field => ({
    code: field.id,
    label: field.labels[0].textContent.trim(),
    raw: `${field.value} ${document.getElementById(`${field.id}-unit`).textContent}`,
    shap: contributions[field.id],
  })).sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap));

  document.getElementById("shap-base").textContent = baseValue.toFixed(4);
  document.getElementById("shap-prediction").textContent = margin.toFixed(4);
  renderForcePlot(document.getElementById("shap-force"), entries, baseValue, margin);
  const rows = entries.map(entry => {
    const row = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = entry.label;
    const raw = document.createElement("td");
    raw.textContent = entry.raw;
    const value = document.createElement("td");
    value.textContent = signedShap(entry.shap);
    if (Math.abs(entry.shap) >= 0.00005) value.className = entry.shap > 0 ? "push-up" : "push-down";
    row.append(label, raw, value);
    return row;
  });
  document.getElementById("shap-rows").replaceChildren(...rows);
  shapPanel.hidden = false;
}

const fields = [...form.querySelectorAll('input[type="number"]')];
if (!endpoint) {
  clearResult("offline", "offline");
  for (const field of fields) field.disabled = true;
  form.querySelector('button[type="reset"]').disabled = true;
} else {
  const percent = new Intl.NumberFormat("en", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  // Use the HTML constraints with messages in the selected language.
  form.noValidate = true;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const invalid = fields.find(field => !field.validity.valid);
    if (invalid) {
      const { valueMissing, badInput } = invalid.validity;
      const reason = valueMissing && !badInput ? "required" : invalid.id === "NIHSS" ? "nihss" : "number";
      clearResult("invalid", reason);
      invalid.focus();
      return;
    }

    const values = Object.fromEntries(fields.map(field => [field.id, field.valueAsNumber]));
    clearResult("pending");
    calculate.disabled = true;
    const controller = new AbortController();
    activeRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values), signal: controller.signal, credentials: "omit",
        cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
      });
      if (activeRequest !== controller) return;
      if (!response.ok) {
        const reason = {400: "number", 422: "range", 429: "limit"}[response.status] || "network";
        clearResult("invalid", reason);
        return;
      }
      const estimate = await response.json();
      if (activeRequest !== controller) return;
      const { probability: p, margin, baseValue, contributions } = estimate;
      if (![p, margin, baseValue].every(Number.isFinite) || p < 0 || p > 1 ||
          !fields.every(field => Number.isFinite(contributions?.[field.id]))) {
        clearResult("invalid", "failed");
        return;
      }
      explanation = { fields, margin, baseValue, contributions };
      showExplanation(explanation);
      probability.value = percent.format(estimate.probability);
      fill.style.width = `${estimate.probability * 100}%`;
      state = "ready";
      errorKey = "none";
      updateStatus();
      if (window.matchMedia("(max-width: 660px)").matches) {
        probability.scrollIntoView({ block: "center" });
      }
    } catch {
      if (activeRequest === controller) clearResult("invalid", "network");
    } finally {
      clearTimeout(timeout);
      if (activeRequest === controller) {
        activeRequest = null;
        calculate.disabled = false;
      }
    }
  });

  form.addEventListener("input", () => {
    if (activeRequest || state === "ready") clearResult("changed");
    else if (errorKey !== "none") clearResult("waiting");
  });

  form.addEventListener("reset", () => clearResult("waiting"));
  calculate.disabled = false;
}
