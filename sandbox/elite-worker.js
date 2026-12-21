/**
 * 承载 C++20 WebAssembly 战斗与配队引擎的后台 Worker 线程。
 */

import initPokecatchEngine from "./elite-engine-glue.js";
import WASM_B64 from "./elite-wasm.js";
import GAME_DATA from "./elite-data.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeWasmBase64() {
  const bin = atob(WASM_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
let wasmReadyPromise = null;
let wasmInstance = null;
let preloadedWasmModule = null;
let preloadedGameDataBytes = null;

function applyInitPayload(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.wasmModule) {
    preloadedWasmModule = payload.wasmModule;
  }
  if (payload.gameDataBytes) {
    preloadedGameDataBytes =
      payload.gameDataBytes instanceof Uint8Array
        ? payload.gameDataBytes
        : new Uint8Array(payload.gameDataBytes);
  }
}

function readResultJson(wasm) {
  const ptr = wasm._wasm_result_ptr();
  const len = wasm._wasm_result_len();
  // 每次调用返回后重新读取 wasm.HEAPU8（内存增长会使旧视图失效）
  const str = decoder.decode(wasm.HEAPU8.subarray(ptr, ptr + len));
  return JSON.parse(str);
}

async function ensureInitialized() {
  if (wasmInstance) return wasmInstance;
  if (!wasmReadyPromise) {
    wasmReadyPromise = (async () => {
      let rejectInstantiation;
      const instantiationErrorPromise = new Promise((_, reject) => {
        rejectInstantiation = reject;
      });
      let modOpt;
      if (preloadedWasmModule instanceof WebAssembly.Module) {
        modOpt = {
          instantiateWasm(imports, successCallback) {
            WebAssembly.instantiate(preloadedWasmModule, imports)
              .then((inst) => successCallback(inst, preloadedWasmModule))
              .catch((err) => rejectInstantiation(err));
            return {};
          },
        };
      } else {
        // 内联 wasm：解码 base64 → 编译 → 传给胶水 instantiateWasm
        const wasmModule = await WebAssembly.compile(decodeWasmBase64());
        modOpt = {
          instantiateWasm(imports, successCallback) {
            WebAssembly.instantiate(wasmModule, imports)
              .then((inst) => successCallback(inst, wasmModule))
              .catch((err) => rejectInstantiation(err));
            return {};
          },
        };
      }
      const wasm = await Promise.race([initPokecatchEngine(modOpt), instantiationErrorPromise]);
      let rawBytes = preloadedGameDataBytes;
      if (!(rawBytes instanceof Uint8Array) || rawBytes.byteLength === 0) {
        rawBytes = encoder.encode(JSON.stringify(GAME_DATA));
      }
      preloadedGameDataBytes = null;
      const bufPtr = wasm._malloc(rawBytes.length);
      if (!bufPtr) {
        throw new Error("加载游戏数据时引擎内存分配失败");
      }
      try {
        wasm.HEAPU8.set(rawBytes, bufPtr);
        const rc = wasm._wasm_init_game_data(bufPtr, rawBytes.length);
        if (rc !== 0) {
          const errObj = readResultJson(wasm);
          throw new Error(errObj?.error || "初始化引擎游戏数据失败");
        }
      } finally {
        wasm._free(bufPtr);
      }
      wasmInstance = wasm;
      return wasm;
    })().catch((err) => {
      wasmReadyPromise = null;
      throw err;
    });
  }
  return wasmReadyPromise;
}

self.addEventListener("message", async (ev) => {
  const { id, type, payload } = ev.data || {};
  if (type === "init" || type === "init_assets") {
    applyInitPayload(payload || ev.data);
    if (id !== undefined) {
      try {
        await ensureInitialized();
        self.postMessage({ id, ok: true, result: { ready: true } });
      } catch (err) {
        self.postMessage({ id, ok: false, error: String(err?.message || err) });
      }
    }
    return;
  }

  if (type === "ping") {
    applyInitPayload(payload);
    try {
      await ensureInitialized();
      self.postMessage({ id, ok: true, result: { ready: true } });
    } catch (err) {
      self.postMessage({ id, ok: false, error: String(err?.message || err) });
    }
    return;
  }

  if (type === "call") {
    try {
      const wasm = await ensureInitialized();
      const jsonBytes = encoder.encode(JSON.stringify(payload));
      const reqPtr = wasm._malloc(jsonBytes.length);
      if (!reqPtr) {
        throw new Error("请求参数内存分配失败");
      }
      let rc = 0;
      try {
        wasm.HEAPU8.set(jsonBytes, reqPtr);
        rc = wasm._wasm_call_json(reqPtr, jsonBytes.length);
      } finally {
        wasm._free(reqPtr);
      }
      const parsed = readResultJson(wasm);
      if (rc !== 0 || parsed?.error) {
        self.postMessage({ id, ok: false, error: parsed?.error || "引擎计算返回错误" });
      } else {
        self.postMessage({ id, ok: true, result: parsed });
      }
    } catch (err) {
      self.postMessage({ id, ok: false, error: String(err?.message || err) });
    }
    return;
  }

  self.postMessage({
    id,
    ok: false,
    error: `未知的后台请求类型：${String(type ?? "")}`,
  });
});
