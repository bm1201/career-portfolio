# BM1201 Portfolio

프로젝트, 이력서와 Velog 기술 기록을 소개합니다. [포트폴리오](https://bm1201.github.io/career-portfolio/) · [Velog 대시보드](https://bm1201.github.io/career-portfolio/velog/)

## 자료 등록

1. 공개할 PDF를 `public/materials/` 폴더에 업로드합니다.
2. `public/portfolio.json`을 편집합니다. 이력서는 `"resume": {"title": "이력서", "file": "materials/resume.pdf"}`처럼 등록하고, 프로젝트는 `projects` 배열에 추가합니다. 자료 PDF 링크는 개별 프로젝트의 `file`에 적습니다.
3. 변경을 `main`에 커밋합니다. GitHub Actions의 **Publish BM1201 Portfolio** 실행이 완료되면 사이트에서 자료를 확인할 수 있습니다.

Velog 대시보드의 예약 시각은 매일 한국시간 낮 12시(UTC 03:00)입니다. 실제 시작 시각은 GitHub Actions 대기 시간에 따라 달라집니다. 일별 조회수는 `velog-history` 브랜치에 저장합니다.
