import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeAudit, margin, pieces, variantLabel } from "./format.ts";
import type { AuditEntry } from "./types.ts";

const entry = (action: string, details: Record<string, unknown> | null): AuditEntry => ({
  id: 1,
  username: "ana",
  action,
  entity: "product",
  entityId: 1,
  details,
  createdAt: "2026-12-01T00:00:00.000Z",
});

describe("format helpers", () => {
  it("builds variant labels and piece counts", () => {
    assert.equal(variantLabel({ size: "King", color: "Blanco" }), "King · Blanco");
    assert.equal(variantLabel({ size: null, color: "Gris" }), "Gris");
    assert.equal(variantLabel({ size: null, color: null }), "");
    assert.equal(pieces(1), "1 pieza");
    assert.equal(pieces(3), "3 piezas");
  });

  it("computes margins only when there is a cost", () => {
    assert.deepEqual(margin(200, 150), { amount: 50, percent: 25 });
    assert.deepEqual(margin(100, 120), { amount: -20, percent: -20 });
    assert.equal(margin(200, null), null);
    assert.equal(margin(0, 10), null);
  });
});

describe("describeAudit", () => {
  it("describes product changes in plain Spanish", () => {
    assert.equal(describeAudit(entry("product.create", { name: "Toalla" })), "Agregó “Toalla”");
    assert.equal(
      describeAudit(entry("product.update", { name: "Toalla", changes: { price: {}, minimumStock: {} } })),
      "Editó “Toalla” (precio, stock mínimo)",
    );
    assert.equal(describeAudit(entry("product.delete", { name: "Toalla" })), "Envió “Toalla” a la papelera");
    assert.equal(
      describeAudit(entry("stock.movement", { name: "Toalla", type: "venta", change: -2, after: 3 })),
      "Registró una venta de “Toalla”: -2 (quedan 3)",
    );
  });

  it("describes account changes", () => {
    assert.equal(
      describeAudit(entry("user.update", { username: "luis", active: false })),
      "Actualizó la cuenta “luis”: la desactivó",
    );
    assert.equal(describeAudit(entry("auth.password", null)), "Cambió su contraseña");
    assert.equal(describeAudit(entry("algo.nuevo", null)), "algo.nuevo");
  });
});
