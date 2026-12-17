import DeleteDialog from "./components/DeleteDialog";
import FloatingChat from "./components/DocumentChat";
import { noticeOrder, matchesNotice } from "./notice";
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
  askDocument, askWorkspace,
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
  title: "", type: "TXT", source: "", content: "", summary: "", keywords: [], tasks: [], analysisId: "", summaryLength: "3줄", deadline: "",
};

// 전체 페이지 상태와 API 동작을 연결하는 앱 진입 컴포넌트
function App() {
  // 앱의 공통 세션과 문서 상태를 관리하고, 각 화면에는 필요한 값과 동작을 전달함
  const [documents, setDocuments] = useState([]);
  const [trashDocuments, setTrashDocuments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [page, changePage] = useState("dashboard");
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isEditingDocument, setIsEditingDocument] = useState(false);
  const [deletion, setDeletion] = useState(null);
  const setPage = useCallback(next => {
    setSuccessMessage("");
    setDeletion(null);
    setIsEditingDocument(false);
    changePage(next);
  }, []);
  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(""), 2500);
    return () => window.clearTimeout(timer);
  }, [successMessage]);
  const [settings, setSettings] = useState({ summaryLength: "3줄", autoPriority: true, notifyUrgent: true });
  const [savedSettings, setSavedSettings] = useState({ summaryLength: "3줄", autoPriority: true, notifyUrgent: true });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(() =>
    localStorage.getItem("yoyakbada-tutorial-v5-complete") ? -1 : 0
  );

  const [documentInputMode, setDocumentInputMode] = useState("file");
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [isSavingDocument, setIsSavingDocument] = useState(false);
  const [documentEdit, setDocumentEdit] = useState({ title: "", deadline: "" });
  const lastUploadedFile = useRef(null);
  const analysisRequest = useRef(0);
  const [documentForm, setDocumentForm] = useState({
    title: "", source: "", content: "", summary: "", keywords: [], tasks: [], analysisId: "", summaryLength: "3줄", deadline: "", type: "TXT",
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
    setSettings({ summaryLength: "3줄", autoPriority: true, notifyUrgent: true });
    setSavedSettings({ summaryLength: "3줄", autoPriority: true, notifyUrgent: true });
    setSuccessMessage("");
    setPage("list");
  }, [setPage]);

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
    const text = `${doc.title} ${doc.summary} ${doc.source} ${doc.content ?? ""}`;
    const matchesKeyword = text.toLocaleLowerCase().includes(keyword.toLocaleLowerCase());
    return matchesKeyword && matchesNotice(documentFilter, doc);
  }).sort((a, b) => noticeOrder(documentSort, a, b));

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
    setDocumentForm({ ...emptyDocumentForm, summaryLength: savedSettings.summaryLength });
    setDocumentInputMode("file");
  }

  // 파일 첨부와 원문 입력 모드를 전환하고 이전 분석 결과를 비움
  function changeDocumentInputMode(mode) {
    setDocumentInputMode(mode);
    analysisRequest.current += 1;
    setIsAnalyzingFile(false);
    setDocumentForm((current) => ({ ...emptyDocumentForm, summaryLength: current.summaryLength, title: current.title }));
  }

  function updateDocumentForm(field, value) {
    setDocumentForm((current) => ({
      ...current,
      [field]: value,
      ...((field === "content" || field === "summaryLength") ? { summary: "", keywords: [], tasks: [], analysisId: "", deadline: "", detectedDeadline: "" } : {}),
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
    setDocumentForm((current) => ({ ...current, summary: "", keywords: [], tasks: [], analysisId: "", deadline: "", detectedDeadline: "" }));
    try {
      const result = await analyzeDocumentFile(token, file, documentForm.summaryLength);
      if (requestId !== analysisRequest.current) return;
      setDocumentForm((current) => ({ ...current, ...result, suggestedPriority: result.priority, detectedDeadline: result.deadline, title: current.title || result.title }));
    } catch (apiError) {
      if (requestId === analysisRequest.current) {
        handleApiError(apiError);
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
    setDocumentForm((current) => ({ ...current, summary: "", keywords: [], tasks: [], analysisId: "", deadline: "", detectedDeadline: "" }));
    try {
      const result = await analyzeDocumentText(token, documentForm.content, documentForm.summaryLength);
      if (requestId !== analysisRequest.current) return;
      setDocumentForm((current) => ({ ...current, ...result, suggestedPriority: result.priority, detectedDeadline: result.deadline, title: current.title || result.title }));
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
        deadline: documentForm.deadline,
        priority: documentForm.priority,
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
        deadline: documentEdit.deadline,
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
  async function changeTaskFocus(task, focusToday) {
    try {
      const updated = await updateTask(token, task.id, { focusToday });
      setDocuments(items => items.map(doc => ({
        ...doc, tasks: doc.tasks.map(item => item.id === task.id ? { ...item, focusDate: updated.focusDate } : item),
      })));
    } catch (apiError) {
      handleApiError(apiError);
    }
  }

  async function toggleTask(task) {
    try {
      const updated = await updateTask(token, task.id, { isDone: !task.isDone });
      setDocuments(items => items.map(doc => ({
        ...doc, tasks: doc.tasks.map(item => item.id === task.id ? { ...item, isDone: updated.isDone } : item),
      })));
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
  function moveDocumentToTrash(documentId) {
    const document = documents.find((item) => item.id === documentId);
    // 휴지통 이동은 되돌릴 수 있으므로 대상을 확인하고 문서 목록과 휴지통을 갱신함
    if (!document) return;
    setDeletion({
      target: document.title, label: "휴지통으로 이동", permanent: false,
      run: async () => {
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
      },
    });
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
  function permanentlyDeleteDocument(documentId) {
    const document = trashDocuments.find((item) => item.id === documentId);
    // 영구 삭제는 되돌릴 수 없으므로 실행 전에 한 번 더 확인함
    if (!document) return;
    setDeletion({
      target: document.title, label: "영구 삭제", permanent: true,
      run: async () => {
        setError("");
        setSuccessMessage("");
        try {
          await permanentlyDeleteDocumentApi(token, documentId);
          await loadTrash();
          setSuccessMessage("문서를 영구 삭제했습니다.");
        } catch (apiError) {
          handleApiError(apiError);
        }
      },
    });
  }

  // 휴지통 전체 비우기를 확인받은 뒤 관련 문서를 영구 삭제함
  function emptyTrash() {
    if (trashDocuments.length === 0) return;
    setDeletion({
      target: `휴지통의 문서 ${trashDocuments.length}개 전체`, label: "모두 삭제", permanent: true,
      run: async () => {
        setError("");
        setSuccessMessage("");
        try {
          await emptyTrashApi(token);
          await loadTrash();
          setSuccessMessage("휴지통을 비웠습니다.");
        } catch (apiError) {
          handleApiError(apiError);
        }
      },
    });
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
      if (token) handleLogout();
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
      setToken(data.token);
      setEmail("");
      setPassword("");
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
      if (token) handleLogout();
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
      setToken(data.token);
      setEmail("");
      setPassword("");
      setPage("dashboard");
    } catch (apiError) {
      setAuthMode("login");
      setError(apiError.message);
    }
  }



  function closeTutorial(mode = "register") {
    localStorage.setItem("yoyakbada-tutorial-v5-complete", "true");
    setAuthMode(mode);
    setName("");
    setEmail("");
    setPassword("");
    setError("");
    if (token) setPage("guide-auth");
    setTutorialStep(-1);
  }

  if (tutorialStep >= 0) {
    return <TutorialGuide onClose={closeTutorial} />;
  }


  if (!token || page === "guide-auth") {
    return (
      <AuthPage
        onReturn={token ? () => {
          setEmail("");
          setPassword("");
          setName("");
          setError("");
          setPage("dashboard");
        } : undefined}
        authMode={authMode}
        onAuthModeChange={(mode) => { setAuthMode(mode); setEmail(""); setPassword(""); }}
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
    <div className={`app ${sidebarOpen ? "sidebar-open" : ""}`}>
      {deletion && <DeleteDialog action={deletion} onDismiss={() => setDeletion(null)} />}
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
        onOpenSettings={() => { setSettings(savedSettings); setError(""); setPage("settings"); }}
      />

      <main className="workspace">
        {page !== "create" && error && <p className="app-feedback error" role="alert">{error}</p>}
        {page !== "create" && successMessage && <div className="save-toast">
          <span role="status">{successMessage}</span>
          <button type="button" aria-label="알림 닫기" onClick={() => setSuccessMessage("")}>×</button>
        </div>}
        {page === "settings" && (
          <SettingsPage
            settings={settings}
            saved={savedSettings}
            onSettingsChange={setSettings}
            isSaving={isSavingSettings}
            onSave={handleSaveSettings}
            onReplayGuide={() => { setTutorialStep(0); }}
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

        {page === "tasks" && <AllTasksPage onFocusChange={changeTaskFocus} documents={documents} onToggleTask={toggleTask} />}

        {page === "dashboard" && (
          <DashboardPage
            onToggleTask={toggleTask}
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
            onPriority={async (id, priority) => {
              const updated = await updateDocument(token, id, { priority });
              setDocuments(items => items.map(d => d.id === id ? {...d, priority: updated.priority} : d));
            }}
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
            key={selectedDocument.id}
            analyze={length => analyzeDocumentText(token, selectedDocument.content, length)}
            defaultLength={savedSettings.summaryLength}
            applyAnalysis={async (analysisId, deadline, priority) => {
              const updated = await updateDocument(token, selectedDocument.id, { analysisId, deadline, priority });
              setDocuments(items => items.map(item => item.id === updated.id ? updated : item));
            }}
            document={selectedDocument}
            notifyUrgent={savedSettings.notifyUrgent}
            isEditing={isEditingDocument}
            documentEdit={documentEdit}
            onDocumentEditChange={(field, value) => setDocumentEdit((current) => ({ ...current, [field]: value }))}
            onBack={backToList}
            onToggleEdit={() => {
              setSuccessMessage("");
              if (!isEditingDocument) {
                setDocumentEdit({ title: selectedDocument.title, deadline: selectedDocument.deadline });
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
      {!["trash", "settings"].includes(page) && <FloatingChat page={page}
        askAll={(question, history) => askWorkspace(token, page, question, history)}
        documents={documents} currentId={page === "detail" ? selectedDocument?.id : null}
        ask={(id, question, history) => askDocument(token, id, question, history)}
        save={async (id, title) => {
          const task = await addTaskApi(token, id, { title });
          setDocuments(items => items.map(item => item.id === id
            ? { ...item, tasks: [...item.tasks, task] } : item));
        }}
      />}
    </div>
  );
}

export default App;
