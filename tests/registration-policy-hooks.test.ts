import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import type { DataPolicyDocument } from "../src/api/types";
import * as policyUtils from "../src/utils/dataPolicy";
import * as payloadUtils from "../src/utils/registrationPayload";

const policy: DataPolicyDocument = {
  version: "test-1",
  published_at: "2026-11-29",
  title: "Política ficticia",
  responsible: {
    name: "Equipo de prueba",
    contact_emails: ["privacidad@layout.test"],
  },
  sections: [{ title: "Datos", body: "Texto canónico ficticio." }],
  hash: "a".repeat(64),
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (value: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function runtime() {
  let cursor = 0;
  let active = true;
  let dirty = false;
  let hook: () => any;
  const cells: any[] = [];
  const queued: (() => void)[] = [];
  const changed = (
    previous: unknown[] | undefined,
    next: unknown[] | undefined,
  ) =>
    !previous ||
    !next ||
    previous.length !== next.length ||
    previous.some((value, index) => !Object.is(value, next[index]));
  const react = {
    useState(initial: unknown) {
      const index = cursor++;
      if (!cells[index]) cells[index] = { value: initial };
      return [
        cells[index].value,
        (value: any) => {
          assert.ok(active, "State update after unmount");
          const next =
            typeof value === "function" ? value(cells[index].value) : value;
          if (!Object.is(next, cells[index].value)) dirty = true;
          cells[index].value = next;
        },
      ];
    },
    useRef(initial: unknown) {
      const index = cursor++;
      return cells[index] ?? (cells[index] = { current: initial });
    },
    useCallback(callback: (...args: any[]) => any, deps: unknown[]) {
      const index = cursor++;
      if (!cells[index] || changed(cells[index].deps, deps))
        cells[index] = { value: callback, deps };
      return cells[index].value;
    },
    useEffect(effect: () => void | (() => void), deps: unknown[]) {
      const index = cursor++;
      if (!cells[index] || changed(cells[index].deps, deps)) {
        const previous = cells[index];
        cells[index] = { deps, cleanup: previous?.cleanup };
        queued.push(() => {
          previous?.cleanup?.();
          cells[index].cleanup = effect();
        });
      }
    },
  };
  function load(file: string, imports: Record<string, unknown>) {
    const module = { exports: {} as any };
    const code = ts.transpileModule(readFileSync(resolve(file), "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    runInNewContext(code, {
      module,
      exports: module.exports,
      require: (name: string) => {
        if (name === "react") return react;
        assert.ok(
          Object.hasOwn(imports, name),
          `Unexpected dependency ${name}`,
        );
        const value = imports[name];
        return value &&
          typeof value === "object" &&
          Object.hasOwn(value, "default")
          ? { __esModule: true, ...value }
          : value;
      },
    });
    return module.exports;
  }
  return {
    load,
    setHook(value: () => any) {
      hook = value;
    },
    render() {
      let result: any;
      for (let attempt = 0; attempt < 12; attempt++) {
        cursor = 0;
        dirty = false;
        result = hook();
        while (queued.length) queued.shift()!();
        if (!dirty) return result;
      }
      throw new Error("Hook did not settle");
    },
    unmount() {
      for (const cell of cells) cell?.cleanup?.();
      active = false;
    },
  };
}

async function flush() {
  await new Promise<void>((resolve) => setImmediate(resolve));
}

function policyHookFixture() {
  const r = runtime();
  const requests: ReturnType<typeof deferred<DataPolicyDocument>>[] = [];
  let enabled = true;
  let listener: ((state: string) => void) | null = null;
  let removed = 0;
  const api = {
    getDataPolicy: () => {
      const request = deferred<DataPolicyDocument>();
      requests.push(request);
      return request.promise;
    },
  };
  const { useDataPolicy } = r.load("src/hooks/useDataPolicy.ts", {
    "../api/auth": { default: api },
    "react-native": {
      AppState: {
        addEventListener: (
          _event: string,
          callback: (state: string) => void,
        ) => {
          listener = callback;
          return {
            remove: () => {
              removed++;
              listener = null;
            },
          };
        },
      },
    },
  });
  r.setHook(() => useDataPolicy(enabled));
  return {
    r,
    requests,
    setEnabled(value: boolean) {
      enabled = value;
    },
    foreground() {
      listener?.("active");
    },
    get removed() {
      return removed;
    },
  };
}

test("la política mantiene contenido al fallar un refresco y permite reintentar sin inventar contenido", async () => {
  const f = policyHookFixture();
  assert.equal(f.r.render().loading, true);
  assert.equal(f.requests.length, 1);
  f.requests[0].resolve(policy);
  await flush();
  assert.equal(f.r.render().policy, policy);
  f.foreground();
  assert.equal(f.r.render().loading, true);
  f.requests[1].reject(new Error("offline"));
  await flush();
  const failed = f.r.render();
  assert.equal(failed.policy, policy);
  assert.match(failed.error, /No se pudo cargar/);
  const retry = failed.reload();
  f.requests[2].resolve({ ...policy, version: "test-2" });
  await retry;
  const refreshed = f.r.render();
  assert.equal(refreshed.policy.version, "test-2");
  assert.equal(refreshed.error, null);
  f.r.unmount();
});

test("la respuesta de una política antigua no reemplaza una petición más reciente", async () => {
  const f = policyHookFixture();
  let state = f.r.render();
  const newer = state.reload();
  const newPolicy = { ...policy, hash: "b".repeat(64) };
  f.requests[1].resolve(newPolicy);
  await newer;
  f.requests[0].resolve(policy);
  await flush();
  state = f.r.render();
  assert.equal(state.policy, newPolicy);
  assert.equal(state.loading, false);
  f.r.unmount();
});

test("cerrar o desmontar la vista ignora respuestas tardías y retira el listener", async () => {
  const f = policyHookFixture();
  f.r.render();
  f.setEnabled(false);
  f.r.render();
  f.requests[0].resolve(policy);
  await flush();
  assert.equal(f.r.render().policy, null);
  assert.equal(f.removed, 1);
  f.setEnabled(true);
  f.r.render();
  f.r.unmount();
  f.requests[1].reject(new Error("late"));
  await flush();
  assert.equal(f.removed, 2);
});

function registrationHookFixture() {
  const r = runtime();
  const values: payloadUtils.RegisterFormData = {
    first_name: "Ana",
    second_name: "",
    first_last_name: "Pérez",
    second_last_name: "Niño",
    legal_id: "123456789",
    user_phone_number: "+57 300 123 4567",
    user_email_address: "ANA@LAYOUT.TEST",
    password: "layout123",
    confirm_password: "layout123",
    data_consent: false,
  };
  const calls = {
    register: [] as any[],
    login: [] as any[],
    routes: [] as string[],
    alerts: [] as any[],
    fallback: 0,
    policyReload: 0,
  };
  const policyState = {
    policy: policy as DataPolicyDocument | null,
    loading: false,
    error: null as string | null,
    reload: async () => {
      calls.policyReload++;
      return policyState.policy;
    },
  };
  const session = { id: 1, token: null as string | null };
  let create = async () => {};
  let login = async () => {
    session.id++;
    session.token = "new-user-token";
    return { token: "new-user-token", isAdmin: false, isDoctor: false };
  };
  const form = {
    control: {},
    handleSubmit: (callback: unknown) => callback,
    watch: (name: keyof typeof values) => values[name],
    setValue: (name: keyof typeof values, value: unknown) => {
      (values as any)[name] = value;
    },
    clearErrors() {},
  };
  const { useRegisterForm } = r.load("src/hooks/useRegisterForm.ts", {
    "expo-router": {
      useRouter: () => ({
        replace: (route: string) => calls.routes.push(route),
      }),
    },
    "react-hook-form": { useForm: () => form },
    "../context/AuthContext": {
      useAuth: () => ({
        signUp: async (dto: unknown) => {
          calls.register.push(dto);
          return create();
        },
        signIn: async (dto: unknown) => {
          calls.login.push(dto);
          return login();
        },
      }),
    },
    "../api/client": {
      default: {
        getSessionId: () => session.id,
        getToken: () => session.token,
      },
    },
    "../utils/appAlerts": {
      appAlerts: { alert: (...args: any[]) => calls.alerts.push(args) },
    },
    "../utils/dataPolicy": policyUtils,
    "../utils/registrationPayload": payloadUtils,
    "./useDataPolicy": { useDataPolicy: () => policyState },
  });
  r.setHook(() =>
    useRegisterForm({
      onLoginRequired: () => {
        calls.fallback++;
      },
    }),
  );
  return {
    r,
    values,
    calls,
    policyState,
    session,
    setCreate(fn: () => Promise<void>) {
      create = fn;
    },
    setLogin(fn: typeof login) {
      login = fn;
    },
  };
}

test("el registro espera política vigente y aceptación antes de invocar la API", async () => {
  const f = registrationHookFixture();
  f.policyState.policy = null;
  await f.r.render().onSubmit(f.values);
  assert.equal(f.calls.register.length, 0);
  f.policyState.policy = policy;
  await f.r.render().onSubmit(f.values);
  assert.equal(f.calls.register.length, 0);
  f.values.data_consent = true;
  await f.r.render().onSubmit(f.values);
  assert.equal(f.calls.register.length, 1);
  assert.equal(f.calls.register[0].data_policy_hash, policy.hash);
  assert.equal(f.calls.register[0].data_consent, true);
  assert.equal(f.calls.login.length, 1);
  assert.deepEqual(f.calls.routes, ["/"]);
  f.r.unmount();
});

test("la política cambiada borra la autorización, conserva el borrador y permite reenviar una sola vez", async () => {
  const f = registrationHookFixture();
  f.r.render();
  f.values.data_consent = true;
  f.setCreate(async () => {
    throw Object.assign(new Error("changed"), {
      data: { code: "DATA_POLICY_CHANGED" },
    });
  });
  await f.r.render().onSubmit(f.values);
  assert.equal(f.values.data_consent, false);
  assert.equal(f.values.first_name, "Ana");
  assert.equal(f.calls.policyReload, 1);
  assert.match(f.r.render().serverError, /política se actualizó/);
  f.setCreate(async () => {});
  f.policyState.policy = { ...policy, version: "test-2", hash: "b".repeat(64) };
  f.r.render();
  assert.equal(f.values.data_consent, false);
  f.values.data_consent = true;
  await f.r.render().onSubmit(f.values);
  assert.equal(f.calls.register[1].data_policy_version, "test-2");
  assert.equal(f.calls.register[1].data_policy_hash, "b".repeat(64));
  f.r.unmount();
});

test("un refresco del mismo documento conserva autorización; un hash nuevo exige aceptarlo otra vez", () => {
  const f = registrationHookFixture();
  f.r.render();
  f.values.data_consent = true;
  f.policyState.policy = { ...policy };
  f.r.render();
  assert.equal(f.values.data_consent, true);
  f.policyState.policy = { ...policy, hash: "c".repeat(64) };
  f.r.render();
  assert.equal(f.values.data_consent, false);
  assert.equal(f.values.user_email_address, "ANA@LAYOUT.TEST");
  f.r.unmount();
});

test("el alta correcta con fallo posterior de login se presenta como cuenta creada y no se reintenta el alta", async () => {
  const f = registrationHookFixture();
  f.r.render();
  f.values.data_consent = true;
  f.setLogin(async () => {
    throw new Error("login offline");
  });
  await f.r.render().onSubmit(f.values);
  assert.equal(f.calls.register.length, 1);
  assert.equal(f.calls.alerts[0][0], "Cuenta creada");
  assert.equal(f.calls.fallback, 1);
  assert.deepEqual(f.calls.routes, []);
  assert.equal(f.r.render().serverError, "");
  f.r.unmount();
});

test("pulsar dos veces no duplica cuentas; salir antes de recibir el alta evita un login tardío", async () => {
  const f = registrationHookFixture();
  f.r.render();
  f.values.data_consent = true;
  const pending = deferred<void>();
  f.setCreate(() => pending.promise);
  const first = f.r.render().onSubmit(f.values);
  await f.r.render().onSubmit(f.values);
  assert.equal(f.calls.register.length, 1);
  f.r.unmount();
  pending.resolve();
  await first;
  assert.equal(f.calls.login.length, 0);
  assert.deepEqual(f.calls.alerts, []);
});

test("un cambio de cuenta durante el alta no inicia sesión ni muestra errores en la cuenta nueva", async () => {
  const f = registrationHookFixture();
  f.r.render();
  f.values.data_consent = true;
  const pending = deferred<void>();
  f.setCreate(() => pending.promise);
  const first = f.r.render().onSubmit(f.values);
  f.session.id++;
  f.session.token = "another-account";
  pending.resolve();
  await first;
  assert.equal(f.calls.login.length, 0);
  assert.deepEqual(f.calls.routes, []);
  f.r.unmount();
});

test("el cambio de vista causado por el propio login conserva la redirección a la app", async () => {
  const f = registrationHookFixture();
  f.r.render();
  f.values.data_consent = true;
  f.setLogin(async () => {
    f.session.id++;
    f.session.token = "own-login-token";
    f.r.unmount();
    return { token: "own-login-token", isAdmin: false, isDoctor: false };
  });
  await f.r.render().onSubmit(f.values);
  assert.deepEqual(f.calls.routes, ["/"]);
});
