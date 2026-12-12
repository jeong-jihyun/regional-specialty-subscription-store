# 산지한입 웹 앱 (`web/`)

지역 특산물 정기배송 스토어. Next.js 15(App Router) + TypeScript + Supabase. 결제는 **모의 결제**(카드번호 저장 안 함, 실제 돈이 오가지 않음)입니다.

- 정식 주소: https://regional-specialty-subscription-sto.vercel.app
- 작업 방식: `main`에 바로 올리면 Vercel이 정식 주소로 배포합니다(미리보기 주소·stage 브랜치 안 씀).
- 진행 기록·결정 사항·남은 일: `../docs/인수인계.md`

## 화면
| 손님 | 운영자 |
|---|---|
| 홈 · 둘러보기(지역·품목·가격 필터) · 상품 상세(장바구니·바로 구매·정기구독) · 생산자 페이지 | `/admin` (store_admins 표에 등록된 계정만) |
| 구독 신청(주기 → 배송지 → 모의 결제 → 동의) · 구독 관리(건너뛰기·변경·일시정지·해지) | 대시보드 · 출고(날짜별·출고 완료·지연 알리기·CSV) |
| 장바구니 · 1회 주문 · 주문 내역 · 배송 탭(회차 타임라인·배송지 변경) | 상품(수정·판매 켜기/끄기·재고·사진) · 기준정보(지역·분류·생산자, 소개 위지윅) |
| 리뷰 · 상품 문의 · 1:1 문의 · 쿠폰 · 알림함 · 이용약관 · 개인정보처리방침 | 구독·주문 조회 · 문의 답변 · 리뷰 숨김/홈에 걸기 |

## 실행
```bash
npm ci
npm run dev      # http://localhost:3000
npm run build    # 배포 전 확인 (prebuild가 public/images 사진 목록을 만듦)
```

환경 변수(Vercel에 설정됨, 값은 저장소에 넣지 않음):
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — 없으면 `lib/catalog.ts` 예비 데이터로 화면만 보여 줌
- `NEXT_PUBLIC_LOGIN_KAKAO`, `NEXT_PUBLIC_LOGIN_GOOGLE`, `NEXT_PUBLIC_LOGIN_NAVER` — 소셜 로그인 버튼 켜기

DB 구조는 `../supabase/stage3~8_*.sql` (Supabase SQL Editor에서 순서대로 실행, 여러 번 실행해도 안전).

## 접근성·속도 기준 (8단계 점검, 2026-12-12)
- 글자 대비 4.5:1 이상: 보조 글자 `--muted #646c63`, 경고 글자 `--warning #8a5a00`. 새 회색 글자를 만들 땐 이 토큰을 씁니다.
- 키보드: 모든 화면 맨 앞 "본문 바로가기", 초점 테두리는 숲색 2px, 탭(리뷰·문의, 운영자 메뉴)은 ←/→/Home/End, 주소 찾기 창은 Esc로 닫힘.
- 화면낭독기: 아이콘만 있는 버튼엔 `aria-label`, 별점은 `role="img"`+"별점 N점", 불러오는 중 표시는 `role="status"`.
- 움직임 줄이기(OS 설정)를 켜면 애니메이션을 끕니다.
- 무거운 위지윅 편집기(TipTap)는 운영자가 생산자 소개를 고칠 때만 불러옵니다(`/admin` 첫 로딩 331kB → 196kB). 로고는 `next/image`, 상단 사진만 `priority`.
