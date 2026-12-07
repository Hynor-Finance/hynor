/**
 * Access endpoints. Unlike the data resources, these never had a mock:
 * signing in is either real or it is not signing in.
 */

import { http } from "@/lib/api/http";
import type { Account, AuthStatus, LoginOutcome, MfaEnrollment } from "@/types/domain";

export function fetchAuthStatus(): Promise<AuthStatus> {
  return http<AuthStatus>("/auth/status");
}

export function fetchAccount(): Promise<Account> {
  return http<Account>("/auth/me");
}

export function setupOwner(input: { name: string; email: string; password: string }): Promise<LoginOutcome> {
  return http<LoginOutcome>("/auth/setup", { body: input });
}

export function login(input: { email: string; password: string }): Promise<LoginOutcome> {
  return http<LoginOutcome>("/auth/login", { body: input });
}

export function loginWithCode(code: string): Promise<LoginOutcome> {
  return http<LoginOutcome>("/auth/login/mfa", { body: { code } });
}

export function logout(): Promise<unknown> {
  return http("/auth/logout", { method: "POST" });
}

export function changePassword(input: { currentPassword: string; newPassword: string }): Promise<unknown> {
  return http("/auth/password", { body: input });
}

export function startMfaEnrollment(): Promise<MfaEnrollment> {
  return http<MfaEnrollment>("/auth/mfa/setup", { method: "POST" });
}

export function enableMfa(code: string): Promise<{ recoveryCodes: string[] }> {
  return http<{ recoveryCodes: string[] }>("/auth/mfa/enable", { body: { code } });
}

export function disableMfa(input: { password: string; code: string }): Promise<unknown> {
  return http("/auth/mfa/disable", { body: input });
}

/** Hynor Cloud: cria a conta com a assinatura pendente. */
export function signup(input: { name: string; email: string; password: string }): Promise<LoginOutcome> {
  return http<LoginOutcome>("/auth/signup", { body: input });
}

/** Hynor Cloud: apaga a conta e tudo nela. Pede a senha de novo. */
export function deleteAccount(password: string): Promise<unknown> {
  return http("/auth/account/delete", { body: { password } });
}
