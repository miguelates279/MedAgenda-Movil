import { useCallback, useEffect, useRef, useState } from 'react';

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import clinicsApi from '../../api/clinics';
import apiClient from '../../api/client';
import { Clinic, PublicDoctor } from '../../api/types';
import { useAuth } from '../../context/AuthContext';
import { useDoctorSchedule } from '../../hooks/useDoctorSchedule';
import { appAlerts } from '../../utils/appAlerts';

export interface AppointmentFormData {
  appointment_description: string;
}

export function useNewAppointment() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const params = useLocalSearchParams<{
    clinic_id?: string;
    doctor_id?: string;
  }>();

  const parsedClinicId = Number(params.clinic_id);
  const parsedDoctorId = Number(params.doctor_id);
  const clinicId =
    Number.isSafeInteger(parsedClinicId) && parsedClinicId > 0
      ? parsedClinicId
      : null;
  const doctorId =
    Number.isSafeInteger(parsedDoctorId) && parsedDoctorId > 0
      ? parsedDoctorId
      : null;
  const sessionId = apiClient.getSessionId();
  const scope = `${sessionId}:${isAuthenticated}:${clinicId}:${doctorId}`;

  const { control, handleSubmit } = useForm<AppointmentFormData>({
    defaultValues: {
      appointment_description: '',
    },
  });

  const [details, setDetails] = useState<{
    scope: string;
    clinic: Clinic | null;
    doctor: PublicDoctor | null;
    loading: boolean;
    error: string | null;
  }>({ scope, clinic: null, doctor: null, loading: true, error: null });
  const mounted = useRef(false);
  const detailsRequest = useRef(0);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const clinic = details.scope === scope ? details.clinic : null;
  const doctor = details.scope === scope ? details.doctor : null;
  const loadingDetails = details.scope !== scope || details.loading;
  const detailsError = details.scope === scope ? details.error : null;
  const detailsReady = Boolean(
    clinic && doctor && !loadingDetails && !detailsError,
  );

  const {
    minimumAdvanceMinutes,
    unavailableReason,
    retry,
    months,
    selectedMonthKey,
    setSelectedMonthKey,
    days,
    selectedDayKey,
    setSelectedDayKey,
    selectedDayLabel,
    slots,
    loadingSlots,
    slotsError,
    selectedSlotId,
    setSelectedSlotId,
    selectedSlot,
    note,
    submitting,
    scheduleError,
    confirmBooking,
  } = useDoctorSchedule(clinicId || 0, doctorId || 0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      detailsRequest.current++;
    };
  }, []);

  const retryDetails = useCallback(async () => {
    const request = ++detailsRequest.current;
    const current = () =>
      mounted.current &&
      currentScope.current === scope &&
      apiClient.getSessionId() === sessionId &&
      request === detailsRequest.current;
    if (!isAuthenticated || !clinicId || !doctorId || !current()) return;
    setDetails({
      scope,
      clinic: null,
      doctor: null,
      loading: true,
      error: null,
    });
    try {
      const [clinic, doctors] = await Promise.all([
        clinicsApi.getClinicDetails(clinicId),
        clinicsApi.getClinicDoctors(clinicId),
      ]);
      if (!current()) return;
      const doctor = Array.isArray(doctors)
        ? doctors.find((item) => item?.doctor_id === doctorId)
        : null;
      if (
        clinic?.clinic_id !== clinicId ||
        !clinic.clinic_name?.trim() ||
        !doctor?.first_name?.trim() ||
        !doctor.first_last_name?.trim()
      ) {
        throw new Error('Invalid appointment details');
      }
      setDetails({ scope, clinic, doctor, loading: false, error: null });
    } catch {
      if (!current()) return;
      setDetails({
        scope,
        clinic: null,
        doctor: null,
        loading: false,
        error:
          'No se pudieron verificar la clínica y el especialista. Reintenta antes de agendar.',
      });
    }
  }, [scope, sessionId, isAuthenticated, clinicId, doctorId]);

  useEffect(() => {
    void retryDetails();
    return () => {
      detailsRequest.current++;
    };
  }, [retryDetails]);

  const onSubmit = (formData: AppointmentFormData) => {
    if (!detailsReady) {
      appAlerts.alert(
        'Información pendiente',
        'Verifica la información de la clínica y del especialista antes de agendar.',
        undefined,
        { variant: 'warning' },
      );
      return;
    }
    if (!selectedSlot) {
      appAlerts.alert(
        'Atención',
        'Por favor selecciona un horario disponible.',
        undefined,
        { variant: 'warning' },
      );
      return;
    }

    const doctorName = `${doctor!.first_name} ${doctor!.first_last_name}`;
    const request = detailsRequest.current;
    const current = () =>
      mounted.current &&
      currentScope.current === scope &&
      apiClient.getSessionId() === sessionId &&
      request === detailsRequest.current;

    appAlerts.alert(
      'Confirmar Cita Médica',
      `¿Deseas confirmar tu cita médica con ${doctorName} para el ${selectedDayLabel} a las ${selectedSlot.label}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar y Agendar',
          onPress: async () => {
            if (!current()) return;
            try {
              if (!(await confirmBooking(formData.appointment_description)))
                return;
              if (!current()) return;
              appAlerts.alert(
                '¡Cita Agendada!',
                'Tu cita ha sido agendada con éxito.',
                [
                  {
                    text: 'Ver Mis Citas',
                    onPress: () => {
                      if (current()) router.replace('/appointments' as any);
                    },
                  },
                ],
                { variant: 'success' },
              );
            } catch (err: any) {
              if (!current()) return;
              appAlerts.alert(
                'Error al agendar',
                err.message || 'No se pudo agendar la cita.',
                undefined,
                { variant: 'error' },
              );
            }
          },
        },
      ],
      { variant: 'primary' },
    );
  };

  const doctorFullName = doctor
    ? [
        doctor.first_name,
        doctor.second_name,
        doctor.first_last_name,
        doctor.second_last_name,
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const doctorSpecialtyName = doctor?.specialties?.[0]?.specialty_name
    ? ` • ${doctor.specialties[0].specialty_name}`
    : '';

  return {
    router,
    isAuthenticated,
    clinicId,
    doctorId,
    clinic,
    doctor,
    doctorFullName,
    doctorSpecialtyName,
    loadingDetails,
    detailsError,
    detailsReady,
    retryDetails,
    control,
    handleSubmit,
    minimumAdvanceMinutes,
    unavailableReason,
    retry,
    months,
    selectedMonthKey,
    setSelectedMonthKey,
    days,
    selectedDayKey,
    setSelectedDayKey,
    selectedDayLabel,
    slots,
    loadingSlots,
    slotsError,
    selectedSlotId,
    setSelectedSlotId,
    selectedSlot,
    submitting,
    scheduleError,
    onSubmit,
  };
}
