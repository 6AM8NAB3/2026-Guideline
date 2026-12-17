// 사용자 설정을 조회하고 변경하는 API 요청을 담당함
const BASE_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:4000" : "");

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.message ?? "설정 요청에 실패했습니다."), { status: response.status });
  return data;
}

// 로그인한 사용자의 저장 설정을 불러옴
export async function getSettings(token) {
  return readJson(await fetch(`${BASE_URL}/settings`, { headers: { Authorization: `Bearer ${token}` } }));
}

// 사용자가 변경한 설정을 서버에 저장함
export async function updateSettings(token, settings) {
  return readJson(await fetch(`${BASE_URL}/settings`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  }));
}
