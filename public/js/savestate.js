// 저장 상태 표시(MB12.37): 저장 방식과 상태를 사용자가 알아볼 문구로 바꾼다.
// status: pending(이 기기에 임시 보관, 곧 올림) · saving(저장 중) · syncing(서버로 올리는 중) · saved · offline · failed
export function saveLabel({ mode, reason, status, guest = false, memOnly = false }) {
  if (guest) return { text: '게스트 · 저장되지 않음', tone: 'warn' };
  if (memOnly) return { text: '저장할 수 없는 환경 · 창을 닫으면 사라짐', tone: 'bad', short: '저장 불가' };
  if (status === 'failed') return { text: '동기화 실패 · 다시 시도', tone: 'bad', retry: true };
  if (status === 'offline') return { text: '오프라인 · 기기에 저장됨', tone: 'warn', retry: true };
  if (status === 'saving') return { text: '변경 사항 저장 중', tone: 'busy' };
  if (status === 'pending') return { text: '기기에 임시 저장됨', tone: 'busy' };
  if (status === 'syncing') return { text: '서버와 동기화 중', tone: 'busy' };
  const where = mode === 'account' ? '서버에 저장됨' : reason === 'file' ? '이 컴퓨터의 파일에 저장됨' : '이 브라우저에 저장됨';
  return { text: '저장 완료', tone: 'ok', title: where };
}
export const isBusy = status => status === 'saving' || status === 'pending' || status === 'syncing';
