const button = document.querySelector("#load-api");
const output = document.querySelector("#api-output");

async function loadApi() {
  button.disabled = true;
  output.textContent = "请求中...";

  try {
    const response = await fetch("/api/hello", {
      headers: {
        Accept: "application/json"
      }
    });

    const data = await response.json();
    output.textContent = JSON.stringify(
      {
        status: response.status,
        routeHeader: response.headers.get("x-lab-route"),
        upstreamHeader: response.headers.get("x-lab-upstream"),
        body: data
      },
      null,
      2
    );
  } catch (error) {
    output.textContent = `请求失败：${error.message}`;
  } finally {
    button.disabled = false;
  }
}

button.addEventListener("click", loadApi);
loadApi();
