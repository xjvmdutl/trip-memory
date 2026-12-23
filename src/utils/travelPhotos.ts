export const DESTINATION_PHOTOS: Record<string, string> = {
  도쿄: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=800&q=75',
  tokyo: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=800&q=75',
  오사카: 'https://images.unsplash.com/photo-1590559899731-a382839e5549?auto=format&fit=crop&w=800&q=75',
  osaka: 'https://images.unsplash.com/photo-1590559899731-a382839e5549?auto=format&fit=crop&w=800&q=75',
  후쿠오카: 'https://images.unsplash.com/photo-1528360983277-13d401cdc186?auto=format&fit=crop&w=800&q=75',
  fukuoka: 'https://images.unsplash.com/photo-1528360983277-13d401cdc186?auto=format&fit=crop&w=800&q=75',
  삿포로: 'https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=800&q=75',
  sapporo: 'https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=800&q=75',
  제주: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&w=800&q=75',
  jeju: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&w=800&q=75',
  서울: 'https://images.unsplash.com/photo-1538485399081-7191377e8241?auto=format&fit=crop&w=800&q=75',
  부산: 'https://images.unsplash.com/photo-1538485399081-7191377e8241?auto=format&fit=crop&w=800&q=75',
  타이베이: 'https://images.unsplash.com/photo-1470004914212-05527e49370b?auto=format&fit=crop&w=800&q=75',
  대만: 'https://images.unsplash.com/photo-1470004914212-05527e49370b?auto=format&fit=crop&w=800&q=75',
  다낭: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=75',
  베트남: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=75',
  방콕: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=800&q=75',
  태국: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=800&q=75',
  발리: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=75',
  바르셀로나: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=800&q=75',
  파리: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=75',
};

export const CATEGORY_PHOTOS: Record<string, string> = {
  flight: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=600&q=75',
  stay: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=75',
  food: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=75',
  cafe: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=75',
  spot: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=600&q=75',
  shopping: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=75',
  transit: 'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=600&q=75',
  activity: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=75',
  pass: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=600&q=75',
  sim: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=75',
  insurance: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=600&q=75',
  etc: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=600&q=75',
};

const DEFAULT_TRAVEL_PHOTO =
  'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=75';

export function getDestinationPhoto(destination: string, country?: string): string {
  const d = destination.trim().toLowerCase();
  const c = (country ?? '').trim().toLowerCase();
  for (const [key, url] of Object.entries(DESTINATION_PHOTOS)) {
    if (d.includes(key) || c.includes(key)) return url;
  }
  return DEFAULT_TRAVEL_PHOTO;
}

export function getCategoryPhoto(category: string): string {
  return CATEGORY_PHOTOS[category] ?? DEFAULT_TRAVEL_PHOTO;
}

export interface QuickDiscoverSpot {
  destination: string;
  country: string;
  currency: string;
  nights: number;
  budgetKRW: number;
  flightKRW: number;
  stayKRW: number;
  tag: string;
  blurb: string;
  photo: string;
}

export const QUICK_DISCOVER_SPOTS: QuickDiscoverSpot[] = [
  {
    destination: '후쿠오카',
    country: '일본',
    currency: 'JPY',
    nights: 2,
    budgetKRW: 680000,
    flightKRW: 210000,
    stayKRW: 240000,
    tag: '특가 21만원~',
    blurb: '공항 5분 · 라멘·온천 주말치기',
    photo: DESTINATION_PHOTOS['후쿠오카'],
  },
  {
    destination: '제주',
    country: '한국',
    currency: 'KRW',
    nights: 2,
    budgetKRW: 480000,
    flightKRW: 110000,
    stayKRW: 200000,
    tag: '여권없이 바로',
    blurb: '오션뷰 카페 · 흑돼지 힐링',
    photo: DESTINATION_PHOTOS['제주'],
  },
  {
    destination: '오사카',
    country: '일본',
    currency: 'JPY',
    nights: 3,
    budgetKRW: 920000,
    flightKRW: 250000,
    stayKRW: 360000,
    tag: '맛집 · 쇼핑',
    blurb: '도톤보리 미식 + 교토 산책',
    photo: DESTINATION_PHOTOS['오사카'],
  },
  {
    destination: '다낭',
    country: '베트남',
    currency: 'VND',
    nights: 3,
    budgetKRW: 890000,
    flightKRW: 290000,
    stayKRW: 320000,
    tag: '5성 호캉스',
    blurb: '가성비 리조트 · 호이안 야경',
    photo: DESTINATION_PHOTOS['다낭'],
  },
  {
    destination: '타이베이',
    country: '대만',
    currency: 'TWD',
    nights: 3,
    budgetKRW: 860000,
    flightKRW: 260000,
    stayKRW: 330000,
    tag: '야시장 천국',
    blurb: '우육면 · 지우펀 감성 골목',
    photo: DESTINATION_PHOTOS['타이베이'],
  },
  {
    destination: '방콕',
    country: '태국',
    currency: 'THB',
    nights: 4,
    budgetKRW: 1150000,
    flightKRW: 390000,
    stayKRW: 400000,
    tag: '루프탑 · 미식',
    blurb: '도시 호캉스 + 마사지 힐링',
    photo: DESTINATION_PHOTOS['방콕'],
  },
  {
    destination: '삿포로',
    country: '일본',
    currency: 'JPY',
    nights: 3,
    budgetKRW: 1180000,
    flightKRW: 340000,
    stayKRW: 450000,
    tag: '설경 · 온천',
    blurb: '오타루 운하 · 스프카레',
    photo: DESTINATION_PHOTOS['삿포로'],
  },
  {
    destination: '파리',
    country: '프랑스',
    currency: 'EUR',
    nights: 5,
    budgetKRW: 2600000,
    flightKRW: 1200000,
    stayKRW: 850000,
    tag: '유럽 감성',
    blurb: '에펠탑 노을 · 미술관 · 베이커리',
    photo: DESTINATION_PHOTOS['파리'],
  },
];
