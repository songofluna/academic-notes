# Academic Notes

통계학과 머신러닝을 공부하며 정리한 [블로그](https://songofluna.github.io/academic-notes/)의 소스 코드입니다. 수식으로 배운 내용을 직접 확인할 수 있도록 일부 글에 시뮬레이터를 넣었습니다.

- [Notes](https://songofluna.github.io/academic-notes/#/notes)에는 생성모델 강의를 따라 공부한 내용과 수식 유도 과정을 정리했습니다.
- [Articles](https://songofluna.github.io/academic-notes/#/articles)에는 논문 리뷰와 개인 실험을 기록합니다.
- [Playground](https://songofluna.github.io/academic-notes/#/playground)에서는 표본 수, 제안 분포의 폭, 신경망의 마스크 등을 바꿔 가며 결과를 볼 수 있습니다.

## Selected Work

[PixelCNN의 픽셀 생성 순서 실험](https://songofluna.github.io/academic-notes/#/articles/pixel-ordering-mnist)에서는 MNIST를 가운데부터 나선형으로 읽었을 때와 왼쪽 위부터 한 줄씩 읽었을 때의 test NLL을 비교했습니다. 숫자 위치를 무작위로 옮기자 두 순서의 성능이 뒤집혔습니다.

[Metropolis–Hastings 시뮬레이터](https://songofluna.github.io/academic-notes/#/playground/metropolis-hastings)에서는 제안 분포의 폭을 조절하면서 체인이 여러 봉우리 사이를 얼마나 자주 오가는지 볼 수 있습니다. [실험 노트](https://songofluna.github.io/academic-notes/#/notes/first-note)에 채택률과 이동 경로를 함께 읽는 방법을 적었습니다.

## Local Development

Node.js 18 이상에서 별도 패키지 설치 없이 실행할 수 있습니다. 배포 환경은 Node.js 20입니다.

```sh
npm run dev
```

[로컬 사이트](http://localhost:4173/)에서 확인할 수 있습니다. 원고를 바꾼 뒤에는 다시 빌드합니다.

| 명령어 | 동작 |
| --- | --- |
| `npm run build` | 공개 글과 정적 파일을 `dist/`에 모읍니다. |
| `npm run check` | 문법 검사, 테스트, 사이트 빌드를 차례로 실행합니다. |
| `npm run preview` | 서버 없이 열어 볼 수 있는 HTML 미리보기를 만듭니다. |

## Repository Guide

| 경로 | 내용 |
| --- | --- |
| [content/notes](content/notes), [content/articles](content/articles) | Markdown 원고와 메타데이터 |
| [data](data) | 사이트 정보와 프로젝트 목록 |
| [demos](demos), [tests](tests) | 실험별 화면과 계산 코드, 검증용 테스트 |
| [docs/mnist-vae](docs/mnist-vae) | MNIST VAE 학습 과정과 브라우저 추론 |
| [docs/publishing](docs/publishing) | 글 발행 방법, 그림 출처, 실험 조건 |

`main`에 변경 사항이 반영되면 [GitHub Actions](.github/workflows/deploy.yml)가 테스트와 빌드를 거쳐 GitHub Pages에 배포합니다.
