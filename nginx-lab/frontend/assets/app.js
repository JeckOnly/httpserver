const apiButton = document.querySelector("#load-api");
const apiOutput = document.querySelector("#api-output");
const authOutput = document.querySelector("#auth-output");
const authForm = document.querySelector("#login-form");
const loginButton = document.querySelector("#login-button");
const logoutButton = document.querySelector("#logout");
const meButton = document.querySelector("#load-me");
const protectedButton = document.querySelector("#load-protected");
const secureNoteButton = document.querySelector("#load-secure-note");
const authStateLabel = document.querySelector("#auth-state-label");
const authStateDetail = document.querySelector("#auth-state-detail");
const modeField = document.querySelector("#auth-mode");
const usernameField = document.querySelector("#username");
const passwordField = document.querySelector("#password");

const authState = {
  bearerToken: "",
  currentUser: null,
  activeStrategy: null
};

function formatOutput(payload) {
  return JSON.stringify(payload, null, 2);
}

async function readResponseBody(response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    return text;
  }
}

function authHeaders(extraHeaders = {}) {
  const headers = {
    Accept: "application/json",
    ...extraHeaders
  };

  if (authState.bearerToken) {
    headers.Authorization = `Bearer ${authState.bearerToken}`;
  }

  return headers;
}

function updateAuthStateView() {
  if (!authState.currentUser) {
    authStateLabel.textContent = "未登录";
    authStateDetail.textContent = "先登录一次，再比较 Session Cookie 和 Bearer JWT 的请求差异。";
    return;
  }

  authStateLabel.textContent = `已登录：${authState.currentUser.username}`;
  authStateDetail.textContent = authState.activeStrategy === "bearer"
    ? "当前是 Bearer 模式。token 只保存在这个页面的内存里，刷新后会消失。"
    : "当前是 Session 模式。浏览器会自动携带 HttpOnly Cookie，但前端 JS 读不到它。";
}

async function loadApi() {
  apiButton.disabled = true;
  apiOutput.textContent = "请求中...";

  try {
    const response = await fetch("/api/hello", {
      headers: {
        Accept: "application/json"
      }
    });
    const data = await readResponseBody(response);

    apiOutput.textContent = formatOutput({
      status: response.status,
      routeHeader: response.headers.get("x-lab-route"),
      upstreamHeader: response.headers.get("x-lab-upstream"),
      body: data
    });
  } catch (error) {
    apiOutput.textContent = `请求失败：${error.message}`;
  } finally {
    apiButton.disabled = false;
  }
}

async function runAuthJsonRequest(outputLabel, url, options = {}) {
  authOutput.textContent = `${outputLabel}...`;

  const response = await fetch(url, {
    credentials: "include",
    ...options
  });
  const body = await readResponseBody(response);

  return {
    response,
    body
  };
}

function applyAuthResult(body) {
  const nextUser = body?.auth?.user || body?.user || null;
  const nextStrategy = body?.auth?.strategy || body?.authMode || authState.activeStrategy;

  authState.currentUser = nextUser;
  authState.activeStrategy = nextUser ? nextStrategy : null;
  updateAuthStateView();
}

function resetAuthState() {
  authState.bearerToken = "";
  authState.currentUser = null;
  authState.activeStrategy = null;
  updateAuthStateView();
}

async function submitLogin(event) {
  event.preventDefault();
  loginButton.disabled = true;

  try {
    const mode = modeField.value;
    const { response, body } = await runAuthJsonRequest("登录中", "/auth/login", {
      method: "POST",
      headers: authHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify({
        mode,
        username: usernameField.value,
        password: passwordField.value
      })
    });

    authState.bearerToken = response.ok && body?.accessToken ? body.accessToken : "";
    applyAuthResult(body);

    authOutput.textContent = formatOutput({
      status: response.status,
      routeHeader: response.headers.get("x-lab-route"),
      upstreamHeader: response.headers.get("x-lab-upstream"),
      body
    });
  } catch (error) {
    authOutput.textContent = `登录失败：${error.message}`;
  } finally {
    loginButton.disabled = false;
  }
}

async function loadCurrentUser() {
  meButton.disabled = true;

  try {
    const { response, body } = await runAuthJsonRequest("请求 /auth/me", "/auth/me", {
      headers: authHeaders()
    });

    if (response.ok) {
      applyAuthResult(body);
    } else if (response.status === 401) {
      resetAuthState();
    }

    authOutput.textContent = formatOutput({
      status: response.status,
      routeHeader: response.headers.get("x-lab-route"),
      upstreamHeader: response.headers.get("x-lab-upstream"),
      body
    });
  } catch (error) {
    authOutput.textContent = `请求失败：${error.message}`;
  } finally {
    meButton.disabled = false;
  }
}

async function loadProtectedApi() {
  protectedButton.disabled = true;

  try {
    const { response, body } = await runAuthJsonRequest("请求 /auth/protected", "/auth/protected", {
      headers: authHeaders()
    });

    if (response.status === 401) {
      resetAuthState();
    }

    authOutput.textContent = formatOutput({
      status: response.status,
      routeHeader: response.headers.get("x-lab-route"),
      upstreamHeader: response.headers.get("x-lab-upstream"),
      body
    });
  } catch (error) {
    authOutput.textContent = `请求失败：${error.message}`;
  } finally {
    protectedButton.disabled = false;
  }
}

async function loadSecureNote() {
  secureNoteButton.disabled = true;

  try {
    authOutput.textContent = "请求 /secure-note...";

    const response = await fetch("/secure-note", {
      credentials: "include",
      headers: authHeaders({
        Accept: "text/plain, application/json"
      })
    });
    const body = await readResponseBody(response);

    if (response.status === 401) {
      resetAuthState();
    }

    authOutput.textContent = formatOutput({
      status: response.status,
      routeHeader: response.headers.get("x-lab-route"),
      authenticatedUser: response.headers.get("x-lab-authenticated-user"),
      authenticatedRole: response.headers.get("x-lab-authenticated-role"),
      body
    });
  } catch (error) {
    authOutput.textContent = `请求失败：${error.message}`;
  } finally {
    secureNoteButton.disabled = false;
  }
}

async function logout() {
  logoutButton.disabled = true;

  try {
    const { response, body } = await runAuthJsonRequest("登出中", "/auth/logout", {
      method: "POST",
      headers: authHeaders()
    });

    resetAuthState();

    authOutput.textContent = formatOutput({
      status: response.status,
      routeHeader: response.headers.get("x-lab-route"),
      upstreamHeader: response.headers.get("x-lab-upstream"),
      body
    });
  } catch (error) {
    authOutput.textContent = `登出失败：${error.message}`;
  } finally {
    logoutButton.disabled = false;
  }
}

authForm.addEventListener("submit", submitLogin);
apiButton.addEventListener("click", loadApi);
meButton.addEventListener("click", loadCurrentUser);
protectedButton.addEventListener("click", loadProtectedApi);
secureNoteButton.addEventListener("click", loadSecureNote);
logoutButton.addEventListener("click", logout);

updateAuthStateView();
loadApi();
loadCurrentUser();
