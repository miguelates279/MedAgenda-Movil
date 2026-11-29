import type { CreateUserDto, DataPolicyDocument } from "../api/types";
import { isDataPolicyDocument } from "./dataPolicy";
import {
  normalizePhone,
  validateEmail,
  validateLegalId,
  validateRequiredName,
} from "./registerValidation";

export type RegisterFormData = Omit<
  CreateUserDto,
  "data_consent" | "data_policy_version" | "data_policy_hash"
> & {
  confirm_password: string;
  data_consent: boolean;
};

export function buildRegistrationPayload(
  data: RegisterFormData,
  policy: DataPolicyDocument | null,
): CreateUserDto {
  if (!isDataPolicyDocument(policy))
    throw new Error("Carga la política vigente antes de crear tu cuenta.");
  if (data.data_consent !== true)
    throw new Error(
      "Debes autorizar el tratamiento de tus datos personales para crear la cuenta.",
    );
  for (const name of [
    data.first_name,
    data.first_last_name,
    data.second_last_name,
  ]) {
    const validation = validateRequiredName(name);
    if (validation !== true) throw new Error(validation);
  }
  for (const validation of [
    validateEmail(data.user_email_address),
    validateLegalId(data.legal_id),
  ]) {
    if (validation !== true) throw new Error(validation);
  }
  if (data.password.length < 6)
    throw new Error("La contraseña debe tener al menos 6 caracteres.");
  if (data.password !== data.confirm_password)
    throw new Error("Las contraseñas no coinciden.");
  const { confirm_password, data_consent, ...dto } = data;
  return {
    ...dto,
    first_name: data.first_name.trim(),
    second_name: data.second_name?.trim() || null,
    first_last_name: data.first_last_name.trim(),
    second_last_name: data.second_last_name.trim(),
    legal_id: data.legal_id.trim(),
    user_email_address: data.user_email_address.trim().toLowerCase(),
    user_phone_number: normalizePhone(data.user_phone_number),
    data_consent: true,
    data_policy_version: policy.version,
    data_policy_hash: policy.hash,
  };
}
