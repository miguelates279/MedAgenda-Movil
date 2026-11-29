import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import type { Clinic, PublicDoctor } from "../src/api/types";

const clinic: Clinic = {
  clinic_id: 101,
  clinic_name: "Clínica Norte",
  clinic_address: "Calle 1",
  clinic_phone_number: "+573001234567",
};
const doctor: PublicDoctor = {
  doctor_id: 102,
  first_name: "Ana",
  first_last_name: "Pérez",
  second_last_name: "López",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function fixture() {
  let cursor = 0;
  let dirty = false;
  let mounted = true;
  let sessionId = 1;
  let authenticated = true;
  let params = { clinic_id: "101", doctor_id: "102" };
  const cells: any[] = [];
  const effects: (() => void)[] = [];
  const alerts: any[][] = [];
  const bookings: string[] = [];
  const routes: string[] = [];
  const draft = { appointment_description: "Nota escrita por el paciente" };
  const slot = { id: "slot-1", label: "15:00", start: "2026-12-01T20:00:00Z" };
  const schedule = {
    selectedSlot: slot,
    selectedSlotId: slot.id,
    selectedDayLabel: "1 de diciembre",
    submitting: false,
    confirmBooking: async (description: string) => {
      bookings.push(description);
      return true;
    },
  };
  const clinics: ReturnType<typeof deferred<Clinic>>[] = [];
  const doctors: ReturnType<typeof deferred<PublicDoctor[]>>[] = [];
  const changed = (a: unknown[] | undefined, b: unknown[]) =>
    !a ||
    a.length !== b.length ||
    a.some((value, index) => !Object.is(value, b[index]));
  const react = {
    useState(initial: unknown) {
      const index = cursor++;
      cells[index] ??= {
        value: typeof initial === "function" ? initial() : initial,
      };
      return [
        cells[index].value,
        (value: any) => {
          assert.ok(mounted, "State update after unmount");
          const next =
            typeof value === "function" ? value(cells[index].value) : value;
          dirty ||= !Object.is(next, cells[index].value);
          cells[index].value = next;
        },
      ];
    },
    useRef(initial: unknown) {
      const index = cursor++;
      return (cells[index] ??= { current: initial });
    },
    useCallback(callback: unknown, deps: unknown[]) {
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
        effects.push(() => {
          previous?.cleanup?.();
          cells[index].cleanup = effect();
        });
      }
    },
  };
  const imports: Record<string, unknown> = {
    react,
    "expo-router": {
      useRouter: () => ({ replace: (path: string) => routes.push(path) }),
      useLocalSearchParams: () => params,
    },
    "react-hook-form": {
      useForm: () => ({
        control: draft,
        handleSubmit: (callback: any) => () => callback(draft),
      }),
    },
    "../../api/clinics": {
      getClinicDetails: () => {
        const request = deferred<Clinic>();
        clinics.push(request);
        return request.promise;
      },
      getClinicDoctors: () => {
        const request = deferred<PublicDoctor[]>();
        doctors.push(request);
        return request.promise;
      },
    },
    "../../api/client": { getSessionId: () => sessionId },
    "../../context/AuthContext": {
      useAuth: () => ({ isAuthenticated: authenticated }),
    },
    "../../hooks/useDoctorSchedule": { useDoctorSchedule: () => schedule },
    "../../utils/appAlerts": {
      appAlerts: { alert: (...args: any[]) => alerts.push(args) },
    },
  };
  const module = { exports: {} as any };
  const compiled = ts.transpileModule(
    readFileSync(
      resolve("src/screens/appointments/useNewAppointment.ts"),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    },
  ).outputText;
  runInNewContext(compiled, {
    module,
    exports: module.exports,
    require(name: string) {
      assert.ok(Object.hasOwn(imports, name), `Unexpected dependency ${name}`);
      return imports[name];
    },
  });
  return {
    clinics,
    doctors,
    alerts,
    bookings,
    routes,
    draft,
    slot,
    render() {
      for (let attempt = 0; attempt < 12; attempt++) {
        cursor = 0;
        dirty = false;
        const value = module.exports.useNewAppointment();
        while (effects.length) effects.shift()!();
        if (!dirty) return value;
      }
      throw new Error("Hook did not settle");
    },
    setPair(clinicId: string, doctorId: string) {
      params = { clinic_id: clinicId, doctor_id: doctorId };
    },
    changeSession() {
      sessionId++;
    },
    logout() {
      authenticated = false;
      sessionId++;
    },
    unmount() {
      for (const cell of cells) cell?.cleanup?.();
      mounted = false;
    },
  };
}

const flush = () => new Promise<void>((yes) => setImmediate(yes));
function succeed(
  f: ReturnType<typeof fixture>,
  index = 0,
  c = clinic,
  d = doctor,
) {
  f.clinics[index].resolve(c);
  f.doctors[index].resolve([d]);
}

