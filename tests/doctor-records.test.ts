import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
  Clinic,
  PatientHistoryRow,
  PrescriptionDoctorView,
} from '../src/api/types';
import {
  emptyDoctorRecords,
  mergeDoctorRecords,
  resolveDoctorResource,
} from '../src/screens/doctor/doctorRecords';

const history: PatientHistoryRow = {
  user_id: 201,
  first_name: 'María',
  first_last_name: 'Pérez',
  appointment_date: '2026-11-29T15:00:00Z',
  clinic_id: 101,
  clinic_name: 'Clínica de prueba',
};
const prescription: PrescriptionDoctorView = {
  prescription_id: 1001,
  patient_id: 201,
  clinic_id: 101,
  date_emitted: '2026-11-29T15:00:00Z',
  prescription_description: 'Texto guardado',
};
const clinic: Clinic = {
  clinic_id: 101,
  clinic_name: 'Clínica de prueba',
  clinic_address: 'Calle 1',
  clinic_phone_number: '+573001234567',
};
const ok = <T>(value: T[]): PromiseFulfilledResult<T[]> => ({
  status: 'fulfilled',
  value,
});
const failed: PromiseRejectedResult = {
  status: 'rejected',
  reason: new Error('Network unavailable'),
};

test('una consulta fallida se distingue del resultado vacío y conserva datos previamente cargados', () => {
  const loaded = { items: [prescription], error: null };
  const error = resolveDoctorResource(
    loaded,
    failed,
    'No se pudieron cargar las recetas.',
  );
  assert.deepEqual(error.items, [prescription]);
  assert.equal(error.error, 'No se pudieron cargar las recetas.');
  const genuinelyEmpty = resolveDoctorResource(loaded, ok([]), 'Error');
  assert.deepEqual(genuinelyEmpty, { items: [], error: null });
});

test('la carga inicial fallida no afirma ausencia de historial o recetas', () => {
  const result = mergeDoctorRecords(emptyDoctorRecords(1), 1, {
    histories: failed,
    prescriptions: failed,
    clinics: ok([clinic]),
  });
  assert.equal(result.histories.items.length, 0);
  assert.ok(result.histories.error);
  assert.equal(result.prescriptions.items.length, 0);
  assert.ok(result.prescriptions.error);
  assert.deepEqual(result.clinics.items, [clinic]);
  assert.equal(result.clinics.error, null);
});

test('el fallo parcial de recetas conserva el historial exitoso y la receta anterior sin reemplazarla por vacío', () => {
  const first = mergeDoctorRecords(emptyDoctorRecords(1), 1, {
    histories: ok([history]),
    prescriptions: ok([prescription]),
    clinics: ok([clinic]),
  });
  const changedHistory = {
    ...history,
    appointment_date: '2026-11-29T16:00:00Z',
  };
  const refresh = mergeDoctorRecords(first, 1, {
    histories: ok([changedHistory]),
    prescriptions: failed,
    clinics: ok([clinic]),
  });
  assert.deepEqual(refresh.histories.items, [changedHistory]);
  assert.equal(refresh.histories.error, null);
  assert.deepEqual(refresh.prescriptions.items, [prescription]);
  assert.ok(refresh.prescriptions.error);
});

test('un reintento correcto elimina los errores y publica la versión nueva de las recetas', () => {
  const failedLoad = mergeDoctorRecords(emptyDoctorRecords(1), 1, {
    histories: failed,
    prescriptions: failed,
    clinics: failed,
  });
  const updated = {
    ...prescription,
    prescription_description: 'Texto actualizado',
  };
  const retry = mergeDoctorRecords(failedLoad, 1, {
    histories: ok([history]),
    prescriptions: ok([updated]),
    clinics: ok([clinic]),
  });
  assert.equal(retry.histories.error, null);
  assert.equal(retry.prescriptions.error, null);
  assert.equal(retry.clinics.error, null);
  assert.equal(
    retry.prescriptions.items[0].prescription_description,
    'Texto actualizado',
  );
});

test('el fallo de una sesión nueva jamás conserva las historias privadas de la sesión anterior', () => {
  const firstUser = mergeDoctorRecords(emptyDoctorRecords(1), 1, {
    histories: ok([history]),
    prescriptions: ok([prescription]),
    clinics: ok([clinic]),
  });
  const secondUser = mergeDoctorRecords(firstUser, 2, {
    histories: failed,
    prescriptions: failed,
    clinics: failed,
  });
  assert.equal(secondUser.sessionId, 2);
  assert.deepEqual(secondUser.histories.items, []);
  assert.deepEqual(secondUser.prescriptions.items, []);
  assert.deepEqual(secondUser.clinics.items, []);
  assert.ok(secondUser.histories.error);
  assert.ok(secondUser.prescriptions.error);
});

test('respuestas malformadas tampoco se convierten en una lista vacía exitosa', () => {
  for (const value of [null, undefined, {}, '']) {
    const result = resolveDoctorResource(
      { items: [prescription], error: null },
      { status: 'fulfilled', value } as PromiseFulfilledResult<
        PrescriptionDoctorView[]
      >,
      'Respuesta no válida',
    );
    assert.deepEqual(result.items, [prescription]);
    assert.equal(result.error, 'Respuesta no válida');
  }
});

test('las clínicas y el historial conservan errores independientes de las recetas', () => {
  const result = mergeDoctorRecords(emptyDoctorRecords(1), 1, {
    histories: failed,
    prescriptions: ok([prescription]),
    clinics: failed,
  });
  assert.ok(result.histories.error);
  assert.ok(result.clinics.error);
  assert.equal(result.prescriptions.error, null);
  assert.deepEqual(result.prescriptions.items, [prescription]);
});
