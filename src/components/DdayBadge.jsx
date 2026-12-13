// 남은 일수와 설정에 따라 D-Day 라벨과 긴급 강조 스타일을 표시함
function DdayBadge({ dday, highlight = true }) {
  let className = "badge normal";
  let label = dday < 0 ? `D+${Math.abs(dday)}` : `D-${dday}`;

  if (highlight && dday <= 1) {
    className = "badge danger";
    label = `D-${dday} 긴급`;
  } else if (highlight && dday <= 3) {
    className = "badge warning";
  }

  return <span className={className}>{label}</span>;
}

export default DdayBadge;
