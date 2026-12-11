-- 로그인 시도 제한(관리자 미리보기 코드 추측 방지)
CREATE TABLE IF NOT EXISTS rate (key TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL);
