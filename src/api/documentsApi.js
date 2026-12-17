// 문서, 할 일, 휴지통 관련 요청을 공통 인증 방식으로 처리함
const BASE_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:4000" : "");

// JSON 요청 여부에 따라 인증 헤더를 구성함
function authHeaders(token, json = false) {
  return {
    ...(json ? { "Content-Type": "application/json" } : {}),
    Authorization: `Bearer ${token}`,
  };
}

// 서버 응답을 JSON으로 읽고 오류를 호출한 화면에서 처리할 수 있게 전달함
async function readResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message ?? fallbackMessage);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

// 토큰과 옵션을 포함해 API를 호출하는 공통 요청 함수
async function request(url, token, options = {}) {
  const response = await fetch(`${BASE_URL}${url}`, {
    ...options,
    headers: { ...authHeaders(token, Boolean(options.body)), ...options.headers },
  });
  if (response.status === 204) return null;
  return readResponse(response, "요청에 실패했습니다.");
}

// 검색어를 포함해 사용자의 저장 문서를 불러옴
export function getDocuments(token, keyword = "") {
  const query = keyword ? `?q=${encodeURIComponent(keyword)}` : "";
  return request(`/documents${query}`, token);
}

// 휴지통 문서와 복구 정보를 불러옴
export function getTrashDocuments(token) {
  return request("/trash", token);
}

export function moveDocumentToTrash(token, documentId) {
  return request(`/documents/${documentId}`, token, { method: "DELETE" });
}

export function restoreDocument(token, documentId) {
  return request(`/documents/${documentId}/restore`, token, { method: "POST" });
}

export function permanentlyDeleteDocument(token, documentId) {
  return request(`/documents/${documentId}/permanent`, token, { method: "DELETE" });
}

export function emptyTrash(token) {
  return request("/trash", token, { method: "DELETE" });
}

// 분석 미리보기에서 확정한 문서와 할 일을 저장함
export function createDocument(token, document) {
  return request("/documents", token, {
    method: "POST",
    body: JSON.stringify(document),
  });
}

export function updateDocument(token, documentId, data) {
  return request(`/documents/${documentId}`, token, { method: "PATCH", body: JSON.stringify(data) });
}

export function analyzeDocumentText(token, content, summaryLength) {
  return request("/documents/analyze-text", token, {
    method: "POST",
    body: JSON.stringify({ content, summaryLength }),
  });
}

// 파일을 multipart 형식으로 업로드해 문서 분석을 요청함
export async function analyzeDocumentFile(token, file, summaryLength = "3줄") {
  const formData = new FormData();
  formData.append("summaryLength", summaryLength);
  formData.append("document", file);

  const response = await fetch(`${BASE_URL}/documents/analyze-file`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  return readResponse(response, "파일 분석에 실패했습니다.");
}

export function addTask(token, documentId, task) {
  return request(`/documents/${documentId}/tasks`, token, {
    method: "POST",
    body: JSON.stringify(task),
  });
}

export function updateTask(token, id, data) {
  return request(`/tasks/${id}`, token, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deleteTask(token, id) {
  return request(`/tasks/${id}`, token, { method: "DELETE" });
}

export function askDocument(token, id, question, history) {
  return request(`/documents/${id}/ask`, token, {
    method: "POST", body: JSON.stringify({ question, history }),
  });
}

export function askWorkspace(token, scope, question, history) {
  return request("/workspace/ask", token, {method:"POST", body:JSON.stringify({scope, question, history})});
}
