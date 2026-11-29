import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validateEmail,
  validateLegalId,
  validatePhone,
  normalizePhone,
  validateRequiredName,
} from "../src/utils/registerValidation";

test("accepts well-formed emails and trims surrounding spaces", () => {
  assert.equal(validateEmail("paciente@medagenda.co"), true);
  assert.equal(validateEmail("  ana.perez@correo.com  "), true);
});

test("rejects empty and malformed emails with a message", () => {
  assert.equal(validateEmail(""), "El correo es requerido");
  for (const email of ["sin-arroba.com", "a@b", "a @b.co", "a@b.c"]) {
    assert.equal(validateEmail(email), "Ingresa un correo válido", email);
  }
});

test("phone requires a valid international number and preserves the country code", () => {
  assert.equal(validatePhone(""), "El teléfono es requerido");
  assert.equal(validatePhone(undefined), "El teléfono es requerido");
  assert.equal(validatePhone("+57 300 000 0000"), true);
  assert.equal(
    validatePhone("(606) 887-1234"),
    "Incluye el indicativo del país, por ejemplo +57",
  );
  assert.equal(
    validatePhone("3001234567"),
    "Incluye el indicativo del país, por ejemplo +57",
  );
  assert.equal(
    validatePhone("+57000"),
    "Ingresa un teléfono internacional válido",
  );
  assert.equal(validatePhone("300-abc-1234"), "Usa solo números, espacios y +");
  assert.equal(normalizePhone(" +57 300 123 4567 "), "+573001234567");
  assert.equal(normalizePhone("+54 9 11 2345 6789"), "+5491123456789");
  assert.throws(() => normalizePhone("3001234567"), /indicativo/);
});

test("required names reject whitespace and enforce the backend length limit", () => {
  assert.equal(validateRequiredName("  Pérez "), true);
  assert.equal(validateRequiredName(" "), "Este campo es requerido");
  assert.equal(validateRequiredName(undefined), "Este campo es requerido");
  assert.equal(validateRequiredName("a".repeat(51)), "Máximo 50 caracteres");
});

test("legal id allows cédulas and passports without separators", () => {
  assert.equal(validateLegalId("1053812345"), true);
  assert.equal(validateLegalId("AB123456"), true);
  assert.equal(validateLegalId(""), "La identificación es requerida");
  assert.equal(
    validateLegalId("1.053.812.345"),
    "Usa entre 5 y 15 letras o números, sin puntos ni espacios",
  );
  assert.notEqual(validateLegalId("123"), true);
});
