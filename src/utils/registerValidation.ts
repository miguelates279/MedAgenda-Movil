import { parsePhoneNumberFromString } from "libphonenumber-js/max";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED = /^\+?[\d\s()-]+$/;
const LEGAL_ID_PATTERN = /^[A-Za-z0-9]{5,15}$/;

export function validateEmail(value: string): true | string {
  const email = value.trim();
  if (!email) return "El correo es requerido";
  if (email.length > 255) return "El correo debe tener máximo 255 caracteres";
  return EMAIL_PATTERN.test(email) || "Ingresa un correo válido";
}

export function validatePhone(value: string | undefined): true | string {
  const phone = (value ?? "").trim();
  if (!phone) return "El teléfono es requerido";
  if (!PHONE_ALLOWED.test(phone)) return "Usa solo números, espacios y +";
  if (!phone.startsWith("+"))
    return "Incluye el indicativo del país, por ejemplo +57";
  const parsed = parsePhoneNumberFromString(phone);
  return (
    parsed?.isValid() === true || "Ingresa un teléfono internacional válido"
  );
}

export function normalizePhone(value: string): string {
  const validation = validatePhone(value);
  if (validation !== true) throw new Error(validation);
  return parsePhoneNumberFromString(value.trim())!.number;
}

export function validateRequiredName(value: string | undefined): true | string {
  const name = value?.trim() || "";
  if (!name) return "Este campo es requerido";
  return name.length <= 50 || "Máximo 50 caracteres";
}

export function validateLegalId(value: string): true | string {
  const legalId = value.trim();
  if (!legalId) return "La identificación es requerida";
  return (
    LEGAL_ID_PATTERN.test(legalId) ||
    "Usa entre 5 y 15 letras o números, sin puntos ni espacios"
  );
}
