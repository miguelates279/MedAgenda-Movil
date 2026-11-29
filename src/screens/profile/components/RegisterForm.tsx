import React, { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Controller } from "react-hook-form";
import { Button, Field } from "../../../components";
import { tokens } from "../../../theme/tokens";
import { DataPolicyModal } from "./DataPolicyModal";
import {
  validateEmail,
  validateLegalId,
  validatePhone,
  validateRequiredName,
} from "../../../utils/registerValidation";
import { useRegisterForm } from "../../../hooks/useRegisterForm";
import { ClaySurface } from "../../../components/ClaySurface";

export interface RegisterFormProps {
  onSwitchToLogin: () => void;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({
  onSwitchToLogin,
}) => {
  const {
    control,
    handleSubmit,
    onSubmit,
    loading,
    serverError,
    passwordValue,
    policy,
    policyLoading,
    policyError,
    reloadPolicy,
    policyReady,
    consentValue,
  } = useRegisterForm({ onLoginRequired: onSwitchToLogin });
  const [policyVisible, setPolicyVisible] = useState(false);

  return (
    <View className="w-full">
      <Field
        control={control}
        name="first_name"
        label="Primer nombre *"
        placeholder="Juan"
        rules={{ validate: validateRequiredName }}
        editable={!loading}
      />

      <Field
        control={control}
        name="second_name"
        label="Segundo nombre"
        placeholder="Carlos"
        editable={!loading}
        rules={{ maxLength: { value: 50, message: "Máximo 50 caracteres" } }}
      />

      <Field
        control={control}
        name="first_last_name"
        label="Primer apellido *"
        placeholder="Pérez"
        rules={{ validate: validateRequiredName }}
        editable={!loading}
      />

      <Field
        control={control}
        name="second_last_name"
        label="Segundo apellido *"
        placeholder="García"
        rules={{ validate: validateRequiredName }}
        editable={!loading}
      />

      <Field
        control={control}
        name="legal_id"
        label="Identificación *"
        placeholder="Cédula o pasaporte"
        autoCapitalize="none"
        rules={{ validate: validateLegalId }}
        editable={!loading}
      />

      <Field
        control={control}
        name="user_phone_number"
        label="Teléfono con indicativo de país *"
        placeholder="+57 300 000 0000"
        keyboardType="phone-pad"
        rules={{ validate: validatePhone }}
        editable={!loading}
      />
      <Text className="text-xs text-med-text-muted mb-3">
        Incluye + y el indicativo de tu país. En Colombia, por ejemplo: +57 300
        000 0000.
      </Text>

      <Field
        control={control}
        name="user_email_address"
        label="Correo electrónico *"
        placeholder="correo@ejemplo.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        rules={{ validate: validateEmail }}
        editable={!loading}
      />

      <Field
        control={control}
        name="password"
        label="Contraseña *"
        placeholder="••••••••"
        secureTextEntry
        editable={!loading}
        rules={{
          required: "La contraseña es requerida",
          minLength: { value: 6, message: "Mínimo 6 caracteres" },
        }}
      />

      <Field
        control={control}
        name="confirm_password"
        label="Confirmar contraseña *"
        placeholder="••••••••"
        secureTextEntry
        editable={!loading}
        rules={{
          required: "Confirma tu contraseña",
          validate: (v: string) =>
            v === passwordValue || "Las contraseñas no coinciden",
        }}
      />

      {policyLoading ? (
        <Text className="text-sm text-med-text-muted mb-3">
          Cargando política vigente...
        </Text>
      ) : null}
      {policyError ? (
        <ClaySurface className="bg-med-error-bg border border-med-error-border rounded-clay p-3 mb-3">
          <Text
            className="text-sm text-med-error-text mb-3"
            accessibilityRole="alert"
          >
            {policyError}
          </Text>
          <Button
            text="Reintentar política"
            variant="outline"
            onPress={() => {
              void reloadPolicy();
            }}
            disabled={loading || policyLoading}
          />
        </ClaySurface>
      ) : null}

      <Controller
        control={control}
        name="data_consent"
        rules={{
          validate: (value: boolean) =>
            value === true ||
            "Debes autorizar el tratamiento de datos para continuar",
        }}
        render={({ field, fieldState }) => (
          <View className="mb-3">
            <Pressable
              onPress={() => field.onChange(!field.value)}
              disabled={loading || !policyReady}
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: !!field.value,
                disabled: loading || !policyReady,
              }}
              accessibilityLabel="Autorizo el tratamiento de mis datos personales"
              className="min-h-touch max-w-full flex-row items-start py-1 rounded-control active:bg-med-surface-muted"
            >
              <Ionicons
                name={field.value ? "checkbox" : "square-outline"}
                size={tokens.iconSize[22]}
                color={
                  fieldState.error
                    ? tokens.colors.error.accent
                    : tokens.colors.primary
                }
              />
              <Text className="min-w-0 flex-1 text-sm text-med-text-main ml-2 leading-5">
                Autorizo el tratamiento de mis datos personales, incluidos los
                datos de salud, conforme a la política vigente. *
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setPolicyVisible(true);
              }}
              accessibilityRole="link"
              className="min-h-touch max-w-full justify-center self-start py-2 rounded-control active:bg-med-surface-muted"
            >
              <Text className="min-w-0 max-w-full shrink text-sm font-bold text-med-primary">
                Leer la política de tratamiento de datos
              </Text>
            </Pressable>
            {policy ? (
              <Text className="text-xs text-med-text-muted">
                Versión {policy.version} · {policy.published_at}
              </Text>
            ) : null}
            {fieldState.error ? (
              <Text className="mt-1 text-xs text-med-error-text">
                {fieldState.error.message}
              </Text>
            ) : null}
          </View>
        )}
      />

      {serverError ? (
        <ClaySurface className="bg-med-error-bg border border-med-error-border rounded-clay p-2.5 mb-3">
          <Text className="text-med-error-badge-text text-sm font-medium">
            {serverError}
          </Text>
        </ClaySurface>
      ) : null}

      <Button
        text={loading ? "Creando cuenta..." : "Crear Cuenta"}
        onPress={handleSubmit(onSubmit)}
        loading={loading}
        disabled={loading || !policyReady || !consentValue}
        className="mt-1"
      />

      <Pressable
        onPress={onSwitchToLogin}
        className="min-h-touch max-w-full justify-center mt-4 py-2 items-center rounded-control active:bg-med-surface-muted"
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Cambiar a inicio de sesión"
      >
        <Text className="text-sm text-med-text-muted">
          ¿Ya tienes cuenta?{" "}
          <Text className="text-med-primary font-bold">Inicia sesión</Text>
        </Text>
      </Pressable>

      <DataPolicyModal
        visible={policyVisible}
        onClose={() => setPolicyVisible(false)}
        policy={policy}
        loading={policyLoading}
        error={policyError}
        onRetry={() => {
          void reloadPolicy();
        }}
      />
    </View>
  );
};

export default RegisterForm;
