import WebSocket from "ws";
for (const origin of [undefined, "https://example.pages.dev", "http://localhost:8787"]) {
  await new Promise((res) => {
    const ws = new WebSocket("wss://vps-2c882af7.vps.ovh.us/ws", origin ? { headers: { Origin: origin } } : {});
    const t = setTimeout(() => { console.log(origin, "TIMEOUT"); ws.terminate(); res(); }, 6000);
    ws.on("open", () => { console.log(origin, "open"); ws.send(JSON.stringify({ t: "hello", uid: "x", name: "t" })); });
    ws.on("message", (m) => { console.log(origin, "msg", String(m).slice(0, 80)); clearTimeout(t); ws.close(); res(); });
    ws.on("unexpected-response", (_, r) => { console.log(origin, "HTTP", r.statusCode); clearTimeout(t); res(); });
    ws.on("error", (e) => { console.log(origin, "ERR", e.message); clearTimeout(t); res(); });
  });
}
