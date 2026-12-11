import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_PRODUCT_FORM,
  formFromProduct,
  productPayload,
  validateProductForm,
  type ProductFormValues,
} from "./product-form.ts";
import type { Product } from "./types.ts";

const valid: ProductFormValues = {
  ...EMPTY_PRODUCT_FORM,
  name: " Juego de sábanas ",
  category: "Sábanas",
  price: "450.50",
  quantity: "0",
  minimumStock: "2",
};

describe("validateProductForm", () => {
  it("accepts a valid product, including zero stock", () => {
    assert.deepEqual(validateProductForm(valid, false), {});
  });

  it("requires name, category, price, quantity and minimum stock", () => {
    const errors = validateProductForm({ ...EMPTY_PRODUCT_FORM, minimumStock: "" }, false);
    assert.deepEqual(Object.keys(errors).sort(), ["category", "minimumStock", "name", "price", "quantity"]);
  });

  it("rejects malformed numbers", () => {
    const errors = validateProductForm(
      { ...valid, price: "10.001", costPrice: "-1", quantity: "1.5", minimumStock: "abc" },
      false,
    );
    assert.ok(errors.price);
    assert.ok(errors.costPrice);
    assert.ok(errors.quantity);
    assert.ok(errors.minimumStock);
  });

  it("rejects SKUs with spaces or accents and overly long text", () => {
    assert.ok(validateProductForm({ ...valid, sku: "SÁB 01" }, false).sku);
    assert.equal(validateProductForm({ ...valid, sku: "SAB-01_a.b" }, false).sku, undefined);
    assert.ok(validateProductForm({ ...valid, name: "x".repeat(81) }, false).name);
    assert.ok(validateProductForm({ ...valid, description: "x".repeat(151) }, false).description);
  });

  it("ignores the quantity field when editing (it changes through movements)", () => {
    assert.deepEqual(validateProductForm({ ...valid, quantity: "" }, true), {});
  });
});

describe("productPayload", () => {
  it("trims text, converts numbers and leaves out quantity when editing", () => {
    assert.deepEqual(productPayload({ ...valid, costPrice: "" }, false), {
      name: "Juego de sábanas",
      category: "Sábanas",
      sku: "",
      size: "",
      color: "",
      price: 450.5,
      costPrice: null,
      minimumStock: 2,
      description: "",
      quantity: 0,
    });
    assert.equal("quantity" in productPayload(valid, true), false);
  });
});

describe("formFromProduct", () => {
  it("fills the form keeping the product's own minimum stock", () => {
    const product: Product = {
      id: 1,
      name: "Toalla",
      category: "Baño",
      sku: null,
      size: "Grande",
      color: null,
      price: 180,
      costPrice: null,
      quantity: 1,
      minimumStock: 5,
      description: null,
      stockStatus: "low",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      deletedAt: null,
    };
    const form = formFromProduct(product);
    assert.equal(form.minimumStock, "5");
    assert.equal(form.size, "Grande");
    assert.equal(form.sku, "");
    assert.equal(form.costPrice, "");
  });
});
