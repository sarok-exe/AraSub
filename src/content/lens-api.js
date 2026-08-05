(function () {
  "use strict";
  if (window.__ARA_LENS_API__) return;
  window.__ARA_LENS_API__ = true;

  const ENDPOINT = "https://lensfrontend-pa.googleapis.com/v1/crupload";
  const API_KEY = "AIzaSyDr2UxVnv_U85AbhhY8XSHSIavUW0DC-sY";

  function concat(parts) {
    const total = parts.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) {
      out.set(p, off);
      off += p.length;
    }
    return out;
  }

  function varint(v) {
    const out = [];
    while (v >= 0x80n) {
      out.push(Number(v & 0x7fn) | 0x80);
      v >>= 7n;
    }
    out.push(Number(v));
    return Uint8Array.from(out);
  }

  function tag(field, wire) {
    return varint(BigInt(field) * 8n + BigInt(wire));
  }

  function fVarint(field, v) {
    return concat([tag(field, 0), varint(BigInt(v))]);
  }

  function fBytes(field, bytes) {
    return concat([tag(field, 2), varint(BigInt(bytes.length)), bytes]);
  }

  function fStr(field, s) {
    return fBytes(field, new TextEncoder().encode(s));
  }

  function fMsg(field, m) {
    return fBytes(field, m);
  }

  function buildRequest(imageBytes, width, height, targetLang, sourceLang) {
    const filterTranslate = concat([
      fStr(1, targetLang),
      ...(sourceLang ? [fStr(2, sourceLang)] : []),
    ]);
    const filter = concat([
      fVarint(1, 2),
      fMsg(3, filterTranslate),
    ]);
    const clientFilters = fMsg(1, filter);
    const localeContext = concat([
      fStr(2, "US"),
      fStr(3, "America/New_York"),
    ]);
    const clientContext = concat([
      fVarint(1, 3),
      fVarint(2, 4),
      fMsg(4, localeContext),
      fMsg(17, clientFilters),
    ]);
    const requestId = concat([
      fVarint(1, BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER))),
      fVarint(2, 1),
      fVarint(3, 1),
    ]);
    const requestContext = concat([
      fMsg(3, requestId),
      fMsg(4, clientContext),
    ]);
    const imageData = concat([
      fMsg(1, fBytes(1, imageBytes)),
      fMsg(3, concat([fVarint(1, width), fVarint(2, height)])),
    ]);
    const objectsRequest = concat([
      fMsg(1, requestContext),
      fMsg(3, imageData),
    ]);
    return fMsg(1, objectsRequest);
  }

  function readVarint(bytes, pos) {
    let result = 0n;
    let shift = 0n;
    while (pos < bytes.length) {
      const b = bytes[pos++];
      result |= BigInt(b & 0x7f) << shift;
      if (!(b & 0x80)) return { value: result, pos };
      shift += 7n;
    }
    return { value: result, pos };
  }

  function eachField(bytes, start, end, fn) {
    let pos = start;
    while (pos < end) {
      const t = readVarint(bytes, pos);
      pos = t.pos;
      const field = Number(t.value >> 3n);
      const wire = Number(t.value & 7n);
      if (wire === 0) {
        const v = readVarint(bytes, pos);
        pos = v.pos;
        fn(field, wire, v.value, null, null);
      } else if (wire === 2) {
        const l = readVarint(bytes, pos);
        pos = l.pos;
        const s = pos;
        const e = pos + Number(l.value);
        fn(field, wire, null, s, e);
        pos = e;
      } else {
        return;
      }
    }
  }

  function parseLensResponse(bytes) {
    let translation = null;
    eachField(bytes, 0, bytes.length, (field, wire, varintVal, s, e) => {
      if (field !== 2 || s === null) return;
      eachField(bytes, s, e, (f2, w2, v2, s2, e2) => {
        if (f2 !== 4 || s2 === null) return;
        eachField(bytes, s2, e2, (f3, w3, v3, s3, e3) => {
          if (f3 !== 10 || s3 === null) return;
          let code = null;
          let text = null;
          eachField(bytes, s3, e3, (f4, w4, v4, s4, e4) => {
            if (f4 === 1 && s4 !== null) {
              eachField(bytes, s4, e4, (f5, w5, v5) => {
                if (f5 === 1 && w5 === 0) code = Number(v5);
              });
            } else if (f4 === 4 && s4 !== null) {
              text = new TextDecoder().decode(bytes.subarray(s4, e4));
            }
          });
          if (code === 1 && text && !translation) translation = text;
        });
      });
    });
    return translation;
  }

  async function translateImage(imageBytes, width, height, targetLang, sourceLang) {
    const body = buildRequest(imageBytes, width, height, targetLang, sourceLang);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-protobuf",
        "X-Goog-Api-Key": API_KEY,
        "Accept": "*/*",
      },
      body: body,
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const buf = await res.arrayBuffer();
    const tr = parseLensResponse(new Uint8Array(buf));
    if (!tr) throw new Error("empty");
    return tr;
  }

  window.LensApi = { translateImage };
})();
