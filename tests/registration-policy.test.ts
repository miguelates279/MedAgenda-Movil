import assert from "node:assert/strict";
import { test } from "node:test";
import apiClient from "../src/api/client";
import authApi from "../src/api/auth";
import type { DataPolicyDocument } from "../src/api/types";
import {
  dataPolicyIdentity,
  isDataPolicyChangedError,
  isDataPolicyDocument,
} from "../src/utils/dataPolicy";
import {
  buildRegistrationPayload,
  type RegisterFormData,
} from "../src/utils/registrationPayload";

const policy: DataPolicyDocument = {
  version: "test-1",
  published_at: "2026-11-29",
  title: "Política de prueba",
  responsible: {
    name: "Equipo ficticio",
    contact_emails: ["privacidad@layout.test"],
  },
  sections: [{ title: "Datos", body: "Texto canónico de prueba." }],
  hash: "a".repeat(64),
};
const form: RegisterFormData = {
  first_name: " Ana ",
  second_name: " María ",
  first_last_name: " Pérez ",
  second_last_name: " Niño ",
  legal_id: " 123456789 ",
  user_phone_number: " +57 300 123 4567 ",
  user_email_address: " ANA@LAYOUT.TEST ",
  password: " secret123 ",
  confirm_password: " secret123 ",
  data_consent: true,
};

test("la cuenta envía autorización literal, versión y hash de la política cargada", () => {
  const payload = buildRegistrationPayload(form, policy);
  assert.equal(payload.data_consent, true);
  assert.equal(payload.data_policy_version, policy.version);
  assert.equal(payload.data_policy_hash, policy.hash);
  assert.equal(payload.user_phone_number, "+573001234567");
  assert.equal(payload.user_email_address, "ana@layout.test");
  assert.equal(payload.first_name, "Ana");
  assert.equal(payload.second_name, "María");
  assert.equal(payload.first_last_name, "Pérez");
  assert.equal(payload.second_last_name, "Niño");
  assert.equal(payload.password, " secret123 ");
  assert.ok(!Object.hasOwn(payload, "confirm_password"));
  assert.ok(!Object.hasOwn(payload, "accepted_at"));
  assert.equal(form.user_phone_number, " +57 300 123 4567 ");
});

test("se impide crear la cuenta sin una política íntegra y sin autorización explícita", () => {
  assert.throws(() => buildRegistrationPayload(form, null), /política vigente/);
  for (const acceptance of [false, undefined, null, "true", 1]) {
    assert.throws(
      () =>
        buildRegistrationPayload(
          { ...form, data_consent: acceptance as boolean },
          policy,
        ),
      /Debes autorizar/,
    );
  }
  for (const invalid of [
    { ...policy, hash: "" },
    { ...policy, hash: "a".repeat(63) },
    { ...policy, version: "" },
    { ...policy, responsible: { ...policy.responsible, contact_emails: [] } },
    { ...policy, sections: [] },
    { ...policy, published_at: "invalid" },
  ]) {
    assert.equal(isDataPolicyDocument(invalid), false);
    assert.throws(
      () => buildRegistrationPayload(form, invalid),
      /política vigente/,
    );
  }
});

test("el contrato del registro rechaza apellido vacío y teléfono nacional antes de la petición", () => {
  assert.throws(
    () => buildRegistrationPayload({ ...form, second_last_name: " " }, policy),
    /requerido/,
  );
  assert.throws(
    () => buildRegistrationPayload({ ...form, user_phone_number: "" }, policy),
    /teléfono es requerido/,
  );
  assert.throws(
    () =>
      buildRegistrationPayload(
        { ...form, user_phone_number: "3001234567" },
        policy,
      ),
    /indicativo/,
  );
  assert.throws(
    () =>
      buildRegistrationPayload({ ...form, confirm_password: "other" }, policy),
    /no coinciden/,
  );
});

test("cualquier cambio de versión o contenido invalida la identidad de autorización anterior", () => {
  assert.notEqual(
    dataPolicyIdentity(policy),
    dataPolicyIdentity({ ...policy, hash: "b".repeat(64) }),
  );
  assert.notEqual(
    dataPolicyIdentity(policy),
    dataPolicyIdentity({ ...policy, version: "test-2" }),
  );
  assert.equal(dataPolicyIdentity(null), null);
  for (const status of [400, 409]) {
    assert.equal(
      isDataPolicyChangedError({
        status,
        data: { code: "DATA_POLICY_CHANGED" },
      }),
      true,
    );
  }
  assert.equal(
    isDataPolicyChangedError({ status: 400, data: { code: "OTHER" } }),
    false,
  );
  assert.equal(isDataPolicyChangedError(null), false);
});

test("la política se consulta sin sesión ni caché y conserva el documento canónico recibido", async () => {
  const originalFetch = globalThis.fetch;
  const originalSession = apiClient.getSessionId();
  const originalToken = apiClient.getToken();
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(String(url)).pathname, "/users/data-policy");
    assert.equal(new Headers(options?.headers).get("Authorization"), null);
    assert.equal(options?.cache, "no-store");
    return new Response(JSON.stringify(policy), { status: 200 });
  };
  try {
    apiClient.setSession("previous-user-token", 99);
    assert.deepEqual(await authApi.getDataPolicy(), policy);
  } finally {
    globalThis.fetch = originalFetch;
    apiClient.setSession(originalToken, originalSession);
  }
});

test("el adaptador transmite la autorización y teléfono normalizado sin incluir credenciales de otra sesión", async () => {
  const originalFetch = globalThis.fetch;
  const originalSession = apiClient.getSessionId();
  const originalToken = apiClient.getToken();
  const payload = buildRegistrationPayload(form, policy);
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(String(url)).pathname, "/users/register");
    assert.equal(new Headers(options?.headers).get("Authorization"), null);
    const body = JSON.parse(options?.body as string);
    assert.deepEqual(body, payload);
    return new Response(null, { status: 201 });
  };
  try {
    apiClient.setSession("previous-user-token", 99);
    await authApi.register(payload);
  } finally {
    globalThis.fetch = originalFetch;
    apiClient.setSession(originalToken, originalSession);
  }
});

test("no hay política estática de respaldo cuando la respuesta es inválida o falla la red", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ ...policy, hash: null }), { status: 200 });
    await assert.rejects(authApi.getDataPolicy(), /política recibida/);
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    await assert.rejects(authApi.getDataPolicy(), /offline/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("el rechazo de política obsoleta conserva el código para recargar y pedir nueva aceptación", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          code: "DATA_POLICY_CHANGED",
          message: "La política cambió.",
        }),
        { status: 400 },
      );
    await assert.rejects(
      authApi.register(buildRegistrationPayload(form, policy)),
      (error: unknown) => isDataPolicyChangedError(error),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
