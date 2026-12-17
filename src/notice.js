export const priorities = ["낮음", "보통", "높음"];
export function deadlineOrder(a, b) {
  if (a.dday == null || b.dday == null) return Number(a.dday == null) - Number(b.dday == null);
  if ((a.dday < 0) !== (b.dday < 0)) return a.dday < 0 ? 1 : -1;
  return Math.abs(a.dday) - Math.abs(b.dday);
}
export function noticeOrder(sort, a, b) {
  if (sort === "priority") return (b.priority ?? 1) - (a.priority ?? 1) || deadlineOrder(a,b);
  if (sort === "deadline") return deadlineOrder(a,b);
  if (sort === "title") return a.title.localeCompare(b.title, "ko");
  return b.id - a.id;
}
export function matchesNotice(filter, doc) {
  switch (filter) {
    case "pending": return doc.tasks.some(t => !t.isDone);
    case "no-tasks": return !doc.tasks.length;
    case "done": return doc.tasks.length > 0 && doc.tasks.every(t => t.isDone);
    case "soon": return doc.dday != null && doc.dday >= 0 && doc.dday <= 3;
    case "past": return doc.dday < 0;
    case "all": return true;
    default: return filter === "priority-" + (doc.priority ?? 1);
  }
}

export function dashboardStats(documents) {
  const tasks = documents.flatMap(doc => doc.tasks);
  const done = tasks.filter(task => task.isDone).length;
  return {
    total: tasks.length, done,
    urgentCount: documents.filter(doc => matchesNotice("soon", doc)).length,
    progress: tasks.length ? Math.round(done * 100 / tasks.length) : null,
  };
}
