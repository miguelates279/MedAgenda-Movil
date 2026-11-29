import apiClient from "./client";
import {
  CreateUserDto,
  DataPolicyDocument,
  LoginDto,
  LoginResponse,
  UserProfile,
} from "./types";
import { isDataPolicyDocument } from "../utils/dataPolicy";
import { normalizePhone } from "../utils/registerValidation";

export const authApi = {
  async getDataPolicy(): Promise<DataPolicyDocument> {
    const policy = await apiClient.get<unknown>(
      "/users/data-policy",
      undefined,
      {
        skipAuth: true,
        cache: "no-store",
      },
    );
    if (!isDataPolicyDocument(policy)) {
      throw new Error(
        "La política recibida no está disponible. Vuelve a cargarla antes de continuar.",
      );
    }
    return policy;
  },
  async login(dto: LoginDto): Promise<LoginResponse> {
    return apiClient.post<LoginResponse>(
      "/auth/login",
      {
        email: dto.email.trim().toLowerCase(),
        password: dto.password,
      },
      undefined,
      { skipAuth: true },
    );
  },

  async register(dto: CreateUserDto): Promise<void> {
    const payload: CreateUserDto = {
      ...dto,
      user_email_address: dto.user_email_address.trim().toLowerCase(),
      first_name: dto.first_name.trim(),
      first_last_name: dto.first_last_name.trim(),
      second_last_name: dto.second_last_name.trim(),
      legal_id: dto.legal_id.trim(),
      user_phone_number: normalizePhone(dto.user_phone_number),
    };

    if (dto.second_name && dto.second_name.trim()) {
      payload.second_name = dto.second_name.trim();
    } else {
      delete payload.second_name;
    }

    return apiClient.post<void>("/users/register", payload, undefined, {
      skipAuth: true,
    });
  },

  async getProfile(): Promise<UserProfile> {
    return apiClient.get<UserProfile>("/users/profile");
  },

  async updateProfile(dto: Partial<CreateUserDto>): Promise<UserProfile> {
    return apiClient.put<UserProfile>("/users/profile", dto);
  },

  async changePassword(dto: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }): Promise<{ message: string }> {
    return apiClient.put<{ message: string }>("/users/change-password", dto);
  },
};

export default authApi;