test("una consulta rechazada bloquea la reserva y el reintento conserva nota y horario hasta recuperarse", async () => {
  const f = fixture();
  let view = f.render();
  assert.equal(view.loadingDetails, true);
  view.onSubmit(f.draft);
  assert.equal(f.bookings.length, 0);
  assert.equal(f.alerts.at(-1)?.[0], "Información pendiente");
  f.clinics[0].reject(new Error("offline"));
  f.doctors[0].resolve([doctor]);
  await flush();
  view = f.render();
  assert.equal(view.detailsReady, false);
  assert.ok(view.detailsError);
  assert.equal(view.doctorFullName, "");
  const retry = view.retryDetails();
  view = f.render();
  assert.equal(view.control, f.draft);
  assert.equal(view.selectedSlot, f.slot);
  succeed(f, 1);
  await retry;
  view = f.render();
  assert.equal(view.detailsError, null);
  assert.equal(view.detailsReady, true);
  view.handleSubmit(view.onSubmit)();
  assert.match(f.alerts.at(-1)?.[1], /Ana Pérez/);
  await f.alerts.at(-1)?.[2][1].onPress();
  assert.deepEqual(f.bookings, ["Nota escrita por el paciente"]);
  f.unmount();
});

test("el fallo de la lista de médicos no convierte la clínica en una confirmación válida", async () => {
  const f = fixture();
  f.render();
  f.clinics[0].resolve(clinic);
  f.doctors[0].reject(new Error("offline"));
  await flush();
  const view = f.render();
  assert.equal(view.detailsReady, false);
  assert.ok(view.detailsError);
  view.onSubmit(f.draft);
  assert.equal(f.bookings.length, 0);
  assert.notEqual(f.alerts.at(-1)?.[0], "Confirmar Cita Médica");
  f.unmount();
});

test("un médico ajeno al par o una clínica incorrecta nunca habilitan la confirmación", async () => {
  for (const [c, d] of [
    [clinic, { ...doctor, doctor_id: 999 }],
    [{ ...clinic, clinic_id: 999 }, doctor],
  ] as const) {
    const f = fixture();
    f.render();
    succeed(f, 0, c, d);
    await flush();
    const view = f.render();
    assert.equal(view.detailsReady, false);
    assert.equal(view.clinic, null);
    assert.equal(view.doctor, null);
    assert.ok(view.detailsError);
    f.unmount();
  }
});

test("cambiar el par oculta los datos previos y descarta las respuestas tardías", async () => {
  const f = fixture();
  f.render();
  f.setPair("201", "202");
  let view = f.render();
  assert.equal(view.detailsReady, false);
  assert.equal(view.clinic, null);
  succeed(
    f,
    1,
    { ...clinic, clinic_id: 201 },
    { ...doctor, doctor_id: 202, first_name: "Luis" },
  );
  await flush();
  assert.equal(f.render().doctor.first_name, "Luis");
  succeed(f, 0);
  await flush();
  view = f.render();
  assert.equal(view.clinic.clinic_id, 201);
  assert.equal(view.doctor.doctor_id, 202);
  f.unmount();
});

test("la última consulta prevalece sobre un error tardío de un reintento anterior", async () => {
  const f = fixture();
  const retry = f.render().retryDetails();
  succeed(f, 1);
  await retry;
  f.clinics[0].reject(new Error("late"));
  f.doctors[0].resolve([doctor]);
  await flush();
  const view = f.render();
  assert.equal(view.detailsReady, true);
  assert.equal(view.detailsError, null);
  assert.equal(view.loadingDetails, false);
  f.unmount();
});

test("una confirmación abierta deja de tener permiso al reintentar los datos o cambiar de sesión", async () => {
  for (const invalidate of ["retry", "session", "pair", "unmount"]) {
    const f = fixture();
    f.render();
    succeed(f);
    await flush();
    let view = f.render();
    view.onSubmit(f.draft);
    const confirm = f.alerts.at(-1)?.[2][1].onPress;
    if (invalidate === "retry") {
      void view.retryDetails();
      f.render();
    }
    if (invalidate === "session") {
      f.changeSession();
      f.render();
    }
    if (invalidate === "pair") {
      f.setPair("201", "202");
      f.render();
    }
    if (invalidate === "unmount") f.unmount();
    await confirm();
    assert.equal(f.bookings.length, 0, invalidate);
    if (invalidate !== "unmount") f.unmount();
    for (let i = 1; i < f.clinics.length; i++) succeed(f, i);
    await flush();
  }
});

test("los resultados al desmontar o salir de la sesión no publican datos ni errores", async () => {
  const f = fixture();
  f.render();
  f.unmount();
  f.clinics[0].reject(new Error("late"));
  f.doctors[0].resolve([doctor]);
  await flush();
  const loggedOut = fixture();
  loggedOut.render();
  loggedOut.logout();
  let view = loggedOut.render();
  succeed(loggedOut);
  await flush();
  view = loggedOut.render();
  assert.equal(view.detailsReady, false);
  assert.equal(view.clinic, null);
  assert.equal(view.detailsError, null);
  assert.equal(loggedOut.clinics.length, 1);
  loggedOut.unmount();
});

test("identificadores de ruta inválidos no consultan ni habilitan una reserva", () => {
  for (const id of ["-1", "1.5", "Infinity", "wrong"]) {
    const f = fixture();
    f.setPair(id, "102");
    const view = f.render();
    assert.equal(view.clinicId, null);
    assert.equal(view.detailsReady, false);
    assert.equal(f.clinics.length, 0);
    f.unmount();
  }
});
