// 보호된 API 요청의 JWT와 사용자 계정 유효성을 확인함
import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { get } from "./db.js";

export const JWT_SECRET = config.jwtSecret;

// 요청 토큰과 DB의 사용자 존재 여부를 확인한 뒤 다음 처리로 넘김
export async function authenticate(req, res, next) {
  const authorization = req.headers.authorization;
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!token) return res.status(401).json({ message: "로그인이 필요합니다." });
  try { req.user = jwt.verify(token, JWT_SECRET); }
  catch { return res.status(401).json({ message: "토큰이 유효하지 않거나 만료되었습니다." }); }
  try {
    const user = await get("SELECT id FROM users WHERE id = ?", [req.user.id]);
    if (!user) return res.status(401).json({ message: "로그인이 필요합니다." });
    next();
  } catch (error) { next(error); }
}
