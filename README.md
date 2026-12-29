# TNK-HT

[打开双语预测工具 · Open the bilingual calculator](https://dwb2000.github.io/TNK-HT/)

## 中文

本工具展示替奈普酶静脉溶栓后出血转化的 XGBoost 模型估计概率、单次预测的 SHAP 力图和 11 项变量贡献。选择页面右上角的语言按钮可切换中文和英文。

按页面单位填写原始数值。浏览器使用训练集均值和标准差进行标准化，输入不作缩尾。SHAP 贡献以对数优势表示，反映模型对当前输入的计算结果，不能据此推断因果关系。

本仓库公开模型树、标准化参数、SHAP 计算权重和网页代码，不含患者原始记录。页面在浏览器内计算，不向服务器发送输入值。独立临床验证尚未确认，请勿用于诊疗决策。

## English

The calculator displays the estimated probability of hemorrhagic transformation after intravenous tenecteplase, a SHAP force plot and contributions from all 11 predictors. Use the language selector to switch between Chinese and English.

Enter raw values in the units shown. The browser standardizes them using training means and standard deviations without winsorization. SHAP values describe contributions to the model's log-odds for that input. They do not establish causality.

The repository includes the trained trees, scaling parameters, SHAP cover weights and web code. It contains no individual patient records. All calculations run in the browser. Input values are not sent to a server. Independent clinical validation has not been confirmed. Do not use this estimate for clinical decisions.
