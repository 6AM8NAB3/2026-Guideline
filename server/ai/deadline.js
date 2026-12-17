// 연도까지 명시된 원문 날짜와 모델이 선택한 마감일을 대조한다.
export function sourceDeadline(content, candidate) {
  if (!validDate(candidate)) return "";
  const dates = content.matchAll(/(?<!\d)(\d{4})\s*[년./-]\s*(\d{1,2})\s*[월./-]\s*(\d{1,2})(?!\d)/g);
  for (const [, year, month, day] of dates) {
    if ([year, month.padStart(2,"0"), day.padStart(2,"0")].join("-") === candidate) return candidate;
  }
  return "";
}

function validDate(date) {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}

export function remainingDays(date, today) {
  return validDate(date) ? (Date.parse(date) - Date.parse(today)) / 86400000 : NaN;
}
