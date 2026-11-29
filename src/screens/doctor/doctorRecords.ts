import type {
  Clinic,
  PatientHistoryRow,
  PrescriptionDoctorView,
} from '../../api/types';

export interface DoctorResource<T> {
  items: T[];
  error: string | null;
}

export interface DoctorRecords {
  sessionId: number;
  histories: DoctorResource<PatientHistoryRow>;
  prescriptions: DoctorResource<PrescriptionDoctorView>;
  clinics: DoctorResource<Clinic>;
}

export function emptyDoctorRecords(sessionId: number): DoctorRecords {
  return {
    sessionId,
    histories: { items: [], error: null },
    prescriptions: { items: [], error: null },
    clinics: { items: [], error: null },
  };
}

export function resolveDoctorResource<T>(
  previous: DoctorResource<T>,
  result: PromiseSettledResult<T[]>,
  message: string,
): DoctorResource<T> {
  if (result.status === 'fulfilled' && Array.isArray(result.value)) {
    return { items: result.value, error: null };
  }
  return { items: previous.items, error: message };
}

export function mergeDoctorRecords(
  previous: DoctorRecords,
  sessionId: number,
  results: {
    histories: PromiseSettledResult<PatientHistoryRow[]>;
    prescriptions: PromiseSettledResult<PrescriptionDoctorView[]>;
    clinics: PromiseSettledResult<Clinic[]>;
  },
): DoctorRecords {
  const current =
    previous.sessionId === sessionId ? previous : emptyDoctorRecords(sessionId);
  return {
    sessionId,
    histories: resolveDoctorResource(
      current.histories,
      results.histories,
      'No se pudo cargar el historial de citas de tus pacientes.',
    ),
    prescriptions: resolveDoctorResource(
      current.prescriptions,
      results.prescriptions,
      'No se pudieron cargar las recetas que has emitido.',
    ),
    clinics: resolveDoctorResource(
      current.clinics,
      results.clinics,
      'No se pudieron actualizar tus clínicas.',
    ),
  };
}
