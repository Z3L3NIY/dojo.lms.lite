export type CodeResult = { passed: boolean; lines: string[] };
export function runCode(code: string, tests: unknown[]): Promise<CodeResult> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.sandbox.add("allow-scripts");
    // The sandbox has an opaque origin. Bind its port to this run before sending code.
    const runId = crypto.getRandomValues(new Uint32Array(4)).join("-");
    frame.src = `/code-runner.html#${runId}`;
    frame.title = "Виконання JavaScript";
    let port: MessagePort | undefined;
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener("message", connect);
      port?.close();
      frame.remove();
    }
    function connect(event: MessageEvent) {
      if (
        event.source !== frame.contentWindow ||
        event.origin !== "null" ||
        event.data !== runId ||
        event.ports.length !== 1
      )
        return;
      window.removeEventListener("message", connect);
      port = event.ports[0];
      port.onmessage = ({ data }) => {
        cleanup();
        if (typeof data?.error === "string") reject(new Error(data.error));
        else if (
          typeof data?.passed === "boolean" &&
          Array.isArray(data.lines) &&
          data.lines.every((line: unknown) => typeof line === "string")
        ) {
          resolve({ passed: data.passed, lines: data.lines });
        } else {
          reject(new Error("Некоректний результат виконання JavaScript"));
        }
      };
      port.postMessage({ code, tests });
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Час виконання перевищено (5 секунд)"));
    }, 5500);
    window.addEventListener("message", connect);
    document.body.append(frame);
  });
}
