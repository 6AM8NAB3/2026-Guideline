// 로그인과 회원가입 요청을 인증 API 서버에 전달함
const BASE_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:4000" : "");

// 이메일과 비밀번호로 로그인하고 서버가 발급한 사용자 정보를 반환함
export async function login(email, password) {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? "로그인에 실패했습니다.");
  return data;
}

// 새 계정을 등록하고 서버 응답을 반환함
export async function register(email, name, password) {
  const response = await fetch(`${BASE_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, name, password }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? "회원가입에 실패했습니다.");
  return data;
}
