# Publishing Guide

## Posts

- [Notes](../../content/notes)와 [Articles](../../content/articles)는 Markdown으로 저장한다. 각 파일의 첫 부분에 `slug`, `title`, `date`, `summary`를 지정한다. 제목을 고쳐도 기존 링크가 유지되도록 `slug`를 그대로 둔다.
- Notes는 `draft: true`인 글을 빌드에서 제외한다. Articles는 `published: true`이면서 초안이 아닌 글만 공개한다. 저장소에 커밋한 원고는 이 설정과 관계없이 GitHub에서 읽을 수 있다.
- [Pages CMS](../../.pages.yml)로 저장한 내용은 저장소에 반영된다. 로컬 편집기로 저장한 글은 해당 브라우저에만 남는다.
- 수식은 `$...$` 또는 `$$...$$`로 감싼다. 그림은 [images](../../content/notes/images)에 두고 본문에서 `![설명](images/파일명)`으로 연결한다. 실험은 `[demo:metropolis-hastings]`처럼 한 줄에 하나씩 넣는다.
- `npm run check`로 확인한 뒤 배포한다. 빌드 결과물인 `dist/`는 직접 편집하지 않는다.

## Sources and Figures

생성모델 노트는 연세대학교 송경우 교수님의 강의와 개인 필기를 바탕으로 작성했다. 초안과 일부 그림에 ChatGPT를 활용했다. [학습 계획](https://songofluna.github.io/academic-notes/#/notes/generativemodelscurriculum)에 작성 과정과 검토 상태를 설명했다.

- **Chapter 1**. 최대우도와 KL 발산은 [Stanford CS229](https://cs229.stanford.edu/notes2021fall/cs229-notes9.pdf), [Strimmer](https://strimmerlab.github.io/publications/lecture-notes/MATH27720-stats2/07-likelihood1.html), [Chizat](https://www.di.ens.fr/~fbach/mlclass/lecture5.pdf), [Deep Learning §3.13](https://www.deeplearningbook.org/contents/prob.html)을 참고했다. [1.8](../../content/notes/gm-ch01-18.md)의 그림은 Eric J. Ma와 Neuromatch Academy의 Binxu Wang, [1.9](../../content/notes/gm-ch01-19.md)의 그림은 Lilian Weng과 Sunil Yadav의 자료에서 가져왔다. 각 글에 원본 링크가 있다. Neuromatch의 그림은 [CC BY 4.0](https://github.com/NeuromatchAcademy/course-content-dl/blob/main/LICENSE.md)을 따른다. 1.8의 첫 그림과 1.9·1.11의 그림은 별도의 재사용 허가를 확인하지 못했다.
- **Chapters 2–4**. 그래프 모형, 3.11의 추론 네트워크, 4.1·4.4·4.5·4.9·4.11의 도식에 ChatGPT로 생성한 이미지를 사용했다. 그래프와 계산 그래프의 설명은 [MIT Foundations of Computer Vision](https://visionbook.mit.edu/graphical_models.html)과 [Dive into Deep Learning](https://d2l.ai/chapter_multilayer-perceptrons/backprop.html#computational-graph-of-forward-propagation)도 참고했다.
- **Chapter 5**. [PixelCNN과 PixelRNN 그림 출처](../../content/notes/images/SOURCES.md)에 원본과 확인된 라이선스를 정리했다. 각 그림의 권리는 원저작자에게 있다.

## Interactive Examples

| 주제 | 구현과 실험 조건 |
| --- | --- |
| [Variational inference](https://songofluna.github.io/academic-notes/#/playground/variational-gaussian) | 상관된 이변량 정규분포를 대각 공분산과 전체 공분산으로 근사한다. CAVI에서는 직전에 갱신한 평균을 다음 좌표에 사용한다. |
| [Monte Carlo error](https://songofluna.github.io/academic-notes/#/playground/monte-carlo-se) | 표준정규분포에서 추출한 값의 제곱을 평균낸다. 표본 수가 S일 때 이론적 표준오차는 √(2/S)이다. |
| [Markov chain](https://songofluna.github.io/academic-notes/#/playground/markov-chain) | 상태가 두 개인 체인에서 초기분포를 바꿔 정상분포 (0.75, 0.25)로 수렴하는 과정을 관찰한다. |
| [MADE](../../demos/made-mask-explorer.html) | 입력 4개와 은닉 유닛 3개 사이의 실제 연결을 추적한다. [Germain et al. (2015), 식 8–9](https://proceedings.mlr.press/v37/germain15.pdf)를 따른다. |
| [PixelCNN](../../demos/pixelcnn-blind-spot.html) | 3×3 흑백 예제에서 첫 층은 Mask A, 이후 층은 Mask B를 쓴다. [van den Oord et al. (2016)](https://proceedings.mlr.press/v48/oord16.pdf)의 마스킹 원리에 따라 깊이가 부족한 경우와 영구적인 사각지대를 구분한다. |
| [Gated PixelCNN](../../demos/gated-pixelcnn-stacks.html) | 2×3 수직 커널의 출력을 한 행 내리고 1×3 수평 커널을 결합한다. 이 예제에서 도달하는 픽셀과 이론적으로 허용되는 전체 영역을 구분한다. |
| [WaveNet](../../demos/wavenet-dilation.html) | 커널 크기 2, 스트라이드 1에서 입력을 한 칸 민다. 팽창률을 조절하면 수용 영역의 전체 폭과 실제 연결된 입력 개수가 어떻게 달라지는지 볼 수 있다. |

## Metropolis–Hastings

[시뮬레이터](../../demos/metropolis-hastings.html)는 대칭인 Gaussian random walk를 사용한다. 채택 확률은 [CMU MCMC 강의 노트](https://www.math.cmu.edu/~gautam/c/2025-326/notes/sampling4-mcmc.html)의 식을 따른다. [샘플러](../../demos/mh-kernel.mjs)는 로그 밀도 차이로 채택 여부를 결정하고, 거절된 단계에도 현재 상태를 기록한다. 같은 seed와 제안 분포에서 반복 횟수만 바꾸면 동일한 체인을 다시 볼 수 있다.

고정 seed 8개로 분포별 100,000단계씩 실행하고, 검증용으로 각 체인의 처음 10,000단계를 제외한 **720,000개** 표본을 모았다. `npm run check`에서 같은 검증을 재현할 수 있다.

| 통계량 | 이론값 | 검증 표본 |
|---|---:|---:|
| 1D 평균 | −0.54000 | −0.54420 |
| 1D 분산 | 5.08209 | 5.07054 |
| 2D X 평균 | 0 | −0.01243 |
| 2D Y 평균 | 0 | −0.01152 |
| 2D X 분산 | 2.72250 | 2.67084 |
| 2D Y 분산 | 0.90422 | 0.86784 |
| 2D Cov(X,Y) | 0.40838 | 0.38175 |

1D는 가중치 `(0.38, 0.38, 0.24)`, 평균 `(−3, 0, 2.5)`, 표준편차 `(0.6, 0.85, 0.42)`의 Gaussian mixture다. 2D의 Y는 서로 독립인 `X ~ N(0, 1.65²)`, `E ~ N(0, 0.5²)`에 대해 `Y = 0.2(X² − 1.65²) + 0.15X + E`로 정의한다. 테스트는 세 모드 구간의 확률질량과 2D 잠재 잔차의 평균·분산도 확인한다.

이 검사는 구현의 회귀 검증이며, 모든 seed·σ에서 12,000단계 이내 수렴을 보장하지 않는다. 화면은 mixing을 관찰하도록 초기 구간과 반복 상태를 모두 포함한다. 축 범위를 벗어난 값은 그림에서만 생략하고 표본·acceptance 집계에는 포함한다. 현재 목표분포는 고정되어 있으며 사용자 정의 분포와 표본 내보내기는 지원하지 않는다.
