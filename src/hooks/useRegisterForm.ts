import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import { useForm } from "react-hook-form";
import { useAuth } from "../context/AuthContext";
import apiClient from "../api/client";
import { appAlerts } from "../utils/appAlerts";
import {
  dataPolicyIdentity,
  isDataPolicyChangedError,
} from "../utils/dataPolicy";
import {
  buildRegistrationPayload,
  type RegisterFormData,
} from "../utils/registrationPayload";
import { useDataPolicy } from "./useDataPolicy";

export type { RegisterFormData } from "../utils/registrationPayload";

export interface UseRegisterFormOptions {
  onSuccess?: () => void;
  onLoginRequired?: () => void;
}

export const useRegisterForm = (options?: UseRegisterFormOptions) => {
  const { signUp, signIn } = useAuth();
  const router = useRouter();
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const policyState = useDataPolicy();
  const busy = useRef(false);
  const mounted = useRef(true);
  const generation = useRef(0);
  const previousPolicy = useRef<string | null>(null);

  const { control, handleSubmit, watch, setValue, clearErrors } =
    useForm<RegisterFormData>({
      defaultValues: {
        first_name: "",
        second_name: "",
        first_last_name: "",
        second_last_name: "",
        legal_id: "",
        user_phone_number: "",
        user_email_address: "",
        password: "",
        confirm_password: "",
        data_consent: false,
      },
    });
  const passwordValue = watch("password");
  const consentValue = watch("data_consent");
  const identity = dataPolicyIdentity(policyState.policy);
  const policyReady =
    Boolean(policyState.policy) && !policyState.loading && !policyState.error;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ++generation.current;
    };
  }, []);

  useEffect(() => {
    if (previousPolicy.current !== identity) {
      setValue("data_consent", false);
      clearErrors("data_consent");
      previousPolicy.current = identity;
    }
  }, [identity, setValue, clearErrors]);

  const onSubmit = async (data: RegisterFormData) => {
    if (busy.current) return;
    if (!policyReady || previousPolicy.current !== identity) {
      setServerError("Carga la política vigente antes de crear tu cuenta.");
      return;
    }
    const request = ++generation.current;
    const initialSession = apiClient.getSessionId();
    const initialToken = apiClient.getToken();
    const current = () => mounted.current && generation.current === request;
    const sameSession = () =>
      apiClient.getSessionId() === initialSession &&
      apiClient.getToken() === initialToken;
    busy.current = true;
    setServerError("");
    setLoading(true);
    try {
      const dto = buildRegistrationPayload(data, policyState.policy);
      await signUp(dto);
      if (!current() || !sameSession()) return;
      let signedInToken: string;
      try {
        const response = await signIn({
          email: dto.user_email_address,
          password: dto.password,
        });
        signedInToken = response.token;
      } catch {
        if (!current() || !sameSession()) return;
        appAlerts.alert(
          "Cuenta creada",
          "Tu cuenta se creó correctamente, pero no pudimos iniciar sesión automáticamente. Inicia sesión con tu correo y contraseña.",
          undefined,
          { variant: "warning" },
        );
        options?.onLoginRequired?.();
        return;
      }
      if (apiClient.getToken() !== signedInToken) return;
      if (options?.onSuccess) options.onSuccess();
      else router.replace("/" as any);
    } catch (error: unknown) {
      if (!current() || !sameSession()) return;
      if (isDataPolicyChangedError(error)) {
        setValue("data_consent", false);
        setServerError(
          "La política se actualizó. Revisa la versión vigente y vuelve a autorizar el tratamiento de datos.",
        );
        await policyState.reload();
      } else {
        setServerError(
          error instanceof Error
            ? error.message
            : "Error al registrar. Intenta de nuevo.",
        );
      }
    } finally {
      busy.current = false;
      if (current()) setLoading(false);
    }
  };

  return {
    control,
    handleSubmit,
    onSubmit,
    loading,
    serverError,
    passwordValue,
    policy: policyState.policy,
    policyLoading: policyState.loading,
    policyError: policyState.error,
    reloadPolicy: policyState.reload,
    policyReady,
    consentValue,
    clearError: () => setServerError(""),
  };
};

export default useRegisterForm;
