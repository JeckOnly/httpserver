const express = require("express");
const jwt = require("jsonwebtoken");
const os = require("os");
const { randomUUID, scryptSync, timingSafeEqual } = require("node:crypto");

const app = express();
const port = Number(process.env.PORT || 3000);
const serviceName = process.env.SERVICE_NAME || "backend-auth";
const instanceName = process.env.INSTANCE_NAME || os.hostname();
const jwtSecret = process.env.JWT_SECRET || "nginx-lab-dev-secret";
const tokenTtlSeconds = Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 900);
const sessionTtlMs = Number(process.env.SESSION_TTL_MS || 30 * 60 * 1000);
const sessionCookieName = "lab_session";
const jwtIssuer = "nginx-lab-auth";
const jwtAudience = "nginx-lab-frontend";
const demoAccounts = [
  {
    id: "user-alice",
    username: "alice",
    displayName: "Alice",
    role: "user",
    password: "alice123"
  },
  {
    id: "user-admin",
    username: "admin",
    displayName: "Lab Admin",
    role: "admin",
    password: "admin123"
  }
].map(createDemoUser);

const usersById = new Map(demoAccounts.map((user) => [user.id, user]));
const usersByUsername = new Map(demoAccounts.map((user) => [user.username, user]));
const sessions = new Map();

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

setInterval(cleanExpiredSessions, 60 * 1000).unref();

function createDemoUser({ password, ...user }) {
  const salt = `nginx-lab:${user.username}:salt`;

  return {
    ...user,
    salt,
    passwordHash: hashPassword(password, salt),
    learningPassword: password
  };
}

function hashPassword(password, salt) {
  return scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(user, password) {
  const expected = Buffer.from(user.passwordHash, "hex");
  const actual = Buffer.from(hashPassword(password, user.salt), "hex");

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role
  };
}

function requestInfo(req, extra = {}) {
  return {
    service: serviceName,
    instance: instanceName,
    hostname: os.hostname(),
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    forwarded: {
      host: req.get("x-forwarded-host") || null,
      proto: req.get("x-forwarded-proto") || null,
      prefix: req.get("x-forwarded-prefix") || null,
      for: req.get("x-forwarded-for") || null,
      realIp: req.get("x-real-ip") || null
    },
    time: new Date().toISOString(),
    ...extra
  };
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: sessionTtlMs
  };
}

function parseCookies(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((allCookies, part) => {
      const separatorIndex = part.indexOf("=");

      if (separatorIndex === -1) {
        return allCookies;
      }

      const name = decodeURIComponent(part.slice(0, separatorIndex));
      const value = decodeURIComponent(part.slice(separatorIndex + 1));

      allCookies[name] = value;
      return allCookies;
    }, {});
}

function issueAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role
    },
    jwtSecret,
    {
      expiresIn: tokenTtlSeconds,
      issuer: jwtIssuer,
      audience: jwtAudience
    }
  );
}

function createSession(user) {
  const now = Date.now();
  const session = {
    id: randomUUID(),
    userId: user.id,
    createdAt: now,
    expiresAt: now + sessionTtlMs,
    lastSeenAt: now
  };

  sessions.set(session.id, session);
  return session;
}

function cleanExpiredSessions() {
  const now = Date.now();

  for (const [sessionId, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(sessionId);
    }
  }
}

function getBearerToken(req) {
  const authorization = req.get("authorization");

  if (!authorization) {
    return null;
  }

  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { error: "Authorization 头必须使用 Bearer <token> 格式。" };
  }

  return { token: match[1] };
}

function authenticateRequest(req) {
  cleanExpiredSessions();

  const bearer = getBearerToken(req);
  if (bearer && bearer.error) {
    return {
      ok: false,
      status: 401,
      reason: bearer.error
    };
  }

  if (bearer && bearer.token) {
    try {
      const claims = jwt.verify(bearer.token, jwtSecret, {
        issuer: jwtIssuer,
        audience: jwtAudience
      });
      const user = usersById.get(claims.sub);

      if (!user) {
        return {
          ok: false,
          status: 401,
          reason: "Bearer token 对应的用户不存在。"
        };
      }

      return {
        ok: true,
        strategy: "bearer",
        user,
        claims
      };
    } catch (error) {
      return {
        ok: false,
        status: 401,
        reason: `Bearer token 无效：${error.message}`
      };
    }
  }

  const cookies = parseCookies(req.headers.cookie || "");
  const sessionId = cookies[sessionCookieName];
  if (!sessionId) {
    return {
      ok: false,
      status: 401,
      reason: "未找到 Bearer token，也没有 session cookie。"
    };
  }

  const session = sessions.get(sessionId);
  if (!session) {
    return {
      ok: false,
      status: 401,
      reason: "session 不存在或已过期，请重新登录。"
    };
  }

  const user = usersById.get(session.userId);
  if (!user) {
    sessions.delete(sessionId);

    return {
      ok: false,
      status: 401,
      reason: "session 对应的用户不存在。"
    };
  }

  session.lastSeenAt = Date.now();

  return {
    ok: true,
    strategy: "session",
    user,
    session
  };
}

