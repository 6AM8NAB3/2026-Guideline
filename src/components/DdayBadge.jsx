// 남은 일수와 설정에 따라 D-Day 라벨과 긴급 강조 스타일을 표시함
function DdayBadge({ dday, highlight = true }) {
  if (dday == null) return <span className="badge normal">마감일 없음</span>;
  let className = "badge normal";
  let label = dday < 0 ? `D+${Math.abs(dday)}` : `D-${dday}`;

  if (dday < 0) label = `마감 ${-dday}일 지남`;
  else if (dday === 0) { label = "오늘 마감"; if (highlight) className = "badge danger"; }
  else if (highlight && dday <= 1) {
    className = "badge danger";
    label = `D-${dday} 긴급`;
  } else if (highlight && dday <= 3) {
    className = "badge warning";
  }

  return <span className={className}>{label}</span>;
}

export default DdayBadge;
