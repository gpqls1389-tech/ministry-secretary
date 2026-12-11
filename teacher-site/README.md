# PHŌNĒ Teacher (독립 사이트)
Pro와 따로 배포되는 교사용 사이트. 폴더 안에서만 빌드·배포한다(`teacher-site/`가 Pages 프로젝트 `phone-teacher`의 루트).
- 로그인: Pro의 `/oauth/`(Authorization Code + PKCE). 이 사이트는 자기 세션만 발급한다.
- 필요한 설정: `PRO_URL`, `PRO_CLIENT_SECRET`(Pro의 `OAUTH_TEACHER_SECRET`과 같은 값), D1 `DB`.
- Pro 쪽 설정: `OAUTH_TEACHER_URL`(이 사이트 주소), `OAUTH_TEACHER_SECRET`(32자 이상).
- 마이그레이션: `wrangler d1 migrations apply phone-teacher`(적용 전 백업).
- 시험: 저장소 루트에서 `npm test`.
