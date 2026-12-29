# 영약과 직접 재료 시세

한국 PvP 호드 경매장(113)의 영약과 직접 재료에 한해 품목 ID, 관측 시각, 개당 최저가(동), 매물 수량을 반영한다. 확인일 2026-12-29.

- [WOWF.IO](https://wowf.io/ko/auction-house?h=kr-113) 경매장 검색 결과를 맥에서 확인한다.
- Data: [AzerothAuctions](https://azerothauctions.com) · [공개 API](https://azerothauctions.com/developers/api). Forever 한국 `pvp-horde`의 현재 최저가와 수량을 사용한다. 전체 대상이 확인되고 시각도 일치하는 응답에서 알려진 품목의 `current`가 명시적으로 `null`일 때만 매물 없음으로 기록한다.
- [Forever AH](https://forever-ah.com/api/) · Blizzard Battle.net API. 경매장 키 37의 지역, 규칙, 경매장 번호를 확인하고 현재 개당 최저가와 수량을 사용한다. 목록에서 빠진 품목은 그대로 둔다.

# 기계공학 제조법 데이터

`data.json`의 기계공학 제조법은 아래 자료에서 결과물·제작 수량·재료·작업대만 가져왔습니다. 자료 확인일: 2026-12-01.

- **제조법:** [WOWF.IO 기계공학](https://wowf.io/ko/professions/engineering). 241개 중 거래할 수 있고 아이템 이름을 확인한 제작품 219개를 공개합니다. 이 자료의 숙련도 값은 검증되지 않아 사용하지 않습니다. 작업대 외의 필요 도구는 자료에 없습니다.
- **아이템 이름·귀속 여부:** [Wowhead Forever](https://www.wowhead.com/forever)의 게임 툴팁에서 확인했습니다. 게임 데이터와 명칭은 Blizzard Entertainment의 저작물입니다.

# 사용처 데이터

`uses.json`은 아래 자료에서 연금술 제작품에 직접 필요한 아이템 관계만 추출한 것입니다. 원문 설명·보상 목록·플레이어 정보는 포함하지 않습니다. 가공일: 2026-11-27.

- **포에버 제조법 목록:** [WOWF.IO](https://wowf.io/ko/professions). 전문기술 9종의 제조법 2,184개와 재료 수량을 대조했습니다. 다른 시즌·폐기 제조법은 제외했습니다.
- **제작 도구와 교차 확인:** [EverlookDB의 게임 클라이언트 데이터](https://everlookdb.com/data.html), WoW Forever build 1.60.1.71091. [자료 설명](https://everlookdb.com/credits.html). 게임 데이터와 명칭은 Blizzard Entertainment의 저작물입니다.
- **퀘스트 목표:** Data from **Efficient Games** ([efficient.games](https://efficient.games), [EG Link WoW Forever exports](https://github.com/JIVESCORP/eg-link-output-wowf)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 라이브 포에버 빌드 1.60.1.70790–1.60.1.71139에서 관측된 서버 응답을 사용했습니다. 가공: 최신 아이템 제출 목표의 아이템 ID·요구 수량·명시된 최소 레벨만 남겼으며, 진영은 종족 비트마스크에서 구분 가능한 경우만 표시했습니다. 보상 아이템과 단순 설명상의 언급은 제외했습니다.
- **한국어 명칭:** 위 서버 자료의 한국어 제목과 [Wowhead Forever](https://www.wowhead.com/forever)의 게임 툴팁에서 확인했습니다.

수집 범위 밖의 퀘스트나 조건이 있을 수 있습니다. 사용처 표시는 현재 캐릭터가 그 제조법을 배우거나 퀘스트를 수락할 수 있다는 의미는 아닙니다. 도구는 비소모 용도로 따로 표시합니다.

# 상점 판매가

상인에게 팔 때 받는 개당 금액은 [EverlookDB 클라이언트 아이템 자료](https://everlookdb.com/downloads/items.json)의 `sell` 필드(동 단위, build 1.60.1.71309)를 공개 품목 ID에 한해 추출했습니다. 확인일: 2026-12-09. 아이템 자료 설명: [Downloads](https://everlookdb.com/data.html), [필드 설명](https://everlookdb.com/syntax.html). 게임에서 `GetItemInfo`로 확인·저장한 개당 판매가가 있으면 그 값을 우선하며, 상점 구매가·할인율로 환산하지 않습니다. 게임 데이터의 저작권은 Blizzard Entertainment에 있습니다.
