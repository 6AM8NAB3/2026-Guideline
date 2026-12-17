const cities = {
  서울:[37.57,126.98], 대구:[35.87,128.6], 부산:[35.18,129.08], 인천:[37.46,126.71],
  대전:[36.35,127.38], 광주:[35.16,126.85], 울산:[35.54,129.31], 세종:[36.48,127.29],
  제주:[33.5,126.53], 수원:[37.26,127.03], 포항:[36.02,129.34], 경산:[35.82,128.74],
  구미:[36.12,128.34], 창원:[35.23,128.68], 전주:[35.82,127.15], 청주:[36.64,127.49],
  춘천:[37.88,127.73], 강릉:[37.75,128.9], 경주:[35.86,129.22], 안동:[36.57,128.73],
};
const reply = answer => ({answer, excerpt:"", suggestions:[]});
const askCity = "어느 지역의 날씨가 궁금하세요?";
const cityOf = text => Object.keys(cities).find(name => text.includes(name));
function sky(code) {
  if (code === 0) return "맑음";
  if (code <= 2) return "구름 조금";
  if (code === 3) return "흐림";
  if (code < 50) return "안개";
  if (code < 60) return "이슬비";
  if (code < 70) return "비";
  if (code < 80 || [85,86].includes(code)) return "눈";
  return code < 85 ? "소나기" : "뇌우";
}

export async function weatherReply(question, history, docs, request = fetch) {
  const last = history.at(-1);
  const follow = last?.answer.startsWith(askCity) && question.length < 16 && cityOf(question);
  const text = follow ? last.question + " " + question : question;
  if (!/날씨|기온|비 (?:와|오|올)|눈 (?:와|오|올)|우산/.test(text) ||
      /문서|공지|요약|원문|번역|뜻|이유|원리|작성/.test(text)) return null;
  if (/주말|다음|모레|어제|내일|저녁|오후|오전|예보|요일|주간/.test(text)) {
    return reply("지금은 현재 날씨만 조회할 수 있어요. 도시 이름과 함께 현재 날씨를 물어보세요.");
  }
  const city = follow || cityOf(question);
  if (!city) return reply(askCity+" 서울, 대구, 부산처럼 도시 이름을 알려 주세요.");
  const [lat,lon] = cities[city];
  try {
    const res = await request(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=Asia%2FSeoul`,{signal:AbortSignal.timeout(5000)});
    if (!res.ok) throw new Error();
    const {current:c} = await res.json();
    if (!Number.isFinite(c.temperature_2m) || !Number.isInteger(c.weather_code)) throw new Error();
    const indoor = c.weather_code >= 45 || c.temperature_2m < 5 || c.temperature_2m >= 30;
    const task = docs.flatMap(d => d.tasks).filter(t => !t.isDone)
      .sort((a,b)=>(a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
      .find(t => (indoor ? /정리|작성|공부|복습|온라인|검토|서명 확인/ : /방문|수령|산책|운동/).test(t.title));
    const suggestion = task ? `\n${indoor ? "실내에서" : "외출할 계획이라면"} ‘${task.title}’부터 해볼까요?` : "";
    return reply(`${city}의 현재 기온은 ${c.temperature_2m}°C이고, 날씨는 ‘${sky(c.weather_code)}’입니다.${suggestion}\n출처: Open-Meteo · ${c.time.slice(11,16)} 기준`);
  } catch {
    return reply("지금은 날씨를 불러오지 못했어요. 잠시 후 다시 물어봐 주세요.");
  }
}