function buildAuthSummary(authResult) {
  return {
    strategy: authResult.strategy,
    user: sanitizeUser(authResult.user),
    claims: authResult.claims
      ? {
          sub: authResult.claims.sub,
          username: authResult.claims.username,
          displayName: authResult.claims.displayName,
          role: authResult.claims.role,
          iat: authResult.claims.iat,
          exp: authResult.claims.exp,
          aud: authResult.claims.aud,
          iss: authResult.claims.iss
        }
      : null,
    session: authResult.session
      ? {
          cookieName: sessionCookieName,
          createdAt: new Date(authResult.session.createdAt).toISOString(),
          expiresAt: new Date(authResult.session.expiresAt).toISOString(),
          lastSeenAt: new Date(authResult.session.lastSeenAt).toISOString()
        }
      : null
  };
}

app.get("/", (req, res) => {
  res.json(
    requestInfo(req, {
      route: "auth root",
      message: "Use POST /login, then GET /me or GET /protected to compare session and bearer auth.",
      demoAccounts: demoAccounts.map((user) => ({
        username: user.username,
        password: user.learningPassword,
        role: user.role
      })),
      note: "这些账号只用于本地学习。真实系统绝不能把密码明文暴露出来。",
      routes: [
        "POST /login",
        "GET /me",
        "GET /protected",
        "POST /logout",
        "GET /verify",
        "GET /health"
      ]
    })
  );
});

app.post("/login", (req, res) => {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");
  const mode = req.body?.mode === "session" ? "session" : "bearer";

  if (!username || !password) {
    return res.status(400).json(
      requestInfo(req, {
        route: "auth login",
        error: "username 和 password 都是必填项。"
      })
    );
  }

  const user = usersByUsername.get(username);
  if (!user || !verifyPassword(user, password)) {
    return res.status(401).json(
      requestInfo(req, {
        route: "auth login",
        error: "用户名或密码错误。"
      })
    );
  }

  if (mode === "session") {
    const session = createSession(user);
    res.cookie(sessionCookieName, session.id, sessionCookieOptions());

    return res.json(
      requestInfo(req, {
        route: "auth login",
        authMode: mode,
        user: sanitizeUser(user),
        session: {
          cookieName: sessionCookieName,
          expiresAt: new Date(session.expiresAt).toISOString()
        },
        note: "浏览器后续请求会自动携带 HttpOnly cookie。前端 JS 无法读取这个 cookie。"
      })
    );
  }

  const accessToken = issueAccessToken(user);
  const decodedToken = jwt.decode(accessToken);

  return res.json(
    requestInfo(req, {
      route: "auth login",
      authMode: mode,
      user: sanitizeUser(user),
      accessToken,
      authorizationHeader: `Bearer ${accessToken}`,
      expiresInSeconds: tokenTtlSeconds,
      jwtPayload: decodedToken,
      note: "Bearer 模式下，客户端后续请求需要手动带 Authorization 头。"
    })
  );
});

app.get("/me", (req, res) => {
  const authResult = authenticateRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json(
      requestInfo(req, {
        route: "auth me",
        error: authResult.reason
      })
    );
  }

  return res.json(
    requestInfo(req, {
      route: "auth me",
      auth: buildAuthSummary(authResult)
    })
  );
});

app.get("/protected", (req, res) => {
  const authResult = authenticateRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json(
      requestInfo(req, {
        route: "auth protected",
        error: authResult.reason
      })
    );
  }

  return res.json(
    requestInfo(req, {
      route: "auth protected",
      auth: buildAuthSummary(authResult),
      secretNote: "受保护资源既可以依赖 session cookie，也可以依赖 Bearer token。"
    })
  );
});

app.post("/logout", (req, res) => {
  const cookies = parseCookies(req.headers.cookie || "");
  const sessionId = cookies[sessionCookieName] || null;
  const bearer = getBearerToken(req);

  if (sessionId) {
    sessions.delete(sessionId);
  }

  res.clearCookie(sessionCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/"
  });

  res.json(
    requestInfo(req, {
      route: "auth logout",
      removedSession: Boolean(sessionId),
      bearerProvided: Boolean(bearer && bearer.token),
      note: bearer && bearer.token
        ? "JWT 本身是无状态的；这个实验里登出 Bearer token 主要靠客户端删除它。"
        : "如果你是 session 模式，cookie 已被清除。"
    })
  );
});

app.get("/verify", (req, res) => {
  const authResult = authenticateRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json(
      requestInfo(req, {
        route: "auth verify",
        error: authResult.reason
      })
    );
  }

  res.set("X-Authenticated-User", authResult.user.username);
  res.set("X-Authenticated-Role", authResult.user.role);
  return res.status(204).end();
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: serviceName,
    instance: instanceName,
    activeSessions: sessions.size,
    time: new Date().toISOString()
  });
});

app.use((req, res) => {
  res.status(404).json(
    requestInfo(req, {
      error: "Not Found"
    })
  );
});

app.listen(port, "0.0.0.0", () => {
  console.log(`${serviceName} (${instanceName}) listening on port ${port}`);
});
