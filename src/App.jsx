import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./styles/index.css";
import { AllTasksPage, DashboardPage, DocumentListPage, TrashPage } from "./components/TaskPages";
import { AuthPage, SettingsPage } from "./components/AccountPages";
import TutorialGuide from "./components/TutorialGuide";
import AppSidebar from "./components/AppSidebar";
import { DocumentCreatePage, DocumentDetailPage } from "./components/DocumentPages";
import { login, register } from "./api/authApi";
import { getSettings, updateSettings } from "./api/settingsApi";
import {
  analyzeDocumentFile,
  analyzeDocumentText,
  addTask as addTaskApi,
  createDocument,
  deleteTask as deleteTaskApi,
  emptyTrash as emptyTrashApi,
  getDocuments,
  getTrashDocuments,
  moveDocumentToTrash as moveDocumentToTrashApi,
  permanentlyDeleteDocument as permanentlyDeleteDocumentApi,
  restoreDocument as restoreDocumentApi,
  updateDocument,
  updateTask,
} from "./api/documentsApi";

const emptyDocumentForm = {
  title: "", type: "TXT", source: "", content: "", summary: "", keywords: [], tasks: [], analysisId: "", summaryLength: "10줄", dday: "7",
};

// 전체 페이지 상태와 API 동작을 연결하는 앱 진입 컴포넌트
function App() {
  // 앱의 공통 세션과 문서 상태를 관리하고, 각 화면에는 필요한 값과 동작을 전달함
  const [documents, setDocuments] = useState([]);
  const [trashDocuments, setTrashDocuments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [documentSort, setDocumentSort] = useState("recent");
  const [documentFilter, setDocumentFilter] = useState("all");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  // 저장된 로그인 정보를 먼저 복원한 뒤 사용자 문서와 설정을 불러옴
  const [token, setToken] = useState(() => localStorage.getItem("token") ?? "");
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    try {
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });
  const [email, setEmail] = useState("student@yoyakbada.com");
  const [password, setPassword] = useState("1234");
  const [name, setName] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [settings, setSettings] = useState({ summaryLength: "10줄", notifyUrgent: true, theme: "light" });
  const [savedSettings, setSavedSettings] = useState({ summaryLength: "10줄", notifyUrgent: true, theme: "light" });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(() =>
    localStorage.getItem("token") || localStorage.getItem("yoyakbada-tutorial-v4-complete") ? -1 : 0
  );
  const [tutorialReplay, setTutorialReplay] = useState(false);
  const [documentInputMode, setDocumentInputMode] = useState("file");
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [isSavingDocument, setIsSavingDocument] = useState(false);
  const [isEditingDocument, setIsEditingDocument] = useState(false);
  const [documentEdit, setDocumentEdit] = useState({ title: "", dday: "" });
  const lastUploadedFile = useRef(null);
  const analysisRequest = useRef(0);
  const [documentForm, setDocumentForm] = useState({
    title: "", source: "", content: "", summary: "", keywords: [], tasks: [], analysisId: "", summaryLength: "10줄", dday: "7", type: "TXT",
  });


  // 세션과 사용자별 화면 데이터를 초기화하고 인증 화면으로 전환함
  const handleLogout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken("");
    setUser(null);
    setDocuments([]);
    setTrashDocuments([]);
    setSelectedId(null);
    analysisRequest.current += 1;
    setIsAnalyzingFile(false);
    setIsSavingDocument(false);
    setDocumentForm(emptyDocumentForm);
    setSettings({ summaryLength: "10줄", notifyUrgent: true, theme: "light" });
    setSavedSettings({ summaryLength: "10줄", notifyUrgent: true, theme: "light" });
    setSuccessMessage("");
    setPage("list");
  }, []);

  const handleAuthError = useCallback((apiError) => {
    // 어떤 API 요청에서 만료가 감지되더라도 같은 방식으로 세션을 초기화함
    const isAuthError = apiError.status === 401 ||
      apiError.message?.includes("토큰") ||
      apiError.message?.includes("로그인");
    if (!isAuthError) return false;

    handleLogout();
    setError("로그인이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.");
    return true;
  }, [handleLogout]);

  const handleApiError = useCallback((apiError) => {
    if (!handleAuthError(apiError)) {
      setError(apiError.message ?? "요청에 실패했습니다.");
    }
  }, [handleAuthError]);

  // 서버에서 문서와 휴지통 목록을 다시 읽어 화면 상태를 최신으로 맞춤
  const loadDocuments = useCallback(async (activeToken = token) => {
    try {
      const data = await getDocuments(activeToken);
      setDocuments(data);
      setSelectedId((currentId) => data.some((document) => document.id === currentId) ? currentId : data[0]?.id ?? null);
    } catch (apiError) {
      handleApiError(apiError);
    }
  }, [handleApiError, token]);

  const loadTrash = useCallback(async (activeToken = token) => {
    try {
      setTrashDocuments(await getTrashDocuments(activeToken));
    } catch (apiError) {
      handleApiError(apiError);
    }
  }, [handleApiError, token]);

  // 토큰이 바뀌거나 화면이 사라진 뒤 도착한 응답은 상태에 반영하지 않음
  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    getDocuments(token)
      .then((data) => {
        if (cancelled) return;
        setDocuments(data);
        setSelectedId((currentId) => currentId ?? data[0]?.id ?? null);
      })
      .catch((apiError) => {
        if (!cancelled) handleApiError(apiError);
      });

    return () => {
      cancelled = true;
    };
  }, [handleApiError, token]);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    getTrashDocuments(token).then((data) => {
      if (!cancelled) setTrashDocuments(data);
    }).catch((apiError) => {
      if (!cancelled) handleApiError(apiError);
    });
    return () => { cancelled = true; };
  }, [handleApiError, token]);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    getSettings(token).then((value) => {
      if (cancelled) return;
      setSettings(value);
      setSavedSettings(value);
    }).catch((apiError) => {
      if (!cancelled) handleApiError(apiError);
    });
    return () => { cancelled = true; };
  }, [handleApiError, token]);

  // 현재 선택 문서와 대시보드·목록 화면에 필요한 집계 값을 계산함
  const selectedDocument = documents.find((doc) => doc.id === selectedId);

  // 검색어와 필터에 맞는 문서를 추린 뒤 선택한 기준으로 정렬함
  const filteredDocuments = documents.filter((doc) => {
    const text = `${doc.title} ${doc.summary} ${doc.source} ${doc.course ?? ""} ${doc.content ?? ""}`;
    const matchesKeyword = text.toLocaleLowerCase().includes(keyword.toLocaleLowerCase());
    const matchesFilter = documentFilter === "all" ||
      (documentFilter === "pending" && doc.tasks.some((task) => !task.isDone)) ||
      (documentFilter === "no-tasks" && doc.tasks.length === 0);
    return matchesKeyword && matchesFilter;
  }).sort((a, b) => {
    if (documentSort === "deadline") return a.dday - b.dday;
    if (documentSort === "title") return a.title.localeCompare(b.title, "ko");
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  const allTasks = documents.flatMap((doc) => doc.tasks);
  const doneCount = allTasks.filter((task) => task.isDone).length;
  const urgentCount = documents.filter((doc) => doc.dday <= 3).length;
  const pendingTasks = documents.flatMap((doc) =>
    doc.tasks
      .filter((task) => !task.isDone)
      .map((task) => ({ ...task, documentTitle: doc.title, documentId: doc.id, dday: doc.dday })),
  ).sort((a, b) => a.dday - b.dday);

  const progress = useMemo(() => {
    if (allTasks.length === 0) return 0;
    return Math.round((doneCount / allTasks.length) * 100);
  }, [allTasks.length, doneCount]);

  // 선택한 문서 상세 화면을 열고 현재 선택 ID를 갱신함
  function openDetail(documentId) {
    setSelectedId(documentId);
    setPage("detail");
  }

  function backToList() {
    setPage("list");
  }


  // 문서 등록 화면과 미리보기 상태를 새 등록 기준으로 초기화함
  function resetDocumentForm() {
    analysisRequest.current += 1;
    setDocumentForm(emptyDocumentForm);
    setDocumentInputMode("file");
  }

  // 파일 첨부와 원문 입력 모드를 전환하고 이전 분석 결과를 비움
  function changeDocumentInputMode(mode) {
    setDocumentInputMode(mode);
    analysisRequest.current += 1;
    setIsAnalyzingFile(false);
    setDocumentForm((current) => ({ ...emptyDocumentForm, title: current.title, dday: current.dday }));
  }

  function updateDocumentForm(field, value) {
    setDocumentForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "content" ? { summary: "", keywords: [], tasks: [], analysisId: "" } : {}),
    }));
    if (field === "content") setSuccessMessage("");
  }

  // 업로드한 파일을 분석 API에 보내고 결과를 미리보기 상태에 반영함
  async function handleDocumentFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    lastUploadedFile.current = file;
    const requestId = ++analysisRequest.current;
    setError("");
    setSuccessMessage("");
    setIsAnalyzingFile(true);
    setDocumentForm((current) => ({ ...current, summary: "", keywords: [], tasks: [], analysisId: "" }));
    try {
      const result = await analyzeDocumentFile(token, file);
      if (requestId !== analysisRequest.current) return;
      setDocumentForm((current) => ({ ...current, ...result, title: current.title || result.title }));
      setSuccessMessage("AI 분석이 완료되었습니다. 결과를 확인하고 저장하세요.");
    } catch (apiError) {
      if (requestId === analysisRequest.current) {
        handleApiError(apiError);
        event.target.value = "";
      }
    } finally {
      if (requestId === analysisRequest.current) setIsAnalyzingFile(false);
    }
  }

  // 직접 입력한 원문을 분석해 요약·키워드·할 일 미리보기를 갱신함
  async function handleAnalyzeText() {
    const requestId = ++analysisRequest.current;
    setIsAnalyzingFile(true);
    setError("");
    setSuccessMessage("");
    setDocumentForm((current) => ({ ...current, summary: "", keywords: [], tasks: [], analysisId: "" }));
    try {
      const result = await analyzeDocumentText(token, documentForm.content);
      if (requestId !== analysisRequest.current) return;
      setDocumentForm((current) => ({ ...current, ...result, title: current.title || result.title }));
      setSuccessMessage("AI 분석이 완료되었습니다. 결과를 확인하고 저장하세요.");
    } catch (apiError) {
      if (requestId === analysisRequest.current) handleApiError(apiError);
    } finally {
      if (requestId === analysisRequest.current) setIsAnalyzingFile(false);
    }
  }

  // 사용자가 검토한 AI 분석 결과를 서버에 새 문서로 저장함
  async function handleCreateDocument(event) {
    event.preventDefault();
    if (!documentForm.analysisId) {
      setError("파일을 첨부하거나 원문을 입력한 뒤 AI 분석을 실행하세요.");
      return;
    }
    if (!documentForm.summary.trim() || documentForm.tasks.some((task) => !task.title.trim())) {
      setError("요약을 입력하고, 각 할 일에 제목을 적어 주세요. 필요 없는 항목은 삭제할 수 있습니다.");
      return;
    }
    setError("");
    setIsSavingDocument(true);
    try {
      const createdDocument = await createDocument(token, {
        analysisId: documentForm.analysisId,
        title: documentForm.title,
        dday: Number(documentForm.dday),
        summary: documentForm.summary,
        keywords: documentForm.keywords,
        tasks: documentForm.tasks.map((task) => ({ ...task, dueDate: task.dueDate || null })),
      });
      setDocuments((current) => [createdDocument, ...current.filter((item) => item.id !== createdDocument.id)]);
      setSelectedId(createdDocument.id);
      setPage("detail");
      resetDocumentForm();
    } catch (apiError) {
      handleApiError(apiError);
    } finally {
      setIsSavingDocument(false);
    }
  }

  // 문서 제목과 D-Day의 수정 내용을 서버에 저장함
  async function saveDocumentEdits(event) {
    event.preventDefault();
    if (!selectedDocument) return;
    setIsSavingDocument(true);
    setError("");
    try {
      const updated = await updateDocument(token, selectedDocument.id, {
        title: documentEdit.title.trim(),
        dday: Number(documentEdit.dday),
      });
      setDocuments((current) => current.map((doc) => doc.id === updated.id ? updated : doc));
      setIsEditingDocument(false);
      setSuccessMessage("문서 정보를 수정했습니다.");
    } catch (apiError) {
      handleApiError(apiError);
    } finally {
      setIsSavingDocument(false);
    }
  }

  function updatePreviewTask(index, field, value) {
    setDocumentForm((current) => ({
      ...current,
      tasks: current.tasks.map((task, taskIndex) => taskIndex === index ? { ...task, [field]: value } : task),
    }));
  }

  async function retryFileAnalysis() {
    if (!lastUploadedFile.current) return;
    await handleDocumentFileChange({ target: { files: [lastUploadedFile.current], value: "" } });
  }

  // 변경한 설정을 저장하고 성공 여부를 화면에 알림
  async function handleSaveSettings(event) {
    event.preventDefault();
    if (isSavingSettings) return;
    setIsSavingSettings(true);
    setError("");
    try {
      // 저장에 성공하기 전까지는 화면에 적용된 설정과 편집 중인 값을 분리함
      const updated = await updateSettings(token, settings);
      setSettings(updated);
      setSavedSettings(updated);
      setSuccessMessage("설정을 저장했습니다.");
    } catch (apiError) {
      handleApiError(apiError);
    } finally {
      setIsSavingSettings(false);
    }
  }

  // 할 일 완료 여부를 서버에 저장하고 문서 데이터를 새로고침함
  async function toggleTask(task) {
    try {
      // 서버에 변경을 저장한 뒤 최신 문서 목록을 다시 불러옴
      await updateTask(token, task.id, { isDone: !task.isDone });
      loadDocuments();
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  async function deleteTask(taskId) {
    try {
      await deleteTaskApi(token, taskId);
      loadDocuments();
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  // 문서를 복구 가능한 휴지통으로 옮기고 두 목록을 갱신함
  async function moveDocumentToTrash(documentId) {
    const document = documents.find((item) => item.id === documentId);
    // 휴지통 이동은 되돌릴 수 있으므로 대상을 확인하고 문서 목록과 휴지통을 갱신함
    if (!window.confirm(`“${document?.title ?? "이 문서"}”를 휴지통으로 이동할까요? 휴지통에서 다시 복구할 수 있습니다.`)) return;
    setError("");
    setSuccessMessage("");
    try {
      await moveDocumentToTrashApi(token, documentId);
      if (selectedId === documentId) setSelectedId(null);
      if (page === "detail") setPage("list");
      await Promise.all([loadDocuments(), loadTrash()]);
      setSuccessMessage("문서를 휴지통으로 이동했습니다. 휴지통에서 복구할 수 있습니다.");
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  // 휴지통 문서를 복구하고 문서·휴지통 목록을 다시 불러옴
  async function restoreDocument(documentId) {
    setError("");
    setSuccessMessage("");
    try {
      await restoreDocumentApi(token, documentId);
      await Promise.all([loadDocuments(), loadTrash()]);
      setSuccessMessage("문서를 복구했습니다.");
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  // 휴지통에 있는 문서를 확인 후 데이터베이스에서 영구 삭제함
  async function permanentlyDeleteDocument(documentId) {
    const document = trashDocuments.find((item) => item.id === documentId);
    // 영구 삭제는 되돌릴 수 없으므로 실행 전에 한 번 더 확인함
    if (!window.confirm(`“${document?.title ?? "이 문서"}”를 영구 삭제할까요? 이 작업은 되돌릴 수 없습니다.`)) return;
    setError("");
    setSuccessMessage("");
    try {
      await permanentlyDeleteDocumentApi(token, documentId);
      await loadTrash();
      setSuccessMessage("문서를 영구 삭제했습니다.");
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  // 휴지통 전체 비우기를 확인받은 뒤 관련 문서를 영구 삭제함
  async function emptyTrash() {
    if (trashDocuments.length === 0) return;
    if (!window.confirm(`휴지통의 문서 ${trashDocuments.length}개를 모두 영구 삭제할까요? 이 작업은 되돌릴 수 없습니다.`)) return;
    setError("");
    setSuccessMessage("");
    try {
      await emptyTrashApi(token);
      await loadTrash();
      setSuccessMessage("휴지통을 비웠습니다.");
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  async function addTask(event) {
    event.preventDefault();

    if (newTaskTitle.trim() === "" || selectedId === null) return;

    try {
      await addTaskApi(token, selectedId, { title: newTaskTitle });
      setNewTaskTitle("");
      loadDocuments();
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  // 로그인·회원가입 결과를 저장하고 인증된 메인 화면으로 이동함
  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    try {
      const data = await login(email, password);
      // 새로고침 후에도 로그인 상태를 복원할 수 있도록 세션 정보를 저장함
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
      setToken(data.token);
      setPage("dashboard");
    } catch (apiError) {
      setError(apiError.message);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    setError("");
    try {
      await register(email, name, password);
      setAuthMode("login");
      const data = await login(email, password);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
      setToken(data.token);
      setPage("dashboard");
    } catch (apiError) {
      setAuthMode("login");
      setError(apiError.message);
    }
  }



  // 가이드 완료 상태를 저장하고 대시보드로 이동함
  function closeTutorial() {
    localStorage.setItem("yoyakbada-tutorial-v4-complete", "true");
    setTutorialStep(-1);
    setTutorialReplay(false);
    setPage("dashboard");
  }

  if (tutorialStep >= 0 && (!token || tutorialReplay)) {
    return <TutorialGuide tutorialStep={tutorialStep} onClose={closeTutorial} onSelectStep={setTutorialStep} />;
  }


  if (!token) {
    return (
      <AuthPage
        authMode={authMode}
        onAuthModeChange={setAuthMode}
        name={name}
        onNameChange={setName}
        email={email}
        onEmailChange={setEmail}
        password={password}
        onPasswordChange={setPassword}
        error={error}
        onClearError={() => setError("")}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />
    );
  }

  return (
    <div className={`app ${savedSettings.theme} ${sidebarOpen ? "sidebar-open" : ""}`}>
      <AppSidebar
        page={page}
        user={user}
        documents={documents}
        trashCount={trashDocuments.length}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpenSidebar={() => setSidebarOpen(true)}
        onOpenPage={setPage}
        onBackToList={backToList}
        onOpenDetail={openDetail}
        onCreateDocument={() => { setError(""); resetDocumentForm(); setPage("create"); }}
        onOpenTrash={() => { setError(""); setSuccessMessage(""); setPage("trash"); }}
        onOpenSettings={() => { setError(""); setPage("settings"); }}
      />

      <main className="workspace">
        {page !== "create" && error && <p className="app-feedback error" role="alert">{error}</p>}
        {page !== "create" && successMessage && <p className="app-feedback success" role="status">{successMessage}</p>}
        {page === "settings" && (
          <SettingsPage
            settings={settings}
            onSettingsChange={setSettings}
            isSaving={isSavingSettings}
            onSave={handleSaveSettings}
            onReplayGuide={() => { setTutorialReplay(true); setTutorialStep(0); }}
            onLogout={handleLogout}
          />
        )}
        {page === "create" && (
          <DocumentCreatePage
            documentForm={documentForm}
            documentInputMode={documentInputMode}
            isAnalyzingFile={isAnalyzingFile}
            isSavingDocument={isSavingDocument}
            error={error}
            successMessage={successMessage}
            onBack={backToList}
            onSubmit={handleCreateDocument}
            onInputModeChange={changeDocumentInputMode}
            onFileChange={handleDocumentFileChange}
            onFormChange={updateDocumentForm}
            onAnalyzeText={handleAnalyzeText}
            onRetryAnalysis={documentInputMode === "file" ? retryFileAnalysis : handleAnalyzeText}
            onPreviewTaskChange={updatePreviewTask}
            onAddPreviewTask={() => setDocumentForm((current) => ({ ...current, tasks: [...current.tasks, { title: "", dueDate: null, sourceExcerpt: "" }] }))}
            onRemovePreviewTask={(index) => setDocumentForm((current) => ({ ...current, tasks: current.tasks.filter((_, taskIndex) => taskIndex !== index) }))}
          />
        )}

        {page === "tasks" && <AllTasksPage documents={documents} onToggleTask={toggleTask} />}

        {page === "dashboard" && (
          <DashboardPage
            user={user}
            documents={documents}
            allTasks={allTasks}
            urgentCount={urgentCount}
            progress={progress}
            pendingTasks={pendingTasks}
            onOpenPage={setPage}
            onOpenDetail={openDetail}
            onCreateDocument={() => { setError(""); resetDocumentForm(); setPage("create"); }}
          />
        )}

        {page === "list" && (
          <DocumentListPage
            keyword={keyword}
            onKeywordChange={setKeyword}
            documentSort={documentSort}
            onDocumentSortChange={setDocumentSort}
            documentFilter={documentFilter}
            onDocumentFilterChange={setDocumentFilter}
            documents={documents}
            filteredDocuments={filteredDocuments}
            selectedId={selectedId}
            onSelectDocument={openDetail}
            onTrashDocument={moveDocumentToTrash}
            onCreateDocument={() => { setError(""); resetDocumentForm(); setPage("create"); }}
          />
        )}

        {page === "trash" && (
          <TrashPage
            documents={trashDocuments}
            onEmptyTrash={emptyTrash}
            onRestore={restoreDocument}
            onDelete={permanentlyDeleteDocument}
          />
        )}

        {page === "detail" && selectedDocument && (
          <DocumentDetailPage
            document={selectedDocument}
            notifyUrgent={savedSettings.notifyUrgent}
            isEditing={isEditingDocument}
            documentEdit={documentEdit}
            onDocumentEditChange={(field, value) => setDocumentEdit((current) => ({ ...current, [field]: value }))}
            onBack={backToList}
            onToggleEdit={() => {
              if (!isEditingDocument) {
                setDocumentEdit({ title: selectedDocument.title, dday: String(selectedDocument.dday) });
              }
              setIsEditingDocument((value) => !value);
            }}
            onSaveEdits={saveDocumentEdits}
            isSavingDocument={isSavingDocument}
            onMoveToTrash={() => moveDocumentToTrash(selectedDocument.id)}
            onToggleTask={toggleTask}
            onDeleteTask={deleteTask}
            newTaskTitle={newTaskTitle}
            onNewTaskTitleChange={setNewTaskTitle}
            onAddTask={addTask}
          />
        )}
      </main>

    </div>
  );
}

export default App;
