-- 세션마다 Pro가 발급한 토큰(교사 연동 경로 전용)을 함께 보관한다. 로그아웃·만료와 함께 지운다.
ALTER TABLE sessions ADD COLUMN pro_token TEXT NOT NULL DEFAULT '';
