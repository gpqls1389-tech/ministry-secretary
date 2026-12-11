-- 개인 공과 준비실: 교사 계정(sub)마다 저장하는 수업 준비 노트. 계정이 지워지면 함께 지워진다.
CREATE TABLE IF NOT EXISTS lesson_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT NOT NULL REFERENCES accounts(sub) ON DELETE CASCADE, title TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_lesson_plans_sub ON lesson_plans(sub, updated_at);
