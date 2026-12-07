"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  changePassword,
  deleteAccount,
  disableMfa,
  enableMfa,
  fetchAccount,
  fetchAuthStatus,
  login,
  loginWithCode,
  logout,
  setupOwner,
  signup,
  startMfaEnrollment,
} from "@/lib/api/auth";
import { queryKeys } from "@/lib/query-keys";

export function useAuthStatus() {
  return useQuery({ queryKey: queryKeys.auth.status, queryFn: fetchAuthStatus, staleTime: 0 });
}

/** The signed-in account. A 401 here sends the browser to `/entrar` (see `providers.tsx`). */
export function useAccount() {
  return useQuery({ queryKey: queryKeys.auth.account, queryFn: fetchAccount, staleTime: 5 * 60_000 });
}

/**
 * After anything that changes who is signed in, the whole cache goes: data
 * read under one session must never be shown under another.
 */
function useResetOnSuccess<A, R>(fn: (arg: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.clear() });
}

export function useSetupOwner() {
  return useResetOnSuccess(setupOwner);
}

export function useSignup() {
  return useResetOnSuccess(signup);
}

/** Sem reset de cache: quem chama recarrega a página para `/entrar` (mesmo motivo do logout). */
export function useDeleteAccount() {
  return useMutation({ mutationFn: deleteAccount });
}

export function useLogin() {
  return useResetOnSuccess(login);
}

export function useLoginWithCode() {
  return useResetOnSuccess(loginWithCode);
}

/**
 * No cache reset here, on purpose: clearing it while the page is still mounted
 * makes every visible query refetch, get 401 and race the redirect. Logout
 * reloads the page instead (see `SecurityCard`), which drops everything.
 */
export function useLogout() {
  return useMutation({ mutationFn: logout });
}

/** Account-level changes refresh the account and the profile card. */
function useAccountMutation<A, R>(fn: (arg: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.auth.account });
      void client.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}

export function useChangePassword() {
  return useAccountMutation(changePassword);
}

export function useStartMfaEnrollment() {
  return useMutation({ mutationFn: startMfaEnrollment });
}

export function useEnableMfa() {
  return useAccountMutation(enableMfa);
}

export function useDisableMfa() {
  return useAccountMutation(disableMfa);
}
