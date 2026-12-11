import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError, friendlyError, messageFromPayload } from "./errors.ts";

describe("messageFromPayload", () => {
  it("reads text and validation lists from NestJS", () => {
    assert.equal(messageFromPayload({ message: "No encontrado" }), "No encontrado");
    assert.equal(messageFromPayload({ message: ["uno", "dos"] }), "uno. dos");
    assert.equal(messageFromPayload(null), "");
    assert.equal(messageFromPayload("texto"), "");
  });
});

describe("friendlyError", () => {
  it("explains connection, permission, rate-limit and server problems", () => {
    assert.match(friendlyError(new ApiError(0, "")), /conectar con el servidor/);
    assert.match(friendlyError(new ApiError(403, "Forbidden resource")), /no tiene permiso/);
    assert.match(friendlyError(new ApiError(429, "Too Many Requests")), /Espera un minuto/);
    assert.match(friendlyError(new ApiError(500, "Internal server error")), /problema en el servidor/);
  });

  it("does not blame the connection for validation errors", () => {
    const message = friendlyError(new ApiError(409, "El SKU SAB-01 ya está en uso"));
    assert.equal(message, "El SKU SAB-01 ya está en uso");
    assert.doesNotMatch(message, /conexión/);
  });

  it("keeps the login message and falls back when there is none", () => {
    assert.equal(friendlyError(new ApiError(401, "Usuario o contraseña incorrectos")), "Usuario o contraseña incorrectos");
    assert.match(friendlyError(new ApiError(401, "")), /sesión expiró/);
    assert.equal(friendlyError(new Error("x"), "Plan B"), "Plan B");
  });
});
