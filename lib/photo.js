// 한줄평 사진: 휴대폰에서 줄여 보낸 JPEG를 base64 글자로 저장한다.
export const PHOTO_KEY = 'lunch:photos'; // 방과 상관없이 한곳에 모아 전체 장수를 제한함. 칸이 크므로 HGETALL은 쓰지 않음
export const PHOTO_MAX = 400; // 한 장 최대 약 170KB라 꽉 차도 약 68MB (Upstash 무료 256MB를 다른 앱과 나눠 씀)
export const PHOTO_ID_RE = /^[a-f0-9-]{36}$/;
const B64_MAX = 170000;

// 쓸 수 있는 사진이면 true. 촬영 정보(EXIF, 위치 포함)가 남아 있으면 받지 않음
export function isPhoto(b64) {
  if (typeof b64 !== 'string' || b64.length < 200 || b64.length > B64_MAX || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return false;
  const buf = Buffer.from(b64, 'base64');
  return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff && !buf.includes('Exif\0\0');
}
