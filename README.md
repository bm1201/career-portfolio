# BM1201 Portfolio

풀스택 개발자 박병민의 경력과 프로젝트, 대외활동, 기술 기록을 소개합니다. [홈](https://bm1201.github.io/career-portfolio/) · [이력서](https://bm1201.github.io/career-portfolio/viewer.html?doc=resume) · [개발 포트폴리오](https://bm1201.github.io/career-portfolio/viewer.html?doc=portfolio) · [개인 프로젝트](https://bm1201.github.io/career-portfolio/#personal-projects) · [대외활동](https://bm1201.github.io/career-portfolio/#activities) · [Velog 대시보드](https://bm1201.github.io/career-portfolio/velog/)

## 자료 등록

1. 이력서와 포트폴리오 원본은 로컬에 보관합니다. 공개할 내용만 WebP로 변환하고, `public/documents/resume/` 또는 `public/documents/portfolio/`에 이미지와 목차·링크 정보(`pages.json`)를 등록합니다. 이미지 수가 바뀌면 `tools/portfolio-assets.mjs`와 홈의 포트폴리오 쪽수 및 바로가기도 갱신합니다.
   - 이력서는 목차 순서대로 이어서 표시합니다. 각 항목을 너비 1750px의 이미지 한 장으로 만들고 내용에 맞춰 높이를 조절합니다. 높이가 2477px과 다르면 해당 항목의 `height`에 실제 픽셀 높이를 적습니다. `links[].box`는 각 이미지 안에서의 위치와 크기를 백분율로 지정합니다.
2. `public/portfolio.json`의 `projects` 배열에 프로젝트를 추가합니다. 관련 쪽은 `./viewer.html?doc=portfolio#page=3`처럼 연결합니다. 개인 프로젝트에는 `"category": "personal"`을 지정합니다. `features`에 구현한 기능별 제목과 설명을, `plan`에 향후 계획을 적을 수 있습니다. 별도 공개할 대외활동 PDF는 `public/materials/`에 넣고 `activities` 배열의 `file`에 등록한 뒤 `public/activities.html`의 활동 소개에 연결합니다.
3. 변경을 `main`에 커밋합니다. GitHub Actions의 **Publish BM1201 Portfolio** 실행이 완료되면 사이트에서 자료를 확인할 수 있습니다.

## GitHub Pages 배포

[Settings → Pages](https://github.com/bm1201/career-portfolio/settings/pages)의 **Build and deployment → Source**는 **GitHub Actions**를 권장합니다. 포트폴리오 첫 화면과 Velog 데이터는 빌드할 때 생성되므로 저장소 루트를 그대로 게시하면 README가 첫 화면에 표시됩니다.

브랜치 배포가 `main`에 켜져 있는 동안에는 README만 수정해도 GitHub가 저장소 루트를 게시합니다. 이때 **Publish BM1201 Portfolio**는 기본 배포가 끝난 뒤 빌드한 사이트를 자동으로 게시합니다. **GitHub Actions**로 전환하면 기본 배포와 대기 과정이 사라집니다.

## Velog 통계

Velog 대시보드의 예약 시각은 매일 한국시간 낮 12시(UTC 03:00)입니다. 실제 시작 시각은 GitHub Actions 대기 시간에 따라 달라집니다. 일별 누적 측정값은 `velog-history` 브랜치에 저장합니다.

대시보드 상단에서 누적 조회수와 일별 조회수를 함께 확인할 수 있습니다. 일별 조회수는 한국시간 기준으로 전날 수집 이후 늘어난 조회수이며, 아래 선그래프에서 날짜별로 확인할 수 있습니다. 첫 수집일과 전날 기록이 빠진 날은 비교할 수 없습니다. 주별 발행 글 수는 마지막 수집 시각을 기준으로 최근 4주간 공개 글을 한국시간 월요일부터 일요일까지 집계합니다.
