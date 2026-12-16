# AKI Predictor

외상으로 입원한 환자가 앞으로 24시간 안에 급성신손상(AKI, KDIGO stage 1–3)을 겪을 확률을 계산하고, 그 확률을 올리거나 내린 요인을 SHAP 값으로 보여 주는 웹 대시보드입니다.

A browser-based dashboard that estimates the 24-hour risk of acute kidney injury in hospitalized trauma patients and explains each estimate with SHAP values.

**바로 쓰기: https://minutae1026.github.io/aki-predictor/**

> **연구용입니다. 임상 판단에 사용할 수 없습니다.**
> 전향적 검증을 거치지 않았고, 의료기기로 허가받은 소프트웨어가 아닙니다.

![AKI Predictor 화면](demo/AKI_Predictor_screenshot.png)

## 모델

아래 논문의 24시간·stage 1–3 XGBoost 모델을 그대로 옮긴 것입니다.

Yi Y, Tae M, Shin S, Choi SI. Predicting acute kidney injury in trauma using an extreme gradient boosting model. *Clin Kidney J.* 2025;18(4):sfaf002. [doi:10.1093/ckj/sfaf002](https://doi.org/10.1093/ckj/sfaf002)

- 개발 9,063명, 검증 2,624명 (2021년 8월을 기준으로 시간순 분할)
- 검증 AUROC 0.904
- 논문 기준 cutoff 0.008에서 민감도 73.9%, 특이도 90.4%
- 화면에서 특이도 95%, 97%, 99% 이상 기준도 고를 수 있습니다.

## 쓰는 법

- 페이지를 열어 환자 정보와 검사값을 넣으면 확률과 요인별 기여도가 바로 바뀝니다.
- `AKI_Predictor.html` 하나만 내려받아 열어도 똑같이 동작합니다. 인터넷 연결이 필요 없습니다.
- 계산은 모두 브라우저 안에서 이루어집니다. 입력한 값은 어디로도 전송되지 않습니다.

## 값을 넣는 기준

모델이 학습한 방식과 같게 넣어야 확률이 맞습니다.

- 검사값: 그날까지 잰 값 가운데 가장 최근 값을 넣습니다. 입원 후 한 번도 재지 않은 검사는 비워 둡니다.
- 약물, 수혈: 그날 투여했는지 여부입니다. 고르지 않으면 투여하지 않은 것으로 계산합니다.
- 소변 dipstick: −, ±, 1+, 2+, 3+, 4+
- 소변 현미경(/HPF): <1, 1–4, 5–9, 10–29, 30–99, >100
- `RBC transfusion`은 적혈구 수혈 여부입니다. 적혈구 수치가 아닙니다.

그날 잰 검사만 넣고 이전에 잰 검사를 비워 두면 확률이 실제보다 낮게 나옵니다.

## 이 저장소에 들어 있는 것

| 파일 | 내용 |
|---|---|
| `index.html`, `app.js` | 화면 |
| `aki_engine.js` | 트리 추론과 TreeSHAP 계산 |
| `aki_model.js` | 모델(트리 100개), 변수별 집계 통계, 검증 지표 |
| `AKI_Predictor.html` | 위 파일을 하나로 묶은 단일 파일 |

환자 단위 데이터는 들어 있지 않습니다. 포함된 통계는 변수별 중앙값, 1·99 백분위수, 결측률과 검증 지표뿐입니다. 화면의 예시 두 개는 실제 환자가 아닙니다. 예시 A는 학습 자료의 변수별 중앙값이고, 예시 B는 가상 환자입니다.

## 한계

- 한 기관의 후향 자료로 개발했고, 같은 기관의 이후 기간 자료로만 검증했습니다.
- 다른 기관이나 외상이 아닌 환자에게는 검증되지 않았습니다.
